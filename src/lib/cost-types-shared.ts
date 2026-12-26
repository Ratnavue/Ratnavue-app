// Cost types: what an expense or a listing's cost line was for. One list,
// used everywhere a cost is entered (expenses, sale and lot expenses, making
// costs, a listing's cost breakdown), picked from a dropdown grouped into
// the clusters below. Admins add their own under Admin → Cost Types; the
// defaults are seeded by migration 20261215120000_cost_type_groups.

export const COST_GROUPS = [
  "Stones & gem work",
  "Making & materials",
  "Packaging & delivery",
  "Selling & marketing",
  "Running the business",
] as const;
export type CostGroup = (typeof COST_GROUPS)[number];
/** Translation keys for the built-in groups, under admin.ledger.common.costGroup. */
const COST_GROUP_KEYS = ["stones", "making", "packaging", "selling", "running"] as const;
export const costGroupKey = (group: string) => COST_GROUP_KEYS[(COST_GROUPS as readonly string[]).indexOf(group)] ?? null;
export const DEFAULT_COST_GROUP: CostGroup = "Running the business";

export const DEFAULT_COST_TYPES: Record<CostGroup, string[]> = {
  "Stones & gem work": ["Stone purchase", "Cutting & polishing", "Heat treatment", "Certification"],
  "Making & materials": ["Making / labour", "CAD design", "Casting & polishing", "Stone setting", "Plating", "Metal (gold / silver)", "Chain & findings", "Engraving", "Repair", "Samples & prototypes"],
  "Packaging & delivery": ["Packaging", "Shipping & courier"],
  "Selling & marketing": ["Marketing", "Photography", "Commission paid", "Platform & payment fees"],
  "Running the business": ["Travel", "Rent", "Utilities", "Salaries & wages", "Software & subscriptions", "Bank charges", "Other"],
};

export interface CostTypeGroup {
  group: string;
  names: string[];
}

export function isCostGroup(value: unknown): value is CostGroup {
  return typeof value === "string" && (COST_GROUPS as readonly string[]).includes(value);
}

/** Saved types (in their saved order) as dropdown groups, in COST_GROUPS order. */
export function groupCostTypes(rows: readonly { name: string; groupName: string }[]): CostTypeGroup[] {
  const groups = new Map<string, string[]>(COST_GROUPS.map((g) => [g, []]));
  for (const row of rows) {
    const group = isCostGroup(row.groupName) ? row.groupName : DEFAULT_COST_GROUP;
    groups.get(group)!.push(row.name);
  }
  return [...groups].filter(([, names]) => names.length > 0).map(([group, names]) => ({ group, names }));
}

export function costTypeNames(types: readonly CostTypeGroup[]): string[] {
  return types.flatMap((g) => g.names);
}

/** Puts extra groups (import costs on a shipment, say) first. */
export function withCostGroup(types: readonly CostTypeGroup[], extra: CostTypeGroup): CostTypeGroup[] {
  const taken = new Set(extra.names.map((n) => n.toLowerCase()));
  return [extra, ...types.map((g) => ({ ...g, names: g.names.filter((n) => !taken.has(n.toLowerCase())) })).filter((g) => g.names.length > 0)];
}

export const TAX_GROUP = "Tax";
export const UNLISTED_GROUP = "Not on the list";

/** Which group an expense counts under: its type's cluster, "Tax" for a
 * tax payment, or "Not on the list" for a type since taken off the list. */
export function costGroupOf(types: readonly CostTypeGroup[]): (e: { category: string; taxPeriod: string | null }) => string {
  const byName = new Map(types.flatMap((g) => g.names.map((n) => [n, g.group] as const)));
  return (e) => (e.taxPeriod ? TAX_GROUP : (byName.get(e.category) ?? UNLISTED_GROUP));
}

/** The order groups are listed in: the clusters, then tax, then the rest. */
export function costGroupOrder(types: readonly CostTypeGroup[]): string[] {
  return [...types.map((g) => g.group), TAX_GROUP, UNLISTED_GROUP];
}

/** Expenses totalled by group, each total kept per currency (never
 * converted), in costGroupOrder. Groups with nothing are left out. */
export function expenseTotalsByGroup(
  expenses: readonly { category: string; taxPeriod: string | null; amount: number; currency: string }[],
  types: readonly CostTypeGroup[],
): { group: string; amounts: { amount: number; currency: string }[] }[] {
  const groupOf = costGroupOf(types);
  const totals = new Map<string, Map<string, number>>();
  for (const e of expenses) {
    const group = groupOf(e);
    const byCurrency = totals.get(group) ?? new Map<string, number>();
    byCurrency.set(e.currency, (byCurrency.get(e.currency) ?? 0) + e.amount);
    totals.set(group, byCurrency);
  }
  const order = costGroupOrder(types);
  return [...totals]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([group, byCurrency]) => ({ group, amounts: [...byCurrency].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })) }));
}
