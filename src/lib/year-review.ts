import type { ScreeningType } from "@/generated/prisma/client";
import { toDateInputValue } from "@/lib/labels";
import {
  computeCinemaVsGroup,
  computeGroupScore,
  computeOfficialScore,
  computePersonalStats,
  computePolarization,
  computePredictionLeaderboard,
  computeStreaks,
  getOfficialBreakdown,
  type CinemaGroupEntry,
  type PersonalStats,
  type PolarizationEntry,
  type PredictionLeaderboardEntry,
  type BestPrediction,
  type ScreeningStats,
  type Streak,
} from "@/lib/stats";

export type ReviewMovie = {
  screeningId: string;
  title: string;
  posterPath: string | null;
  date: Date;
  value: number; // Kino-Score oder Gruppennote, je nach Kontext
};

export type ReviewRanking = { label: string; value: number; count: number };

export type DirectorCount = {
  label: string;
  count: number;
  averageScore: number | null;
};

export type Deviator = {
  userId: string;
  userName: string;
  /** Eigene Note minus Schnitt der anderen, betragsmäßig gemittelt (Notenpunkte 0-10). */
  meanAbsDiff: number;
  filmCount: number;
};

export type YearReview = {
  year: number;
  screeningCount: number;
  byType: Record<ScreeningType, number>;
  ratedCount: number;
  minutes: number; // Gesamtlaufzeit laut TMDB
  averageScore: number | null;
  previousAverageScore: number | null;
  best: ReviewMovie | null;
  worst: ReviewMovie | null;
  mostDivisive: PolarizationEntry | null;
  bestGenre: ReviewRanking | null;
  mostFrequentGenre: ReviewRanking | null;
  bestMonth: ReviewRanking | null;
  repeatDirectors: DirectorCount[];
  goodStreak: Streak | null;
  group: {
    ratingCount: number;
    /** Nur Filme, die der/die Betrachter:in selbst bewertet hat (blind). */
    favorite: ReviewMovie | null;
    flop: ReviewMovie | null;
    cinemaVsGroup: CinemaGroupEntry[];
    deviators: Deviator[];
    mostActive: { userName: string; count: number }[];
  } | null;
  personal: PersonalStats;
  predictions: {
    entries: PredictionLeaderboardEntry[];
    bestTip: BestPrediction | null;
  };
};

const MONTH_NAMES = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

function yearOf(date: Date): number {
  return Number(toDateInputValue(date).slice(0, 4));
}

function monthOf(date: Date): number {
  return Number(toDateInputValue(date).slice(5, 7));
}

