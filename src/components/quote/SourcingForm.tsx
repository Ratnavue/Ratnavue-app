"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CircleCheck } from "lucide-react";
import { submitSourcingRequest } from "@/actions/quotes";
import type { ActionResult } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Label, FieldHint } from "@/components/ui/Field";
import { useBusy } from "@/lib/hooks/useBusy";

const initialState: ActionResult = { ok: false, error: "" };

export function SourcingForm() {
  const [state, formAction, pending] = useActionState(
    async (_prev: ActionResult, formData: FormData) => submitSourcingRequest(formData),
    initialState
  );
  useBusy(pending);
  const t = useTranslations("sourcingForm");

  if (state.ok) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
        <CircleCheck className="mt-0.5 shrink-0 text-emerald-700" size={20} />
        <div>
          <p className="text-sm font-medium text-emerald-900">{t("done")}</p>
          <p className="mt-1 text-sm text-emerald-800/80">
            {t("doneBody")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-6">
      <div>
        <Label htmlFor="mineralDescription">{t("what")}</Label>
        <Input id="mineralDescription" name="mineralDescription" required placeholder={t("whatPlaceholder")} />
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <div>
          <Label htmlFor="approxSize">{t("size")}</Label>
          <Input id="approxSize" name="approxSize" placeholder={t("sizePlaceholder")} />
        </div>
        <div>
          <Label htmlFor="approxCut">{t("cut")}</Label>
          <Input id="approxCut" name="approxCut" placeholder={t("cutPlaceholder")} />
        </div>
        <div>
          <Label htmlFor="approxColor">{t("colour")}</Label>
          <Input id="approxColor" name="approxColor" placeholder={t("colourPlaceholder")} />
        </div>
      </div>

      <div>
        <Label htmlFor="notes">{t("notes")}</Label>
        <Textarea id="notes" name="notes" placeholder={t("notesPlaceholder")} />
        <FieldHint>{t("noPrice")}</FieldHint>
      </div>

      {state.error && <p className="text-sm text-red-700">{state.error}</p>}

      <Button type="submit" variant="gold" size="lg" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
