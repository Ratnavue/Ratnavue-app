import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { Notes } from "@/components/admin/ledger/BackOffice";
import { Panel } from "@/components/admin/ledger/Panel";
import { ledgerMoney } from "@/lib/trade-shared";
import { OUT_PURPOSES } from "@/lib/stones-out-shared";
import type { ListingRef } from "@/lib/stock";

// Admin-only records at the bottom of a listing or lot. The page decides who
// sees them.

const when = (d: Date, locale: string) => d.toLocaleString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Colombo" });

export async function ItemNotes({ owner }: { owner: ListingRef | { lotId: string } }) {
  const [notes, t, locale] = await Promise.all([prisma.itemNote.findMany({ where: owner, orderBy: { createdAt: "desc" } }), getTranslations("admin.ledger.records"), getLocale()]);
  return (
    <Panel className="mt-6" title={t("notes")} hint={t("notesHint")}>
      <Notes owner={owner} notes={notes.map((n) => ({ id: n.id, text: n.text, by: `${n.byName}, ${when(n.createdAt, locale)}` }))} />
    </Panel>
  );
}

const SHOWN = 30;

/** Notes, price history and where it is, for a gem or jewelry listing. */
export async function ListingRecords({ listing }: { listing: ListingRef }) {
  const [changes, out, t, tOut, locale] = await Promise.all([
    prisma.priceChange.findMany({ where: listing, orderBy: { createdAt: "desc" }, take: SHOWN }),
    prisma.stoneOut.findFirst({ where: { ...listing, backOn: null } }),
    getTranslations("admin.ledger.records"),
    getTranslations("admin.ledger.out.purpose"),
    getLocale(),
  ]);
  const money = (v: number | null, currency: string) => (v === null ? t("none") : ledgerMoney(v, currency));
  return (
    <div className="max-w-3xl">
      {out && <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">{t("outWith", { holder: out.holder, purpose: tOut(out.purpose in OUT_PURPOSES ? out.purpose : "other") })}</p>}
      <ItemNotes owner={listing} />
      <Panel className="mt-6" title={t("history")} hint={t("historyHint")}>
        {changes.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("noChanges")}</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {changes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm text-charcoal">
                <span>{c.label}</span>
                <span className="tabular-nums">{t("change", { from: money(c.oldAmount, c.currency), to: money(c.newAmount, c.currency) })}</span>
                <span className="text-xs text-charcoal/65">{`${c.byName}, ${when(c.createdAt, locale)}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
