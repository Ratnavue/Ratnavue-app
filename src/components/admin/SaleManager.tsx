"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { deleteSaleAction, findSaleCustomer, updateSaleAction } from "@/actions/sales";
import { Button } from "@/components/ui/Button";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { formatPrice } from "@/lib/utils";
import { useBusyState } from "@/lib/hooks/useBusy";

// Edit and Delete on a sale (/admin/sales/[id]). Both finish in a password
// prompt — the server re-checks the admin's password before doing either.
// Plain onClick handlers, not <form action>, so the prompt can open mid-way.

export interface SaleForEdit {
  id: string;
  orderNumber: string;
  currency: string;
  manualSale: boolean;
  customer: { id: string; name: string | null; email: string } | null;
  walkIn: { name: string; phone: string; email: string };
  items: { id: string; label: string; quantity: number; unitPrice: number }[];
}

type Pending = { kind: "save" } | { kind: "delete" };

export function SaleManager({ sale }: { sale: SaleForEdit }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useBusyState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit form state.
  const [mode, setMode] = useState<"registered" | "walk-in">(sale.customer ? "registered" : "walk-in");
  const [customer, setCustomer] = useState(sale.customer);
  const [lookupEmail, setLookupEmail] = useState(sale.customer?.email ?? "");
  const [lookupState, setLookupState] = useState<"idle" | "looking" | "missing">("idle");
  const [walkIn, setWalkIn] = useState(sale.walkIn);
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(sale.items.map((i) => [i.id, String(i.unitPrice)])));
  const [formError, setFormError] = useState<string | null>(null);

  const money = (n: number) => formatPrice(n, sale.currency === "LKR" ? "LKR" : "USD");
  const newSubtotal = sale.items.reduce((sum, i) => sum + (Number(prices[i.id]) || 0) * i.quantity, 0);

  async function lookUp() {
    setLookupState("looking");
    const found = await findSaleCustomer(lookupEmail);
    setCustomer(found);
    setLookupState(found ? "idle" : "missing");
  }

  function askToSave() {
    setFormError(null);
    if (mode === "registered" && !customer) return setFormError("Look up and select the customer, or choose walk-in.");
    if (sale.manualSale && sale.items.some((i) => !(Number(prices[i.id]) >= 0) || prices[i.id].trim() === "")) return setFormError("Check the price on every item.");
    openPrompt({ kind: "save" });
  }

  function openPrompt(p: Pending) {
    setPassword("");
    setError(null);
    setPending(p);
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    if (pending.kind === "delete") {
      const result = await deleteSaleAction(sale.id, password);
      setBusy(false);
      if (!result.ok) return setError(result.error);
      router.push("/admin/sales");
      router.refresh();
      return;
    }
    const result = await updateSaleAction(sale.id, password, {
      customer: mode === "registered" ? { mode, userId: customer?.id ?? "" } : { mode, ...walkIn },
      prices: sale.manualSale ? Object.fromEntries(Object.entries(prices).map(([id, v]) => [id, Number(v)])) : {},
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setPending(null);
    setEditing(false);
    setNotice(result.message ?? "Saved.");
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!editing && (
          <Button type="button" variant="gold" size="sm" onClick={() => { setNotice(null); setEditing(true); }}>Edit sale</Button>
        )}
        <Button type="button" variant="outline" size="sm" className="border-red-300 text-red-700 hover:border-red-500" onClick={() => openPrompt({ kind: "delete" })}>Delete sale</Button>
      </div>
      {notice && <p className="mt-3 text-sm text-emerald-700" role="status">{notice}</p>}

      {editing && (
        <div className="mt-5 rounded-xl border border-gold/40 bg-surface p-5">
          <h2 className="font-serif text-xl text-charcoal">Edit sale</h2>

          <fieldset className="mt-4">
            <legend className="text-xs font-semibold uppercase tracking-wide text-charcoal/65">Customer</legend>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-charcoal">
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="sale-customer-mode" checked={mode === "registered"} onChange={() => setMode("registered")} className="accent-gold" />
                Registered customer
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="sale-customer-mode" checked={mode === "walk-in"} onChange={() => setMode("walk-in")} className="accent-gold" />
                Walk-in (no account)
              </label>
            </div>

            {mode === "registered" ? (
              <div className="mt-3">
                <Label htmlFor="sale-customer-email">Customer email</Label>
                <div className="flex gap-2">
                  <Input id="sale-customer-email" type="email" value={lookupEmail} onChange={(e) => { setLookupEmail(e.target.value); setLookupState("idle"); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookUp(); } }} placeholder="customer@example.com" />
                  <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={!lookupEmail || lookupState === "looking"} onClick={lookUp}>
                    {lookupState === "looking" ? "Looking..." : "Look up"}
                  </Button>
                </div>
                {customer && <p className="mt-1.5 text-xs text-emerald-700">Selected: {customer.name ?? customer.email} ({customer.email})</p>}
                {lookupState === "missing" && <p className="mt-1.5 text-xs text-red-700">No account with that email. Choose walk-in to enter their details by hand.</p>}
              </div>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor="sale-walkin-name">Name</Label>
                  <Input id="sale-walkin-name" value={walkIn.name} onChange={(e) => setWalkIn({ ...walkIn, name: e.target.value })} placeholder="Optional" />
                </div>
                <div>
                  <Label htmlFor="sale-walkin-phone">Phone</Label>
                  <Input id="sale-walkin-phone" value={walkIn.phone} onChange={(e) => setWalkIn({ ...walkIn, phone: e.target.value })} placeholder="Optional" />
                </div>
                <div>
                  <Label htmlFor="sale-walkin-email">Email</Label>
                  <Input id="sale-walkin-email" type="email" value={walkIn.email} onChange={(e) => setWalkIn({ ...walkIn, email: e.target.value })} placeholder="Optional" />
                </div>
              </div>
            )}
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-xs font-semibold uppercase tracking-wide text-charcoal/65">Prices</legend>
            {sale.manualSale ? (
              <div className="mt-2 space-y-2">
                {sale.items.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-3">
                    <label htmlFor={`sale-price-${i.id}`} className="min-w-0 flex-1 text-sm text-charcoal">{i.label}{i.quantity > 1 ? ` × ${i.quantity}` : ""}</label>
                    <Input id={`sale-price-${i.id}`} type="number" min={0} step="0.01" inputMode="decimal" className="w-36 text-right" value={prices[i.id]} onChange={(e) => setPrices({ ...prices, [i.id]: e.target.value })} />
                  </div>
                ))}
                <p className="pt-1 text-right text-sm text-charcoal/70">Items total: <span className="font-medium text-charcoal">{money(newSubtotal)}</span></p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-charcoal/60">This was an online order, so its prices stay as the customer was charged.</p>
            )}
          </fieldset>

          <FieldError>{formError ?? undefined}</FieldError>
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="button" variant="gold" size="sm" onClick={askToSave}>Save changes</Button>
          </div>
        </div>
      )}

      <Modal open={pending != null} onClose={() => !busy && setPending(null)} title={pending?.kind === "delete" ? `Delete sale ${sale.orderNumber}?` : "Confirm your changes"}>
        <form
          onSubmit={(e) => { e.preventDefault(); void confirm(); }}
          className="space-y-3"
        >
          {pending?.kind === "delete" ? (
            <p className="text-sm text-charcoal/75">
              This removes the sale and its payments for good. Its items go back on sale, and any points the customer earned or spent on it are reversed. It can&apos;t be undone.
            </p>
          ) : (
            <p className="text-sm text-charcoal/75">Editing a sale is a sensitive change.</p>
          )}
          <div>
            <Label htmlFor="sale-password" className="inline-flex items-center gap-1.5"><Lock size={12} aria-hidden /> Your password</Label>
            <Input id="sale-password" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setPending(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant={pending?.kind === "delete" ? "destructive" : "gold"} disabled={busy || !password}>
              {busy ? "Checking..." : pending?.kind === "delete" ? "Delete sale" : "Save changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
