"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Truck, X } from "lucide-react";
import { bulkShipOrdersAction } from "@/actions/orders";
import { RowSelectionProvider, RowCheckbox, SelectAllCheckbox, SelectionBar, useRowSelection } from "@/components/admin/RowSelection";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { toast } from "@/lib/admin-toast";

/** A row of the orders list that can be shipped (paid, with an address). */
export interface ShippableOrder {
  id: string;
  orderNumber: string;
  customer: string;
  shipTo: string;
}

const CARRIER_KEY = "admin-last-carrier";

export function OrderShipSelection({ items, children }: { items: ShippableOrder[]; children: React.ReactNode }) {
  return <RowSelectionProvider items={items}>{children}</RowSelectionProvider>;
}

export function OrderRowCheckbox({ id, orderNumber }: { id: string; orderNumber: string }) {
  const t = useTranslations("admin.orders.bulk");
  return <RowCheckbox id={id} label={t("selectRow", { order: orderNumber })} />;
}

export const OrderSelectAll = SelectAllCheckbox;

/** While paid orders are ticked: "N selected · Ship selected". */
export function OrderShipBar() {
  const t = useTranslations("admin.orders.bulk");
  const tb = useTranslations("admin.catalog.bulk");
  const { items, selected, clear } = useRowSelection<ShippableOrder>();
  const [open, setOpen] = useState(false);
  const count = selected.size;
  if (count === 0 && !open) return null;
  const chosen = items.filter((o) => selected.has(o.id));

  return (
    <>
      {count > 0 && (
        <SelectionBar label={tb("selected", { count })}>
          <p className="font-medium">{tb("selected", { count })}</p>
          <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-medium text-night hover:bg-gold-soft">
            <Truck className="h-3.5 w-3.5" aria-hidden />
            {t("shipSelected")}
          </button>
          <button type="button" onClick={clear} title={tb("clearHint")} aria-label={tb("clear")} className="rounded-full p-1 text-cream/60 hover:bg-white/10 hover:text-cream">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </SelectionBar>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={t("title", { count: chosen.length })} className="max-w-3xl">
        {open && <BulkShipForm orders={chosen} onClose={() => setOpen(false)} onAllShipped={clear} />}
      </Modal>
    </>
  );
}

interface RowState {
  tracking: string;
  carrier: string;
  url: string;
  error?: string;
}

/**
 * Every ticked order with its own tracking number box. One carrier for all
 * (remembered for next time), with a box per row for an exception. Enter in
 * a tracking box moves to the next one — so a barcode scanner, which ends
 * each scan with Enter, can fill the list label after label.
 */
function BulkShipForm({ orders, onClose, onAllShipped }: { orders: ShippableOrder[]; onClose: () => void; onAllShipped: () => void }) {
  const t = useTranslations("admin.orders.bulk");
  const ts = useTranslations("admin.orders.ship");
  const common = useTranslations("admin.common");
  const translate = useAdminMessage();
  const router = useRouter();
  const [carrier, setCarrier] = useState(() => {
    try {
      return window.localStorage.getItem(CARRIER_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [left, setLeft] = useState(orders);
  const [rows, setRows] = useState<Record<string, RowState>>(() => Object.fromEntries(orders.map((o) => [o.id, { tracking: "", carrier: "", url: "" }])));
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const boxes = useRef<Record<string, HTMLInputElement | null>>({});

  const set = (id: string, patch: Partial<RowState>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch, error: undefined } }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setProblem(null);
    const missingTracking = left.find((o) => !rows[o.id].tracking.trim());
    if (missingTracking) {
      setProblem(t("missingTracking"));
      boxes.current[missingTracking.id]?.focus();
      return;
    }
    if (left.some((o) => !(rows[o.id].carrier.trim() || carrier.trim()))) {
      setProblem(t("missingCarrier"));
      return;
    }
    setPending(true);
    try {
      const results = await bulkShipOrdersAction(
        left.map((o) => ({ orderId: o.id, carrier: (rows[o.id].carrier || carrier).trim(), trackingNumber: rows[o.id].tracking.trim(), trackingUrl: rows[o.id].url.trim() || undefined })),
      );
      try {
        if (carrier.trim()) window.localStorage.setItem(CARRIER_KEY, carrier.trim());
      } catch {
        // Not remembered: no harm.
      }
      const shipped = new Set(results.filter((r) => r.ok).map((r) => r.orderId));
      const failed = results.filter((r) => !r.ok);
      if (shipped.size) {
        toast(t("done", { count: shipped.size }));
        router.refresh();
      }
      if (failed.length === 0) {
        onAllShipped();
        onClose();
        return;
      }
      // Keep only the ones that didn't go, each with its reason.
      setLeft((l) => l.filter((o) => !shipped.has(o.id)));
      setRows((r) => {
        const next = { ...r };
        for (const f of failed) if (next[f.orderId]) next[f.orderId] = { ...next[f.orderId], error: translate(f.error ?? "") || common("failed") };
        return next;
      });
      setProblem(t("someFailed", { count: failed.length }));
    } catch {
      setProblem(common("failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-charcoal/65">{t("intro")}</p>
      <div className="max-w-xs">
        <Label htmlFor="bulk-carrier">{t("carrierAll")}</Label>
        <Input id="bulk-carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder={ts("carrierPlaceholder")} />
      </div>

      <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
        {left.map((o, i) => (
          <li key={o.id} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,11rem)_1fr_9rem_auto] sm:items-start">
            <div className="min-w-0">
              <p className="font-mono text-sm text-charcoal">{o.orderNumber}</p>
              <p className="truncate text-xs text-charcoal/55">{o.customer}</p>
              <p className="truncate text-xs text-charcoal/55">{o.shipTo}</p>
            </div>
            <div>
              <Input
                ref={(el) => {
                  boxes.current[o.id] = el;
                }}
                aria-label={t("trackingFor", { order: o.orderNumber })}
                placeholder={ts("tracking")}
                value={rows[o.id].tracking}
                onChange={(e) => set(o.id, { tracking: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  // Never submits: a scanner's last Enter shouldn't ship the batch.
                  e.preventDefault();
                  boxes.current[left[i + 1]?.id ?? ""]?.focus();
                }}
                className="font-mono"
              />
              <Input
                aria-label={t("urlFor", { order: o.orderNumber })}
                type="url"
                placeholder={t("urlShort")}
                value={rows[o.id].url}
                onChange={(e) => set(o.id, { url: e.target.value })}
                className="mt-1.5 py-1.5 text-xs"
              />
              {rows[o.id].error && <p className="mt-1 text-xs text-red-700">{rows[o.id].error}</p>}
            </div>
            <Input
              aria-label={t("carrierFor", { order: o.orderNumber })}
              placeholder={carrier || ts("carrier")}
              value={rows[o.id].carrier}
              onChange={(e) => set(o.id, { carrier: e.target.value })}
              title={t("carrierOwn")}
            />
            <button
              type="button"
              onClick={() => setLeft((l) => l.filter((x) => x.id !== o.id))}
              aria-label={t("leaveOut", { order: o.orderNumber })}
              title={t("leaveOut", { order: o.orderNumber })}
              className="justify-self-end rounded-full p-1.5 text-charcoal/45 hover:bg-charcoal/5 hover:text-charcoal"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-charcoal/55">{t("scanHint")}</p>

      <FieldError>{problem ?? undefined}</FieldError>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>{common("cancel")}</Button>
        <Button type="submit" variant="gold" disabled={pending || left.length === 0}>
          {pending ? t("shipping") : t("submit", { count: left.length })}
        </Button>
      </div>
    </form>
  );
}
