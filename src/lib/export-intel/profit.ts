// The export profit check: one item, one destination, every cost — is it
// worth selling there at this price? Pure and synchronous (no database), so
// the admin form can run it live as fields change and the server can save
// the same answer. All results are in USD; local Sri Lankan costs can be
// entered in rupees and are converted at the day's rate.
//
// Who pays import duty and VAT depends on the deal:
//  - courier to a buyer abroad (the usual "delivered at place" terms): the
//    BUYER pays them on import. They don't come off your margin, but they
//    raise what the buyer pays in total — shown as buyerLandedUsd, the
//    figure to compare with their local prices;
//  - hand-carried to a trade show, or sold "delivered duty paid": YOU
//    import the goods, so duty, VAT (unless you reclaim it) and the customs
//    agent come off your margin.

export type Currency = "USD" | "LKR";
export interface Money {
  amount: number;
  currency: Currency;
}

export type ShippingMode = "COURIER" | "HAND_CARRY";
export type ImportPaidBy = "BUYER" | "SELLER";

export interface ProfitInputs {
  // In Sri Lanka
  purchase: Money;
  cutting: Money;
  certificate: Money;
  packing: Money;
  otherLocal: Money;
  /** "auto" = the NGJA export fee from the declared value (see ngjaExportFeeLkr); "manual" = ngjaFeeLkr. */
  ngjaFeeMode: "auto" | "manual";
  ngjaFeeLkr?: number;

  // Getting it there
  mode: ShippingMode;
  /** Courier/air cargo charge for this item (USD). */
  freightUsd: number;
  /** Transit insurance as a % of the declared value. */
  insurancePct: number;
  /** Hand-carry trip costs, shared across the items carried. */
  trip: { airfareUsd: number; hotelUsd: number; otherUsd: number; itemsCarried: number };

  // At the destination
  importPaidBy: ImportPaidBy;
  dutyBase: "CIF" | "FOB";
  dutyPct: number;
  extraDutyPct: number;
  vatPct: number;
  /** A VAT-registered importer reclaims import VAT, so it isn't a real cost to them. */
  vatRecoverable: boolean;
  /** Customs house agent, per job (USD) — counted when you're the importer. */
  brokerUsd: number;

  // Getting paid
  salePrice: number;
  /** Units of the sale currency per 1 USD (1 for a USD sale). */
  saleCurrencyPerUsd: number;
  /** Bank / card / transfer fees, % of the sale. */
  paymentFeePct: number;
  /** Agent or broker commission, % of the sale. */
  commissionPct: number;

  /** Rupees per 1 USD on the day. */
  lkrPerUsd: number;
}

export interface CostLine {
  label: string;
  usd: number;
}

export interface ProfitResult {
  saleUsd: number;
  /** Declared export value = the sale price (an outright sale). */
  declaredUsd: number;
  customsValueUsd: number;
  dutyUsd: number;
  vatUsd: number;
  /** What the buyer pays in total once it's cleared into their country. */
  buyerLandedUsd: number;
  /** Every cost that comes off your margin. */
  costs: CostLine[];
  totalCostUsd: number;
  marginUsd: number;
  marginPct: number;
  /** The lowest sale price (in USD) that doesn't lose money. */
  breakEvenSaleUsd: number;
  verdict: "PROFIT" | "THIN" | "LOSS";
  /** Margin if the rupee moves 5% either way (your rupee costs change in dollars). */
  sensitivity: { rupeeStronger5: number; rupeeWeaker5: number };
}

/** Below this margin (%) a sale is flagged as thin. */
export const THIN_MARGIN_PCT = 10;

const round2 = (n: number) => Math.round(n * 100) / 100;

function toUsd(money: Money, lkrPerUsd: number): number {
  if (!(money.amount > 0)) return 0;
  return money.currency === "LKR" ? money.amount / lkrPerUsd : money.amount;
}

/**
 * NGJA export fee per the 2021 gazette (2232/36), from the declared FOB
 * value: free under USD 1,000; Rs 3,000 from 1,000 to 3,000; 0.25% of FOB
 * above that. Unconfirmed whether it has changed since — the form lets the
 * fee be entered by hand instead.
 */
export function ngjaExportFeeLkr(declaredUsd: number, lkrPerUsd: number): number {
  if (declaredUsd < 1000) return 0;
  if (declaredUsd <= 3000) return 3000;
  return declaredUsd * 0.0025 * lkrPerUsd;
}

