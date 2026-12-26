"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { QrCode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CatalogKind } from "@/actions/catalog-admin";
import { LISTING_STATUSES, type ListingStatus } from "@/lib/item-number";
import { useBusyState } from "@/lib/hooks/useBusy";
import { changeListingStatus, useStatusWords, type StatusItem } from "@/components/admin/catalog-status";
import { RowSelectionProvider, RowCheckbox, SelectAllCheckbox, SelectionBar, useRowSelection } from "@/components/admin/RowSelection";
import { cn } from "@/lib/utils";

/** Bulk-select for the admin gems and jewelry tables (see RowSelection.tsx).
 * `items` carry each row's status, so Undo can put each one back. */
export function CatalogBulkSelectionProvider({ items = [], children }: { items?: StatusItem[]; children: React.ReactNode }) {
  return <RowSelectionProvider items={items}>{children}</RowSelectionProvider>;
}

export const CatalogRowCheckbox = RowCheckbox;
export const CatalogSelectAll = SelectAllCheckbox;

/** "N selected" + the bulk actions, floating at the bottom of the screen
 * once something's ticked: move the batch to Draft / Finished / Live (only
 * Live is on the storefront), with Undo in the toast that follows, or open
 * a printable sheet of their QR labels. Doesn't touch isFeatured/stockStatus
 * — those already have their own per-row controls. */
export function CatalogBulkToolbar({ kind }: { kind: CatalogKind }) {
  const { items, selected, clear } = useRowSelection<StatusItem>();
  const t = useTranslations("admin.catalog.bulk");
  const tl = useTranslations("admin.catalog.listing");
  const words = useStatusWords();
  const router = useRouter();
  const [pending, setPending] = useBusyState<ListingStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const count = selected.size;

  if (count === 0) return null;

  async function apply(status: ListingStatus) {
    setError(null);
    setPending(status);
    try {
      const byId = new Map(items.map((i) => [i.id, i]));
      const chosen = [...selected].map((id) => byId.get(id) ?? { id, status });
      const problem = await changeListingStatus(kind, chosen, status, words, () => router.refresh());
      if (problem) setError(problem);
      else clear();
    } finally {
      setPending(null);
    }
  }

  const labelsHref = `/admin/${kind === "gemstone" ? "gems" : "jewelry"}/qr-labels?ids=${[...selected].join(",")}`;

  return (
    <SelectionBar label={t("selected", { count })}>
      <p className="font-medium">{t("selected", { count })}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-cream/60">{t("setStatus")}</span>
        {LISTING_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            disabled={pending !== null}
            onClick={() => apply(status)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50",
              status === "LIVE" ? "bg-gold text-night hover:bg-gold-soft" : "border border-white/20 hover:bg-white/10",
            )}
          >
            {pending === status ? t("working") : tl(`${status}.label`)}
          </button>
        ))}
      </div>
      <Link href={labelsHref} target="_blank" className="inline-flex items-center gap-1.5 text-xs text-cream/85 underline decoration-cream/30 underline-offset-2 hover:text-gold">
        <QrCode className="h-4 w-4" aria-hidden />
        {t("printLabels")}
      </Link>
      <button type="button" onClick={clear} title={t("clearHint")} aria-label={t("clear")} className="rounded-full p-1 text-cream/60 hover:bg-white/10 hover:text-cream">
        <X className="h-4 w-4" aria-hidden />
      </button>
      {error && <p className="w-full text-xs text-red-300">{error}</p>}
    </SelectionBar>
  );
}
