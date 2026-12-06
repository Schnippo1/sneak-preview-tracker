"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-utils";
import { upsertMovieFromTmdb } from "@/lib/movies";
import { germanWallTimeToUtc, screeningTypeTime } from "@/lib/labels";
import type { ScreeningType } from "@/generated/prisma/client";

const schema = z.object({
  date: z.string().min(1, "Datum ist erforderlich"),
  type: z.enum(["SNEAK_PREVIEW", "BLOODY_FRIDAY"]),
  notes: z.string().optional(),
  tmdbId: z.string().optional(),
  officialMode: z.enum(["count", "percent"]).default("percent"),
  officialGutPercent: z.string().optional(),
  officialSoLalaPercent: z.string().optional(),
  officialHundsmiserabelPercent: z.string().optional(),
  officialGutCount: z.string().optional(),
  officialSoLalaCount: z.string().optional(),
  officialHundsmiserabelCount: z.string().optional(),
  // Checkbox: nur vorhanden ("on"), wenn angehakt.
  officialUnavailable: z.string().optional(),
});

function parsePercent(raw: string | undefined): number | null {
  if (!raw || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 100) {
    throw new Error("Kino-Wertung muss eine Zahl zwischen 0 und 100 sein");
  }
  return n;
}

function parseCount(raw: string | undefined): number | null {
  if (!raw || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 10000) {
    throw new Error("Stimmenanzahl muss eine ganze Zahl ab 0 sein");
  }
  return n;
}

/** Alle drei Werte oder keiner - halbe Kino-Wertungen gibt es nicht. */
function allOrNone(values: (number | null)[]) {
  if (values.some((v) => v !== null) && values.some((v) => v === null)) {
    throw new Error("Bitte alle drei Kino-Werte eintragen");
  }
}

/**
 * Kino-Wertung je nach Eingabemodus: absolute Stimmen ODER Prozent. Der
 * jeweils andere Satz Felder wird geleert, damit nie zwei widersprüchliche
 * Wertungen gespeichert sind.
 */
function buildOfficialData(data: z.infer<typeof schema>) {
  const empty = { gut: null, soLala: null, hundsmiserabel: null };
  if (data.officialUnavailable) {
    // "Keine Kino-Wertung": eventuell noch im Formular stehende Werte verwerfen.
    return { counts: empty, percents: empty, unavailable: true };
  }
  if (data.officialMode === "count") {
    const gut = parseCount(data.officialGutCount);
    const soLala = parseCount(data.officialSoLalaCount);
    const hundsmiserabel = parseCount(data.officialHundsmiserabelCount);
    allOrNone([gut, soLala, hundsmiserabel]);
    if (gut !== null && gut + soLala! + hundsmiserabel! === 0) {
      throw new Error("Mindestens eine Stimme eintragen");
    }
    return {
      counts: { gut, soLala, hundsmiserabel },
      percents: empty,
      unavailable: false,
    };
  }
  const gut = parsePercent(data.officialGutPercent);
  const soLala = parsePercent(data.officialSoLalaPercent);
  const hundsmiserabel = parsePercent(data.officialHundsmiserabelPercent);
  allOrNone([gut, soLala, hundsmiserabel]);
  return {
    counts: empty,
    percents: { gut, soLala, hundsmiserabel },
    unavailable: false,
  };
}

function combineDateWithScreeningTime(
  dateOnly: string,
  type: ScreeningType,
): Date {
  const [year, month, day] = dateOnly.split("-").map(Number);
  const { hours, minutes } = screeningTypeTime[type];
  return germanWallTimeToUtc(year, month, day, hours, minutes);
}

export type ScreeningFormState = { error?: string };

async function buildScreeningData(formData: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Ungültige Eingabe");
  }
  const { date, type, notes, tmdbId } = parsed.data;
  const { counts, percents, unavailable } = buildOfficialData(parsed.data);

  let movieId: string | undefined;
  if (tmdbId) {
    const movie = await upsertMovieFromTmdb(Number(tmdbId));
    movieId = movie.id;
  }

  return {
    date: combineDateWithScreeningTime(date, type),
    type: type as ScreeningType,
    notes: notes || null,
    movieId,
    officialGutPercent: percents.gut,
    officialSoLalaPercent: percents.soLala,
    officialHundsmiserabelPercent: percents.hundsmiserabel,
    officialGutCount: counts.gut,
    officialSoLalaCount: counts.soLala,
    officialHundsmiserabelCount: counts.hundsmiserabel,
    officialRatingUnavailable: unavailable,
  };
}

export async function createScreening(
  _prevState: ScreeningFormState,
  formData: FormData,
): Promise<ScreeningFormState> {
  const session = await requireAdmin();
  try {
    const data = await buildScreeningData(formData);
    await prisma.screening.create({
      data: { ...data, createdById: session.user.id },
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Fehler beim Erstellen",
    };
  }
  revalidatePath("/admin/screenings");
  revalidatePath("/");
  revalidatePath("/dashboard");
  redirect("/admin/screenings");
}

export async function updateScreening(
  screeningId: string,
  _prevState: ScreeningFormState,
  formData: FormData,
): Promise<ScreeningFormState> {
  await requireAdmin();
  try {
    const data = await buildScreeningData(formData);
    await prisma.screening.update({ where: { id: screeningId }, data });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Fehler beim Speichern",
    };
  }
  revalidatePath("/admin/screenings");
  revalidatePath(`/screenings/${screeningId}`);
  revalidatePath("/");
  revalidatePath("/dashboard");
  redirect("/admin/screenings");
}

export async function deleteScreening(formData: FormData) {
  await requireAdmin();
  const id = formData.get("id") as string;
  await prisma.screening.delete({ where: { id } });
  revalidatePath("/admin/screenings");
  revalidatePath("/");
}
