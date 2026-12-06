import type { ScreeningType } from "@/generated/prisma/client";
import {
  GROUP_RATING_START,
  ratingValueOrder,
  type RatingValue,
} from "@/lib/labels";

export type OfficialFields = {
  officialGutPercent: number | null;
  officialSoLalaPercent: number | null;
  officialHundsmiserabelPercent: number | null;
  officialGutCount: number | null;
  officialSoLalaCount: number | null;
  officialHundsmiserabelCount: number | null;
};

export type ScreeningRatingInfo = {
  userId: string;
  userName: string;
  points: number; // 0-100 = Note 0,0-10,0
};

export type PredictionInfo = {
  userId: string;
  userName: string;
  score: number; // getippter Kino-Score -100..+100
};

export type ScreeningStats = OfficialFields & {
  id: string;
  date: Date;
  type: ScreeningType;
  ratings: ScreeningRatingInfo[];
  predictions: PredictionInfo[];
  movie: {
    id: string;
    title: string;
    posterPath: string | null;
    genres: string[];
    directors: string[];
    voteAverage: number | null;
    runtimeMin: number | null;
  } | null;
};

const RATING_POINTS: Record<RatingValue, number> = {
  GUT: 1,
  SO_LALA: 0.5,
  HUNDSMISERABEL: -1,
};

/** Prozentverteilung der Kino-Wertung (Kommazahlen, Summe ≈ 100). */
export type OfficialBreakdown = {
  gut: number;
  soLala: number;
  hundsmiserabel: number;
  /** Anzahl abstimmender Leute - nur bekannt, wenn absolut eingetragen. */
  voters: number | null;
};

/**
 * Kino-Wertung als Prozentverteilung. Absolute Stimmenanzahlen werden in
 * Prozent umgerechnet, damit unterschiedlich volle Sneaks vergleichbar sind.
 * Alte Vorstellungen haben nur Prozentwerte.
 */
export function getOfficialBreakdown(
  s: OfficialFields,
): OfficialBreakdown | null {
  const {
    officialGutCount: gc,
    officialSoLalaCount: sc,
    officialHundsmiserabelCount: hc,
  } = s;
  if (gc != null && sc != null && hc != null) {
    const total = gc + sc + hc;
    if (total === 0) return null;
    return {
      gut: (gc / total) * 100,
      soLala: (sc / total) * 100,
      hundsmiserabel: (hc / total) * 100,
      voters: total,
    };
  }
  const {
    officialGutPercent: g,
    officialSoLalaPercent: p,
    officialHundsmiserabelPercent: h,
  } = s;
  if (g == null || p == null || h == null) return null;
  return { gut: g, soLala: p, hundsmiserabel: h, voters: null };
}

/** Score aus der Prozentverteilung -> Range -100..+100. */
export function scoreFromBreakdown(
  b: Pick<OfficialBreakdown, "gut" | "soLala" | "hundsmiserabel">,
) {
  return (
    b.gut * RATING_POINTS.GUT +
    b.soLala * RATING_POINTS.SO_LALA +
    b.hundsmiserabel * RATING_POINTS.HUNDSMISERABEL
  );
}

export function computeOfficialScore(screening: OfficialFields): number | null {
  const breakdown = getOfficialBreakdown(screening);
  return breakdown ? scoreFromBreakdown(breakdown) : null;
}

/**
 * Tippspiel: wie die Gruppenwertung erst für Vorstellungen ab 01.01.2027.
 * Tippen geht ab Vorstellungsbeginn, solange die Kino-Wertung noch nicht
 * eingetragen ist - und nur, wenn das Kino überhaupt eine veröffentlicht.
 */
export function isPredictionOpen(
  screening: OfficialFields & {
    date: Date;
    officialRatingUnavailable: boolean;
  },
  now: Date,
): boolean {
  return (
    screening.date >= GROUP_RATING_START &&
    screening.date <= now &&
    !screening.officialRatingUnavailable &&
    getOfficialBreakdown(screening) === null
  );
}

export type RankedPrediction = PredictionInfo & {
  deviation: number; // Abstand zum echten Kino-Score
  winner: boolean; // am nächsten dran (bei Gleichstand mehrere)
};

