"use client";

import { useState } from "react";
import { deleteExternalBuyerAction, saveExternalBuyerAction } from "@/actions/external-buyers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";

export interface BuyerInitial {
  id: string;
  name: string;
  company: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
}

export function BuyerDialog({ initial }: { initial?: BuyerInitial }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? "Edit" : "Add a buyer"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit buyer" : "Add a buyer"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveExternalBuyerAction(initial?.id ?? null, v), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor="eb-name">Name</Label>
            <Input id="eb-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="eb-company">Company (optional)</Label>
            <Input id="eb-company" name="company" maxLength={200} defaultValue={initial?.company ?? ""} />
          </div>
          <div>
            <Label htmlFor="eb-country">Country (optional)</Label>
            <Input id="eb-country" name="country" maxLength={100} defaultValue={initial?.country ?? ""} />
          </div>
          <div>
            <Label htmlFor="eb-phone">Phone or WhatsApp (optional)</Label>
            <Input id="eb-phone" name="phone" maxLength={50} defaultValue={initial?.phone ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="eb-email">Email (optional)</Label>
            <Input id="eb-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="eb-note">Note (optional)</Label>
            <Textarea id="eb-note" name="note" maxLength={4000} defaultValue={initial?.note ?? ""} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteBuyer({ id, name }: { id: string; name: string }) {
  return <DeleteButton action={() => deleteExternalBuyerAction(id)} message={`Delete ${name}, with all their requests, submissions, photos and videos? This can't be undone.`} label="Delete buyer" />;
}
