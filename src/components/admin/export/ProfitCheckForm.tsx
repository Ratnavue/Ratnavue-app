"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, XCircle } from "lucide-react";
import { lookupExportItem, saveCostSheet, type ExportItemLookup } from "@/actions/export-intel";
import { computeExportProfit, type Currency, type ProfitInputs } from "@/lib/export-intel/profit";
import { Button } from "@/components/ui/Button";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { cn, formatPrice } from "@/lib/utils";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export interface DestinationOption {
  iso2: string;
  name: string;
  currency: string;
  dutyBase: "CIF" | "FOB";
  /** Resolved rates per heading (percent), null where none recorded. */
  rates: Record<"7103" | "7113", { duty: number | null; extra: number | null; vat: number | null; unverified: boolean }>;
  cheapestFareUsd: number | null;
}

const selectClass = "w-full rounded-md border border-border-subtle bg-surface px-3 py-2.5 text-sm text-charcoal";

function num(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function MoneyField({ id, label, amount, currency, onAmount, onCurrency }: { id: string; label: string; amount: string; currency: Currency; onAmount: (v: string) => void; onCurrency: (c: Currency) => void }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input id={id} type="number" min="0" step="0.01" value={amount} onChange={(e) => onAmount(e.target.value)} />
        <select aria-label={`${label} currency`} value={currency} onChange={(e) => onCurrency(e.target.value as Currency)} className="w-20 shrink-0 rounded-md border border-border-subtle bg-surface px-2 text-sm text-charcoal">
          <option value="LKR">LKR</option>
          <option value="USD">USD</option>
        </select>
      </div>
    </div>
  );
}

function NumField({ id, label, value, onChange, step = "0.01", hint }: { id: string; label: string; value: string; onChange: (v: string) => void; step?: string; hint?: string }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min="0" step={step} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className="mt-1 text-[11px] text-charcoal/55">{hint}</p>}
    </div>
  );
}

/**
 * The export profit check: an item (by its number) or a described one, a
 * destination, every cost — recalculated as you type (lib/export-intel/
 * profit.ts), with the rates it used shown and the option to save it.
 */
