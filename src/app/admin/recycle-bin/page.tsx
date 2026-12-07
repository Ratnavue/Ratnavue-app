import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BinActions } from "@/components/admin/ledger/BackOffice";
import { BIN_DAYS, BIN_KINDS, type BinKind } from "@/lib/recycle-bin";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

export default async function RecycleBinPage() {
  const records = await prisma.deletedRecord.findMany({ orderBy: { deletedAt: "desc" }, select: { id: true, kind: true, label: true, byName: true, deletedAt: true } });
  return (
    <div className="max-w-4xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Recycle Bin</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">{`Deleted sales, lots, payments, expenses, customers, suppliers and business documents stay here for ${BIN_DAYS} days. Restoring one brings back everything that went with it. Gem and jewelry listings don't come here: deleting those is still permanent.`}</p>
      <ul className="mt-6 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface px-5">
        {records.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 text-sm">
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-charcoal [overflow-wrap:anywhere]">{r.label}</p>
              <p className="text-xs text-charcoal/65">{`${BIN_KINDS[r.kind as BinKind] ?? "Item"} · deleted by ${r.byName} on ${day(r.deletedAt)} · kept until ${day(new Date(r.deletedAt.getTime() + BIN_DAYS * 86_400_000))}`}</p>
            </div>
            <BinActions id={r.id} label={r.label} />
          </li>
        ))}
        {records.length === 0 && <li className="py-10 text-center text-sm text-charcoal/65">The recycle bin is empty.</li>}
      </ul>
    </div>
  );
}
