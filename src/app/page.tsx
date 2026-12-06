import Link from "next/link";
import Image from "next/image";
import Form from "next/form";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import {
  formatDateTime,
  formatRating,
  formatScore,
  formatTip,
  isGroupRatingOpen,
  screeningTypeLabels,
  toDateInputValue,
} from "@/lib/labels";
import { computeOfficialScore, isPredictionOpen } from "@/lib/stats";
import type { ScreeningType } from "@/generated/prisma/client";

const REMINDER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

type Filters = {
  q: string;
  type: ScreeningType | "";
  year: string;
  status: "" | "rated" | "pending" | "unrated-by-me";
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Kleinschreibung und ohne Akzente, damit "nurnberg" auch "Nürnberg" findet. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function filterHref(current: Filters, overrides: Partial<Filters>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...overrides })) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      className={
        active
          ? "rounded-full border border-zinc-950 bg-zinc-950 px-3 py-1 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950"
          : "rounded-full border border-zinc-200 px-3 py-1 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700"
      }
    >
      {children}
    </Link>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const typeParam = first(params.type);
  const statusParam = first(params.status);
  const filters: Filters = {
    q: first(params.q).trim(),
    type:
      typeParam === "SNEAK_PREVIEW" || typeParam === "BLOODY_FRIDAY"
        ? typeParam
        : "",
    year: first(params.year),
    status:
      statusParam === "rated" ||
      statusParam === "pending" ||
      statusParam === "unrated-by-me"
        ? statusParam
        : "",
  };

  const session = await auth();
  const viewerId = session?.user.id ?? "";
  const now = new Date();

  const upcoming = await prisma.screening.findMany({
    where: { date: { gte: now } },
    orderBy: { date: "asc" },
  });
  const past = await prisma.screening.findMany({
    where: { date: { lt: now } },
    orderBy: { date: "desc" },
    include: {
      movie: true,
      ratings: { where: { userId: viewerId }, select: { points: true } },
      predictions: { where: { userId: viewerId }, select: { score: true } },
    },
  });

  const rows = past.map((screening) => {
    const score = computeOfficialScore(screening);
    return {
      screening,
      score,
      // Kommt nie eine Wertung, ist die Vorstellung nicht "ausstehend".
      noCinemaRating: score === null && screening.officialRatingUnavailable,
      year: toDateInputValue(screening.date).slice(0, 4),
      ratingOpen: isGroupRatingOpen(screening.date, now),
      myRating: screening.ratings[0] ? screening.ratings[0].points / 10 : null,
      predictionOpen: isPredictionOpen(screening, now),
      myPrediction: screening.predictions[0]?.score ?? null,
    };
  });

  // Erinnerung: Was ist für mich noch offen? Bewerten bleibt zwar unbegrenzt
  // möglich, erinnert wird aber nur an die letzten zwei Wochen - wer einen
  // Film nicht gesehen hat, soll nicht ewig daran erinnert werden.
  const reminderCutoff = new Date(now.getTime() - REMINDER_DAYS * DAY_MS);
  const todo = rows
    .map((row) => ({
      row,
      rate:
        row.ratingOpen &&
        row.myRating === null &&
        row.screening.date >= reminderCutoff,
      predict: row.predictionOpen && row.myPrediction === null,
    }))
    .filter((t) => t.rate || t.predict);

  const years = Array.from(new Set(rows.map((r) => r.year))).sort((a, b) =>
    b.localeCompare(a),
  );
  const anyRatingOpen = rows.some((r) => r.ratingOpen);
  const query = normalize(filters.q);

  const filtered = rows.filter((row) => {
    const { screening } = row;
    if (filters.type && screening.type !== filters.type) return false;
    if (filters.year && row.year !== filters.year) return false;
    if (filters.status === "rated" && row.score === null) return false;
    if (
      filters.status === "pending" &&
      (row.score !== null || row.noCinemaRating)
    ) {
      return false;
    }
    if (
      filters.status === "unrated-by-me" &&
      !(row.ratingOpen && row.myRating === null)
    ) {
      return false;
    }
    if (query) {
      const haystack = normalize(
        [
          screening.movie?.title,
          screening.movie?.originalTitle,
          ...(screening.movie?.directors ?? []),
          ...(screening.movie?.genres ?? []),
          screening.notes,
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const anyFilterActive = Boolean(
    filters.q || filters.type || filters.year || filters.status,
  );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-10">
      {todo.length > 0 && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            Für dich noch offen
          </p>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {todo.map(({ row, rate, predict }) => (
              <li
                key={row.screening.id}
                className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
              >
                <span className="min-w-0 text-amber-900 dark:text-amber-100">
                  {row.screening.movie?.title ?? "Unbekannter Film"}{" "}
                  <span className="text-xs text-amber-700 dark:text-amber-300">
                    {formatDateTime(row.screening.date)}
                  </span>
                </span>
                <span className="flex shrink-0 gap-3">
                  {rate && (
                    <Link
                      href={`/screenings/${row.screening.id}#gruppenwertung`}
                      className="font-medium text-amber-900 underline hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-100"
                    >
                      Note abgeben
                    </Link>
                  )}
                  {predict && (
                    <Link
                      href={`/screenings/${row.screening.id}#tippspiel`}
                      className="font-medium text-amber-900 underline hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-100"
                    >
                      Kino-Score tippen
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h1 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">
          Kommende Vorstellungen
        </h1>
        {upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
            Aktuell ist nichts geplant.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {upcoming.map((screening) => (
              <li
                key={screening.id}
                className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div>
                  <p className="font-medium text-zinc-950 dark:text-zinc-50">
                    {formatDateTime(screening.date)}
                  </p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {screeningTypeLabels[screening.type]}
                    {screening.notes ? ` — ${screening.notes}` : ""}
                  </p>
                </div>
                <span className="text-xs uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                  Geheim 🤫
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h1 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">
          Vergangene Vorstellungen
        </h1>

        <Form action="/" className="mt-4 flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder="Film, Regie oder Genre suchen…"
            aria-label="Vorstellungen durchsuchen"
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
          {filters.type && (
            <input type="hidden" name="type" value={filters.type} />
          )}
          {filters.year && (
            <input type="hidden" name="year" value={filters.year} />
          )}
          {filters.status && (
            <input type="hidden" name="status" value={filters.status} />
          )}
          <button
            type="submit"
            className="rounded-md bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Suchen
          </button>
        </Form>

        <div className="mt-3 flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <Chip
              href={filterHref(filters, { type: "" })}
              active={!filters.type}
            >
              Alle Typen
            </Chip>
            <Chip
              href={filterHref(filters, { type: "SNEAK_PREVIEW" })}
              active={filters.type === "SNEAK_PREVIEW"}
            >
              Sneak Preview
            </Chip>
            <Chip
              href={filterHref(filters, { type: "BLOODY_FRIDAY" })}
              active={filters.type === "BLOODY_FRIDAY"}
            >
              Bloody Friday
            </Chip>
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip
              href={filterHref(filters, { year: "" })}
              active={!filters.year}
            >
              Alle Jahre
            </Chip>
            {years.map((year) => (
              <Chip
                key={year}
                href={filterHref(filters, { year })}
                active={filters.year === year}
              >
                {year}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip
              href={filterHref(filters, { status: "" })}
              active={!filters.status}
            >
              Alle
            </Chip>
            <Chip
              href={filterHref(filters, { status: "rated" })}
              active={filters.status === "rated"}
            >
              Kino-Wertung da
            </Chip>
            <Chip
              href={filterHref(filters, { status: "pending" })}
              active={filters.status === "pending"}
            >
              Wertung ausstehend
            </Chip>
            {anyRatingOpen && (
              <Chip
                href={filterHref(filters, { status: "unrated-by-me" })}
                active={filters.status === "unrated-by-me"}
              >
                Von mir noch nicht bewertet
              </Chip>
            )}
          </div>
        </div>

        {anyFilterActive && (
          <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
            {filtered.length} von {rows.length} Vorstellungen ·{" "}
            <Link
              href="/"
              className="underline hover:text-zinc-950 dark:hover:text-zinc-50"
            >
              Filter zurücksetzen
            </Link>
          </p>
        )}

        {filtered.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
            {rows.length === 0
              ? "Noch keine vergangenen Vorstellungen."
              : "Nichts gefunden."}
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {filtered.map(
              ({
                screening,
                score,
                noCinemaRating,
                ratingOpen,
                myRating,
                predictionOpen,
                myPrediction,
              }) => (
                <li key={screening.id}>
                  <Link
                    href={`/screenings/${screening.id}`}
                    className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-white px-4 py-3 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
                  >
                    {screening.movie?.posterPath && (
                      <Image
                        src={`https://image.tmdb.org/t/p/w92${screening.movie.posterPath}`}
                        alt={screening.movie.title}
                        width={40}
                        height={60}
                        className="shrink-0 rounded"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-zinc-950 dark:text-zinc-50">
                        {screening.movie?.title ?? "Unbekannter Film"}
                      </p>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        {formatDateTime(screening.date)} ·{" "}
                        {screeningTypeLabels[screening.type]}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={
                          score !== null
                            ? score >= 0
                              ? "text-sm font-medium text-emerald-600 dark:text-emerald-400"
                              : "text-sm font-medium text-red-600 dark:text-red-400"
                            : noCinemaRating
                              ? "text-sm text-zinc-400 dark:text-zinc-500"
                              : "text-sm font-medium text-amber-600 dark:text-amber-400"
                        }
                      >
                        {score !== null
                          ? formatScore(score)
                          : noCinemaRating
                            ? "Keine Kino-Wertung"
                            : "Wertung ausstehend"}
                      </span>
                      {ratingOpen &&
                        (myRating !== null ? (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            Du: {formatRating(myRating)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Bewerten
                          </span>
                        ))}
                      {predictionOpen &&
                        (myPrediction !== null ? (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            Tipp: {formatTip(myPrediction)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Tippen
                          </span>
                        ))}
                    </div>
                  </Link>
                </li>
              ),
            )}
          </ul>
        )}
      </section>
    </main>
  );
}
