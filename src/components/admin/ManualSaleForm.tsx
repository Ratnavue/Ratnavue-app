"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { EmailLanguageSelect } from "@/components/admin/EmailLanguageSelect";
import { searchAvailableCatalogItems, findCustomerByEmail, createManualSaleOrderAction, type CatalogSearchResult } from "@/actions/manual-sale";
import { Input, Label, Select, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { formatPrice } from "@/lib/utils";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

interface Line {
  key: string;
  kind: "gemstone" | "jewelry";
  gemstoneId?: string;
  jewelryId?: string;
  jewelryVariantId?: string;
  label: string;
  unitPrice: number;
}

type Market = "intl" | "lk";

export function ManualSaleForm() {
  const t = useTranslations("admin.orders.manual");
  const common = useTranslations("admin.common");
  const methods = useTranslations("admin.paymentMethod");
  const stores = useTranslations("admin.store");
  const message = useAdminMessage();
  const router = useRouter();
  const [market, setMarket] = useState<Market>("intl");
  const currency = market === "lk" ? "LKR" : "USD";

  // A registered customer (looked up by email) or a walk-in buyer whose
  // name, phone and email are all optional.
  const [customerMode, setCustomerMode] = useState<"registered" | "walk-in">("registered");
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  // Blank = paid in full.
  const [amountPaid, setAmountPaid] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customer, setCustomer] = useState<{ id: string; name: string | null; email: string } | null>(null);
  const [customerChecked, setCustomerChecked] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);

  const [itemQuery, setItemQuery] = useState("");
  const [results, setResults] = useState<CatalogSearchResult[]>([]);
  // Which "market:query" `results` actually reflects — lets "searching" be
  // derived during render instead of its own setState called synchronously
  // from an effect body (same pattern as HeaderSearch's suggestionsFor).
  const [resultsFor, setResultsFor] = useState("");
  const [lines, setLines] = useState<Line[]>([]);

  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "WIRE_TRANSFER">("CASH");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const requestIdRef = useRef(0);

  function handleMarketChange(next: Market) {
    setMarket(next);
    setLines([]);
    setResults([]);
    setItemQuery("");
  }

  async function handleLookupCustomer() {
    setLookingUp(true);
    setCustomerChecked(false);
    try {
      const found = await findCustomerByEmail(customerEmail);
      setCustomer(found);
    } finally {
      setLookingUp(false);
      setCustomerChecked(true);
    }
  }

  const trimmedQuery = itemQuery.trim();
  const queryKey = `${market}:${trimmedQuery}`;

  useEffect(() => {
    if (trimmedQuery.length < 2) return;
    const thisRequestId = ++requestIdRef.current;
    const timer = setTimeout(() => {
      searchAvailableCatalogItems(market, trimmedQuery).then((found) => {
        // Ignore a stale response that resolved after a newer keystroke's
        // request — otherwise a slow early request can overwrite a faster
        // later one's results.
        if (thisRequestId === requestIdRef.current) {
          setResults(found);
          setResultsFor(queryKey);
        }
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [trimmedQuery, market, queryKey]);

  const searching = trimmedQuery.length >= 2 && resultsFor !== queryKey;
  // A query shrunk back below 2 chars has nothing to show.
  const visibleResults = trimmedQuery.length < 2 ? [] : results;

  function addLine(line: Line) {
    setLines((prev) => (prev.some((l) => l.key === line.key) ? prev : [...prev, line]));
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }

  function updatePrice(key: string, price: number) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, unitPrice: price } : l)));
  }

  async function handleSubmit(formData: FormData) {
    setError(null);
    if (customerMode === "registered" && !customer) {
      setError(t("selectCustomer"));
      return;
    }
    if (lines.length === 0) {
      setError(t("addItem"));
      return;
    }
    formData.set("customerMode", customerMode);
    formData.set("customerUserId", customerMode === "registered" && customer ? customer.id : "");
    formData.set("buyerName", buyerName);
    formData.set("buyerPhone", buyerPhone);
    formData.set("buyerEmail", buyerEmail);
    formData.set("amountPaid", amountPaid);
    formData.set("market", market);
    formData.set(
      "items",
      JSON.stringify(lines.map((l) => ({ gemstoneId: l.gemstoneId, jewelryId: l.jewelryId, jewelryVariantId: l.jewelryVariantId, unitPrice: l.unitPrice }))),
    );
    setPending(true);
    try {
      const result = await createManualSaleOrderAction(formData);
      if (!result.ok) setError(message(result.error));
      else if (result.redirectTo) router.push(result.redirectTo);
    } catch {
      setError(common("failed"));
    } finally {
      setPending(false);
    }
  }

  const total = lines.reduce((sum, l) => sum + l.unitPrice, 0);
  const paidNow = amountPaid.trim() === "" ? total : Number(amountPaid);
  const payingNow = !(paidNow <= 0);
  const leftOwing = Math.max(0, Math.round((total - (Number.isFinite(paidNow) ? paidNow : 0)) * 100) / 100);

  return (
    <form ref={formRef} action={handleSubmit} className="max-w-2xl space-y-8">
      <section>
        <Label htmlFor="ms-market">{t("store")}</Label>
        <Select id="ms-market" value={market} onChange={(e) => handleMarketChange(e.target.value as Market)}>
          <option value="intl">{stores("intl")}</option>
          <option value="lk">{stores("lk")}</option>
        </Select>
      </section>

      <section>
        <p className="mb-2 text-sm font-medium text-charcoal">{t("customer")}</p>
        <div className="mb-3 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-charcoal/75">
            <input type="radio" name="customerModeChoice" checked={customerMode === "registered"} onChange={() => setCustomerMode("registered")} className="accent-gold" />
            {t("registered")}
          </label>
          <label className="flex items-center gap-2 text-sm text-charcoal/75">
            <input type="radio" name="customerModeChoice" checked={customerMode === "walk-in"} onChange={() => setCustomerMode("walk-in")} className="accent-gold" />
            {t("walkIn")}
          </label>
        </div>

        {customerMode === "walk-in" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="ms-buyer-name">{t("name")}</Label>
              <Input id="ms-buyer-name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder={t("namePlaceholder")} />
            </div>
            <div>
              <Label htmlFor="ms-buyer-phone">{t("phone")}</Label>
              <Input id="ms-buyer-phone" type="tel" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ms-buyer-email">{t("email")}</Label>
              <Input id="ms-buyer-email" type="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} placeholder={t("emailPlaceholder")} />
            </div>
            {buyerEmail.trim() && (
              <div className="sm:col-span-3 sm:max-w-xs">
                <EmailLanguageSelect id="ms-buyer-locale" name="buyerLocale" hint={t("emailLanguageHint")} />
              </div>
            )}
            <p className="text-xs text-charcoal/55 sm:col-span-3">{t("walkInNote")}</p>
          </div>
        ) : (
        <>
        <Label htmlFor="ms-customer-email">{t("customerEmail")}</Label>
        <div className="flex gap-2">
          <Input
            id="ms-customer-email"
            type="email"
            value={customerEmail}
            onChange={(e) => {
              setCustomerEmail(e.target.value);
              setCustomer(null);
              setCustomerChecked(false);
            }}
            placeholder="customer@example.com"
          />
          <Button type="button" variant="outline" size="sm" className="shrink-0 whitespace-nowrap" disabled={!customerEmail || lookingUp} onClick={handleLookupCustomer}>
            {lookingUp ? t("lookingUp") : t("lookUp")}
          </Button>
        </div>
        {customerChecked && customer && (
          <p className="mt-1.5 text-xs text-emerald-700">{t("found", { name: customer.name ?? customer.email, email: customer.email })}</p>
        )}
        {customerChecked && !customer && (
          <p className="mt-1.5 text-xs text-red-700">{t("notFound")}</p>
        )}
        </>
        )}
      </section>

      <section>
        <Label htmlFor="ms-item-search">{t("addItems")}</Label>
        <Input id="ms-item-search" value={itemQuery} onChange={(e) => setItemQuery(e.target.value)} placeholder={t("searchPlaceholder")} />
        {searching && <p className="mt-1.5 text-xs text-charcoal/50">{t("searching")}</p>}
        {!searching && trimmedQuery.length >= 2 && visibleResults.length === 0 && (
          <p className="mt-1.5 text-xs text-charcoal/50">{t("noMatches")}</p>
        )}
        {visibleResults.length > 0 && (
          <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {visibleResults.map((r) => (
              <li key={`${r.kind}-${r.id}`} className="p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-charcoal">
                    {r.name} {r.price != null && <span className="text-charcoal/50">· {formatPrice(r.price, currency)}</span>}
                  </span>
                  {r.variants.length === 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => addLine({ key: `${r.kind}-${r.id}`, kind: r.kind, gemstoneId: r.kind === "gemstone" ? r.id : undefined, jewelryId: r.kind === "jewelry" ? r.id : undefined, label: r.name, unitPrice: r.price ?? 0 })}
                    >
                      {t("add")}
                    </Button>
                  )}
                </div>
                {r.variants.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {r.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="rounded-full border border-border-subtle px-3 py-1 text-xs text-charcoal/80 hover:border-gold"
                        onClick={() => addLine({ key: `variant-${v.id}`, kind: "jewelry", jewelryId: r.id, jewelryVariantId: v.id, label: `${r.name} — ${v.label}`, unitPrice: v.price ?? r.price ?? 0 })}
                      >
                        {v.label}{v.price != null && ` · ${formatPrice(v.price, currency)}`}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("inSale")}</p>
        {lines.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/50">{t("noItems")}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {lines.map((l) => (
              <li key={l.key} className="flex items-center gap-3 rounded-lg border border-border-subtle bg-surface px-3 py-2">
                <span className="flex-1 text-sm text-charcoal">{l.label}</span>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={l.unitPrice}
                  onChange={(e) => updatePrice(l.key, Number(e.target.value))}
                  className="w-32"
                />
                <button type="button" className="text-xs text-red-700 underline" onClick={() => removeLine(l.key)}>{t("remove")}</button>
              </li>
            ))}
          </ul>
        )}
        {lines.length > 0 && <p className="mt-2 text-right text-sm font-medium text-charcoal">{t("total", { amount: formatPrice(total, currency) })}</p>}
      </section>

      <section>
        <p className="mb-2 text-sm font-medium text-charcoal">{t("payment")}</p>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm text-charcoal/75">
            <input type="radio" name="paymentMethodChoice" checked={paymentMethod === "CASH"} onChange={() => setPaymentMethod("CASH")} className="accent-gold" />
            {methods("CASH")}
          </label>
          <label className="flex items-center gap-2 text-sm text-charcoal/75">
            <input type="radio" name="paymentMethodChoice" checked={paymentMethod === "WIRE_TRANSFER"} onChange={() => setPaymentMethod("WIRE_TRANSFER")} className="accent-gold" />
            {methods("WIRE_TRANSFER")}
          </label>
        </div>
        <input type="hidden" name="paymentMethod" value={paymentMethod} />

        <div className="mt-3 max-w-xs">
          <Label htmlFor="ms-amount-paid">{t("amountPaid", { currency })}</Label>
          <Input
            id="ms-amount-paid"
            type="number"
            step="0.01"
            min="0"
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value)}
            placeholder={lines.length > 0 ? t("paidInFullWithTotal", { total: String(total) }) : t("paidInFull")}
          />
          {lines.length > 0 && leftOwing > 0 && (
            <p className="mt-1 text-xs text-amber-800">
              {t("leftOwing", { amount: formatPrice(leftOwing, currency) })}
            </p>
          )}
        </div>

        {paymentMethod === "WIRE_TRANSFER" && payingNow && (
          <div className="mt-3 space-y-3">
            <div>
              <Label htmlFor="ms-reference">{t("reference")}</Label>
              <Input id="ms-reference" name="paymentReference" required placeholder={t("referencePlaceholder")} />
            </div>
            <div>
              <Label htmlFor="ms-receipt">{t("receipt")}</Label>
              <input id="ms-receipt" name="receipt" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required className="block w-full text-sm" />
            </div>
          </div>
        )}
      </section>

      <FieldError>{error ?? undefined}</FieldError>

      <Button type="submit" variant="gold" disabled={pending}>
        {pending ? t("recording") : t("submit")}
      </Button>
    </form>
  );
}
