"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { searchAvailableCatalogItems, type CatalogSearchResult } from "@/actions/manual-sale";
import { cancelScheduledMemoAction, createMemoAction, returnMemoItemsAction, sellMemoItemAction, startMemoAction } from "@/actions/promoter-memos";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { EmailLanguageSelect } from "@/components/admin/EmailLanguageSelect";
import { formatPrice } from "@/lib/utils";
import type { Market } from "@/lib/market-shared";

export interface MemoItemRow {
  id: string;
  label: string;
  description: string | null;
  value: number | null;
  listed: boolean;
  status: "OUT" | "RETURNED" | "SOLD";
  salePrice: number | null;
  orderId: string | null;
}

export interface MemoRow {
  id: string;
  number: string;
  market: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  note: string | null;
  dueBack: string | null;
  /** The last overdue reminder emailed to the promoter. */
  lastReminderAt?: string | null;
  createdAt: string;
  /** Planned for a later day: the day it goes out ("2027-01-15"), while not yet out. */
  goesOutOn?: string | null;
  /** When it went out; null while scheduled. */
  wentOutAt?: string | null;
  cancelledAt?: string | null;
  items: MemoItemRow[];
}

type DraftItem =
  | { key: string; kind: "gemstone" | "jewelry"; id: string; variantId?: string; label: string; value: string }
  | { key: string; kind: "unlisted"; label: string; description: string; value: string };

const currencyOf = (market: string) => (market === "lk" ? "LKR" : "USD");
const isScheduled = (m: MemoRow) => m.wentOutAt === null && !m.cancelledAt;
/** A Sri Lanka day kept as "2027-01-15", shown without a time-zone shift. */
const dayLabel = (day: string, locale: string) => new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, { timeZone: "UTC" });

/** Items out with a promoter, on their admin page: record a new memo, and
 * mark what comes back or sells (lib/promoter-memos.ts). */
