"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { SupplierMatches } from "@/components/admin/external-buyers/SupplierMatches";
import { Input, Label, Select } from "@/components/ui/Field";
import { supplierMatchTabs, type Heat, type MatchSupplier } from "@/lib/supplier-match";

/**
 * "Find a supplier": type what you need and your suppliers are ranked as you
 * type, by what they deal in, what they've sold you and how their offers to
 * buyers went, each with a ready enquiry to send.
 */
export function SupplierFinder({ suppliers, contacts, known }: { suppliers: MatchSupplier[]; contacts: Record<string, { whatsapp: string | null; email: string | null }>; known: string[] }) {
  const t = useTranslations("admin.supplierFinder");
  const [need, setNeed] = useState({ variety: "", heat: "", amount: "", unit: "CT", shape: "" });
  const typed = useDeferredValue(need);
  const tabs = useMemo(
    () =>
      supplierMatchTabs(
        [
          {
            id: "need",
            variety: typed.variety,
            amount: Number(typed.amount) || 0,
            unit: typed.unit === "PCS" ? "PCS" : "CT",
            pieceWeight: null,
            shape: typed.shape.trim() || null,
            clarity: null,
            heat: (typed.heat === "HEATED" || typed.heat === "UNHEATED" ? typed.heat : null) as Heat,
          },
        ],
        suppliers,
        contacts,
        "",
        10,
      ),
    [typed, suppliers, contacts],
  );
  const set = (patch: Partial<typeof need>) => setNeed((n) => ({ ...n, ...patch }));

  return (
    <section className="mt-6 rounded-xl border border-gold/30 bg-gold/5 p-5" aria-labelledby="supplier-finder">
      <h2 id="supplier-finder" className="flex items-center gap-2 font-serif text-xl text-charcoal">
        <Sparkles size={18} aria-hidden className="text-gold-deep" /> {t("title")}
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-charcoal/65">{t("intro")}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <Label htmlFor="finder-variety">{t("need")}</Label>
          <Input id="finder-variety" list="finder-known" value={need.variety} onChange={(e) => set({ variety: e.target.value })} placeholder={t("needPlaceholder")} autoComplete="off" />
          <datalist id="finder-known">{known.map((k) => <option key={k} value={k} />)}</datalist>
        </div>
        <div>
          <Label htmlFor="finder-heat">{t("heat")}</Label>
          <Select id="finder-heat" value={need.heat} onChange={(e) => set({ heat: e.target.value })}>
            <option value="">{t("heatAny")}</option>
            <option value="UNHEATED">{t("unheated")}</option>
            <option value="HEATED">{t("heated")}</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="finder-amount">{t("amount")}</Label>
          <div className="flex gap-1.5">
            <Input id="finder-amount" type="number" inputMode="decimal" min="0" step="any" value={need.amount} onChange={(e) => set({ amount: e.target.value })} />
            <Select aria-label={t("unit")} value={need.unit} onChange={(e) => set({ unit: e.target.value })} className="w-24">
              <option value="CT">{t("ct")}</option>
              <option value="PCS">{t("pcs")}</option>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="finder-shape">{t("shape")}</Label>
          <Input id="finder-shape" value={need.shape} onChange={(e) => set({ shape: e.target.value })} placeholder={t("shapePlaceholder")} />
        </div>
      </div>
      {tabs.length === 0 ? (
        <p className="mt-4 text-sm text-charcoal/60">{t("start")}</p>
      ) : (
        <div className="mt-5 rounded-lg border border-border-subtle bg-surface p-4">
          <SupplierMatches tabs={tabs} linkSuppliers embedded />
        </div>
      )}
    </section>
  );
}
