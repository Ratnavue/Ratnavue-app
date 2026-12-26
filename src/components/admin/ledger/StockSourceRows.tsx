"use client";

import { useTranslations } from "next-intl";
import { Input, Select } from "@/components/ui/Field";
import { AddRow, RemoveRow } from "@/components/admin/ledger/shared";
import { blankSource, formatQuantity, quantityProblem, sourcesCost, type SourceRow, type StockOption } from "@/lib/stock-shared";
import { ledgerMoney } from "@/lib/trade-shared";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** Picks stones out of stock: lot, then item, then how many pieces or carats.
 * Shows what each line costs and what's left to take. */
export function StockSourceRows({ stock, rows, onChange, currency, lkrPerUsd }: {
  stock: StockOption[];
  rows: SourceRow[];
  onChange: (rows: SourceRow[]) => void;
  currency: "LKR" | "USD";
  lkrPerUsd: number | null;
}) {
  const t = useTranslations("admin.ledger.stockRows");
  const message = useAdminMessage();
  const lots = [...new Map(stock.map((s) => [s.lotId, s.lotLabel]))];
  if (stock.length === 0 && rows.length === 0) return <p className="text-sm text-charcoal/65">{t("empty")}</p>;
  const cost = (v: number | null) => (v === null ? t("notKnown") : ledgerMoney(v, currency));

  return (
    <div>
      <div className="space-y-3">
        {rows.map((row, i) => {
          const set = (next: SourceRow) => onChange(rows.map((r, j) => (j === i ? next : r)));
          const items = stock.filter((s) => s.lotId === row.lotId);
          const item = items.find((s) => s.id === row.itemId);
          // The same item can be on two lines: together they can't exceed it.
          const taken = rows.filter((r) => r.itemId === row.itemId).reduce((n, r) => n + (Number(r.quantity) || 0), 0);
          const problem = item && taken > 0 ? quantityProblem(item, taken, item.available) : null;
          const line = sourcesCost([row], stock, currency, lkrPerUsd);
          return (
            <div key={i}>
              <div className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_1fr_8rem_auto]">
                <div className="col-span-2 sm:col-span-1">
                  <Select
                    aria-label={t("lot", { n: i + 1 })}
                    placeholder={t("chooseLot")}
                    value={row.lotId}
                    onChange={(e) => {
                      const inLot = stock.filter((s) => s.lotId === e.target.value);
                      set({ ...row, lotId: e.target.value, itemId: inLot.length === 1 ? inLot[0].id : "" });
                    }}
                  >
                    {lots.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </Select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <Select aria-label={t("stones", { n: i + 1 })} placeholder={row.lotId ? t("chooseStones") : t("chooseLotFirst")} disabled={!row.lotId} value={row.itemId} onChange={(e) => set({ ...row, itemId: e.target.value })}>
                    {items.map((s) => <option key={s.id} value={s.id}>{`${s.name} (${formatQuantity(s.available, s.unit)})`}</option>)}
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Input aria-label={t("quantity", { n: i + 1 })} type="number" min="0" step={item?.unit === "PCS" ? "1" : "any"} required={!!row.itemId} value={row.quantity} onChange={(e) => set({ ...row, quantity: e.target.value })} placeholder="0" />
                  <span className="w-7 shrink-0 text-sm text-charcoal/75">{item ? (item.unit === "CT" ? "ct" : "pcs") : ""}</span>
                </div>
                <RemoveRow onClick={() => onChange(rows.filter((_, j) => j !== i))} />
              </div>
              {problem ? (
                <p role="alert" className="mt-1 text-xs text-red-700">{message(problem)}</p>
              ) : (
                item && (
                  <p className="mt-1 text-xs text-charcoal/65">
                    {t("left", { quantity: formatQuantity(Math.max(0, item.available - taken), item.unit) })}
                    {Number(row.quantity) > 0 && ` · ${t("costs", { actual: cost(line.actual), predicted: cost(line.predicted) })}`}
                  </p>
                )
              )}
            </div>
          );
        })}
      </div>
      <AddRow onClick={() => onChange([...rows, blankSource])}>{rows.length > 0 ? t("addMore") : t("add")}</AddRow>
    </div>
  );
}