export function ProfitCheckForm({ destinations, fx, defaultDest }: { destinations: DestinationOption[]; fx: Record<string, { rate: number; label: string }>; defaultDest: string }) {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Item
  const [itemQuery, setItemQuery] = useState("");
  const [item, setItem] = useState<ExportItemLookup | null>(null);
  const [heading, setHeading] = useState<"7103" | "7113">("7103");

  // Destination
  const [destIso2, setDestIso2] = useState(defaultDest);
  const dest = destinations.find((d) => d.iso2 === destIso2) ?? destinations[0];

  // Costs in Sri Lanka
  const [purchase, setPurchase] = useState({ amount: "", currency: "LKR" as Currency });
  const [cutting, setCutting] = useState({ amount: "", currency: "LKR" as Currency });
  const [certificate, setCertificate] = useState({ amount: "", currency: "LKR" as Currency });
  const [packing, setPacking] = useState({ amount: "", currency: "LKR" as Currency });
  const [otherLocal, setOtherLocal] = useState({ amount: "", currency: "LKR" as Currency });
  const [ngjaManual, setNgjaManual] = useState(false);
  const [ngjaLkr, setNgjaLkr] = useState("");

  // Getting it there
  const [mode, setMode] = useState<"COURIER" | "HAND_CARRY">("COURIER");
  const [freight, setFreight] = useState("80");
  const [insurance, setInsurance] = useState("1");
  const [airfare, setAirfare] = useState("");
  const [hotel, setHotel] = useState("");
  const [tripOther, setTripOther] = useState("");
  const [carried, setCarried] = useState("1");

  // At the destination
  const [importPaidBy, setImportPaidBy] = useState<"BUYER" | "SELLER">("BUYER");
  // Start with the default destination's recorded loose-stone rates.
  const initialRates = dest?.rates["7103"];
  const [dutyPct, setDutyPct] = useState(initialRates?.duty != null ? String(initialRates.duty) : "");
  const [extraPct, setExtraPct] = useState(initialRates?.extra != null ? String(initialRates.extra) : "");
  const [vatPct, setVatPct] = useState(initialRates?.vat != null ? String(initialRates.vat) : "");
  const [vatRecoverable, setVatRecoverable] = useState(false);
  const [broker, setBroker] = useState("");
  const [dutyBase, setDutyBase] = useState<"CIF" | "FOB">(dest?.dutyBase ?? "CIF");

  // Sale
  const [salePrice, setSalePrice] = useState("");
  const [saleCurrency, setSaleCurrency] = useState("USD");
  const [paymentFee, setPaymentFee] = useState("2");
  const [commission, setCommission] = useState("0");
  const [sheetName, setSheetName] = useState("");

  /** Fills duty/VAT/basis from the destination's recorded rates for this heading. */
  function applyRates(d: DestinationOption | undefined, h: "7103" | "7113") {
    if (!d) return;
    const r = d.rates[h];
    setDutyPct(r.duty != null ? String(r.duty) : "");
    setExtraPct(r.extra != null ? String(r.extra) : "");
    setVatPct(r.vat != null ? String(r.vat) : "");
    setDutyBase(d.dutyBase);
  }

  function chooseDestination(iso2: string) {
    setDestIso2(iso2);
    const d = destinations.find((x) => x.iso2 === iso2);
    applyRates(d, heading);
    if (d && saleCurrency !== "USD" && saleCurrency !== "LKR") setSaleCurrency(d.currency in fx ? d.currency : "USD");
    if (mode === "HAND_CARRY" && d?.cheapestFareUsd) setAirfare(String(Math.round(d.cheapestFareUsd * 2)));
  }

  function chooseMode(m: "COURIER" | "HAND_CARRY") {
    setMode(m);
    // You import it yourself when you carry it; a courier delivery is usually imported by the buyer.
    setImportPaidBy(m === "HAND_CARRY" ? "SELLER" : "BUYER");
    if (m === "HAND_CARRY" && !airfare && dest?.cheapestFareUsd) setAirfare(String(Math.round(dest.cheapestFareUsd * 2)));
  }

  async function findItem() {
    setError(null);
    const found = await lookupExportItem(itemQuery);
    if (!found) {
      setItem(null);
      setError(`No item ${itemQuery.trim()}.`);
      return;
    }
    setItem(found);
    setHeading(found.heading);
    applyRates(dest, found.heading);
    if (found.costPrice != null) setPurchase({ amount: String(found.costPrice), currency: found.costCurrency });
    if (!sheetName) setSheetName(`${found.itemNumber} → ${dest?.name ?? ""}`);
  }

  const lkrPerUsd = fx.LKR?.rate ?? 0;
  const saleRate = fx[saleCurrency]?.rate ?? 1;

  const inputs: ProfitInputs = useMemo(
    () => ({
      purchase: { amount: num(purchase.amount), currency: purchase.currency },
      cutting: { amount: num(cutting.amount), currency: cutting.currency },
      certificate: { amount: num(certificate.amount), currency: certificate.currency },
      packing: { amount: num(packing.amount), currency: packing.currency },
      otherLocal: { amount: num(otherLocal.amount), currency: otherLocal.currency },
      ngjaFeeMode: ngjaManual ? "manual" : "auto",
      ngjaFeeLkr: ngjaManual ? num(ngjaLkr) : undefined,
      mode,
      freightUsd: num(freight),
      insurancePct: num(insurance),
      trip: { airfareUsd: num(airfare), hotelUsd: num(hotel), otherUsd: num(tripOther), itemsCarried: Math.max(1, Math.floor(num(carried)) || 1) },
      importPaidBy,
      dutyBase,
      dutyPct: num(dutyPct),
      extraDutyPct: num(extraPct),
      vatPct: num(vatPct),
      vatRecoverable,
      brokerUsd: num(broker),
      salePrice: num(salePrice),
      saleCurrencyPerUsd: saleRate,
      paymentFeePct: num(paymentFee),
      commissionPct: num(commission),
      lkrPerUsd: lkrPerUsd || 1,
    }),
    [purchase, cutting, certificate, packing, otherLocal, ngjaManual, ngjaLkr, mode, freight, insurance, airfare, hotel, tripOther, carried, importPaidBy, dutyBase, dutyPct, extraPct, vatPct, vatRecoverable, broker, salePrice, saleRate, paymentFee, commission, lkrPerUsd],
  );
  const result = useMemo(() => computeExportProfit(inputs), [inputs]);
  const ready = num(salePrice) > 0 && lkrPerUsd > 0;
  const unverified = dest?.rates[heading].unverified;

  function save() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await saveCostSheet({ name: sheetName || `${item?.itemNumber ?? "Item"} → ${dest?.name}`, destIso2: dest.iso2, itemNumber: item?.itemNumber ?? null, saleCurrency, inputs });
      if (!res.ok) setError(res.error);
      else {
        setNotice("Saved.");
        router.refresh();
      }
    });
  }

  const verdictStyle = { PROFIT: "border-emerald-200 bg-emerald-50 text-emerald-800", THIN: "border-amber-200 bg-amber-50 text-amber-800", LOSS: "border-red-200 bg-red-50 text-red-800" } as const;
  const VerdictIcon = { PROFIT: CheckCircle2, THIN: CircleAlert, LOSS: XCircle }[result.verdict];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-sm font-medium text-charcoal">Item &amp; destination</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label htmlFor="pc-item">Item number (optional)</Label>
              <div className="flex gap-2">
                <Input id="pc-item" value={itemQuery} onChange={(e) => setItemQuery(e.target.value)} placeholder="G-000123" />
                <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={!itemQuery.trim()} onClick={findItem}>Look up</Button>
              </div>
              {item && (
                <p className="mt-1 text-xs text-emerald-800">
                  {item.name}{item.caratWeight ? ` · ${item.caratWeight} ct` : ""}{item.costPrice == null ? " · no cost price recorded — enter it below" : ""}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="pc-heading">Goods</Label>
              <select id="pc-heading" value={heading} onChange={(e) => { const h = e.target.value as "7103" | "7113"; setHeading(h); applyRates(dest, h); }} className={selectClass}>
                <option value="7103">Loose stone (7103)</option>
                <option value="7113">Jewellery (7113)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="pc-dest">Sell to</Label>
              <select id="pc-dest" value={destIso2} onChange={(e) => chooseDestination(e.target.value)} className={selectClass}>
                {destinations.map((d) => <option key={d.iso2} value={d.iso2}>{d.name}</option>)}
              </select>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-sm font-medium text-charcoal">Costs in Sri Lanka</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <MoneyField id="pc-purchase" label="Purchase / cost price" amount={purchase.amount} currency={purchase.currency} onAmount={(v) => setPurchase({ ...purchase, amount: v })} onCurrency={(c) => setPurchase({ ...purchase, currency: c })} />
            <MoneyField id="pc-cutting" label="Cutting & polishing" amount={cutting.amount} currency={cutting.currency} onAmount={(v) => setCutting({ ...cutting, amount: v })} onCurrency={(c) => setCutting({ ...cutting, currency: c })} />
            <MoneyField id="pc-cert" label="Certificate" amount={certificate.amount} currency={certificate.currency} onAmount={(v) => setCertificate({ ...certificate, amount: v })} onCurrency={(c) => setCertificate({ ...certificate, currency: c })} />
            <MoneyField id="pc-pack" label="Packing" amount={packing.amount} currency={packing.currency} onAmount={(v) => setPacking({ ...packing, amount: v })} onCurrency={(c) => setPacking({ ...packing, currency: c })} />
            <MoneyField id="pc-other" label="Other local costs" amount={otherLocal.amount} currency={otherLocal.currency} onAmount={(v) => setOtherLocal({ ...otherLocal, amount: v })} onCurrency={(c) => setOtherLocal({ ...otherLocal, currency: c })} />
            <div>
              <Label htmlFor="pc-ngja">NGJA export fee</Label>
              <label className="flex items-center gap-2 text-xs text-charcoal/70">
                <input type="checkbox" checked={!ngjaManual} onChange={(e) => setNgjaManual(!e.target.checked)} className="accent-gold" /> Work it out (2021 gazette bands)
              </label>
              {ngjaManual && <Input id="pc-ngja" type="number" min="0" value={ngjaLkr} onChange={(e) => setNgjaLkr(e.target.value)} placeholder="Rs" className="mt-1" />}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-sm font-medium text-charcoal">Getting it there</p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-charcoal/80">
            <label className="flex items-center gap-2"><input type="radio" checked={mode === "COURIER"} onChange={() => chooseMode("COURIER")} className="accent-gold" /> Courier / air cargo</label>
            <label className="flex items-center gap-2"><input type="radio" checked={mode === "HAND_CARRY"} onChange={() => chooseMode("HAND_CARRY")} className="accent-gold" /> Hand-carry (trip)</label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {mode === "COURIER" ? (
              <NumField id="pc-freight" label="Courier charge (USD)" value={freight} onChange={setFreight} />
            ) : (
              <>
                <NumField id="pc-air" label="Return airfare (USD)" value={airfare} onChange={setAirfare} hint={dest?.cheapestFareUsd ? `Cheapest one-way seen: ${formatPrice(dest.cheapestFareUsd)}` : "No fare data yet"} />
                <NumField id="pc-hotel" label="Hotel (USD)" value={hotel} onChange={setHotel} />
                <NumField id="pc-trip-other" label="Booth & other (USD)" value={tripOther} onChange={setTripOther} />
                <NumField id="pc-carried" label="Items carried" value={carried} onChange={setCarried} step="1" hint="Trip costs are shared across them" />
              </>
            )}
            <NumField id="pc-ins" label="Insurance (% of value)" value={insurance} onChange={setInsurance} />
          </div>
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-sm font-medium text-charcoal">At the destination</p>
          {unverified && <p className="mt-1 text-xs text-amber-800">These rates are unverified desk research — confirm them on the country page before relying on them.</p>}
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-charcoal/80">
            <label className="flex items-center gap-2"><input type="radio" checked={importPaidBy === "BUYER"} onChange={() => setImportPaidBy("BUYER")} className="accent-gold" /> Buyer pays import duty &amp; VAT</label>
            <label className="flex items-center gap-2"><input type="radio" checked={importPaidBy === "SELLER"} onChange={() => setImportPaidBy("SELLER")} className="accent-gold" /> I pay them (hand-carry, delivered duty paid)</label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumField id="pc-duty" label="Import duty (%)" value={dutyPct} onChange={setDutyPct} />
            <NumField id="pc-extra" label="Extra duty (%)" value={extraPct} onChange={setExtraPct} />
            <NumField id="pc-vat" label="VAT / GST (%)" value={vatPct} onChange={setVatPct} />
            <div>
              <Label htmlFor="pc-base">Duty charged on</Label>
              <select id="pc-base" value={dutyBase} onChange={(e) => setDutyBase(e.target.value as "CIF" | "FOB")} className={selectClass}>
                <option value="CIF">CIF</option>
                <option value="FOB">FOB</option>
              </select>
            </div>
            {importPaidBy === "SELLER" && (
              <>
                <NumField id="pc-broker" label="Customs agent, this job (USD)" value={broker} onChange={setBroker} />
                <label className="flex items-end gap-2 pb-2 text-sm text-charcoal/75">
                  <input type="checkbox" checked={vatRecoverable} onChange={(e) => setVatRecoverable(e.target.checked)} className="accent-gold" /> I can reclaim the VAT
                </label>
              </>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-sm font-medium text-charcoal">The sale</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumField id="pc-sale" label="Sale price" value={salePrice} onChange={setSalePrice} />
            <div>
              <Label htmlFor="pc-salecur">Currency</Label>
              <select id="pc-salecur" value={saleCurrency} onChange={(e) => setSaleCurrency(e.target.value)} className={selectClass}>
                {[...new Set(["USD", dest?.currency ?? "USD", "LKR"])].filter((c) => c in fx).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <NumField id="pc-fee" label="Payment fees (%)" value={paymentFee} onChange={setPaymentFee} />
            <NumField id="pc-comm" label="Commission (%)" value={commission} onChange={setCommission} />
          </div>
        </section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          {!ready ? (
            <p className="text-sm text-charcoal/60">Enter a sale price to see the result.</p>
          ) : (
            <>
              <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium", verdictStyle[result.verdict])}>
                <VerdictIcon size={16} aria-hidden />
                {result.verdict === "PROFIT" ? "Profitable" : result.verdict === "THIN" ? "Thin margin" : "Loses money"}
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-charcoal/65">Sale</dt><dd className="text-charcoal">{formatPrice(result.saleUsd)}</dd></div>
                <div className="flex justify-between"><dt className="text-charcoal/65">Your costs</dt><dd className="text-charcoal">−{formatPrice(result.totalCostUsd)}</dd></div>
                <div className="flex justify-between border-t border-border-subtle pt-1.5 font-medium"><dt className="text-charcoal">Margin</dt><dd className={result.marginUsd < 0 ? "text-red-700" : "text-charcoal"}>{formatPrice(result.marginUsd)} ({result.marginPct}%)</dd></div>
                <div className="flex justify-between"><dt className="text-charcoal/65">Break-even price</dt><dd className="text-charcoal">{Number.isFinite(result.breakEvenSaleUsd) ? formatPrice(result.breakEvenSaleUsd) : "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-charcoal/65">Buyer pays in total</dt><dd className="text-charcoal">{formatPrice(result.buyerLandedUsd)}</dd></div>
              </dl>
              <p className="mt-3 text-xs font-medium uppercase tracking-wide text-charcoal/55">Costs</p>
              <ul className="mt-1 space-y-1 text-xs">
                {result.costs.map((c) => (
                  <li key={c.label} className="flex justify-between gap-2"><span className="text-charcoal/70">{c.label}</span><span className="text-charcoal">{formatPrice(c.usd)}</span></li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-charcoal/60">
                If the rupee moves 5%: margin {formatPrice(result.sensitivity.rupeeStronger5)} (stronger) to {formatPrice(result.sensitivity.rupeeWeaker5)} (weaker).
              </p>
              <p className="mt-2 text-[11px] text-charcoal/50">
                At USD 1 = {fx.LKR?.label ?? "—"}{saleCurrency !== "USD" && saleCurrency !== "LKR" ? ` · USD 1 = ${fx[saleCurrency]?.label}` : ""}. A planning figure, not customs advice.
              </p>
            </>
          )}
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <Label htmlFor="pc-name">Save as</Label>
          <Input id="pc-name" value={sheetName} onChange={(e) => setSheetName(e.target.value)} placeholder="G-000123 → Japan" />
          <Button type="button" size="sm" variant="gold" className="mt-3" disabled={pending || !ready} onClick={save}>{pending ? "Saving..." : "Save this check"}</Button>
          {notice && <p className="mt-2 text-xs text-emerald-800">{notice}</p>}
          <FieldError className="mt-2">{error ?? undefined}</FieldError>
        </div>
      </aside>
    </div>
  );
}
