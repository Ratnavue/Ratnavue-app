import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { backupStream } from "@/lib/backup";
import { todayInColombo } from "@/lib/trade-shared";

export const maxDuration = 300;

export async function GET() {
  let user;
  try {
    user = await requireAdmin();
  } catch {
    return new Response("Not found", { status: 404 });
  }
  await logActivity(user, "Downloaded a backup", "/admin/backup");
  return new Response(backupStream(), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="ratnavue-backup-${todayInColombo()}.zip"`, "Cache-Control": "private, no-store" },
  });
}