/** The margin at a given sale price (USD), every other input as given. */
function evaluate(input: ProfitInputs, saleUsd: number, lkrPerUsd: number): Omit<ProfitResult, "breakEvenSaleUsd" | "verdict" | "sensitivity"> {
  const declaredUsd = saleUsd;
  const insuranceUsd = declaredUsd * (Math.max(0, input.insurancePct) / 100);
  const carried = Math.max(1, Math.floor(input.trip.itemsCarried) || 1);
  const shippingUsd =
    input.mode === "COURIER"
      ? Math.max(0, input.freightUsd)
      : (Math.max(0, input.trip.airfareUsd) + Math.max(0, input.trip.hotelUsd) + Math.max(0, input.trip.otherUsd)) / carried;

  const customsValueUsd = input.dutyBase === "CIF" ? declaredUsd + shippingUsd + insuranceUsd : declaredUsd;
  const dutyUsd = customsValueUsd * ((Math.max(0, input.dutyPct) + Math.max(0, input.extraDutyPct)) / 100);
  const vatUsd = (customsValueUsd + dutyUsd) * (Math.max(0, input.vatPct) / 100);

  const ngjaLkr = input.ngjaFeeMode === "auto" ? ngjaExportFeeLkr(declaredUsd, lkrPerUsd) : Math.max(0, input.ngjaFeeLkr ?? 0);
  const sellerImports = input.importPaidBy === "SELLER";

  const costs: CostLine[] = [
    { label: "Purchase", usd: toUsd(input.purchase, lkrPerUsd) },
    { label: "Cutting & polishing", usd: toUsd(input.cutting, lkrPerUsd) },
    { label: "Certificate", usd: toUsd(input.certificate, lkrPerUsd) },
    { label: "Packing", usd: toUsd(input.packing, lkrPerUsd) },
    { label: "Other local costs", usd: toUsd(input.otherLocal, lkrPerUsd) },
    { label: "NGJA export fee", usd: ngjaLkr / lkrPerUsd },
    { label: input.mode === "COURIER" ? "Courier / freight" : `Trip share (1 of ${carried})`, usd: shippingUsd },
    { label: "Transit insurance", usd: insuranceUsd },
    ...(sellerImports
      ? [
          { label: "Import duty", usd: dutyUsd },
          { label: input.vatRecoverable ? "Import VAT (reclaimed)" : "Import VAT", usd: input.vatRecoverable ? 0 : vatUsd },
          { label: "Customs agent", usd: Math.max(0, input.brokerUsd) },
        ]
      : []),
    { label: "Payment fees", usd: saleUsd * (Math.max(0, input.paymentFeePct) / 100) },
    { label: "Commission", usd: saleUsd * (Math.max(0, input.commissionPct) / 100) },
  ]
    .filter((line) => line.usd > 0)
    .map((line) => ({ ...line, usd: round2(line.usd) }));

  const totalCostUsd = round2(costs.reduce((sum, line) => sum + line.usd, 0));
  const marginUsd = round2(saleUsd - totalCostUsd);
  // You import it: the buyer pays just your price. They import it: they pay
  // duty and VAT on top of it (freight is already in your costs).
  const buyerLandedUsd = round2(sellerImports ? saleUsd : saleUsd + dutyUsd + vatUsd);

  return {
    saleUsd: round2(saleUsd),
    declaredUsd: round2(declaredUsd),
    customsValueUsd: round2(customsValueUsd),
    dutyUsd: round2(dutyUsd),
    vatUsd: round2(vatUsd),
    buyerLandedUsd,
    costs,
    totalCostUsd,
    marginUsd,
    marginPct: saleUsd > 0 ? round2((marginUsd / saleUsd) * 100) : 0,
  };
}

/**
 * The lowest sale price that doesn't lose money. Several costs depend on
 * the price itself (insurance, duty on its value, fees, the NGJA band), so
 * it's found by bisection rather than a closed formula.
 */
function breakEven(input: ProfitInputs, lkrPerUsd: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60 && evaluate(input, hi, lkrPerUsd).marginUsd < 0; i++) hi *= 2;
  if (evaluate(input, hi, lkrPerUsd).marginUsd < 0) return Number.POSITIVE_INFINITY;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (evaluate(input, mid, lkrPerUsd).marginUsd < 0) lo = mid;
    else hi = mid;
  }
  return Math.ceil(hi * 100) / 100;
}

export function computeExportProfit(input: ProfitInputs): ProfitResult {
  const rate = input.saleCurrencyPerUsd > 0 ? input.saleCurrencyPerUsd : 1;
  const saleUsd = Math.max(0, input.salePrice) / rate;
  const base = evaluate(input, saleUsd, input.lkrPerUsd);
  const verdict = base.marginUsd < 0 ? "LOSS" : base.marginPct < THIN_MARGIN_PCT ? "THIN" : "PROFIT";
  return {
    ...base,
    breakEvenSaleUsd: breakEven(input, input.lkrPerUsd),
    verdict,
    sensitivity: {
      // A stronger rupee = fewer rupees per dollar = your rupee costs cost more dollars.
      rupeeStronger5: evaluate(input, saleUsd, input.lkrPerUsd * 0.95).marginUsd,
      rupeeWeaker5: evaluate(input, saleUsd, input.lkrPerUsd * 1.05).marginUsd,
    },
  };
}