/** Tipps einer Vorstellung nach Abstand zum echten Kino-Score sortiert. */
export function rankPredictions(
  actual: number,
  predictions: PredictionInfo[],
): RankedPrediction[] {
  if (predictions.length === 0) return [];
  const withDeviation = predictions.map((p) => ({
    ...p,
    deviation: Math.abs(p.score - actual),
  }));
  const best = Math.min(...withDeviation.map((p) => p.deviation));
  return withDeviation
    .map((p) => ({ ...p, winner: p.deviation === best }))
    .sort((a, b) => a.deviation - b.deviation);
}

export type PredictionLeaderboardEntry = {
  rank: number; // gleiche Siege und gleicher Schnitt = gleicher Platz
  userId: string;
  userName: string;
  tips: number; // ausgewertete Tipps
  wins: number; // Vorstellungen, bei denen er/sie am nächsten dran war
  averageDeviation: number;
};

export type BestPrediction = {
  screeningId: string;
  title: string;
  userName: string;
  tip: number;
  actual: number;
  deviation: number;
};

/**
 * Tipp-Rangliste: zuerst nach Siegen (am nächsten dran), bei Gleichstand nach
 * durchschnittlicher Abweichung. Ausgewertet werden nur Vorstellungen, für
 * die die Kino-Wertung schon eingetragen ist.
 */
export function computePredictionLeaderboard(screenings: ScreeningStats[]): {
  entries: PredictionLeaderboardEntry[];
  bestTip: BestPrediction | null;
} {
  const byUser = new Map<
    string,
    { userName: string; deviations: number[]; wins: number }
  >();
  let bestTip: BestPrediction | null = null;
  for (const screening of screenings) {
    const actual = computeOfficialScore(screening);
    if (actual === null) continue;
    for (const p of rankPredictions(actual, screening.predictions)) {
      const entry = byUser.get(p.userId) ?? {
        userName: p.userName,
        deviations: [],
        wins: 0,
      };
      entry.deviations.push(p.deviation);
      if (p.winner) entry.wins += 1;
      byUser.set(p.userId, entry);
      if (screening.movie && (!bestTip || p.deviation < bestTip.deviation)) {
        bestTip = {
          screeningId: screening.id,
          title: screening.movie.title,
          userName: p.userName,
          tip: p.score,
          actual,
          deviation: p.deviation,
        };
      }
    }
  }
  const sorted = Array.from(byUser.entries())
    .map(([userId, { userName, deviations, wins }]) => ({
      userId,
      userName,
      tips: deviations.length,
      wins,
      averageDeviation: average(deviations),
    }))
    .sort((a, b) => b.wins - a.wins || a.averageDeviation - b.averageDeviation);
  const entries: PredictionLeaderboardEntry[] = [];
  sorted.forEach((e, index) => {
    const prev = entries[index - 1];
    const tied =
      prev &&
      prev.wins === e.wins &&
      Math.abs(prev.averageDeviation - e.averageDeviation) < 1e-9;
    entries.push({ ...e, rank: tied ? prev.rank : index + 1 });
  });
  return { entries, bestTip };
}

/** Gruppenschnitt als Note 0-10, null wenn noch niemand abgestimmt hat. */
export function computeGroupScore(
  ratings: { points: number }[],
): number | null {
  if (ratings.length === 0) return null;
  return ratings.reduce((sum, r) => sum + r.points, 0) / ratings.length / 10;
}

/**
 * "Besser als X % aller Filme": Anteil der ANDEREN Werte, die niedriger
 * liegen (Gleichstände zählen halb). Macht Kino-Score (-100..+100) und
 * Gruppennote (0-10) vergleichbar, ohne eine Skala in die andere umzurechnen.
 * values muss value selbst enthalten.
 */
export function percentileOf(value: number, values: number[]): number | null {
  if (values.length < 2) return null;
  let below = 0;
  let equal = -1; // value selbst nicht mitzählen
  for (const v of values) {
    if (v < value) below += 1;
    else if (v === value) equal += 1;
  }
  return ((below + equal / 2) / (values.length - 1)) * 100;
}

