"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { deleteSupplierAction, saveSupplierAction } from "@/actions/suppliers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SpecialtiesField } from "@/components/admin/SpecialtiesField";

export interface SupplierInitial {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  specialties: string[];
}

/** Adds or edits a supplier. `knownSpecialties`: tags other suppliers have, offered while typing. */
export function SupplierDialog({ initial, knownSpecialties = [] }: { initial?: SupplierInitial; knownSpecialties?: string[] }) {
  const tTags = useTranslations("admin.supplierTags");
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? "Edit" : "Add a supplier"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit supplier" : "Add a supplier"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveSupplierAction(initial?.id ?? null, v), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor="sup-name">Name</Label>
            <Input id="sup-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="sup-role">Type (optional)</Label>
            <Input id="sup-role" name="role" maxLength={80} list="supplier-roles" autoComplete="off" defaultValue={initial?.role ?? ""} placeholder="E.g. Miner" />
            <datalist id="supplier-roles">{["Miner", "Dealer", "Broker", "Cutter", "Importer", "Goldsmith"].map((r) => <option key={r} value={r} />)}</datalist>
          </div>
          <div>
            <Label htmlFor="sup-phone">Phone (optional)</Label>
            <Input id="sup-phone" name="phone" maxLength={50} defaultValue={initial?.phone ?? ""} />
          </div>
          <div>
            <Label htmlFor="sup-email">Email (optional)</Label>
            <Input id="sup-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="sup-specialties">{tTags("title")}</Label>
            <SpecialtiesField inputId="sup-specialties" initial={initial?.specialties} known={knownSpecialties} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="sup-address">Address (optional)</Label>
            <Input id="sup-address" name="address" maxLength={500} defaultValue={initial?.address ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="sup-note">Note (optional)</Label>
            <Textarea id="sup-note" name="note" maxLength={2000} defaultValue={initial?.note ?? ""} />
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

export function DeleteSupplier({ id, name }: { id: string; name: string }) {
  return <DeleteButton action={() => deleteSupplierAction(id)} message={`Delete ${name}? They go to the recycle bin.`} label="Delete supplier" />;
}
