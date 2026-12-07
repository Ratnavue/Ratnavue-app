import { prisma } from "@/lib/prisma";
import { Notes } from "@/components/admin/ledger/BackOffice";
import { Panel } from "@/components/admin/ledger/Panel";
import { ledgerMoney } from "@/lib/trade-shared";
import { purposeLabel } from "@/lib/stones-out-shared";
import type { ListingRef } from "@/lib/stock";

// Admin-only records at the bottom of a listing or lot. The page decides who
// sees them.

const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Colombo" });

export async function ItemNotes({ owner }: { owner: ListingRef | { lotId: string } }) {
  const notes = await prisma.itemNote.findMany({ where: owner, orderBy: { createdAt: "desc" } });
  return (
    <Panel className="mt-6" title="Private notes" hint="Only admins see these.">
      <Notes owner={owner} notes={notes.map((n) => ({ id: n.id, text: n.text, by: `${n.byName}, ${when(n.createdAt)}` }))} />
    </Panel>
  );
}

const SHOWN = 30;

/** Notes, price history and where it is, for a gem or jewelry listing. */
export async function ListingRecords({ listing }: { listing: ListingRef }) {
  const [changes, out] = await Promise.all([
    prisma.priceChange.findMany({ where: listing, orderBy: { createdAt: "desc" }, take: SHOWN }),
    prisma.stoneOut.findFirst({ where: { ...listing, backOn: null } }),
  ]);
  const money = (v: number | null, currency: string) => (v === null ? "none" : ledgerMoney(v, currency));
  return (
    <div className="max-w-3xl">
      {out && <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">{`Out with ${out.holder}: ${purposeLabel(out.purpose).toLowerCase()}.`}</p>}
      <ItemNotes owner={listing} />
      <Panel className="mt-6" title="Price history" hint="Every change of price or cost from now on. Only admins see this.">
        {changes.length === 0 ? (
          <p className="text-sm text-charcoal/65">No changes yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {changes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm text-charcoal">
                <span>{c.label}</span>
                <span className="tabular-nums">{`${money(c.oldAmount, c.currency)} to ${money(c.newAmount, c.currency)}`}</span>
                <span className="text-xs text-charcoal/65">{`${c.byName}, ${when(c.createdAt)}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