export function PromoterMemos({ promoterId, memos }: { promoterId: string; memos: MemoRow[] }) {
  const t = useTranslations("admin.salesReferrals.memo");
  const [adding, setAdding] = useState(false);
  // Scheduled lists first, soonest first, then what's out now.
  const scheduled = memos.filter((m) => isScheduled(m) && m.items.some((i) => i.status === "OUT")).sort((a, b) => (a.goesOutOn ?? "").localeCompare(b.goesOutOn ?? ""));
  const open = [...scheduled, ...memos.filter((m) => !isScheduled(m) && m.items.some((i) => i.status === "OUT"))];
  const closed = memos.filter((m) => !m.items.some((i) => i.status === "OUT"));

  return (
    <div id="items-out" className="mt-6 scroll-mt-24 rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("heading")}</p>
        {!adding && (
          <Button type="button" size="sm" variant="gold" onClick={() => setAdding(true)}>
            {t("new")}
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>
      {adding && <NewMemoForm promoterId={promoterId} onDone={() => setAdding(false)} />}
      {memos.length === 0 && !adding && <p className="mt-3 text-sm text-charcoal/55">{t("none")}</p>}
      <div className="mt-4 space-y-4">
        {open.map((m) => (
          <MemoCard key={m.id} promoterId={promoterId} memo={m} />
        ))}
        {closed.length > 0 && (
          <details className="rounded-lg border border-border-subtle p-3">
            <summary className="cursor-pointer text-sm text-charcoal/70">{t("closed", { count: closed.length })}</summary>
            <div className="mt-3 space-y-4">
              {closed.map((m) => (
                <MemoCard key={m.id} promoterId={promoterId} memo={m} />
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

function NewMemoForm({ promoterId, onDone }: { promoterId: string; onDone: () => void }) {
  const t = useTranslations("admin.salesReferrals.memo");
  const stores = useTranslations("admin.store");
  const router = useRouter();
  const { pending, error, setError, run } = useAdminAction();
  const [market, setMarket] = useState<Market>("intl");
  const [customerEmail, setCustomerEmail] = useState("");
  const [items, setItems] = useState<DraftItem[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogSearchResult[]>([]);
  const [unlisted, setUnlisted] = useState({ label: "", description: "", value: "" });
  // Today in Sri Lanka, the earliest day a list can go out.
  const [today] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }));
  const [goesOutOn, setGoesOutOn] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const mine = ++requestId.current;
    const timer = setTimeout(() => {
      searchAvailableCatalogItems(market, q).then((found) => {
        if (mine === requestId.current) setResults(found);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, market]);

  const visible = query.trim().length < 2 ? [] : results;

  function addListed(r: CatalogSearchResult, variant?: CatalogSearchResult["variants"][number]) {
    const key = variant ? `variant:${variant.id}` : `${r.kind}:${r.id}`;
    const price = variant ? (variant.price ?? r.price) : r.price;
    const label = variant ? `${r.name} — ${variant.label}` : r.name;
    setItems((prev) => (prev.some((i) => i.key === key) ? prev : [...prev, { key, kind: r.kind, id: r.id, variantId: variant?.id, label, value: price != null ? String(price) : "" }]));
  }

  function addUnlisted() {
    if (!unlisted.label.trim()) return;
    setItems((prev) => [...prev, { key: `u:${Date.now()}`, kind: "unlisted", ...unlisted }]);
    setUnlisted({ label: "", description: "", value: "" });
  }

  function submit(formData: FormData) {
    if (items.length === 0) {
      setError(t("errors.noItems"));
      return;
    }
    formData.set("market", market);
    formData.set(
      "items",
      JSON.stringify(
        items.map((i) =>
          i.kind === "unlisted" ? { label: i.label, description: i.description, value: i.value } : i.kind === "gemstone" ? { gemstoneId: i.id, value: i.value } : { jewelryId: i.id, jewelryVariantId: i.variantId, value: i.value },
        ),
      ),
    );
    run(() => createMemoAction(promoterId, formData), () => {
      onDone();
      router.refresh();
    }, goesOutOn > today ? t("scheduledSaved") : t("recorded"));
  }

  return (
    <form action={submit} className="mt-4 space-y-5 rounded-lg border border-border-subtle p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="memo-market">{t("store")}</Label>
          <Select
            id="memo-market"
            value={market}
            onChange={(e) => {
              setMarket(e.target.value as Market);
              setItems((prev) => prev.filter((i) => i.kind === "unlisted"));
              setResults([]);
            }}
          >
            <option value="intl">{stores("intl")}</option>
            <option value="lk">{stores("lk")}</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="memo-goes">{t("goesOutOn")}</Label>
          <Input id="memo-goes" name="goesOutOn" type="date" min={today} value={goesOutOn} onChange={(e) => setGoesOutOn(e.target.value)} />
          <p className="mt-1 text-xs text-charcoal/55">{goesOutOn > today ? t("goesOutLater") : t("goesOutToday")}</p>
        </div>
        <div>
          <Label htmlFor="memo-due">{t("dueBack")}</Label>
          <Input id="memo-due" name="dueBack" type="date" min={goesOutOn || today} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="memo-customer">{t("customerName")}</Label>
          <Input id="memo-customer" name="customerName" required />
        </div>
        <div>
          <Label htmlFor="memo-email">{t("customerEmail")}</Label>
          <Input id="memo-email" name="customerEmail" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="memo-phone">{t("customerPhone")}</Label>
          <Input id="memo-phone" name="customerPhone" type="tel" />
        </div>
        {customerEmail.trim() && (
          <div className="sm:col-span-3 sm:max-w-xs">
            <EmailLanguageSelect id="memo-locale" name="customerLocale" hint={t("emailLanguageHint")} />
          </div>
        )}
      </div>

      <div>
        <p className="text-sm font-medium text-charcoal">{t("items")}</p>
        <Label htmlFor="memo-search" className="mt-2">{t("listed")}</Label>
        <Input id="memo-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchPlaceholder")} />
        {visible.length > 0 && (
          <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {visible.map((r) => (
              <li key={`${r.kind}:${r.id}`} className="px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span>{r.name}</span>
                  {r.variants.length > 0 ? (
                    <span className="text-xs text-charcoal/50">{t("pickOption")}</span>
                  ) : (
                    <Button type="button" size="sm" variant="outline" onClick={() => addListed(r)}>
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
                        onClick={() => addListed(r, v)}
                      >
                        {v.label}
                        {v.price != null && ` · ${formatPrice(v.price, currencyOf(market))}`}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-sm text-charcoal/70">{t("unlisted")}</p>
        <div className="mt-1 grid gap-2 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
          <Input aria-label={t("unlistedLabel")} placeholder={t("unlistedLabel")} value={unlisted.label} onChange={(e) => setUnlisted({ ...unlisted, label: e.target.value })} />
          <Input aria-label={t("unlistedDescription")} placeholder={t("unlistedDescription")} value={unlisted.description} onChange={(e) => setUnlisted({ ...unlisted, description: e.target.value })} />
          <Input aria-label={t("value")} placeholder={t("value")} type="number" min={0} step="any" value={unlisted.value} onChange={(e) => setUnlisted({ ...unlisted, value: e.target.value })} />
          <Button type="button" size="sm" variant="outline" disabled={!unlisted.label.trim()} onClick={addUnlisted}>
            {t("add")}
          </Button>
        </div>

        {items.length > 0 && (
          <ul className="mt-4 space-y-2">
            {items.map((i) => (
              <li key={i.key} className="flex flex-wrap items-center gap-2 rounded-lg bg-ivory-soft px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  {i.label}
                  <span className="ml-2 text-xs text-charcoal/50">{i.kind === "unlisted" ? t("unlistedTag") : t("listedTag")}</span>
                </span>
                <span className="text-xs text-charcoal/60">{currencyOf(market)}</span>
                <Input
                  aria-label={t("value")}
                  type="number"
                  min={0}
                  step="any"
                  value={i.value}
                  onChange={(e) => setItems((prev) => prev.map((x) => (x.key === i.key ? { ...x, value: e.target.value } : x)))}
                  className="w-28"
                />
                <button type="button" onClick={() => setItems((prev) => prev.filter((x) => x.key !== i.key))} className="text-xs text-red-700 hover:underline">
                  {t("remove")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <Label htmlFor="memo-note">{t("note")}</Label>
        <Textarea id="memo-note" name="note" rows={2} />
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="gold" disabled={pending}>
          {pending ? t("recording") : goesOutOn > today ? t("schedule") : t("record")}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

function MemoCard({ promoterId, memo }: { promoterId: string; memo: MemoRow }) {
  const t = useTranslations("admin.salesReferrals.memo");
  const locale = useLocale();
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const [selected, setSelected] = useState<string[]>([]);
  const [selling, setSelling] = useState<string | null>(null);
  const currency = currencyOf(memo.market);
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale);
  const confirm = useConfirm();
  const scheduled = isScheduled(memo);
  const overdue = !scheduled && memo.dueBack && new Date(memo.dueBack) < new Date() && memo.items.some((i) => i.status === "OUT");

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="rounded-lg border border-border-subtle p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-charcoal">
          {memo.number} · {memo.customerName}
        </p>
        <p className={`text-xs ${overdue ? "font-medium text-red-700" : "text-charcoal/60"}`}>
          {memo.cancelledAt ? (
            <span className="font-medium">{t("cancelledOn", { date: date(memo.cancelledAt) })}</span>
          ) : scheduled && memo.goesOutOn ? (
            <span className="rounded-full bg-gold/15 px-2 py-0.5 font-medium text-gold-deep">{t("scheduledFor", { date: dayLabel(memo.goesOutOn, locale) })}</span>
          ) : (
            t("outOn", { date: date(memo.wentOutAt ?? memo.createdAt) })
          )}
          {memo.dueBack && ` · ${overdue ? t("overdue", { date: date(memo.dueBack) }) : t("dueOn", { date: date(memo.dueBack) })}`}
          {overdue && memo.lastReminderAt && ` · ${t("reminded", { date: date(memo.lastReminderAt) })}`}
        </p>
      </div>
      {(memo.customerEmail || memo.customerPhone) && <p className="text-xs text-charcoal/55">{[memo.customerEmail, memo.customerPhone].filter(Boolean).join(" · ")}</p>}
      {memo.note && <p className="mt-1 text-xs text-charcoal/60">{memo.note}</p>}

      <ul className="mt-3 space-y-2">
        {memo.items.map((item) => (
          <li key={item.id} className="rounded-md bg-ivory-soft px-3 py-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {item.status === "OUT" && !scheduled && (
                <input type="checkbox" aria-label={item.label} checked={selected.includes(item.id)} onChange={() => toggle(item.id)} className="accent-gold" />
              )}
              <span className="min-w-0 flex-1">
                {item.label}
                {item.description && <span className="text-charcoal/55"> — {item.description}</span>}
                <span className="ml-2 text-xs text-charcoal/50">{item.listed ? t("listedTag") : t("unlistedTag")}</span>
              </span>
              <span className="text-xs text-charcoal/70">{item.value != null ? formatPrice(item.value, currency) : "—"}</span>
              <span className="rounded-full bg-charcoal/5 px-2 py-0.5 text-[11px] text-charcoal/70">
                {item.status === "SOLD" && item.salePrice != null
                  ? t("soldFor", { price: formatPrice(item.salePrice, currency) })
                  : scheduled && item.status === "OUT"
                    ? t("status.HELD")
                    : memo.cancelledAt
                      ? t("status.CANCELLED")
                      : t(`status.${item.status}`)}
              </span>
              {item.status === "OUT" && !scheduled && selling !== item.id && (
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setSelling(item.id)}>
                  {t("markSold")}
                </Button>
              )}
            </div>
            {selling === item.id && (
              <SellForm
                item={item}
                currency={currency}
                pending={pending}
                onCancel={() => setSelling(null)}
                onSubmit={(fd) =>
                  run(() => sellMemoItemAction(promoterId, item.id, fd), () => {
                    setSelling(null);
                    router.refresh();
                  }, t("sold"))
                }
              />
            )}
          </li>
        ))}
      </ul>

      {scheduled && memo.items.some((i) => i.status === "OUT") && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="w-full text-xs text-charcoal/55">{t("scheduledNote")}</p>
          <Button
            type="button"
            size="sm"
            variant="gold"
            disabled={pending}
            onClick={async () => {
              if (!(await confirm(t("startConfirm", { number: memo.number }), { confirmLabel: t("startNow"), cancelLabel: t("cancel") }))) return;
              run(() => startMemoAction(promoterId, memo.id), () => router.refresh(), t("started"));
            }}
          >
            {t("startNow")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={async () => {
              if (!(await confirm(t("cancelPlanConfirm", { number: memo.number }), { confirmLabel: t("cancelPlan"), cancelLabel: t("keepPlan") }))) return;
              run(() => cancelScheduledMemoAction(promoterId, memo.id), () => router.refresh(), t("planCancelled"));
            }}
          >
            {t("cancelPlan")}
          </Button>
        </div>
      )}
      {!scheduled && memo.items.some((i) => i.status === "OUT") && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="gold"
            disabled={pending || selected.length === 0}
            onClick={() =>
              run(() => returnMemoItemsAction(promoterId, memo.id, selected), () => {
                setSelected([]);
                router.refresh();
              }, t("returned"))
            }
          >
            {t("markReturned", { count: selected.length })}
          </Button>
          <button
            type="button"
            className="text-xs text-gold-deep hover:underline"
            onClick={() => setSelected(memo.items.filter((i) => i.status === "OUT").map((i) => i.id))}
          >
            {t("selectAll")}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

function SellForm({ item, currency, pending, onCancel, onSubmit }: { item: MemoItemRow; currency: string; pending: boolean; onCancel: () => void; onSubmit: (fd: FormData) => void }) {
  const t = useTranslations("admin.salesReferrals.memo");
  const methods = useTranslations("admin.paymentMethod");
  const [method, setMethod] = useState<"CASH" | "WIRE_TRANSFER">("CASH");
  return (
    <form
      className="mt-3 grid gap-2 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
      }}
    >
      <div>
        <Label htmlFor={`sell-price-${item.id}`}>{t("salePrice", { currency })}</Label>
        <Input id={`sell-price-${item.id}`} name="price" type="number" min={0} step="any" required defaultValue={item.value ?? ""} />
      </div>
      <div>
        <Label htmlFor={`sell-method-${item.id}`}>{t("paymentMethod")}</Label>
        <Select id={`sell-method-${item.id}`} name="paymentMethod" value={method} onChange={(e) => setMethod(e.target.value as "CASH" | "WIRE_TRANSFER")}>
          <option value="CASH">{methods("CASH")}</option>
          <option value="WIRE_TRANSFER">{methods("WIRE_TRANSFER")}</option>
        </Select>
      </div>
      {method === "WIRE_TRANSFER" && item.listed && (
        <>
          <div>
            <Label htmlFor={`sell-ref-${item.id}`}>{t("reference")}</Label>
            <Input id={`sell-ref-${item.id}`} name="paymentReference" required />
          </div>
          <div>
            <Label htmlFor={`sell-receipt-${item.id}`}>{t("receipt")}</Label>
            <Input id={`sell-receipt-${item.id}`} name="receipt" type="file" required accept="image/*,application/pdf" />
          </div>
        </>
      )}
      <p className="text-xs text-charcoal/55 sm:col-span-2">{item.listed ? t("listedSaleNote") : t("unlistedSaleNote")}</p>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" variant="gold" disabled={pending}>
          {t("confirmSold")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
