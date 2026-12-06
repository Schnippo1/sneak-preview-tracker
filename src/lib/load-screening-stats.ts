import { prisma } from "@/lib/prisma";
import type { ScreeningStats } from "@/lib/stats";

/** Alle vergangenen Vorstellungen mit allem, was Dashboard und Rückblick brauchen. */
export async function loadScreeningStats(now: Date): Promise<ScreeningStats[]> {
  const raw = await prisma.screening.findMany({
    where: { date: { lt: now } },
    orderBy: { date: "asc" },
    select: {
      id: true,
      date: true,
      type: true,
      officialGutPercent: true,
      officialSoLalaPercent: true,
      officialHundsmiserabelPercent: true,
      officialGutCount: true,
      officialSoLalaCount: true,
      officialHundsmiserabelCount: true,
      ratings: {
        select: {
          userId: true,
          points: true,
          user: { select: { name: true } },
        },
      },
      predictions: {
        select: {
          userId: true,
          score: true,
          user: { select: { name: true } },
        },
      },
      movie: {
        select: {
          id: true,
          title: true,
          posterPath: true,
          genres: true,
          directors: true,
          voteAverage: true,
          runtimeMin: true,
        },
      },
    },
  });
  return raw.map((s) => ({
    ...s,
    ratings: s.ratings.map((r) => ({
      userId: r.userId,
      userName: r.user.name,
      points: r.points,
    })),
    predictions: s.predictions.map((p) => ({
      userId: p.userId,
      userName: p.user.name,
      score: p.score,
    })),
  }));
}