function average(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Ein Film innerhalb einer Gruppierung (Genre, Regisseur:in, Typ, Monat,
 * ...). score ist null, wenn für diese Vorstellung noch keine Kino-Wertung
 * eingetragen wurde - die Vorstellung wird trotzdem aufgelistet.
 */
export type RankedMovie = {
  screeningId: string;
  title: string;
  posterPath: string | null;
  score: number | null;
};

export type MovieRanking = {
  screeningId: string;
  movieId: string;
  title: string;
  posterPath: string | null;
  date: Date;
  score: number;
};

export function computeMovieRankings(
  screenings: ScreeningStats[],
): MovieRanking[] {
  const rankings: MovieRanking[] = [];
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    if (score === null) continue;
    rankings.push({
      screeningId: screening.id,
      movieId: screening.movie.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      date: screening.date,
      score,
    });
  }
  return rankings.sort((a, b) => b.score - a.score);
}

export type TypeComparison = {
  type: ScreeningType;
  score: number | null;
  screeningCount: number;
  movies: RankedMovie[];
};

export function computeTypeComparison(
  screenings: ScreeningStats[],
): TypeComparison[] {
  const byType = new Map<
    ScreeningType,
    { scores: number[]; movies: RankedMovie[] }
  >();
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const entry = byType.get(screening.type) ?? { scores: [], movies: [] };
    const score = computeOfficialScore(screening);
    if (score !== null) entry.scores.push(score);
    entry.movies.push({
      screeningId: screening.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      score,
    });
    byType.set(screening.type, entry);
  }
  return Array.from(byType.entries()).map(([type, { scores, movies }]) => ({
    type,
    score: scores.length > 0 ? average(scores) : null,
    screeningCount: movies.length,
    movies: [...movies].sort(
      (a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity),
    ),
  }));
}

export type RatingDistribution = {
  value: RatingValue;
  averagePercent: number;
};

/**
 * Durchschnitt der drei Kino-Prozentwerte über alle Screenings mit
 * vollständiger Kino-Wertung (Summe der drei averagePercent ≈ 100).
 */
export function computeRatingDistribution(
  screenings: ScreeningStats[],
): RatingDistribution[] {
  const sums: Record<RatingValue, number> = {
    GUT: 0,
    SO_LALA: 0,
    HUNDSMISERABEL: 0,
  };
  let n = 0;
  for (const screening of screenings) {
    const breakdown = getOfficialBreakdown(screening);
    if (!breakdown) continue;
    sums.GUT += breakdown.gut;
    sums.SO_LALA += breakdown.soLala;
    sums.HUNDSMISERABEL += breakdown.hundsmiserabel;
    n += 1;
  }
  if (n === 0) return [];
  return ratingValueOrder.map((value) => ({
    value,
    averagePercent: sums[value] / n,
  }));
}

/**
 * Ein Screening mit mehreren Genres zählt in JEDEN zugehörigen Genre-Bucket
 * (kein Splitten/Gewichten). Der Score eines Genres wird nur aus den
 * ausgewerteten Vorstellungen gemittelt, die Filmliste enthält aber ALLE
 * Vorstellungen dieses Genres - auch noch nicht bewertete (score: null).
 */
export type GenreRanking = {
  genre: string;
  score: number;
  screeningCount: number;
  movies: RankedMovie[];
};

