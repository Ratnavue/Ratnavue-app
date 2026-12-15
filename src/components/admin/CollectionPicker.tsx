import Link from "next/link";

export interface CollectionPickerData {
  options: { key: string; label: string; emoji: string }[];
  /** Keys of the collections the item is in now. */
  selected: string[];
}

/** Tick the collections a gemstone or jewelry piece belongs to — saved with
 * the rest of its form (see lib/collection-membership.ts). */
export function CollectionPicker({ options, selected, canManage }: CollectionPickerData & { canManage: boolean }) {
  return (
    <section className="rounded-xl border border-border-subtle bg-ivory-soft/50 p-4">
      {/* Tells the server this form had the picker, so an empty one means "in none". */}
      <input type="hidden" name="collectionsField" value="1" />
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">Collections</p>
      <p className="mt-1 text-xs text-charcoal/50">
        Shows this item on each ticked collection&apos;s page, and on the home page&apos;s Collections row.{" "}
        <Link href="/admin/collection-order" className="text-gold-deep underline">Change the order</Link>
        {/* Managing collections themselves is admin-only. */}
        {canManage && (
          <>
            {" "}
            <Link href="/admin/alt-collections" className="text-gold-deep underline">Create or edit collections</Link>
          </>
        )}
      </p>
      {options.length === 0 ? (
        <p className="mt-2 text-sm text-charcoal/60">No collections yet.</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {options.map((c) => (
            <label
              key={c.key}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-sm text-charcoal/80 has-[:checked]:border-gold has-[:checked]:bg-gold/10"
            >
              <input type="checkbox" name="collections" value={c.key} defaultChecked={selected.includes(c.key)} className="accent-gold" />
              {c.emoji && <span aria-hidden>{c.emoji}</span>}
              {c.label}
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
