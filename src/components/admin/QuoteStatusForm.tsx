"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { updateQuoteRequest, updateSourcingRequest } from "@/actions/admin-requests";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Select, Textarea, Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";

const STATUSES = ["SUBMITTED", "UNDER_REVIEW", "QUOTED", "ACCEPTED", "DECLINED", "EXPIRED"];

// yyyy-mm-dd for an <input type="date">'s defaultValue/value.
function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function QuoteStatusForm({
  id,
  kind,
  currentStatus,
  currentAdminNotes,
  currentQuotedPrice,
  currentQuoteValidUntil,
}: {
  id: string;
  kind: "quote" | "sourcing";
  currentStatus: string;
  currentAdminNotes: string;
  currentQuotedPrice?: number | null;
  currentQuoteValidUntil?: string | null;
}) {
  const router = useRouter();
  const t = useTranslations("admin.requests.statusForm");
  const ts = useTranslations("quoteStatus");
  const common = useTranslations("admin.common");
  const [status, setStatus] = useState(currentStatus);
  const [adminNotes, setAdminNotes] = useState(currentAdminNotes);
  const [price, setPrice] = useState(currentQuotedPrice != null ? String(currentQuotedPrice) : "");
  const [validUntil, setValidUntil] = useState(toDateInputValue(currentQuoteValidUntil));
  const { pending, error, run } = useAdminAction();

  function handleSave() {
    const priceArg = price.trim() === "" ? undefined : Number(price);
    const validUntilArg = validUntil === toDateInputValue(currentQuoteValidUntil) ? undefined : validUntil || null;
    run(
      () =>
        kind === "quote"
          ? updateQuoteRequest(id, status as never, adminNotes, priceArg, validUntilArg)
          : updateSourcingRequest(id, status as never, adminNotes, priceArg, validUntilArg),
      () => router.refresh(),
    );
  }

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-lg text-charcoal">{t("title")}</p>
      <div className="mt-4">
        <Label htmlFor="status">{t("status")}</Label>
        <Select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => <option key={s} value={s}>{ts(s)}</option>)}
        </Select>
      </div>

      <div className="mt-4">
        <Label htmlFor="quotedPrice">{t("price")}</Label>
        <Input
          id="quotedPrice"
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={t("pricePlaceholder")}
        />
        <p className="mt-1 text-xs text-charcoal/45">
          {kind === "quote" ? t("priceHintQuote") : t("priceHintSourcing")}
        </p>
      </div>
      <div className="mt-4">
        <Label htmlFor="quoteValidUntil">{t("validUntil")}</Label>
        <Input id="quoteValidUntil" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
      </div>

      <div className="mt-4">
        <Label htmlFor="adminNotes">{t("notes")}</Label>
        <Textarea id="adminNotes" value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} />
      </div>

      <Button className="mt-4" variant="gold" disabled={pending} onClick={handleSave}>
        {pending ? common("saving") : common("save")}
      </Button>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
