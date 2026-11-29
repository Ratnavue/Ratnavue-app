import { prisma } from "@/lib/prisma";
import { fetchJson, type JobOutcome } from "./runner";

// One fetcher per outside source. Each returns what it wrote, or SKIPPED
// when it can't run (no API key configured) — a missing key is a setup
// state, not an error. Sources and their real update rhythm are in the
// export plan; what they return was checked against the live APIs.

// ---------- Exchange rates: Frankfurter (no key) ----------------------------

type FrankfurterRate = { date: string; base: string; quote: string; rate: number };

/** USD -> LKR and every destination's currency, for today. */
export async function fetchFxRates(): Promise<JobOutcome> {
  const destinations = await prisma.exportDestination.findMany({ select: { currency: true } });
  const quotes = [...new Set(["LKR", ...destinations.map((d) => d.currency)])].filter((c) => c !== "USD");
  const rates = await fetchJson<FrankfurterRate[]>(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=${quotes.join(",")}`);
  let written = 0;
  for (const r of rates) {
    if (!(r.rate > 0) || r.base !== "USD") continue;
    const asOf = new Date(`${r.date}T00:00:00Z`);
    await prisma.fxRate.upsert({
      where: { base_quote_asOf_source: { base: "USD", quote: r.quote, asOf, source: "frankfurter" } },
      create: { base: "USD", quote: r.quote, rate: r.rate, asOf, source: "frankfurter" },
      update: { rate: r.rate, fetchedAt: new Date() },
    });
    written++;
  }
  return { status: "SUCCESS", rowsWritten: written, message: `${written} rates` };
}

// ---------- Sri Lanka's exports: UN Comtrade ---------------------------------

type ComtradeRow = { period: string; cmdCode: string; partnerISO: string; partnerDesc: string; primaryValue: number | null; netWgt: number | null };

const COMTRADE_HS = ["7103", "7113"];

/**
 * Sri Lanka (reporter 144) exports of loose coloured stones (7103) and
 * jewellery (7113) by partner, for the last six years. Without a key this
 * uses Comtrade's public preview (one year per call — fine for 6 calls);
 * with COMTRADE_KEY, the subscription endpoint. Annual figures lag 6–18
 * months; years not yet published simply return nothing.
 */
export async function fetchComtrade(now = new Date()): Promise<JobOutcome> {
  const key = process.env.COMTRADE_KEY;
  const thisYear = now.getUTCFullYear();
  const years = Array.from({ length: 6 }, (_, i) => thisYear - 1 - i);
  let written = 0;
  for (const year of years) {
    const qs = `reporterCode=144&period=${year}&cmdCode=${COMTRADE_HS.join(",")}&flowCode=X&includeDesc=true`;
    const url = key ? `https://comtradeapi.un.org/data/v1/get/C/A/HS?${qs}` : `https://comtradeapi.un.org/public/v1/preview/C/A/HS?${qs}`;
    const body = await fetchJson<{ data?: ComtradeRow[]; error?: string }>(url, key ? { headers: { "Ocp-Apim-Subscription-Key": key } } : {});
    if (body.error) throw new Error(`Comtrade: ${body.error}`);
    for (const row of body.data ?? []) {
      if (row.primaryValue == null || !row.partnerISO) continue;
      const partnerIso3 = row.partnerISO === "W00" ? "WLD" : row.partnerISO;
      await prisma.exportStat.upsert({
        where: { source_partnerIso3_hsCode_period_isMirror: { source: "comtrade", partnerIso3, hsCode: row.cmdCode, period: String(row.period), isMirror: false } },
        create: {
          partnerIso3, partnerName: row.partnerDesc || partnerIso3, hsCode: row.cmdCode, period: String(row.period), freq: "A",
          valueUsd: row.primaryValue, netWeightKg: row.netWgt ?? null, source: "comtrade",
        },
        update: { valueUsd: row.primaryValue, netWeightKg: row.netWgt ?? null, partnerName: row.partnerDesc || partnerIso3, fetchedAt: new Date() },
      });
      written++;
    }
  }
  return { status: "SUCCESS", rowsWritten: written, message: `${written} figures, ${years.at(-1)}–${years[0]}` };
}

// ---------- Import duty: WITS / UNCTAD TRAINS (no key, slow) -----------------

// 6-digit lines under the two headings the dashboard uses.
const WITS_PRODUCTS = ["710391", "710399", "711311", "711319"];
// EU members' tariffs are the EU's, reported under the EU's own code.
const EU = new Set(["276", "250", "380", "040", "056", "203", "208", "246", "300", "348", "372", "528", "616", "620", "724", "752"]);

