import { prisma } from "@/lib/prisma";

// Every scheduled fetch is logged as an IngestRun (see prisma/schema.prisma):
// the data health screen shows the last run of each job, and a job that has
// failed three times running is flagged on the export dashboard. A fetch
// that throws never loses data — the previous values simply stay current.

export const INGEST_JOBS = ["fx", "comtrade", "wits", "fares"] as const;
export type IngestJob = (typeof INGEST_JOBS)[number];

export const JOB_LABELS: Record<IngestJob, string> = {
  fx: "Exchange rates (Frankfurter)",
  comtrade: "Sri Lanka export statistics (UN Comtrade)",
  wits: "Import duty (WITS / UNCTAD TRAINS)",
  fares: "Airfares from Colombo (Travelpayouts)",
};

export type JobOutcome =
  | { status: "SUCCESS"; rowsWritten: number; message?: string; cursor?: string | null }
  | { status: "SKIPPED"; message: string };

/** Runs one job and logs it. Never throws — a failure is recorded on the run. */
export async function runLogged(job: IngestJob, fn: (cursor: string | null) => Promise<JobOutcome>): Promise<{ status: string; message?: string; rowsWritten: number }> {
  const previous = await prisma.ingestRun.findFirst({ where: { job, cursor: { not: null } }, orderBy: { startedAt: "desc" }, select: { cursor: true } });
  const run = await prisma.ingestRun.create({ data: { job } });
  try {
    const outcome = await fn(previous?.cursor ?? null);
    await prisma.ingestRun.update({
      where: { id: run.id },
      data: {
        finishedAt: new Date(),
        status: outcome.status,
        rowsWritten: outcome.status === "SUCCESS" ? outcome.rowsWritten : 0,
        message: outcome.message ?? null,
        cursor: outcome.status === "SUCCESS" ? (outcome.cursor ?? null) : null,
      },
    });
    return { status: outcome.status, message: outcome.message, rowsWritten: outcome.status === "SUCCESS" ? outcome.rowsWritten : 0 };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.ingestRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), status: "FAILED", message: message.slice(0, 2000) } });
    console.error(`Export data job ${job} failed:`, err);
    return { status: "FAILED", message, rowsWritten: 0 };
  }
}

/** Jobs whose last three finished runs all failed — shown as an alert on the export dashboard. */
export async function failingJobs(): Promise<IngestJob[]> {
  const failing: IngestJob[] = [];
  for (const job of INGEST_JOBS) {
    const last = await prisma.ingestRun.findMany({ where: { job, finishedAt: { not: null } }, orderBy: { startedAt: "desc" }, take: 3, select: { status: true } });
    if (last.length === 3 && last.every((r) => r.status === "FAILED")) failing.push(job);
  }
  return failing;
}

/** fetch with a timeout and a readable error. */
export async function fetchJson<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 30000, ...rest } = init;
  const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}
