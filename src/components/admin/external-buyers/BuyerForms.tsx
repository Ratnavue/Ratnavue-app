"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { deleteExternalBuyerAction, saveExternalBuyerAction } from "@/actions/external-buyers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { useWords } from "@/components/admin/external-buyers/useWords";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PhoneField, WhatsAppLabel } from "@/components/admin/PhoneField";

export interface BuyerInitial {
  id: string;
  name: string;
  company: string | null;
  country: string | null;
  phone: string | null;
  whatsapp?: string | null;
  email: string | null;
  note: string | null;
}

export function BuyerDialog({ initial }: { initial?: BuyerInitial }) {
  const t = useTranslations("externalBuyers");
  const [open, setOpen] = useState(false);
  const words = useWords();
  const { run, error, pending } = useLedgerAction(words);
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? t("common.edit") : t("buyerForm.add")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("buyerForm.editTitle") : t("buyerForm.add")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveExternalBuyerAction(initial?.id ?? null, v), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor="eb-name">{t("buyerForm.name")}</Label>
            <Input id="eb-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="eb-company">{t("buyerForm.company")}</Label>
            <Input id="eb-company" name="company" maxLength={200} defaultValue={initial?.company ?? ""} />
          </div>
          <div>
            <Label htmlFor="eb-country">{t("buyerForm.country")}</Label>
            <Input id="eb-country" name="country" maxLength={100} defaultValue={initial?.country ?? ""} />
          </div>
          <div>
            <Label htmlFor="eb-phone">{t("buyerForm.phone")}</Label>
            <PhoneField id="eb-phone" name="phone" defaultValue={initial?.phone} />
          </div>
          <div>
            <WhatsAppLabel htmlFor="eb-whatsapp" />
            <PhoneField id="eb-whatsapp" name="whatsapp" defaultValue={initial?.whatsapp} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="eb-email">{t("buyerForm.email")}</Label>
            <Input id="eb-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="eb-note">{t("buyerForm.note")}</Label>
            <Textarea id="eb-note" name="note" maxLength={4000} defaultValue={initial?.note ?? ""} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? t("common.saving") : t("common.save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteBuyer({ id, name }: { id: string; name: string }) {
  const t = useTranslations("externalBuyers.buyerForm");
  return <DeleteButton action={() => deleteExternalBuyerAction(id)} message={t("deleteConfirm", { name })} label={t("delete")} words={useWords()} />;
}
