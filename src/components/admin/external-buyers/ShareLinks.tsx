"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { deleteExternalShareAction, saveExternalShareAction } from "@/actions/external-buyers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";

export interface ShareRow {
  id: string;
  url: string;
  code: string;
  maxOpens: number | null;
  opens: number;
  /** The last day it opens, YYYY-MM-DD. */
  expiresOn: string | null;
  state: "open" | "expired" | "used-up";
  showSubmissions: boolean;
  showPrices: boolean;
  showRejected: boolean;
  lastOpened: string | null;
}

const STATE_BADGES: Record<ShareRow["state"], { label: string; className: string }> = {
  open: { label: "Working", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  expired: { label: "Expired", className: "bg-charcoal/5 text-charcoal/65 border-charcoal/15" },
  "used-up": { label: "Used up", className: "bg-amber-50 text-amber-800 border-amber-200" },
};

function useCopy() {
  const toast = useToast();
  return async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied`);
    } catch {
      toast(`Could not copy the ${what.toLowerCase()}`);
    }
  };
}

function ShareDialog({ requestId, initial }: { requestId: string; initial?: ShareRow }) {
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState(initial?.maxOpens != null ? "LIMITED" : "PERMANENT");
  const { run, error, pending } = useLedgerAction();
  const p = initial ? `share-${initial.id}` : "share-new";
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? "Settings" : "Make a share link"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Share link settings" : "Make a share link"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveExternalShareAction(initial?.id ?? null, requestId, { ...v, access }), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor={`${p}-code`}>{initial ? "New code (optional)" : "Code (optional)"}</Label>
            <Input id={`${p}-code`} name="code" maxLength={32} autoComplete="off" className="uppercase" placeholder={initial ? `Now ${initial.code}` : "Leave empty for a random one"} />
            <FieldHint>{initial ? "A new code shuts out everyone who opened the link with the old one." : "4 to 32 letters and digits. The buyer needs it to open the link."}</FieldHint>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm text-charcoal/80">How often it can be opened</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2"><input type="radio" name={`${p}-access`} checked={access === "PERMANENT"} onChange={() => setAccess("PERMANENT")} /> As often as they like</label>
              <label className="inline-flex items-center gap-2"><input type="radio" name={`${p}-access`} checked={access === "LIMITED"} onChange={() => setAccess("LIMITED")} /> A set number of times</label>
            </div>
          </fieldset>
          {access === "LIMITED" && (
            <div>
              <Label htmlFor={`${p}-max`}>Number of opens</Label>
              <Input id={`${p}-max`} name="maxOpens" type="number" min={1} max={10000} step={1} required defaultValue={initial?.maxOpens ?? 3} />
              <FieldHint>Each time someone types the code counts as one open. After that, the same browser can come back for 12 hours without using another.</FieldHint>
            </div>
          )}
          <div>
            <Label htmlFor={`${p}-expires`}>Last day it opens (optional)</Label>
            <Input id={`${p}-expires`} name="expiresOn" type="date" defaultValue={initial?.expiresOn ?? ""} />
            <FieldHint>Leave it empty to keep the link working until you turn it off.</FieldHint>
          </div>
          <fieldset className="space-y-2 text-sm">
            <legend className="mb-1 text-sm text-charcoal/80">What the buyer sees</legend>
            <p className="text-xs text-charcoal/65">Always: the varieties, amounts, shapes, clarity and the buyer&apos;s own photos. Never: your notes or their contact details.</p>
            <label className="flex items-center gap-2"><input type="checkbox" name="showSubmissions" defaultChecked={initial?.showSubmissions ?? true} /> The stones you offered, with their photos and videos</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="showRejected" defaultChecked={initial?.showRejected ?? false} /> Include the rejected ones</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="showPrices" defaultChecked={initial?.showPrices ?? true} /> Prices and the budget</label>
          </fieldset>
          {initial && initial.opens > 0 && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="resetOpens" /> Start the count of opens again (now {initial.opens})</label>
          )}
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** A request's public links: copy the link and code to send the buyer, see how often it was opened, change or turn it off. */
export function ShareLinks({ requestId, shares }: { requestId: string; shares: ShareRow[] }) {
  const copy = useCopy();
  return (
    <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-charcoal">Share with the buyer</h2>
          <p className="mt-1 text-xs text-charcoal/65">A public link that opens only with its code.</p>
        </div>
        <ShareDialog requestId={requestId} />
      </div>
      {shares.length > 0 && (
        <ul className="mt-4 space-y-3">
          {shares.map((s) => (
            <li key={s.id} className="rounded-lg border border-border-subtle/70 p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={STATE_BADGES[s.state].className}>{STATE_BADGES[s.state].label}</Badge>
                <code className="min-w-0 flex-1 truncate text-xs text-charcoal/80" title={s.url}>{s.url}</code>
                <button type="button" onClick={() => copy(s.url, "Link")} className="inline-flex items-center gap-1 text-xs text-gold-deep underline"><Copy size={12} /> Link</button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal/75">
                <span>Code <strong className="font-mono text-sm tracking-wider text-charcoal">{s.code}</strong></span>
                <button type="button" onClick={() => copy(s.code, "Code")} className="text-gold-deep underline">Copy code</button>
                <button type="button" onClick={() => copy(`${s.url}\nCode: ${s.code}`, "Link and code")} className="text-gold-deep underline">Copy link and code</button>
              </div>
              <p className="mt-2 text-xs text-charcoal/65">
                {s.maxOpens == null ? `Opened ${s.opens} time${s.opens === 1 ? "" : "s"}, no limit` : `Opened ${s.opens} of ${s.maxOpens} time${s.maxOpens === 1 ? "" : "s"}`}
                {s.expiresOn ? ` · opens until ${s.expiresOn}` : " · no end date"}
                {s.lastOpened && ` · last opened ${s.lastOpened}`}
                {" · shows "}
                {[s.showSubmissions && (s.showRejected ? "all offers" : "offers (not rejected)"), s.showPrices && "prices"].filter(Boolean).join(" and ") || "the request only"}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <ShareDialog requestId={requestId} initial={s} />
                <DeleteButton action={() => deleteExternalShareAction(s.id)} message="Turn off this link? Anyone with it, or with the code, can no longer open it." label="Turn off" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
