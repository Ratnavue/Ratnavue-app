"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";
import { bulkSetCatalogStatus, type CatalogKind } from "@/actions/catalog-admin";
import type { ListingStatus } from "@/lib/item-number";
import { toast } from "@/lib/admin-toast";

export interface StatusItem {
  id: string;
  status: ListingStatus;
}

/** The words a status change needs: built by the caller from its own translations. */
export interface StatusWords {
  done: (count: number, status: ListingStatus) => string;
  undo: string;
  undone: string;
  translate: (error: string) => string;
  failed: string;
}

/** Each item's status before a change, grouped so Undo needs one call per status. */
function groupByStatus(items: StatusItem[]): Map<ListingStatus, string[]> {
  const groups = new Map<ListingStatus, string[]>();
  for (const item of items) groups.set(item.status, [...(groups.get(item.status) ?? []), item.id]);
  return groups;
}

/**
 * Moves items to Draft / Finished / Live, then says so in a toast whose Undo
 * puts each item back to the status it had. Returns the action's error
 * (already in the admin's language), or null when it worked.
 */
export async function changeListingStatus(
  kind: CatalogKind,
  items: StatusItem[],
  to: ListingStatus,
  words: StatusWords,
  refresh: () => void,
): Promise<string | null> {
  const ids = items.map((i) => i.id);
  let result;
  try {
    result = await bulkSetCatalogStatus(kind, ids, to);
  } catch {
    return words.failed;
  }
  if (!result.ok) return words.translate(result.error);
  refresh();
  const before = items.filter((i) => i.status !== to);
  toast({
    message: words.done(ids.length, to),
    action: before.length
      ? {
          label: words.undo,
          run: async () => {
            try {
              for (const [status, group] of groupByStatus(before)) {
                const back = await bulkSetCatalogStatus(kind, group, status);
                if (!back.ok) {
                  toast({ message: words.translate(back.error), tone: "error" });
                  return;
                }
              }
              toast({ message: words.undone, tone: "info" });
            } catch {
              toast({ message: words.failed, tone: "error" });
            }
            refresh();
          },
        }
      : undefined,
  });
  return null;
}

/** The StatusWords for changeListingStatus, in the admin's language. */
export function useStatusWords(): StatusWords {
  const t = useTranslations("admin.catalog.bulk");
  const tl = useTranslations("admin.catalog.listing");
  const tt = useTranslations("admin.toast");
  const common = useTranslations("admin.common");
  const translate = useAdminMessage();
  return useMemo(
    () => ({
      done: (count: number, status: ListingStatus) => t("changed", { count, status: tl(`${status}.label`) }),
      undo: tt("undo"),
      undone: tt("undone"),
      translate,
      failed: common("failed"),
    }),
    [t, tl, tt, common, translate],
  );
}
