"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { createManualCustomerAction, deleteManualCustomerAction, linkManualCustomerAction, searchAccountsToMerge, updateManualCustomerAction } from "@/actions/trade";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, Textarea, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";
import { PhoneField, WhatsAppLabel } from "@/components/admin/PhoneField";

function useWords() {
  const tCommon = useTranslations("admin.common");
  return { saved: tCommon("saved"), failed: tCommon("failed"), cancel: tCommon("cancel") };
}

interface CustomerInitial {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  whatsapp?: string | null;
  note: string | null;
}

export function ManualCustomerDialog({ initial }: { initial?: CustomerInitial }) {
  const [open, setOpen] = useState(false);
  const words = useWords();
  const { run, error, pending } = useLedgerAction(words);
  const t = useTranslations("admin.people.manualForms");
  const tCommon = useTranslations("admin.common");
  const message = useAdminMessage();
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? t("edit") : t("add")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("editTitle") : t("addTitle")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => (initial ? updateManualCustomerAction(initial.id, v) : createManualCustomerAction(v)), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="mc-name">{t("name")}</Label>
            <Input id="mc-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="mc-email">{t("email")}</Label>
            <Input id="mc-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div>
            <Label htmlFor="mc-phone">{t("phone")}</Label>
            <PhoneField id="mc-phone" name="phone" defaultValue={initial?.phone} />
          </div>
          <div>
            <WhatsAppLabel htmlFor="mc-whatsapp" />
            <PhoneField id="mc-whatsapp" name="whatsapp" defaultValue={initial?.whatsapp} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="mc-note">{t("note")}</Label>
            <Textarea id="mc-note" name="note" defaultValue={initial?.note ?? ""} />
          </div>
          <FieldError className="sm:col-span-2">{error ? message(error) : undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteManualCustomer({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.people.manualForms");
  const words = useWords();
  return <DeleteButton action={() => deleteManualCustomerAction(id)} message={t("deleteConfirm", { name })} label={t("delete")} words={words} />;
}

export function UnlinkAccount({ id }: { id: string }) {
  const t = useTranslations("admin.people.manualForms");
  const words = useWords();
  return <DeleteButton action={() => linkManualCustomerAction(id, null)} message={t("unlinkConfirm")} label={t("unlink")} words={words} />;
}

export function MergeWithAccount({ id, name }: { id: string; name: string }) {
  const confirm = useConfirm();
  const [query, setQuery] = useState(name);
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchAccountsToMerge>> | null>(null);
  const [searching, startSearch] = useBusyTransition();
  const words = useWords();
  const { run, error, pending } = useLedgerAction(words);
  const t = useTranslations("admin.people.manualForms");
  const message = useAdminMessage();
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startSearch(async () => setResults(await searchAccountsToMerge(query)));
        }}
      >
        <Input aria-label={t("findAccount")} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("findPlaceholder")} />
        <Button type="submit" size="sm" variant="outline" disabled={searching || query.trim().length < 2}>{searching ? "..." : t("find")}</Button>
      </form>
      {results && (
        <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {results.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 text-charcoal [overflow-wrap:anywhere]">{u.name ?? t("noName")} <span className="text-charcoal/60">{u.email}</span></span>
              <button
                type="button"
                disabled={pending}
                className="shrink-0 text-xs text-gold-deep underline"
                onClick={async () => {
                  if (await confirm(t("mergeConfirm", { name, email: u.email }), { confirmLabel: t("merge"), cancelLabel: words.cancel })) run(() => linkManualCustomerAction(id, u.id));
                }}
              >
                {t("merge")}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/60">{t("noneFound")}</li>}
        </ul>
      )}
      <FieldError>{error ? message(error) : undefined}</FieldError>
    </div>
  );
}
