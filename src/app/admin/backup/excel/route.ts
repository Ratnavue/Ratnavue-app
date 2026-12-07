import { requireAdmin } from "@/lib/rbac";
import { accountsSheets } from "@/lib/accounts-export";
import { logActivity } from "@/lib/activity";
import { parsePeriod, todayInColombo } from "@/lib/trade-shared";
import { buildXlsx } from "@/lib/xlsx";

export const maxDuration = 120;

export async function GET(req: Request) {
  let user;
  try {
    user = await requireAdmin();
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const sp = new URL(req.url).searchParams;
  const period = parsePeriod({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined }, todayInColombo());
  const file = buildXlsx(await accountsSheets(period.fromDate, period.toDate));
  await logActivity(user, `Downloaded the accounts for ${period.from} to ${period.to}`, "/admin/backup");
  // Streamed: a plain response has a size limit on the host.
  const body = new Blob([file as Uint8Array<ArrayBuffer>]).stream();
  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="accounts-${period.from}-to-${period.to}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
