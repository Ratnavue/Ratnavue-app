"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { confirmNewArrivals } from "@/actions/newsletter";

export function ConfirmSubscriptionButton({ s, t }: { s: string; t: string }) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const tr = useTranslations("emailPages");

  function confirm() {
    const data = new FormData();
    data.set("s", s);
    data.set("t", t);
    startTransition(async () => setState((await confirmNewArrivals(data)).ok ? "done" : "failed"));
  }

  if (state === "done") return <p role="status" className="mt-6 text-sm font-medium text-gold-deep">{tr("subscribed")}</p>;
  return (
    <div className="mt-6">
      <Button type="button" variant="gold" onClick={confirm} disabled={pending}>
        {pending ? tr("confirming") : tr("confirm")}
      </Button>
      {state === "failed" && <p role="alert" className="mt-3 text-sm text-red-600">{tr("gone")}</p>}
    </div>
  );
}
