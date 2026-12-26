import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { BuyerDialog } from "@/components/admin/external-buyers/BuyerForms";
import { Badge } from "@/components/ui/Badge";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { externalFormatters } from "@/lib/external-buyers-shared";
import { ContactLinks } from "@/components/admin/ContactLinks";
import { BuyerAlerts } from "@/components/admin/external-buyers/BuyerAlerts";
import { auth } from "@/lib/auth";
import { getCommerceSettings } from "@/lib/commerce-settings";
import { emailProvider } from "@/lib/email";
import { salesInbox } from "@/lib/staff-alerts";

export async function generateMetadata() {
  const t = await getTranslations("externalBuyers");
  return { title: t("title") };
}

export default async function ExternalBuyersPage({ searchParams }: PageProps<"/admin/external-buyers">) {
  const [sp, t, locale, session] = await Promise.all([searchParams, getTranslations("externalBuyers"), getLocale(), auth()]);
  // Who hears about buyers' comments and thumbs: admins set it.
  const alerts = session?.user?.role === "ADMIN" ? (await getCommerceSettings()).buyerAlertEmails : null;
  const f = externalFormatters(locale, t);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const [buyers, openRequests] = await Promise.all([
    prisma.externalBuyer.findMany({
      where: q
        ? { OR: [{ name: contains }, { company: contains }, { country: contains }, { phone: contains }, { email: contains }, { requests: { some: { items: { some: { variety: contains } } } } }] }
        : {},
      orderBy: { name: "asc" },
      include: { requests: { select: { status: true, openedOn: true }, orderBy: { openedOn: "desc" } } },
    }),
    prisma.externalRequest.findMany({
      where: { status: "OPEN" },
      orderBy: { openedOn: "desc" },
      take: 100,
      include: {
        buyer: { select: { name: true, country: true } },
        items: { orderBy: { sortOrder: "asc" } },
        submissions: { select: { status: true } },
      },
    }),
  ]);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <BuyerDialog />
      </div>

      {!q && openRequests.length > 0 && (
        <section className="mt-6">
          <h2 className="font-serif text-xl text-charcoal">{t("openRequests")}</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {openRequests.map((r) => {
              const pending = r.submissions.filter((s) => s.status === "PENDING").length;
              const accepted = r.submissions.filter((s) => s.status === "ACCEPTED").length;
              const summary = [
                r.budget == null ? t("openBudget") : f.money(Number(r.budget), r.budgetCurrency),
                t("submissionCount", { count: r.submissions.length }),
                pending > 0 && t("statusCount", { count: pending, status: t("submissionStatus.PENDING") }),
                accepted > 0 && t("statusCount", { count: accepted, status: t("submissionStatus.ACCEPTED") }),
              ].filter(Boolean);
              return (
                <li key={r.id}>
                  <Link href={`/admin/external-buyers/requests/${r.id}`} className="block rounded-xl border border-border-subtle bg-surface p-4 hover:border-gold/60">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium text-charcoal">{r.buyer.name}{r.buyer.country && <span className="font-normal text-charcoal/65"> · {r.buyer.country}</span>}</span>
                      <span className="text-xs text-charcoal/65">{t("opened", { date: f.date(r.openedOn) })}</span>
                    </div>
                    {r.title && <p className="mt-1 text-sm text-charcoal/80">{r.title}</p>}
                    <ul className="mt-2 text-sm text-charcoal/80">
                      {r.items.map((item) => <li key={item.id}>{f.item({ ...item, amount: Number(item.amount), pieceWeight: item.pieceWeight == null ? null : Number(item.pieceWeight) })}</li>)}
                    </ul>
                    <p className="mt-2 text-xs text-charcoal/65">{summary.join(" · ")}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <h2 className="mt-8 font-serif text-xl text-charcoal">{t("buyers")}</h2>
      <div className="mt-3"><AdminSearchBox placeholder={t("search")} /></div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">{t("col.buyer")}</th>
              <th className="px-4 py-3">{t("col.country")}</th>
              <th className="px-4 py-3">{t("col.contact")}</th>
              <th className="px-4 py-3">{t("col.requests")}</th>
              <th className="px-4 py-3">{t("col.latest")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {buyers.map((b) => {
              const open = b.requests.filter((r) => r.status === "OPEN").length;
              return (
                <tr key={b.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/external-buyers/${b.id}`} className="text-charcoal hover:text-gold-deep">{b.name}</Link>
                    {b.company && <span className="block text-xs text-charcoal/65">{b.company}</span>}
                  </td>
                  <td data-label={t("col.country")} className={`${CARD_TD} text-charcoal/75`}>{b.country ?? t("notGiven")}</td>
                  <td data-label={t("col.contact")} className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{b.phone || b.whatsapp || b.email ? <ContactLinks phone={b.phone} whatsapp={b.whatsapp} email={b.email} /> : t("none")}</td>
                  <td data-label={t("col.requests")} className={`${CARD_TD} text-charcoal/75`}>
                    {b.requests.length}
                    {open > 0 && <Badge className="ml-2 border-sapphire-soft/30 bg-sapphire-soft/15 text-sapphire">{t("statusCount", { count: open, status: t("requestStatus.OPEN") })}</Badge>}
                  </td>
                  <td data-label={t("col.latest")} className={`${CARD_TD} text-charcoal/75`}>{b.requests[0] ? f.date(b.requests[0].openedOn) : t("noneYet")}</td>
                </tr>
              );
            })}
            {buyers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? t("noMatches") : t("noBuyers")}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {alerts && <BuyerAlerts emails={alerts} salesInbox={salesInbox()} emailReady={emailProvider() !== null} />}
    </div>
  );
}
