"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { addSupplierFromSubmissionAction } from "@/actions/external-buyers";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label } from "@/components/ui/Field";
import { PhoneField } from "@/components/admin/PhoneField";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { specialtiesMatch } from "@/lib/supplier-specialties";

export interface SupplierOption {
  id: string;
  name: string;
  role?: string | null;
  specialties?: string[];
}

/**
 * Links a submission to one of the ledger's suppliers: type to find them,
 * or register them on the spot when they aren't on file. Sends the choice
 * as a hidden `supplierId` with the form it sits in. For admins and staff
 * with the requests area.
 */
export function SupplierPicker({ idPrefix, suppliers, initial }: { idPrefix: string; suppliers: SupplierOption[]; initial?: SupplierOption | null }) {
  const t = useTranslations("externalBuyers.supplier");
  const [list, setList] = useState(suppliers);
  const [chosen, setChosen] = useState<SupplierOption | null>(initial ?? null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<{ name: string; role: string; phone: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  const q = query.trim().toLowerCase();
  const matches = q ? list.filter((s) => `${s.name} ${s.role ?? ""}`.toLowerCase().includes(q) || specialtiesMatch(s.specialties ?? [], q)).slice(0, 6) : [];
  const exact = list.some((s) => s.name.trim().toLowerCase() === q);

  function choose(supplier: SupplierOption) {
    setChosen(supplier);
    setQuery("");
    setAdding(null);
  }

  function register() {
    if (!adding) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await addSupplierFromSubmissionAction(adding);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        const added = { ...result.supplier, role: adding.role || null };
        setList((prev) => [...prev, added].sort((a, b) => a.name.localeCompare(b.name)));
        choose(added);
      } catch {
        setError(t("failed"));
      }
    });
  }

  return (
    <div>
      <input type="hidden" name="supplierId" value={chosen?.id ?? ""} />
      <Label htmlFor={`${idPrefix}-supplier`}>{t("label")}</Label>
      {chosen ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-ivory-soft/60 px-3 py-2.5 text-sm text-charcoal">
          <span className="min-w-0 truncate">
            {chosen.name}
            {chosen.role && <span className="text-charcoal/55"> · {chosen.role}</span>}
          </span>
          <button type="button" onClick={() => setChosen(null)} aria-label={t("remove")} className="shrink-0 rounded p-1 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
            <X size={14} />
          </button>
        </div>
      ) : adding ? (
        <div
          className="space-y-3 rounded-lg border border-border-subtle bg-ivory-soft/60 p-3"
          onKeyDown={(e) => {
            // These fields sit inside the submission's form: Enter registers the supplier instead of saving it.
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              if (adding.name.trim()) register();
            }
          }}
        >
          <p className="text-sm font-medium text-charcoal">{t("newTitle")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor={`${idPrefix}-new-supplier-name`}>{t("name")}</Label>
              <Input id={`${idPrefix}-new-supplier-name`} maxLength={200} value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} autoFocus />
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-new-supplier-role`}>{t("role")}</Label>
              <Input id={`${idPrefix}-new-supplier-role`} maxLength={80} value={adding.role} onChange={(e) => setAdding({ ...adding, role: e.target.value })} placeholder={t("rolePlaceholder")} />
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-new-supplier-phone`}>{t("phone")}</Label>
              <PhoneField id={`${idPrefix}-new-supplier-phone`} onValue={(phone) => setAdding((a) => (a ? { ...a, phone } : a))} />
            </div>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="gold" disabled={pending || !adding.name.trim()} onClick={register}>{pending ? t("saving") : t("register")}</Button>
            <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => { setAdding(null); setError(null); }}>{t("cancel")}</Button>
          </div>
        </div>
      ) : (
        <div>
          <Input
            id={`${idPrefix}-supplier`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter picks the only match rather than submitting the whole form.
              if (e.key === "Enter") {
                e.preventDefault();
                if (matches.length === 1) choose(matches[0]);
              }
            }}
            placeholder={t("placeholder")}
            autoComplete="off"
          />
          {q && (
            <ul className="mt-1 divide-y divide-border-subtle overflow-hidden rounded-md border border-border-subtle bg-surface text-sm">
              {matches.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => choose(s)} className="block w-full px-3 py-2 text-left text-charcoal hover:bg-gold/10">
                    {s.name}
                    {s.role && <span className="text-charcoal/55"> · {s.role}</span>}
                    {s.specialties && s.specialties.length > 0 && <span className="block truncate text-xs text-charcoal/55">{s.specialties.join(", ")}</span>}
                  </button>
                </li>
              ))}
              {matches.length === 0 && <li className="px-3 py-2 text-charcoal/60">{t("notFound")}</li>}
              {!exact && (
                <li>
                  <button type="button" onClick={() => setAdding({ name: query.trim(), role: "", phone: "" })} className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-gold-deep hover:bg-gold/10">
                    <Plus size={14} aria-hidden /> {t("registerNamed", { name: query.trim() })}
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
