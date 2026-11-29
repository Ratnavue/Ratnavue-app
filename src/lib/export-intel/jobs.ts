import { fetchComtrade, fetchFares, fetchFxRates, fetchWitsTariffs } from "./fetchers";
import { runLogged, type IngestJob } from "./runner";

/** Runs one job by name, logged. */
export async function runJob(job: IngestJob, budgetMs = 200_000) {
  switch (job) {
    case "fx":
      return runLogged("fx", () => fetchFxRates());
    case "comtrade":
      return runLogged("comtrade", () => fetchComtrade());
    case "fares":
      return runLogged("fares", () => fetchFares());
    case "wits":
      return runLogged("wits", (cursor) => fetchWitsTariffs(cursor, budgetMs));
  }
}

/**
 * The daily run: the quick jobs first, then WITS with whatever time is left
 * of the function's limit (it's slow and carries on next run from a cursor).
 */
export async function runAllJobs(totalBudgetMs = 270_000): Promise<Record<IngestJob, { status: string; message?: string; rowsWritten: number }>> {
  const started = Date.now();
  const fx = await runJob("fx");
  const comtrade = await runJob("comtrade");
  const fares = await runJob("fares");
  const left = Math.max(30_000, totalBudgetMs - (Date.now() - started) - 20_000);
  const wits = await runJob("wits", left);
  return { fx, comtrade, fares, wits };
}