export function computeGenreRankings(
  screenings: ScreeningStats[],
): GenreRanking[] {
  const byGenre = new Map<
    string,
    { scores: number[]; movies: RankedMovie[] }
  >();
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    for (const genre of screening.movie.genres) {
      const entry = byGenre.get(genre) ?? { scores: [], movies: [] };
      if (score !== null) entry.scores.push(score);
      entry.movies.push({
        screeningId: screening.id,
        title: screening.movie.title,
        posterPath: screening.movie.posterPath,
        score,
      });
      byGenre.set(genre, entry);
    }
  }
  return Array.from(byGenre.entries())
    .filter(([, { scores }]) => scores.length > 0)
    .map(([genre, { scores, movies }]) => ({
      genre,
      score: average(scores),
      screeningCount: movies.length,
      movies: [...movies].sort(
        (a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity),
      ),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Score pro ungeordnetem Genre-Paar (z. B. "Horror + Komödie"), damit
 * Genre-Kombinationen sichtbar werden statt nur Einzelgenres. Nur Paare mit
 * mindestens 2 Vorstellungen (bewertet oder nicht) werden gezeigt, um
 * Ein-Film-Zufallstreffer herauszufiltern; der Score wird nur aus den
 * bewerteten Vorstellungen gemittelt.
 */
export type GenreComboRanking = {
  label: string;
  genres: [string, string];
  score: number;
  screeningCount: number;
  movies: RankedMovie[];
};

function genrePairs(genres: string[]): [string, string][] {
  const unique = Array.from(new Set(genres)).sort((a, b) =>
    a.localeCompare(b, "de"),
  );
  const pairs: [string, string][] = [];
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      pairs.push([unique[i], unique[j]]);
    }
  }
  return pairs;
}

export function computeGenreComboRankings(
  screenings: ScreeningStats[],
): GenreComboRanking[] {
  const byCombo = new Map<
    string,
    { genres: [string, string]; scores: number[]; movies: RankedMovie[] }
  >();
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    for (const pair of genrePairs(screening.movie.genres)) {
      const key = pair.join("__");
      const entry = byCombo.get(key) ?? {
        genres: pair,
        scores: [],
        movies: [],
      };
      if (score !== null) entry.scores.push(score);
      entry.movies.push({
        screeningId: screening.id,
        title: screening.movie.title,
        posterPath: screening.movie.posterPath,
        score,
      });
      byCombo.set(key, entry);
    }
  }
  return Array.from(byCombo.values())
    .filter((entry) => entry.movies.length >= 2 && entry.scores.length > 0)
    .map((entry) => ({
      label: entry.genres.join(" + "),
      genres: entry.genres,
      score: average(entry.scores),
      screeningCount: entry.movies.length,
      movies: [...entry.movies].sort(
        (a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity),
      ),
    }))
    .sort((a, b) => b.score - a.score);
}

/** Primärer Sortierschlüssel ist die Häufigkeit (Anzahl Screenings), Score als Zusatzinfo. */
export type DirectorRanking = {
  director: string;
  frequency: number;
  score: number | null;
  movies: RankedMovie[];
};

export function computeDirectorRankings(
  screenings: ScreeningStats[],
): DirectorRanking[] {
  const byDirector = new Map<
    string,
    { scores: number[]; movies: RankedMovie[] }
  >();
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    for (const director of screening.movie.directors) {
      const entry = byDirector.get(director) ?? { scores: [], movies: [] };
      if (score !== null) entry.scores.push(score);
      entry.movies.push({
        screeningId: screening.id,
        title: screening.movie.title,
        posterPath: screening.movie.posterPath,
        score,
      });
      byDirector.set(director, entry);
    }
  }
  return Array.from(byDirector.entries())
    .map(([director, { scores, movies }]) => ({
      director,
      frequency: movies.length,
      score: scores.length > 0 ? average(scores) : null,
      movies: [...movies].sort(
        (a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity),
      ),
    }))
    .sort((a, b) => b.frequency - a.frequency);
}

export type ScoreTrendPoint = {
  screeningId: string;
  date: Date;
  title: string;
  score: number;
};

export function computeScoreTrend(
  screenings: ScreeningStats[],
): ScoreTrendPoint[] {
  const points: ScoreTrendPoint[] = [];
  for (const screening of [...screenings].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  )) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    if (score === null) continue;
    points.push({
      screeningId: screening.id,
      date: screening.date,
      title: screening.movie.title,
      score,
    });
  }
  return points;
}

export const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mär",
  "Apr",
  "Mai",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Dez",
];

export type MonthlyPerformance = {
  month: number; // 1-12
  label: string;
  score: number | null;
  screeningCount: number;
  movies: RankedMovie[];
};

