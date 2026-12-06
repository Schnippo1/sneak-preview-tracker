import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { backupFileName, createBackup } from "@/lib/backup";

/** Kompletter Datenstand als JSON-Download - nur für Admins. */
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    return new Response("Forbidden", { status: 403 });
  }

  const backup = await createBackup(prisma);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${backupFileName()}"`,
      "Cache-Control": "no-store",
    },
  });
}
