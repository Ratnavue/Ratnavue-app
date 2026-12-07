import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { Pagination } from "@/components/ui/Pagination";

const PAGE_SIZE = 50;
const TIME_ZONE = "Asia/Colombo";

export default async function ActivityPage({ searchParams }: PageProps<"/admin/activity">) {
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const where = q ? { OR: [{ summary: contains }, { byName: contains }] } : {};
  const [entries, total] = await Promise.all([
    prisma.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.activityLog.count({ where }),
  ]);
  const days = new Map<string, typeof entries>();
  for (const e of entries) {
    const day = e.createdAt.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE });
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return (
    <div className="max-w-4xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Activity</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">Who changed what in your ledger, stock, listings and documents, and edits to store sales.</p>
      <div className="mt-4"><AdminSearchBox placeholder="Search by person or what happened..." /></div>
      {[...days].map(([day, rows]) => (
        <section key={day} className="mt-6">
          <h2 className="text-xs uppercase tracking-wide text-charcoal/65">{day}</h2>
          <ul className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface px-5">
            {rows.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2.5 text-sm">
                <span className="w-12 tabular-nums text-xs text-charcoal/65">{e.createdAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })}</span>
                {e.href ? <Link href={e.href} className="min-w-0 flex-1 basis-60 text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">{e.summary}</Link> : <span className="min-w-0 flex-1 basis-60 text-charcoal [overflow-wrap:anywhere]">{e.summary}</span>}
                <span className="text-xs text-charcoal/65">{e.byName}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {entries.length === 0 && <p className="mt-6 text-sm text-charcoal/65">{q ? "Nothing matches that search." : "Nothing recorded yet."}</p>}
      <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} searchParams={sp} />
    </div>
  );
}
