import Link from "next/link";
import { Banknote, Gem, HandCoins, PackagePlus, Receipt, Send } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { ListingStatusBadge } from "@/components/admin/ListingStatusField";
import { getStockBook } from "@/lib/stock";
import { formatQuantity } from "@/lib/stock-shared";
import { ledgerMoney, lotCode } from "@/lib/trade-shared";

// Made for a phone held in one hand, with a customer waiting: the six things
// done most, and what a stone cost.
const ACTIONS = [
  { href: "/admin/ledger/new", label: "Record a sale", icon: Banknote },
  { href: "/admin/owed", label: "Take a payment", icon: HandCoins },
  { href: "/admin/ledger#add-expense", label: "Add an expense", icon: Receipt },
  { href: "/admin/lots", label: "Add a lot", icon: PackagePlus },
  { href: "/admin/stones-out", label: "Send stones out", icon: Send },
  { href: "/admin/gems/new", label: "List a gem", icon: Gem },
];
const FOUND = 15;

export default async function QuickPage({ searchParams }: PageProps<"/admin/quick">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-serif text-3xl text-charcoal">Quick Actions</h1>
      <nav aria-label="Quick actions" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ACTIONS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex min-h-28 flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 text-charcoal active:bg-ivory-soft sm:hover:border-gold">
            <Icon size={26} strokeWidth={1.5} className="text-gold-deep" aria-hidden />
            <span className="text-base">{label}</span>
          </Link>
        ))}
      </nav>
      <h2 className="mt-8 font-serif text-xl text-charcoal">Check stock</h2>
      <div className="mt-3 sm:[&>div]:max-w-none"><AdminSearchBox placeholder="Stone, item number or lot..." /></div>
      {q.length >= 2 && <StockSearch q={q} />}
    </div>
  );
}

async function StockSearch({ q }: { q: string }) {
  const contains = { contains: q, mode: "insensitive" as const };
  const listing = {
    where: { OR: [{ name: contains }, { itemNumber: contains }] },
    orderBy: { createdAt: "desc" as const },
    take: FOUND,
    select: { id: true, name: true, itemNumber: true, market: true, listingStatus: true, stockStatus: true, costPrice: true, price: true, retailPrice: true, lkrPrice: true, lkrRetailPrice: true, stonesOut: { where: { backOn: null }, select: { holder: true } } },
  };
  const [book, gems, jewelry] = await Promise.all([getStockBook(), prisma.gemstone.findMany(listing), prisma.jewelryPiece.findMany(listing)]);
  const needle = q.toLowerCase();
  const loose = book.lots.flatMap((lot) => lot.stockItems.filter((i) => i.left > 0 && [i.name, lot.name, lotCode(lot.number)].some((t) => t.toLowerCase().includes(needle))).map((item) => ({ lot, item }))).slice(0, FOUND);
  const listed = [...gems.map((g) => ({ ...g, path: "gems" })), ...jewelry.map((j) => ({ ...j, path: "jewelry" }))];
  if (loose.length + listed.length === 0) return <p className="mt-4 text-sm text-charcoal/65">Nothing found.</p>;

  return (
    <ul className="mt-4 space-y-3">
      {loose.map(({ lot, item }) => {
        const per = item.unit === "CT" ? "per ct" : "per pc";
        return (
          <li key={item.id} className="rounded-xl border border-border-subtle bg-surface p-4 text-sm">
            <Link href={`/admin/lots/${lot.id}`} className="text-base text-charcoal">{item.name}</Link>
            <p className="text-xs text-charcoal/65">{`${lotCode(lot.number)} · ${lot.name}`}</p>
            <Facts facts={[["Left", formatQuantity(item.left, item.unit)], ["Cost", item.unitCost === null ? "Not known" : `${ledgerMoney(item.unitCost, lot.currency)} ${per}`], [item.topFrom === "estimate" ? "Estimate" : "Best price", item.topPrice === null ? "None yet" : `${ledgerMoney(item.topPrice, lot.currency)} ${per}`]]} />
            {item.outs.length > 0 && <p className="mt-2 text-xs text-amber-800">{`Some are out with ${item.outs.map((o) => o.holder).join(", ")}`}</p>}
            <Link href={`/admin/ledger/new?item=${item.id}`} className="mt-3 inline-block py-1 text-gold-deep underline">Sell from this</Link>
          </li>
        );
      })}
      {listed.map((l) => {
        const lk = l.market === "lk";
        const money = (v: number | null) => (v === null ? "Not set" : ledgerMoney(v, lk ? "LKR" : "USD"));
        return (
          <li key={l.id} className="rounded-xl border border-border-subtle bg-surface p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2"><Link href={`/admin/${l.path}/${l.id}`} className="text-base text-charcoal">{l.name}</Link><ListingStatusBadge status={l.listingStatus} /></div>
            <p className="text-xs text-charcoal/65">{`${l.itemNumber} · ${lk ? "Sri Lanka store" : "International store"}`}</p>
            <Facts facts={[["Stock", { AVAILABLE: "Available", RESERVED: "Reserved", SOLD: "Sold" }[l.stockStatus]], ["Cost", money(l.costPrice)], ["Price", money(lk ? (l.lkrRetailPrice ?? l.lkrPrice) : (l.retailPrice ?? l.price))]]} />
            {l.stonesOut.length > 0 && <p className="mt-2 text-xs text-amber-800">{`Out with ${l.stonesOut[0].holder}`}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function Facts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="mt-2 grid grid-cols-3 gap-3">
      {facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-charcoal/65">{label}</dt><dd className="text-charcoal [overflow-wrap:anywhere]">{value}</dd></div>)}
    </dl>
  );
}