/** Durchschnittsscore je Kalendermonat, über alle Jahre hinweg aggregiert. */
export function computeMonthlyPerformance(
  screenings: ScreeningStats[],
): MonthlyPerformance[] {
  const byMonth = new Map<
    number,
    { scores: number[]; movies: RankedMovie[] }
  >();
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const month = screening.date.getMonth() + 1;
    const entry = byMonth.get(month) ?? { scores: [], movies: [] };
    const score = computeOfficialScore(screening);
    if (score !== null) entry.scores.push(score);
    entry.movies.push({
      screeningId: screening.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      score,
    });
    byMonth.set(month, entry);
  }
  return Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
    const entry = byMonth.get(month) ?? { scores: [], movies: [] };
    return {
      month,
      label: MONTH_LABELS[month - 1],
      score: entry.scores.length > 0 ? average(entry.scores) : null,
      screeningCount: entry.movies.length,
      movies: [...entry.movies].sort(
        (a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity),
      ),
    };
  });
}

export type QuarterlyPerformance = {
  quarter: 1 | 2 | 3 | 4;
  score: number | null;
  screeningCount: number;
  movies: RankedMovie[];
};

/** Durchschnittsscore je Quartal (Q1 = Jan-Mär, ...), über alle Jahre hinweg aggregiert. */
export function computeQuarterlyPerformance(
  screenings: ScreeningStats[],
): QuarterlyPerformance[] {
  const byQuarter = new Map<
    number,
    { scores: number[]; movies: RankedMovie[] }
  >();
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const quarter = Math.floor(screening.date.getMonth() / 3) + 1;
    const entry = byQuarter.get(quarter) ?? { scores: [], movies: [] };
    const score = computeOfficialScore(screening);
    if (score !== null) entry.scores.push(score);
    entry.movies.push({
      screeningId: screening.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      score,
    });
    byQuarter.set(quarter, entry);
  }
  return [1, 2, 3, 4].map((quarter) => {
    const entry = byQuarter.get(quarter) ?? { scores: [], movies: [] };
    return {
      quarter: quarter as 1 | 2 | 3 | 4,
      score: entry.scores.length > 0 ? average(entry.scores) : null,
      screeningCount: entry.movies.length,
      movies: [...entry.movies].sort(
        (a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity),
      ),
    };
  });
}

export const GOOD_STREAK_THRESHOLD = 50;
export const BAD_STREAK_THRESHOLD = 0;

export type StreakMovie = {
  screeningId: string;
  title: string;
  date: Date;
  score: number;
};

export type Streak = {
  length: number;
  startDate: Date;
  endDate: Date;
  movies: StreakMovie[];
};

export type StreakStats = {
  bestGoodStreak: Streak | null;
  bestBadStreak: Streak | null;
};

/**
 * Längste Serie aufeinanderfolgender (chronologisch, nur ausgewertete)
 * Vorstellungen über GOOD_STREAK_THRESHOLD bzw. unter BAD_STREAK_THRESHOLD.
 * Vorstellungen ohne Kino-Wertung werden übersprungen, statt die Serie zu
 * unterbrechen (unbekannt != schlecht).
 */
export function computeStreaks(screenings: ScreeningStats[]): StreakStats {
  const scored: StreakMovie[] = [];
  for (const screening of [...screenings].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  )) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    if (score === null) continue;
    scored.push({
      screeningId: screening.id,
      title: screening.movie.title,
      date: screening.date,
      score,
    });
  }

  function longestStreak(predicate: (score: number) => boolean): Streak | null {
    let best: StreakMovie[] = [];
    let current: StreakMovie[] = [];
    for (const item of scored) {
      if (predicate(item.score)) {
        current = [...current, item];
        if (current.length > best.length) best = current;
      } else {
        current = [];
      }
    }
    if (best.length === 0) return null;
    return {
      length: best.length,
      startDate: best[0].date,
      endDate: best[best.length - 1].date,
      movies: best,
    };
  }

  return {
    bestGoodStreak: longestStreak((score) => score >= GOOD_STREAK_THRESHOLD),
    bestBadStreak: longestStreak((score) => score < BAD_STREAK_THRESHOLD),
  };
}

