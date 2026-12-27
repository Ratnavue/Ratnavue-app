"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { unsubscribeByLink } from "@/actions/email-preferences";

export function UnsubscribeButton({ u, l, t: token }: { u: string; l: string; t: string }) {
  const t = useTranslations("account.unsubscribe");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  function unsubscribe() {
    const data = new FormData();
    data.set("u", u);
    data.set("l", l);
    data.set("t", token);
    startTransition(async () => {
      const res = await unsubscribeByLink(data);
      setResult(res.ok ? { ok: true, text: t("done") } : { ok: false, text: res.error });
    });
  }

  if (result?.ok) return <p role="status" className="mt-6 text-sm font-medium text-gold-deep">{result.text}</p>;
  return (
    <div className="mt-6">
      <Button type="button" variant="gold" onClick={unsubscribe} disabled={pending}>
        {pending ? t("unsubscribing") : t("submit")}
      </Button>
      {result && <p role="alert" className="mt-3 text-sm text-red-600">{result.text}</p>}
    </div>
  );
}