type WitsSdmx = { dataSets?: { series?: Record<string, { observations?: Record<string, (number | null)[]> }> }[] };

/**
 * MFN applied duty (simple average of the line) for each destination ×
 * product. WITS answers in 30–40 s per call, so each run does a few and
 * leaves a cursor for the next; the full set refreshes every couple of
 * weeks, which suits data that changes about once a year. Tries the two
 * most recent tariff years (TRAINS lags 2–3 years).
 */
export async function fetchWitsTariffs(cursor: string | null, budgetMs = 200_000, now = new Date()): Promise<JobOutcome> {
  const started = Date.now();
  const destinations = await prisma.exportDestination.findMany({ where: { enabled: true }, orderBy: { iso2: "asc" }, select: { iso2: true, isoNumeric: true } });
  const tasks = destinations.flatMap((d) => WITS_PRODUCTS.map((product) => ({ ...d, product })));
  if (tasks.length === 0) return { status: "SUCCESS", rowsWritten: 0, message: "No destinations." };

  let index = Math.max(0, Number(cursor ?? 0) || 0) % tasks.length;
  let written = 0;
  let done = 0;
  const year = now.getUTCFullYear();
  while (done < tasks.length && Date.now() - started < budgetMs) {
    const task = tasks.at(index)!;
    const reporter = EU.has(task.isoNumeric) ? "918" : task.isoNumeric;
    for (const y of [year - 2, year - 3]) {
      if (Date.now() - started >= budgetMs) break;
      const url = `https://wits.worldbank.org/API/V1/SDMX/V21/datasource/TRN/reporter/${reporter}/partner/000/product/${task.product}/year/${y}/datatype/reported?format=JSON`;
      let body: WitsSdmx;
      try {
        body = await fetchJson<WitsSdmx>(url, { timeoutMs: 60_000 });
      } catch {
        continue; // "no records" comes back as a non-JSON or error response
      }
      const series = body.dataSets?.[0]?.series ?? {};
      const obs = Object.values(series)[0]?.observations ?? {};
      const value = Object.values(obs)[0]?.[0];
      if (typeof value !== "number") continue;
      await prisma.tariffRate.deleteMany({ where: { destIso2: task.iso2, hsCode: task.product, kind: "DUTY", source: "WITS" } });
      await prisma.tariffRate.create({
        data: { destIso2: task.iso2, hsCode: task.product, kind: "DUTY", ratePct: value, source: "WITS", year: y, note: "MFN applied rate, simple average of the line." },
      });
      written++;
      break;
    }
    index = (index + 1) % tasks.length;
    done++;
  }
  return { status: "SUCCESS", rowsWritten: written, cursor: String(index), message: `${done} of ${tasks.length} lines checked this run` };
}

// ---------- Airfares from Colombo: Travelpayouts (affiliate token) ----------

type TpFare = { destination: string; price: number; airline?: string; departure_at: string; return_at?: string; transfers?: number; link?: string };

/**
 * The cheapest cached one-way fares from Colombo to each destination's hub
 * airport for next month (Aviasales' search cache, 2–7 days old —
 * indicative, not bookable quotes). Needs TRAVELPAYOUTS_TOKEN; without it
 * the job is skipped and fares are entered by hand.
 */
export async function fetchFares(now = new Date()): Promise<JobOutcome> {
  const token = process.env.TRAVELPAYOUTS_TOKEN;
  if (!token) return { status: "SKIPPED", message: "TRAVELPAYOUTS_TOKEN isn't set — add fares by hand, or add the token." };
  const destinations = await prisma.exportDestination.findMany({ where: { enabled: true, hubIata: { not: null } }, select: { hubIata: true } });
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  let written = 0;
  for (const d of destinations) {
    const url = `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=CMB&destination=${d.hubIata}&departure_at=${month}&one_way=true&sorting=price&currency=usd&limit=3&page=1&token=${encodeURIComponent(token)}`;
    const body = await fetchJson<{ success?: boolean; data?: TpFare[]; error?: string }>(url);
    if (body.success === false) throw new Error(`Travelpayouts: ${body.error ?? "request refused"}`);
    for (const f of body.data ?? []) {
      if (!(f.price > 0)) continue;
      await prisma.fareQuote.create({
        data: {
          destination: d.hubIata!,
          departDate: new Date(f.departure_at),
          returnDate: f.return_at ? new Date(f.return_at) : null,
          priceUsd: f.price,
          airline: f.airline ?? null,
          stops: f.transfers ?? null,
          source: "travelpayouts",
          link: f.link ? `https://www.aviasales.com${f.link}` : null,
        },
      });
      written++;
    }
  }
  return { status: "SUCCESS", rowsWritten: written, message: `${written} fares for ${month}` };
}
