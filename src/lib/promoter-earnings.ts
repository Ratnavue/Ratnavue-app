// A promoter's earnings month by month, for the chart on their sales-referral
// page. Pure: the page passes in their commissions. A commission counts in
// the month its order was paid, in Sri Lanka time (where the shop keeps its
// books, see lib/trade-shared.ts), so a sale on the evening of the 31st
// doesn't slip into the next month for a visitor elsewhere.

export interface EarningsMonth {
  /** "2027-01" */
  key: string;
  amount: number;
  sales: number;
}

export interface CurrencyEarnings {
  currency: string;
  /** Oldest first, one per month, empty months included. */
  months: EarningsMonth[];
  thisMonth: number;
  lastMonth: number;
  /** Across the months shown. */
  total: number;
  sales: number;
  /** Per sale, across the months shown; 0 with no sales. */
  average: number;
}

const COLOMBO = "Asia/Colombo";

/** "2027-01" for a moment, in Sri Lanka time. */
export function monthKey(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: COLOMBO, year: "numeric", month: "2-digit" }).formatToParts(at);
  const year = parts.find((p) => p.type === "year")!.value;
  const month = parts.find((p) => p.type === "month")!.value;
  return `${year}-${month}`;
}

/** The `count` month keys ending with the one `now` is in, oldest first. */
export function lastMonthKeys(now: Date, count: number): string[] {
  const [year, month] = monthKey(now).split("-").map(Number);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const index = year * 12 + (month - 1) - i;
    keys.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`);
  }
  return keys;
}

export function monthlyEarnings(
  commissions: { currency: string; commissionAmount: number; paidAt: Date }[],
  now: Date,
  monthCount = 12,
): CurrencyEarnings[] {
  const keys = lastMonthKeys(now, monthCount);
  const shown = new Set(keys);
  const byCurrency = new Map<string, Map<string, EarningsMonth>>();
  for (const c of commissions) {
    const key = monthKey(c.paidAt);
    if (!shown.has(key)) continue;
    const months = byCurrency.get(c.currency) ?? new Map(keys.map((k) => [k, { key: k, amount: 0, sales: 0 }]));
    const month = months.get(key)!;
    month.amount += c.commissionAmount;
    month.sales += 1;
    byCurrency.set(c.currency, months);
  }
  return [...byCurrency.entries()]
    .map(([currency, months]) => {
      const list = keys.map((k) => months.get(k)!);
      const total = list.reduce((sum, m) => sum + m.amount, 0);
      const sales = list.reduce((sum, m) => sum + m.sales, 0);
      return {
        currency,
        months: list,
        thisMonth: list[list.length - 1].amount,
        lastMonth: list.length > 1 ? list[list.length - 2].amount : 0,
        total,
        sales,
        average: sales > 0 ? total / sales : 0,
      };
    })
    .sort((a, b) => b.total - a.total);
}

/** Round chart ticks: 0, then even steps up to at least `max`. */
export function niceTicks(max: number, count = 3): number[] {
  if (!(max > 0)) return [0];
  const rough = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.001; v += step) ticks.push(Number(v.toFixed(6)));
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export interface MonthlyVisits {
  /** Oldest first, one per month: link visits and the sales paid that month (all currencies). */
  months: { key: string; visits: number; sales: number }[];
  thisMonth: number;
  lastMonth: number;
  total: number;
  /** Sales in the months that had visits. */
  sales: number;
  /** Those sales per visit, or null with no visits. Only months with visits
   *  count, so sales from before visits were counted don't inflate it. */
  conversion: number | null;
}

export function monthlyVisits(
  days: { day: Date; visits: number }[],
  sales: { paidAt: Date }[],
  now: Date,
  monthCount = 12,
): MonthlyVisits {
  const months = lastMonthKeys(now, monthCount).map((key) => ({ key, visits: 0, sales: 0 }));
  const byKey = new Map(months.map((m) => [m.key, m]));
  for (const d of days) {
    const m = byKey.get(monthKey(d.day));
    if (m) m.visits += d.visits;
  }
  for (const s of sales) {
    const m = byKey.get(monthKey(s.paidAt));
    if (m) m.sales += 1;
  }
  const visited = months.filter((m) => m.visits > 0);
  const total = visited.reduce((sum, m) => sum + m.visits, 0);
  const salesInVisited = visited.reduce((sum, m) => sum + m.sales, 0);
  return {
    months,
    thisMonth: months[months.length - 1].visits,
    lastMonth: months.length > 1 ? months[months.length - 2].visits : 0,
    total,
    sales: salesInVisited,
    conversion: total > 0 ? salesInVisited / total : null,
  };
}
