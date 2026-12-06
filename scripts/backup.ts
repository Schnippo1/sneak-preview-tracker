/**
 * Sichert die komplette Datenbank als JSON-Datei.
 *
 *   DATABASE_URL=... npx tsx scripts/backup.ts [zielordner]
 *
 * Ist BACKUP_PASSPHRASE gesetzt, wird die Datei verschlüsselt (.json.enc).
 * So läuft es wöchentlich in GitHub Actions (.github/workflows/backup.yml).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { backupFileName, createBackup } from "../src/lib/backup";
import { encrypt } from "./backup-crypto";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL fehlt.");
  const passphrase = process.env.BACKUP_PASSPHRASE;
  const outDir = process.argv[2] ?? "backups";

  // Nur den Host ausgeben - nie Zugangsdaten (landet ggf. in CI-Logs).
  console.log(`Sichere Datenbank auf ${new URL(url).host} ...`);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const backup = await createBackup(prisma);
    const json = JSON.stringify(backup, null, 2);
    mkdirSync(outDir, { recursive: true });
    const name = backupFileName(new Date(backup.createdAt));
    const path = passphrase
      ? join(outDir, `${name}.enc`)
      : join(outDir, name);
    writeFileSync(path, passphrase ? encrypt(json, passphrase) : json);

    console.log(
      Object.entries(backup.counts)
        .map(([table, count]) => `${table}: ${count}`)
        .join(", "),
    );
    console.log(
      `Gespeichert: ${path}${passphrase ? " (verschlüsselt)" : " (UNVERSCHLÜSSELT)"}`,
    );
    if (backup.counts.screenings === 0) {
      throw new Error("Keine Vorstellungen gefunden - stimmt die Datenbank?");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
