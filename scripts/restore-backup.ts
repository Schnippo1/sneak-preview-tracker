/**
 * Spielt ein Backup in eine LEERE Datenbank zurück (z. B. nach einem
 * Totalverlust in eine neu angelegte Datenbank). Bricht ab, sobald in der
 * Zieldatenbank schon irgendetwas steht - überschreibt also nie Daten.
 *
 *   DATABASE_URL=... npx tsx scripts/restore-backup.ts <backup-datei>
 *
 * Verschlüsselte Backups (.json.enc) brauchen BACKUP_PASSPHRASE. Nur
 * entschlüsseln und als JSON speichern, ohne Datenbank:
 *
 *   BACKUP_PASSPHRASE=... npx tsx scripts/restore-backup.ts <datei.enc> --decrypt-only <ziel.json>
 *
 * Versteht auch die manuellen Backups von vor Dezember 2026 (Tabellen direkt
 * auf oberster Ebene statt unter "data").
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { decrypt, isEncrypted } from "./backup-crypto";

const TABLES = ["users", "movies", "screenings", "ratings", "predictions"] as const;
type Table = (typeof TABLES)[number];
type Row = Record<string, unknown>;

const DATE_KEYS = new Set(["createdAt", "updatedAt", "date", "releaseDate"]);

function reviveDates(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] =
      DATE_KEYS.has(key) && typeof value === "string" ? new Date(value) : value;
  }
  return out;
}

function readBackup(path: string): string {
  const raw = readFileSync(path, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (!isEncrypted(parsed)) return raw;
  const passphrase = process.env.BACKUP_PASSPHRASE;
  if (!passphrase) {
    throw new Error("Backup ist verschlüsselt - BACKUP_PASSPHRASE setzen.");
  }
  return decrypt(parsed, passphrase);
}

function extractTables(json: string): Record<Table, Row[]> {
  const parsed = JSON.parse(json) as Record<string, unknown>;
  const source = (parsed.data ?? parsed) as Record<string, unknown>;
  const tables = {} as Record<Table, Row[]>;
  for (const table of TABLES) {
    const rows = source[table];
    tables[table] = Array.isArray(rows) ? (rows as Row[]).map(reviveDates) : [];
  }
  if (tables.screenings.length === 0) {
    throw new Error("Keine Vorstellungen im Backup - richtige Datei?");
  }
  return tables;
}

async function main() {
  const [path, flag, decryptTarget] = process.argv.slice(2);
  if (!path) throw new Error("Pfad zur Backup-Datei fehlt.");

  const json = readBackup(path);

  if (flag === "--decrypt-only") {
    if (!decryptTarget) throw new Error("Zieldatei für --decrypt-only fehlt.");
    writeFileSync(decryptTarget, json);
    console.log(`Entschlüsselt nach ${decryptTarget}`);
    return;
  }

  const tables = extractTables(json);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL fehlt.");
  console.log(`Ziel: ${new URL(url).host}`);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const existing = await Promise.all([
      prisma.user.count(),
      prisma.movie.count(),
      prisma.screening.count(),
      prisma.rating.count(),
      prisma.prediction.count(),
    ]);
    if (existing.some((n) => n > 0)) {
      throw new Error(
        `Zieldatenbank ist nicht leer (${TABLES.map((t, i) => `${t}: ${existing[i]}`).join(", ")}). Abbruch - es wird nichts überschrieben.`,
      );
    }

    // Typen kommen aus dem Backup, nicht aus dem Code - daher die Casts.
    /* eslint-disable @typescript-eslint/no-explicit-any */
    await prisma.$transaction([
      prisma.user.createMany({ data: tables.users as any }),
      prisma.movie.createMany({ data: tables.movies as any }),
      prisma.screening.createMany({ data: tables.screenings as any }),
      prisma.rating.createMany({ data: tables.ratings as any }),
      prisma.prediction.createMany({ data: tables.predictions as any }),
    ]);
    /* eslint-enable @typescript-eslint/no-explicit-any */

    const restored = await Promise.all([
      prisma.user.count(),
      prisma.movie.count(),
      prisma.screening.count(),
      prisma.rating.count(),
      prisma.prediction.count(),
    ]);
    const mismatch = TABLES.filter((t, i) => restored[i] !== tables[t].length);
    console.log(TABLES.map((t, i) => `${t}: ${restored[i]}`).join(", "));
    if (mismatch.length > 0) {
      throw new Error(`Anzahl weicht ab bei: ${mismatch.join(", ")}`);
    }
    console.log("Wiederherstellung vollständig.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
