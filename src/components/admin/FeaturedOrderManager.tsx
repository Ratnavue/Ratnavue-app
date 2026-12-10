"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpToLine, ChevronDown, ChevronUp, Eye, GripVertical } from "lucide-react";
import { setFeaturedOrder } from "@/actions/page-content";
import { MarketProvider } from "@/components/providers/MarketProvider";
import { CardSlider } from "@/components/ui/CardSlider";
import type { FeaturedKind } from "@/lib/featured-order";
import type { Market } from "@/lib/market-shared";
import { cn } from "@/lib/utils";

export interface FeaturedOrderItem {
  id: string;
  name: string;
  /** A short line under the name, e.g. "Blue Sapphire · 2.1 ct". */
  detail: string;
  /** Listed on the store (listing status Live); others are featured but hidden. */
  live: boolean;
  thumbUrl?: string;
}

// The order of one store's Featured Gemstones or Featured Jewelry, with a
// copy of that home page row beside it. Moves show at once and save in the
// background, one after another so a quick run of clicks lands in order.
// Reordering is buttons, not drag-and-drop, like every other admin list here
// (see SubcultureItemsManager).
export function FeaturedOrderManager({
  market,
  kind,
  title,
  items: initial,
  cards,
  limit,
  showing,
}: {
  market: Market;
  kind: FeaturedKind;
  title: string;
  items: FeaturedOrderItem[];
  /** Each item's real store card, rendered on the server, by id. */
  cards: Record<string, ReactNode>;
  /** How many the home page shows. */
  limit: number;
  /** Whether the section is switched on (Text → Sections). */
  showing: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingSaves = useRef(0);

  function save(next: FeaturedOrderItem[]) {
    setItems(next);
    setError(null);
    setSaving(true);
    pendingSaves.current++;
    const ids = next.map((i) => i.id);
    queue.current = queue.current.then(async () => {
      try {
        const result = await setFeaturedOrder(market, kind, ids);
        if (!result.ok) setError(result.error);
      } catch {
        setError("Couldn't save the order. Please try again.");
      } finally {
        if (--pendingSaves.current === 0) setSaving(false);
      }
    });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return;
    save(moved(items, from, to));
  }

  // Drag to reorder, by the grip on each row: pointer events rather than the
  // browser's drag-and-drop, so it works with a finger as well as a mouse.
  // While dragging, `draft` is the order under the pointer — the list and
  // the preview follow it — and it is saved on release (Escape cancels).
  const [draft, setDraft] = useState<FeaturedOrderItem[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const list = draft ?? items;

  function startDrag(e: React.PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragId(id);
    setDraft(items);
  }

  function dragOver(e: React.PointerEvent) {
    if (!dragId || !draft) return;
    // The dragged row goes after every other row whose middle is above the pointer.
    let to = 0;
    for (const item of draft) {
      if (item.id === dragId) continue;
      const rect = rowRefs.current.get(item.id)?.getBoundingClientRect();
      if (rect && e.clientY > rect.top + rect.height / 2) to++;
    }
    const from = draft.findIndex((i) => i.id === dragId);
    if (from !== to) setDraft(moved(draft, from, to));
  }

  function endDrag(commit: boolean) {
    if (!dragId) return;
    if (commit && draft && draft.some((item, i) => item.id !== items[i].id)) save(draft);
    setDragId(null);
    setDraft(null);
  }

  useEffect(() => {
    if (!dragId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setDragId(null);
      setDraft(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dragId]);

  // What the store shows: the live ones, in this order, up to the limit.
  const shown = list.filter((i) => i.live).slice(0, limit);
  const shownIds = new Set(shown.map((i) => i.id));
  const listHref = kind === "gemstone" ? "/admin/gems" : "/admin/jewelry";

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-medium text-charcoal">{title}</p>
          <span className="text-xs text-charcoal/55" aria-live="polite">
            {saving ? "Saving…" : error ? "" : items.length > 0 ? "Order saved" : ""}
          </span>
        </div>
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
        {items.length === 0 ? (
          <p className="mt-3 rounded-xl border border-border-subtle bg-surface p-4 text-sm text-charcoal/60">
            Nothing featured yet. Star items on the{" "}
            <Link href={listHref} className="text-gold underline">
              {kind === "gemstone" ? "Gemstones" : "Jewelry"} list
            </Link>
            .
          </p>
        ) : (
          <ol className="mt-3 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
            {list.map((item, i) => {
              const onStore = shownIds.has(item.id);
              const dragging = item.id === dragId;
              return (
                <li
                  key={item.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(item.id, el);
                    else rowRefs.current.delete(item.id);
                  }}
                  className={cn(
                    "flex items-center gap-3 p-3",
                    !onStore && "bg-charcoal/[0.03]",
                    dragging && "relative z-10 bg-surface shadow-lg ring-1 ring-gold/60",
                  )}
                >
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={`Drag ${item.name} to reorder`}
                    title="Drag to reorder"
                    onPointerDown={(e) => startDrag(e, item.id)}
                    onPointerMove={dragOver}
                    onPointerUp={() => endDrag(true)}
                    onPointerCancel={() => endDrag(false)}
                    className={cn("-my-1 -ml-1 flex shrink-0 touch-none select-none items-center gap-1 rounded p-1 text-charcoal/40 hover:bg-charcoal/5 hover:text-charcoal", dragging ? "cursor-grabbing" : "cursor-grab")}
                  >
                    <GripVertical size={16} aria-hidden />
                    <span className="w-4 text-right text-xs tabular-nums text-charcoal/50">{i + 1}</span>
                  </span>
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-md border border-border-subtle bg-ivory-soft">
                    {item.thumbUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.thumbUrl} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className={cn("min-w-0 flex-1", !onStore && "opacity-60")}>
                    <p className="truncate text-sm text-charcoal">{item.name}</p>
                    <p className="truncate text-xs text-charcoal/55">
                      {!item.live ? "Not live — hidden on the store" : !onStore ? `Past the first ${limit} — not shown` : item.detail}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <IconButton label={`Move ${item.name} to the front`} disabled={i === 0} onClick={() => move(i, 0)}>
                      <ArrowUpToLine size={15} />
                    </IconButton>
                    <IconButton label={`Move ${item.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                      <ChevronUp size={17} />
                    </IconButton>
                    <IconButton label={`Move ${item.name} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                      <ChevronDown size={17} />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-2 text-xs text-charcoal/55">
          The home page shows the first {limit} that are live. A newly starred item goes to the front.
        </p>
      </div>

      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/65">
          <Eye size={13} aria-hidden /> How the home page shows it
        </p>
        <div className="rounded-xl border border-border-subtle bg-ivory p-5 shadow-sm">
          {!showing && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              This section is switched off (Text → Sections, below), so customers don&apos;t see it.
            </p>
          )}
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">Hand selected</p>
          <p className="mt-2 font-serif text-2xl text-charcoal">{title}</p>
          {shown.length === 0 ? (
            <p className="mt-4 text-sm text-charcoal/55">No live featured items — the section is hidden on the store.</p>
          ) : (
            <MarketProvider market={market}>
              <CardSlider className="mt-5">
                {shown.map((item) => (
                  // A picture of the row, not a way into the store.
                  <div key={item.id} inert className="w-[calc(50%-8px)] shrink-0 snap-start lg:w-[calc(33.333%-11px)] 2xl:w-[calc(25%-12px)]">
                    {cards[item.id]}
                  </div>
                ))}
              </CardSlider>
            </MarketProvider>
          )}
        </div>
      </div>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-1 text-charcoal/50 hover:bg-charcoal/5 hover:text-charcoal disabled:opacity-25 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

/** `list` with the item at `from` moved to `to`. */
function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