export type PolarizationEntry = {
  screeningId: string;
  title: string;
  posterPath: string | null;
  date: Date;
  score: number;
  sharpness: number; // gut% + hundsmiserabel% -> je höher, desto gespaltener
  gutPercent: number;
  soLalaPercent: number;
  hundsmiserabelPercent: number;
};

/**
 * "Meinungsschärfe": Anteil der Stimmen an den beiden Extremen (Gut +
 * Hundsmiserabel). Hoher Wert = polarisierend (wenig "So lala"), niedriger
 * Wert = breiter Konsens in der Mitte.
 */
export function computePolarization(
  screenings: ScreeningStats[],
): PolarizationEntry[] {
  const entries: PolarizationEntry[] = [];
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const breakdown = getOfficialBreakdown(screening);
    if (!breakdown) continue;
    entries.push({
      screeningId: screening.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      date: screening.date,
      score: scoreFromBreakdown(breakdown),
      sharpness: breakdown.gut + breakdown.hundsmiserabel,
      gutPercent: breakdown.gut,
      soLalaPercent: breakdown.soLala,
      hundsmiserabelPercent: breakdown.hundsmiserabel,
    });
  }
  return entries.sort((a, b) => b.sharpness - a.sharpness);
}

export type TmdbComparisonEntry = {
  screeningId: string;
  title: string;
  posterPath: string | null;
  ourScore: number; // -100..+100
  ourScoreAsVote: number; // auf 0-10 umgerechnet, vergleichbar mit TMDB
  tmdbVoteAverage: number; // 0-10
  difference: number; // ourScoreAsVote - tmdbVoteAverage
};

/**
 * Vergleicht unsere Kino-Wertung mit dem TMDB-Publikumsschnitt. Unser Score
 * (-100..+100) wird linear auf die TMDB-Skala (0-10) abgebildet (0 -> 5.0,
 * +100 -> 10.0, -100 -> 0.0), damit beide Werte direkt vergleichbar sind.
 * Filme ohne TMDB-Stimmen (voteAverage 0 oder unbekannt) werden ausgelassen.
 */
export function computeTmdbComparison(
  screenings: ScreeningStats[],
): TmdbComparisonEntry[] {
  const entries: TmdbComparisonEntry[] = [];
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const score = computeOfficialScore(screening);
    if (score === null) continue;
    const voteAverage = screening.movie.voteAverage;
    if (!voteAverage) continue;
    const ourScoreAsVote = (score / 100) * 5 + 5;
    entries.push({
      screeningId: screening.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      ourScore: score,
      ourScoreAsVote,
      tmdbVoteAverage: voteAverage,
      difference: ourScoreAsVote - voteAverage,
    });
  }
  return entries.sort((a, b) => b.difference - a.difference);
}

export type CinemaGroupEntry = {
  screeningId: string;
  title: string;
  posterPath: string | null;
  cinemaScore: number; // -100..+100
  groupScore: number; // 0-10
  cinemaPercentile: number;
  groupPercentile: number;
  difference: number; // groupPercentile - cinemaPercentile, positiv = wir mochten ihn mehr
};

/**
 * Kino vs. Gruppe über die Position ("besser als X % der Filme") statt über
 * die Rohwerte, weil Kino-Score und Gruppennote unterschiedliche Skalen
 * haben. Blind-Prinzip: nur Filme, die der/die Betrachter:in selbst bewertet
 * hat, sonst würde der Vergleich die Gruppennote vorab verraten.
 */
