import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import {
  formatDateTime,
  formatRating,
  formatScore,
  formatTip,
  isGroupRatingOpen,
  screeningTypeLabels,
} from "@/lib/labels";
import {
  computeGroupScore,
  computeOfficialScore,
  getOfficialBreakdown,
  isPredictionOpen,
  percentileOf,
  rankPredictions,
} from "@/lib/stats";
import { OfficialRatingChart } from "./official-rating-chart";
import { PredictionForm } from "./prediction-form";
import { RatingForm } from "./rating-form";

function comparisonText(cinema: number, group: number): string {
  const diff = group - cinema;
  if (Math.abs(diff) < 10) return "Kino und Gruppe sind sich ziemlich einig.";
  return diff > 0
    ? "Wir mochten den Film deutlich mehr als das Kino."
    : "Das Kino mochte den Film deutlich mehr als wir.";
}

export default async function ScreeningDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const viewerId = session?.user.id ?? null;

  const screening = await prisma.screening.findUnique({
    where: { id },
    include: {
      movie: true,
      ratings: {
        select: {
          userId: true,
          points: true,
          user: { select: { name: true } },
        },
        orderBy: { points: "desc" },
      },
      predictions: {
        select: {
          userId: true,
          score: true,
          user: { select: { name: true } },
        },
      },
    },
  });
  if (!screening) notFound();

  const now = new Date();
  const past = screening.date <= now;
  const breakdown = getOfficialBreakdown(screening);
  const ratingOpen = isGroupRatingOpen(screening.date, now);
  const myRating = screening.ratings.find((r) => r.userId === viewerId) ?? null;
  const groupScore = computeGroupScore(screening.ratings);
  const predictionOpen = isPredictionOpen(screening, now);
  const myPrediction =
    screening.predictions.find((p) => p.userId === viewerId) ?? null;
  const actualScore = computeOfficialScore(screening);
  // Blind: Die Tipps der anderen gibt es erst zu sehen, wenn abgerechnet ist.
  const rankedPredictions =
    actualScore !== null
      ? rankPredictions(
          actualScore,
          screening.predictions.map((p) => ({
            userId: p.userId,
            userName: p.user.name,
            score: p.score,
          })),
        )
      : [];

  // Für "besser als X % aller Filme" braucht es die Werte aller Vorstellungen.
  let cinemaPercentile: number | null = null;
  let groupPercentile: number | null = null;
  if (past && (breakdown || groupScore !== null)) {
    const all = await prisma.screening.findMany({
      where: { date: { lt: now } },
      select: {
        officialGutPercent: true,
        officialSoLalaPercent: true,
        officialHundsmiserabelPercent: true,
        officialGutCount: true,
        officialSoLalaCount: true,
        officialHundsmiserabelCount: true,
        ratings: { select: { points: true } },
      },
    });
    const cinemaScore = computeOfficialScore(screening);
    if (cinemaScore !== null) {
      const values = all
        .map(computeOfficialScore)
        .filter((v): v is number => v !== null);
      cinemaPercentile = percentileOf(cinemaScore, values);
    }
    if (groupScore !== null) {
      const values = all
        .map((s) => computeGroupScore(s.ratings))
        .filter((v): v is number => v !== null);
      groupPercentile = percentileOf(groupScore, values);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {screeningTypeLabels[screening.type]}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
          {formatDateTime(screening.date)}
        </h1>
        {screening.notes && (
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            {screening.notes}
          </p>
        )}
      </div>

      {!past && (
        <div className="rounded-lg border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-950">
          <p className="text-zinc-600 dark:text-zinc-400">
            Der Film wird erst nach der Vorstellung enthüllt. Bis dahin: genieß
            die Überraschung 🤫
          </p>
        </div>
      )}

      {past && (
        <>
          <div className="flex items-start gap-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            {screening.movie?.posterPath && (
              <Image
                src={`https://image.tmdb.org/t/p/w154${screening.movie.posterPath}`}
                alt={screening.movie.title}
                width={77}
                height={116}
                className="h-auto w-[77px] shrink-0 rounded"
              />
            )}
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                {screening.movie?.title ?? "Unbekannter Film"}
              </h2>
              {screening.movie?.genres && screening.movie.genres.length > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {screening.movie.genres.join(", ")}
                </p>
              )}
              {screening.movie?.directors &&
                screening.movie.directors.length > 0 && (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    Regie: {screening.movie.directors.join(", ")}
                  </p>
                )}
              {screening.movie?.overview && (
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {screening.movie.overview}
                </p>
              )}
            </div>
          </div>

          {breakdown ? (
            <OfficialRatingChart
              breakdown={breakdown}
              counts={
                screening.officialGutCount !== null &&
                screening.officialSoLalaCount !== null &&
                screening.officialHundsmiserabelCount !== null
                  ? {
                      GUT: screening.officialGutCount,
                      SO_LALA: screening.officialSoLalaCount,
                      HUNDSMISERABEL: screening.officialHundsmiserabelCount,
                    }
                  : null
              }
              percentile={cinemaPercentile}
            />
          ) : (
            <div className="rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              {screening.officialRatingUnavailable
                ? "Für diese Vorstellung gibt es keine Kino-Wertung."
                : "Kino-Wertung liegt noch nicht vor."}
            </div>
          )}

          {predictionOpen && (
            <div
              id="tippspiel"
              className="flex scroll-mt-6 flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Tippspiel
                </p>
                <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
                  Welchen Kino-Score bekommt der Film? Von −100 (alle fanden ihn
                  hundsmiserabel) bis +100 (alle fanden ihn gut).
                </p>
              </div>
              {myPrediction && (
                <p className="text-sm text-zinc-700 dark:text-zinc-300">
                  Dein Tipp:{" "}
                  <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                    {formatTip(myPrediction.score)}
                  </span>
                </p>
              )}
              <PredictionForm
                key={myPrediction?.score ?? "none"}
                screeningId={screening.id}
                initialPrediction={myPrediction?.score ?? null}
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {screening.predictions.length === 0
                  ? "Noch hat niemand getippt."
                  : `${screening.predictions.length} ${screening.predictions.length === 1 ? "Tipp" : "Tipps"} abgegeben.`}{" "}
                Die Tipps der anderen siehst du, sobald die Kino-Wertung
                eingetragen ist. Bis dahin kannst du deinen Tipp noch ändern.
              </p>
            </div>
          )}

          {rankedPredictions.length > 0 && (
            <div
              id="tippspiel"
              className="flex scroll-mt-6 flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Tippspiel · Kino: {formatScore(actualScore)}
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {rankedPredictions.map((p) => (
                  <li key={p.userId} className="flex justify-between gap-3">
                    <span
                      className={
                        p.userId === viewerId
                          ? "font-medium text-zinc-950 dark:text-zinc-50"
                          : "text-zinc-600 dark:text-zinc-400"
                      }
                    >
                      {p.winner && "🏆 "}
                      {p.userId === viewerId ? "Du" : p.userName}
                    </span>
                    <span className="shrink-0">
                      <span className="font-medium text-zinc-950 dark:text-zinc-50">
                        {formatTip(p.score)}
                      </span>{" "}
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        ({formatRating(p.deviation)} daneben)
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ratingOpen && (
            <div
              id="gruppenwertung"
              className="flex scroll-mt-6 flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Gruppenwertung
              </p>

              {myRating && groupScore !== null ? (
                <>
                  <div>
                    <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                      {formatRating(groupScore)}{" "}
                      <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
                        von 10
                      </span>
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {screening.ratings.length}{" "}
                      {screening.ratings.length === 1 ? "Note" : "Noten"}
                      {groupPercentile !== null && (
                        <>
                          {" "}
                          · besser als {Math.round(groupPercentile)} % aller
                          Filme
                        </>
                      )}
                    </p>
                  </div>

                  <ul className="flex flex-col gap-1 text-sm">
                    {screening.ratings.map((r) => (
                      <li key={r.userId} className="flex justify-between">
                        <span
                          className={
                            r.userId === viewerId
                              ? "font-medium text-zinc-950 dark:text-zinc-50"
                              : "text-zinc-600 dark:text-zinc-400"
                          }
                        >
                          {r.userId === viewerId ? "Du" : r.user.name}
                        </span>
                        <span className="font-medium text-zinc-950 dark:text-zinc-50">
                          {formatRating(r.points / 10)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {cinemaPercentile !== null && groupPercentile !== null && (
                    <p className="rounded-md bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      Kino: besser als {Math.round(cinemaPercentile)} % ·
                      Gruppe: besser als {Math.round(groupPercentile)} %
                      <br />
                      {comparisonText(cinemaPercentile, groupPercentile)}
                    </p>
                  )}

                  <details>
                    <summary className="cursor-pointer text-sm text-zinc-600 underline dark:text-zinc-400">
                      Deine Note ändern
                    </summary>
                    <div className="mt-3">
                      <RatingForm
                        screeningId={screening.id}
                        initialRating={myRating.points / 10}
                      />
                    </div>
                  </details>
                </>
              ) : (
                <>
                  <RatingForm screeningId={screening.id} initialRating={null} />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {screening.ratings.length === 0
                      ? "Noch hat niemand abgestimmt."
                      : `${screening.ratings.length} ${screening.ratings.length === 1 ? "Note" : "Noten"} abgegeben.`}{" "}
                    Das Gruppenergebnis siehst du nach deiner eigenen Abgabe.
                  </p>
                </>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
