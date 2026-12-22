"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { confirmNewArrivals } from "@/actions/newsletter";

export function ConfirmSubscriptionButton({ s, t }: { s: string; t: string }) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");

  function confirm() {
    const data = new FormData();
    data.set("s", s);
    data.set("t", t);
    startTransition(async () => setState((await confirmNewArrivals(data)).ok ? "done" : "failed"));
  }

  if (state === "done") return <p role="status" className="mt-6 text-sm font-medium text-gold-deep">You&apos;re subscribed. Watch your inbox for new arrivals.</p>;
  return (
    <div className="mt-6">
      <Button type="button" variant="gold" onClick={confirm} disabled={pending}>
        {pending ? "Confirming…" : "Confirm subscription"}
      </Button>
      {state === "failed" && <p role="alert" className="mt-3 text-sm text-red-600">This sign-up no longer exists. Please sign up again.</p>}
    </div>
  );
}
