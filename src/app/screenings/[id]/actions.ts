"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { isGroupRatingOpen } from "@/lib/labels";

export type RatingFormState = { error?: string; savedAt?: number };

export async function rateScreening(
  screeningId: string,
  _prevState: RatingFormState,
  formData: FormData,
): Promise<RatingFormState> {
  const session = await auth();
  if (!session) return { error: "Bitte erst anmelden." };

  const raw = String(formData.get("rating") ?? "")
    .replace(",", ".")
    .trim();
  const value = Number(raw);
  if (raw === "" || !Number.isFinite(value) || value < 0 || value > 10) {
    return { error: "Bitte eine Note zwischen 0,0 und 10,0 eingeben." };
  }
  const points = Math.round(value * 10);

  const screening = await prisma.screening.findUnique({
    where: { id: screeningId },
    select: { date: true },
  });
  if (!screening) return { error: "Vorstellung nicht gefunden." };
  if (!isGroupRatingOpen(screening.date, new Date())) {
    return { error: "Für diese Vorstellung kann nicht abgestimmt werden." };
  }

  try {
    await prisma.rating.upsert({
      where: { userId_screeningId: { userId: session.user.id, screeningId } },
      create: { userId: session.user.id, screeningId, points },
      update: { points },
    });
  } catch {
    return { error: "Note konnte nicht gespeichert werden." };
  }

  revalidatePath(`/screenings/${screeningId}`);
  revalidatePath("/");
  revalidatePath("/dashboard");
  return { savedAt: Date.now() };
}
