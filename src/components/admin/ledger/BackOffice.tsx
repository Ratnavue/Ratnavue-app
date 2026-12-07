"use client";

import { useState } from "react";
import { addNoteAction, deleteForeverAction, deleteNoteAction, restoreAction, saveBusinessProfileAction, type NoteOwner } from "@/actions/back-office";
import { FileInput, useFileSave } from "@/components/admin/ledger/Files";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Textarea } from "@/components/ui/Field";

export function Notes({ owner, notes }: { owner: NoteOwner; notes: { id: string; text: string; by: string }[] }) {
  const [text, setText] = useState("");
  const { run, error, pending } = useLedgerAction();
  return (
    <div>
      <Textarea aria-label="New note" className="min-h-20" maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Buyer interested, offer received, where it's kept..." />
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="button" size="sm" variant="outline" className="mt-2" disabled={pending || !text.trim()} onClick={() => run(() => addNoteAction(owner, text), () => setText(""))}>{pending ? "Saving..." : "Add note"}</Button>
      {notes.length > 0 && (
        <ul className="mt-4 divide-y divide-border-subtle">
          {notes.map((n) => (
            <li key={n.id} className="py-2.5 text-sm">
              <p className="whitespace-pre-line text-charcoal [overflow-wrap:anywhere]">{n.text}</p>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-charcoal/65">{n.by}<DeleteButton action={() => deleteNoteAction(n.id)} message="Delete this note? This can't be undone." /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BinActions({ id, label }: { id: string; label: string }) {
  const { run, error, pending } = useLedgerAction();
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => restoreAction(id))}>{pending ? "Restoring..." : "Restore"}</Button>
      <DeleteButton action={() => deleteForeverAction(id)} message={`Delete "${label}" for good? This can't be undone.`} label="Delete for good" />
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}

const PROFILE_FIELDS = [
  ["name", "Business name", "Ratnavue", 120],
  ["tagline", "Line under the name", "Ceylon Gemstones & Fine Jewelry", 160],
  ["phone", "Phone", "", 100],
  ["email", "Email", "", 200],
  ["website", "Website", "", 200],
  ["registrationNo", "Business registration no.", "", 100],
  ["taxNo", "TIN or VAT no.", "", 100],
] as const;

export type ProfileInitial = Record<(typeof PROFILE_FIELDS)[number][0] | "address" | "footer", string | null> & { hasLogo: boolean };

export function BusinessProfileForm({ initial }: { initial: ProfileInitial }) {
  const [removeLogo, setRemoveLogo] = useState(false);
  const { setFile, progress, saveWithFile } = useFileSave();
  const { run, error, pending } = useLedgerAction();
  return (
    <form
      className="grid max-w-3xl gap-4 rounded-xl border border-border-subtle bg-surface p-5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        run(() => saveWithFile((file) => saveBusinessProfileAction({ ...v, ...(file ? { logo: { key: file.key } } : removeLogo ? { logo: null } : {}) })));
      }}
    >
      {PROFILE_FIELDS.map(([name, label, placeholder, max]) => (
        <div key={name}>
          <Label htmlFor={`bp-${name}`}>{label}</Label>
          <Input id={`bp-${name}`} name={name} type={name === "email" ? "email" : "text"} maxLength={max} defaultValue={initial[name] ?? ""} placeholder={placeholder} />
        </div>
      ))}
      <div className="sm:col-span-2">
        <Label htmlFor="bp-address">Address</Label>
        <Textarea id="bp-address" name="address" className="min-h-20" maxLength={500} defaultValue={initial.address ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <FileInput id="bp-logo" label={initial.hasLogo ? "Replace the logo" : "Logo"} accept="image/jpeg,image/png,image/webp" onChange={setFile} />
        {initial.hasLogo && (
          <div className="mt-3 flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a one-minute link */}
            <img src="/admin/files/logo/default" alt="Current logo" className="h-14 w-auto max-w-40 object-contain" />
            <label className="flex items-center gap-2 text-sm text-charcoal/75"><input type="checkbox" checked={removeLogo} onChange={(e) => setRemoveLogo(e.target.checked)} /> Remove it</label>
          </div>
        )}
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="bp-footer">Note at the bottom of receipts</Label>
        <Textarea id="bp-footer" name="footer" maxLength={2000} defaultValue={initial.footer ?? ""} placeholder="Return policy, bank details for payment..." />
        <FieldHint>Everything here is optional.</FieldHint>
      </div>
      <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
      <div className="sm:col-span-2"><Button type="submit" variant="gold" disabled={pending}>{progress ?? (pending ? "Saving..." : "Save")}</Button></div>
    </form>
  );
}
