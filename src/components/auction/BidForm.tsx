"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/MarketLink";
import { placeBid } from "@/actions/auctions";
import { Input, Label, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { formatPrice } from "@/lib/utils";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export function BidForm({
  auctionId,
  minimumBid,
  isSignedIn,
}: {
  auctionId: string;
  minimumBid: number;
  isSignedIn: boolean;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(minimumBid));
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);
  const [pending, startTransition] = useBusyTransition();
  const t = useTranslations("auctions.bid");

  if (!isSignedIn) {
    return (
      <div className="rounded-xl border border-border-subtle bg-surface p-5 text-center">
        <p className="text-sm text-charcoal/70">{t("signInPrompt")}</p>
        <Link href="/account/login" className="mt-3 inline-block text-sm text-gold-deep underline">
          {t("signIn")}
        </Link>
      </div>
    );
  }

  function handleBid() {
    setError(null);
    setPlaced(false);
    startTransition(async () => {
      const result = await placeBid(auctionId, Number(amount));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPlaced(true);
      router.refresh();
    });
  }

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-5">
      <Label htmlFor="bidAmount">{t("yourBid")}</Label>
      <div className="flex items-end gap-3">
        <Input
          id="bidAmount"
          type="number"
          step="0.01"
          min={minimumBid}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="max-w-40"
        />
        <Button type="button" variant="gold" size="sm" disabled={pending} onClick={handleBid}>
          {pending ? t("placing") : t("place")}
        </Button>
      </div>
      <FieldHint>{t("minimum", { amount: formatPrice(minimumBid) })}</FieldHint>
      <FieldError>{error ?? undefined}</FieldError>
      {placed && <p className="mt-2 text-sm text-green-700">{t("placed")}</p>}
    </div>
  );
}
