"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { deleteSupplierAction, saveSupplierAction } from "@/actions/suppliers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SpecialtiesField } from "@/components/admin/SpecialtiesField";
import { PhoneField, WhatsAppLabel } from "@/components/admin/PhoneField";

export interface SupplierInitial {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  whatsapp?: string | null;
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
  const t = useTranslations("admin.ledger.supplierForm");
  const tCommon = useTranslations("admin.common");
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? t("edit") : t("add")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("editTitle") : t("add")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveSupplierAction(initial?.id ?? null, v), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor="sup-name">{t("name")}</Label>
            <Input id="sup-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="sup-role">{t("role")}</Label>
            <Input id="sup-role" name="role" maxLength={80} list="supplier-roles" autoComplete="off" defaultValue={initial?.role ?? ""} placeholder={t("rolePlaceholder")} />
            <datalist id="supplier-roles">{(["miner", "dealer", "broker", "cutter", "importer", "goldsmith"] as const).map((r) => <option key={r} value={t(`roles.${r}`)} />)}</datalist>
          </div>
          <div>
            <Label htmlFor="sup-phone">{t("phone")}</Label>
            <PhoneField id="sup-phone" name="phone" defaultValue={initial?.phone} />
          </div>
          <div>
            <WhatsAppLabel htmlFor="sup-whatsapp" />
            <PhoneField id="sup-whatsapp" name="whatsapp" defaultValue={initial?.whatsapp} />
          </div>
          <div>
            <Label htmlFor="sup-email">{t("email")}</Label>
            <Input id="sup-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="sup-specialties">{tTags("title")}</Label>
            <SpecialtiesField inputId="sup-specialties" initial={initial?.specialties} known={knownSpecialties} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="sup-address">{t("address")}</Label>
            <Input id="sup-address" name="address" maxLength={500} defaultValue={initial?.address ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="sup-note">{t("note")}</Label>
            <Textarea id="sup-note" name="note" maxLength={2000} defaultValue={initial?.note ?? ""} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteSupplier({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.ledger.supplierForm");
  return <DeleteButton action={() => deleteSupplierAction(id)} message={t("deleteConfirm", { name })} label={t("delete")} />;
}
