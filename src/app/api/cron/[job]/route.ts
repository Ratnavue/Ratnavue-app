import { NextResponse } from "next/server";
import { runAllJobs, runJob } from "@/lib/export-intel/jobs";
import { INGEST_JOBS, type IngestJob } from "@/lib/export-intel/runner";

// The export dashboard's daily data sync (see vercel.json's crons). Vercel
// calls it with "Authorization: Bearer <CRON_SECRET>"; anything else is
// refused, so the slow outside fetches can't be triggered by the public.
// /api/cron/all runs every job; /api/cron/<job> runs one (fx, comtrade,
// wits, fares) — e.g. from an external scheduler for more frequent runs.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: RouteContext<"/api/cron/[job]">) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const { job } = await ctx.params;
  if (job === "all") return NextResponse.json(await runAllJobs());
  if (!(INGEST_JOBS as readonly string[]).includes(job)) return new NextResponse("Unknown job", { status: 404 });
  return NextResponse.json(await runJob(job as IngestJob));
}
