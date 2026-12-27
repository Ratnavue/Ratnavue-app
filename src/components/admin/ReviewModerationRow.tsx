"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { approveReview, rejectReview } from "@/actions/reviews";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export function ReviewModerationRow({ id }: { id: string }) {
  const t = useTranslations("admin.reviews");
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  const confirm = useConfirm();

  function handleApprove() {
    setError(null);
    startTransition(async () => {
      await approveReview(id);
      router.refresh();
    });
  }

  async function handleReject() {
    const notes = window.prompt(t("rejectPrompt"), "") ?? "";
    if (!(await confirm(t("rejectConfirm"), { confirmLabel: t("reject"), danger: true }))) return;
    setError(null);
    startTransition(async () => {
      await rejectReview(id, notes);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="gold" size="sm" disabled={pending} onClick={handleApprove}>
        {t("approve")}
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={handleReject}>
        {t("reject")}
      </Button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}
