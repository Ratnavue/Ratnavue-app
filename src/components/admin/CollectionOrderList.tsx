"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { moveCollectionItem } from "@/actions/subculture-items";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export interface CollectionOrderItem {
  id: string;
  name: string;
  kind: string;
  market: string;
  published: boolean;
  featured: boolean;
  imageUrl: string | null;
}

/** One collection's items in display order, each with Move up / Move down. */
export function CollectionOrderList({ items, showStore }: { items: CollectionOrderItem[]; showStore: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);

  function move(id: string, direction: "up" | "down") {
    setError(null);
    startTransition(async () => {
      try {
        const result = await moveCollectionItem(id, direction);
        if (!result.ok) setError(result.error);
        router.refresh();
      } catch {
        setError("That item couldn't be moved. Please try again.");
      }
    });
  }

  if (items.length === 0) {
    return <p className="rounded-xl border border-dashed border-border-subtle p-6 text-sm text-charcoal/60">No items in this collection yet.</p>;
  }

  return (
    <>
      <ol className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface">
        {items.map((item, i) => (
          <li key={item.id} className="flex items-center gap-4 p-3">
            <span className="w-6 shrink-0 text-right text-sm tabular-nums text-charcoal/50">{i + 1}</span>
            <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-charcoal/5">
              {item.imageUrl && <Image src={item.imageUrl} alt="" fill sizes="48px" className="object-cover" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-charcoal">{item.name}</span>
              <span className="block text-xs text-charcoal/55">
                {item.kind}
                {showStore && ` · ${item.market === "lk" ? "Sri Lanka" : "International"}`}
                {item.featured && " · Featured"}
                {!item.published && " · Not published (hidden on the site)"}
              </span>
            </span>
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                aria-label={`Move ${item.name} up`}
                onClick={() => move(item.id, "up")}
                disabled={pending || i === 0}
                className="rounded-md border border-border-subtle p-2 text-charcoal/70 hover:border-charcoal/40 hover:text-charcoal disabled:opacity-30"
              >
                <ArrowUp size={16} />
              </button>
              <button
                type="button"
                aria-label={`Move ${item.name} down`}
                onClick={() => move(item.id, "down")}
                disabled={pending || i === items.length - 1}
                className="rounded-md border border-border-subtle p-2 text-charcoal/70 hover:border-charcoal/40 hover:text-charcoal disabled:opacity-30"
              >
                <ArrowDown size={16} />
              </button>
            </span>
          </li>
        ))}
      </ol>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </>
  );
}
