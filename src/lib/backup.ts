import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Vollständiger Datenstand als JSON - für den Export-Button im Admin-Bereich
 * und das wöchentliche Backup (scripts/backup.ts). Enthält auch E-Mails und
 * Passwort-Hashes, damit sich nach einer Wiederherstellung alle wie gewohnt
 * anmelden können. Deshalb: nicht weitergeben.
 */
export const BACKUP_FORMAT = "sneak-tracker-backup";
export const BACKUP_VERSION = 1;

export async function createBackup(prisma: PrismaClient) {
  // Reihenfolge = Wiederherstellungsreihenfolge (Fremdschlüssel).
  const [users, movies, screenings, ratings, predictions] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.movie.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.screening.findMany({ orderBy: { date: "asc" } }),
    prisma.rating.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.prediction.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    counts: {
      users: users.length,
      movies: movies.length,
      screenings: screenings.length,
      ratings: ratings.length,
      predictions: predictions.length,
    },
    data: { users, movies, screenings, ratings, predictions },
  };
}

export type Backup = Awaited<ReturnType<typeof createBackup>>;

export function backupFileName(date = new Date()): string {
  const stamp = date.toISOString().slice(0, 16).replace("T", "_").replace(":", "");
  return `sneak-tracker-backup-${stamp}.json`;
}
