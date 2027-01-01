import { NextResponse } from "next/server";
import { runAllJobs, runJob } from "@/lib/export-intel/jobs";
import { purgeRecycleBin } from "@/lib/recycle-bin";
import { INGEST_JOBS, type IngestJob } from "@/lib/export-intel/runner";
import { sendCartReminders, sendNewArrivals } from "@/lib/marketing-emails";
import { secretMatches } from "@/lib/secure-compare";
import { cancelStaleCardOrders } from "@/lib/stale-card-orders";
import { sendOverdueMemoReminders, startScheduledMemos } from "@/lib/promoter-memos";

// The export dashboard's daily data sync, and emptying what has been in the
// recycle bin for 30 days (see vercel.json's crons). Vercel
// calls it with "Authorization: Bearer <CRON_SECRET>"; anything else is
// refused, so the slow outside fetches can't be triggered by the public.
// /api/cron/all runs every job; /api/cron/<job> runs one (fx, comtrade,
// wits, fares) — e.g. from an external scheduler for more frequent runs.
// The daily run also sends cart reminders and new-arrivals emails
// (lib/marketing-emails.ts) and reminds promoters of items past their due
// date and sends out the lists scheduled for today, emailing the buyer and
// promoter (lib/promoter-memos.ts); /api/cron/emails sends just those.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: RouteContext<"/api/cron/[job]">) {
  const secret = process.env.CRON_SECRET;
  if (!secretMatches(req.headers.get("authorization"), secret ? `Bearer ${secret}` : undefined)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const { job } = await ctx.params;
  if (job === "emails") return NextResponse.json(await runEmails());
  if (job === "orders") return NextResponse.json(await cancelStaleCardOrders());
  if (job === "all") {
    // First, as the syncs can use up the time; and never in their way.
    const purged = await purgeRecycleBin().catch((error) => {
      console.error("Could not empty the recycle bin:", error);
      return null;
    });
    // Before the syncs too: they can use up the time.
    const emails = await runEmails();
    // The daily backstop for unpaid card orders, also swept as pages load.
    const staleCardOrders = await cancelStaleCardOrders().catch((error) => {
      console.error("Could not cancel unpaid card orders:", error);
      return null;
    });
    return NextResponse.json({ ...(await runAllJobs()), recycleBin: purged, emails, staleCardOrders });
  }
  if (!(INGEST_JOBS as readonly string[]).includes(job)) return new NextResponse("Unknown job", { status: 404 });
  return NextResponse.json(await runJob(job as IngestJob));
}

/** Each on its own, so one failing doesn't stop the other or the syncs. */
async function runEmails() {
  const run = (name: string, send: () => Promise<unknown>) =>
    send().catch((error) => {
      console.error(`Could not send ${name}:`, error);
      return null;
    });
  return {
    cartReminders: await run("cart reminders", sendCartReminders),
    newArrivals: await run("new arrivals", sendNewArrivals),
    // Before the reminders; a list going out today is never overdue anyway.
    scheduledMemos: await run("scheduled items-out lists", () => startScheduledMemos()),
    memoReminders: await run("items-out reminders", () => sendOverdueMemoReminders()),
  };
}