export function computeCinemaVsGroup(
  screenings: ScreeningStats[],
  viewerId: string,
): CinemaGroupEntry[] {
  const cinemaScores: number[] = [];
  const groupScores: number[] = [];
  for (const screening of screenings) {
    const cinema = computeOfficialScore(screening);
    if (cinema !== null) cinemaScores.push(cinema);
    const group = computeGroupScore(screening.ratings);
    if (group !== null) groupScores.push(group);
  }

  const entries: CinemaGroupEntry[] = [];
  for (const screening of screenings) {
    if (!screening.movie) continue;
    if (!screening.ratings.some((r) => r.userId === viewerId)) continue;
    const cinemaScore = computeOfficialScore(screening);
    const groupScore = computeGroupScore(screening.ratings);
    if (cinemaScore === null || groupScore === null) continue;
    const cinemaPercentile = percentileOf(cinemaScore, cinemaScores);
    const groupPercentile = percentileOf(groupScore, groupScores);
    if (cinemaPercentile === null || groupPercentile === null) continue;
    entries.push({
      screeningId: screening.id,
      title: screening.movie.title,
      posterPath: screening.movie.posterPath,
      cinemaScore,
      groupScore,
      cinemaPercentile,
      groupPercentile,
      difference: groupPercentile - cinemaPercentile,
    });
  }
  return entries.sort((a, b) => b.difference - a.difference);
}

export type PersonalMovie = {
  screeningId: string;
  title: string;
  posterPath: string | null;
  rating: number; // 0-10
};

export type TasteTwin = {
  userId: string;
  userName: string;
  meanAbsDiff: number; // durchschnittlicher Notenabstand, 0 = identischer Geschmack
  commonCount: number;
};

export type PersonalStats = {
  ratedCount: number;
  average: number | null; // eigener Notenschnitt 0-10
  /** Eigene Note minus Schnitt der anderen, gemittelt über gemeinsame Filme. */
  othersDiff: { diff: number; filmCount: number } | null;
  top: PersonalMovie[];
  flop: PersonalMovie[];
  genres: { genre: string; average: number; count: number }[];
  twins: TasteTwin[];
};

export function computePersonalStats(
  screenings: ScreeningStats[],
  viewerId: string,
): PersonalStats {
  // Gerechnet wird in ganzen points (Note x 10) und erst am Ende durch 10
  // geteilt, sonst rundet z. B. 7,3 - 6,75 = 0,5499999... auf 0,5 statt 0,6.
  const mine: { screening: ScreeningStats; points: number }[] = [];
  for (const screening of screenings) {
    if (!screening.movie) continue;
    const own = screening.ratings.find((r) => r.userId === viewerId);
    if (own) mine.push({ screening, points: own.points });
  }

  const othersDiffs: number[] = [];
  const genrePoints = new Map<string, number[]>();
  const twinDiffs = new Map<string, { userName: string; diffs: number[] }>();
  for (const { screening, points } of mine) {
    const others = screening.ratings.filter((r) => r.userId !== viewerId);
    if (others.length > 0) {
      othersDiffs.push(
        points - others.reduce((sum, r) => sum + r.points, 0) / others.length,
      );
    }
    for (const other of others) {
      const entry = twinDiffs.get(other.userId) ?? {
        userName: other.userName,
        diffs: [],
      };
      entry.diffs.push(Math.abs(points - other.points));
      twinDiffs.set(other.userId, entry);
    }
    for (const genre of screening.movie!.genres) {
      const list = genrePoints.get(genre) ?? [];
      list.push(points);
      genrePoints.set(genre, list);
    }
  }

  const sorted = [...mine]
    .sort((a, b) => b.points - a.points)
    .map(({ screening, points }) => ({
      screeningId: screening.id,
      title: screening.movie!.title,
      posterPath: screening.movie!.posterPath,
      rating: points / 10,
    }));

  return {
    ratedCount: mine.length,
    average: mine.length > 0 ? average(mine.map((m) => m.points)) / 10 : null,
    othersDiff:
      othersDiffs.length > 0
        ? { diff: average(othersDiffs) / 10, filmCount: othersDiffs.length }
        : null,
    top: sorted.slice(0, 3),
    flop: sorted.length > 3 ? sorted.slice(-3).reverse() : [],
    genres: Array.from(genrePoints.entries())
      .map(([genre, points]) => ({
        genre,
        average: average(points) / 10,
        count: points.length,
      }))
      .sort((a, b) => b.average - a.average),
    twins: Array.from(twinDiffs.entries())
      .map(([userId, { userName, diffs }]) => ({
        userId,
        userName,
        meanAbsDiff: average(diffs) / 10,
        commonCount: diffs.length,
      }))
      .sort((a, b) => a.meanAbsDiff - b.meanAbsDiff),
  };
}