function average(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function averageScore(screenings: ScreeningStats[]): number | null {
  const scores = screenings
    .map(computeOfficialScore)
    .filter((v): v is number => v !== null);
  return scores.length > 0 ? average(scores) : null;
}

/** Durchschnitt je Schlüssel, nur Gruppen mit mindestens minCount Werten. */
function rankBy(
  items: { key: string; value: number }[],
  minCount: number,
): ReviewRanking[] {
  const groups = new Map<string, number[]>();
  for (const { key, value } of items) {
    const list = groups.get(key) ?? [];
    list.push(value);
    groups.set(key, list);
  }
  return Array.from(groups.entries())
    .filter(([, values]) => values.length >= minCount)
    .map(([label, values]) => ({
      label,
      value: average(values),
      count: values.length,
    }))
    .sort((a, b) => b.value - a.value);
}

export function availableReviewYears(screenings: ScreeningStats[]): number[] {
  return Array.from(new Set(screenings.map((s) => yearOf(s.date)))).sort(
    (a, b) => b - a,
  );
}

export function computeYearReview(
  allScreenings: ScreeningStats[],
  year: number,
  viewerId: string,
): YearReview {
  const screenings = allScreenings.filter((s) => yearOf(s.date) === year);
  const previous = allScreenings.filter((s) => yearOf(s.date) === year - 1);

  const scored: ReviewMovie[] = [];
  const genreScores: { key: string; value: number }[] = [];
  const genreCounts = new Map<string, number>();
  const monthScores: { key: string; value: number }[] = [];
  // Pro Regie: alle Vorstellungen (null = noch keine Kino-Wertung).
  const directorCounts = new Map<string, (number | null)[]>();
  let minutes = 0;

  for (const s of screenings) {
    if (!s.movie) continue;
    minutes += s.movie.runtimeMin ?? 0;
    for (const genre of s.movie.genres) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }
    const score = computeOfficialScore(s);
    for (const director of s.movie.directors) {
      const list = directorCounts.get(director) ?? [];
      list.push(score);
      directorCounts.set(director, list);
    }
    if (score === null) continue;
    scored.push({
      screeningId: s.id,
      title: s.movie.title,
      posterPath: s.movie.posterPath,
      date: s.date,
      value: score,
    });
    for (const genre of s.movie.genres) {
      genreScores.push({ key: genre, value: score });
    }
    monthScores.push({ key: MONTH_NAMES[monthOf(s.date) - 1], value: score });
  }

  scored.sort((a, b) => b.value - a.value);

  const mostFrequentGenre = Array.from(genreCounts.entries()).sort(
    (a, b) => b[1] - a[1],
  )[0];

  // Gruppe -------------------------------------------------------------
  const withRatings = screenings.filter((s) => s.ratings.length > 0);
  let group: YearReview["group"] = null;
  if (withRatings.length > 0) {
    const viewerRated: ReviewMovie[] = withRatings
      .filter((s) => s.movie && s.ratings.some((r) => r.userId === viewerId))
      .map((s) => ({
        screeningId: s.id,
        title: s.movie!.title,
        posterPath: s.movie!.posterPath,
        date: s.date,
        value: computeGroupScore(s.ratings)!,
      }))
      .sort((a, b) => b.value - a.value);

    // Wer weicht am stärksten vom Rest ab? Nur Filme mit mind. 2 Noten.
    const diffs = new Map<string, { userName: string; diffs: number[] }>();
    const counts = new Map<string, { userName: string; count: number }>();
    for (const s of withRatings) {
      for (const r of s.ratings) {
        const c = counts.get(r.userId) ?? { userName: r.userName, count: 0 };
        c.count += 1;
        counts.set(r.userId, c);
        const others = s.ratings.filter((o) => o.userId !== r.userId);
        if (others.length === 0) continue;
        const othersAvg =
          others.reduce((sum, o) => sum + o.points, 0) / others.length;
        const entry = diffs.get(r.userId) ?? {
          userName: r.userName,
          diffs: [],
        };
        entry.diffs.push(Math.abs(r.points - othersAvg));
        diffs.set(r.userId, entry);
      }
    }

    group = {
      ratingCount: withRatings.reduce((n, s) => n + s.ratings.length, 0),
      favorite: viewerRated[0] ?? null,
      flop: viewerRated.length > 1 ? viewerRated[viewerRated.length - 1] : null,
      cinemaVsGroup: computeCinemaVsGroup(screenings, viewerId),
      deviators: Array.from(diffs.entries())
        .map(([userId, { userName, diffs: d }]) => ({
          userId,
          userName,
          meanAbsDiff: average(d) / 10,
          filmCount: d.length,
        }))
        .sort((a, b) => b.meanAbsDiff - a.meanAbsDiff),
      mostActive: Array.from(counts.values()).sort((a, b) => b.count - a.count),
    };
  }

  const byType: Record<ScreeningType, number> = {
    SNEAK_PREVIEW: 0,
    BLOODY_FRIDAY: 0,
  };
  for (const s of screenings) byType[s.type] += 1;

  return {
    year,
    screeningCount: screenings.length,
    byType,
    ratedCount: screenings.filter((s) => getOfficialBreakdown(s) !== null)
      .length,
    minutes,
    averageScore: averageScore(screenings),
    previousAverageScore: averageScore(previous),
    best: scored[0] ?? null,
    worst: scored.length > 1 ? scored[scored.length - 1] : null,
    // Streitfilm = beide Lager groß. Maß ist das kleinere der beiden Lager:
    // 45 % gut / 40 % mies schlägt 94 % gut / 0 % mies (das ist Konsens).
    mostDivisive:
      computePolarization(screenings)
        .filter((p) => Math.min(p.gutPercent, p.hundsmiserabelPercent) > 0)
        .sort(
          (a, b) =>
            Math.min(b.gutPercent, b.hundsmiserabelPercent) -
            Math.min(a.gutPercent, a.hundsmiserabelPercent),
        )[0] ?? null,
    // Mindestens zwei Filme, sonst gewinnt ein einzelner Glückstreffer.
    bestGenre: rankBy(genreScores, 2)[0] ?? null,
    mostFrequentGenre: mostFrequentGenre
      ? {
          label: mostFrequentGenre[0],
          value: mostFrequentGenre[1],
          count: mostFrequentGenre[1],
        }
      : null,
    bestMonth: rankBy(monthScores, 2)[0] ?? null,
    repeatDirectors: Array.from(directorCounts.entries())
      .filter(([, values]) => values.length >= 2)
      .map(([label, values]) => {
        const known = values.filter((v): v is number => v !== null);
        return {
          label,
          count: values.length,
          averageScore: known.length > 0 ? average(known) : null,
        };
      })
      .sort((a, b) => b.count - a.count),
    goodStreak: computeStreaks(screenings).bestGoodStreak,
    group,
    personal: computePersonalStats(screenings, viewerId),
    predictions: computePredictionLeaderboard(screenings),
  };
}
