import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * Verschlüsselung für die automatischen Backups. Das Repo ist öffentlich,
 * und Dateien aus GitHub Actions kann jede:r angemeldete GitHub-Nutzer:in
 * herunterladen - deshalb landen Backups dort nur verschlüsselt
 * (AES-256-GCM, Schlüssel per scrypt aus BACKUP_PASSPHRASE).
 */
export const ENCRYPTED_FORMAT = "sneak-tracker-backup-encrypted";

type EncryptedFile = {
  format: typeof ENCRYPTED_FORMAT;
  version: 1;
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
};

function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return scryptSync(passphrase, salt, 32);
}

export function encrypt(plaintext: string, passphrase: string): string {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const file: EncryptedFile = {
    format: ENCRYPTED_FORMAT,
    version: 1,
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
  return JSON.stringify(file);
}

export function isEncrypted(parsed: unknown): parsed is EncryptedFile {
  return (
    typeof parsed === "object" &&
    parsed !== null &&
    (parsed as { format?: unknown }).format === ENCRYPTED_FORMAT
  );
}

export function decrypt(file: EncryptedFile, passphrase: string): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    deriveKey(passphrase, Buffer.from(file.salt, "base64")),
    Buffer.from(file.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(file.tag, "base64"));
  try {
    return Buffer.concat([
      decipher.update(Buffer.from(file.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("Entschlüsseln fehlgeschlagen - falsches Passwort?");
  }
}
