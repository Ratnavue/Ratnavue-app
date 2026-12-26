import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { BackLink } from "@/components/admin/BackLink";
import { Panel } from "@/components/admin/ledger/Panel";
import { DeleteOut, MarkBackDialog, SendOutDialog } from "@/components/admin/ledger/StonesOutForms";
import { dueKey, dueStatus } from "@/lib/payments-shared";
import { getStockBook } from "@/lib/stock";
import { getHolders, getStonesOut, outChoices } from "@/lib/stones-out";
import { OUT_PURPOSES } from "@/lib/stones-out-shared";
import { ledgerDate, toDateInput, todayInColombo } from "@/lib/trade-shared";

const HISTORY = 50;

export default async function StonesOutPage() {
  const today = todayInColombo();
  const [open, back, book, holders] = await Promise.all([
    getStonesOut({ backOn: null }, [{ dueOn: { sort: "asc", nulls: "last" } }, { sentOn: "asc" }]),
    getStonesOut({ backOn: { not: null } }, [{ backOn: "desc" }], HISTORY),
    getStockBook(),
    getHolders(),
  ]);
  const [t, tPurpose, tCommon, locale] = await Promise.all([getTranslations("admin.ledger.stonesOut"), getTranslations("admin.ledger.out.purpose"), getTranslations("admin.common"), getLocale()]);
  const purposeLabel = (key: string) => tPurpose(key in OUT_PURPOSES ? key : "other");
  const daysOut = (sent: Date) => Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - sent.getTime()) / 86_400_000));

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <SendOutDialog stones={outChoices(book)} holders={holders} today={today} />
      </div>

      <Panel className="mt-6" title={open.length > 0 ? t("outNowCount", { count: open.length }) : t("outNow")}>
        {open.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("allWithYou")}</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {open.map(({ out, what, href }) => {
              const due = dueStatus(out.dueOn, today);
              return (
                <li key={out.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link href={href} className="text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">{what}</Link>
                    <p className="text-charcoal/75">
                      {t("with", { holder: out.holder })}
                      {out.phone && <> · <a href={`tel:${out.phone.replace(/[^\d+]/g, "")}`} className="text-gold-deep underline">{out.phone}</a></>}
                      {` · ${purposeLabel(out.purpose)}`}
                    </p>
                    <p className="text-xs text-charcoal/65">{t("since", { date: ledgerDate(out.sentOn, locale), days: daysOut(out.sentOn) })}{due && <span className={due.late ? "text-red-700" : ""}>{` · ${t(`due.${dueKey(due).key}`, { count: dueKey(due).count })}`}</span>}</p>
                    {out.note && <p className="mt-1 whitespace-pre-line text-xs text-charcoal/75">{out.note}</p>}
                  </div>
                  <MarkBackDialog id={out.id} what={t("whatFrom", { what, holder: out.holder })} today={today} />
                  <SendOutDialog holders={holders} today={today} initial={{ id: out.id, what, purpose: out.purpose, holder: out.holder, phone: out.phone, sentOn: toDateInput(out.sentOn), dueOn: out.dueOn && toDateInput(out.dueOn), note: out.note }} />
                  <DeleteOut id={out.id} what={what} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel className="mt-6" title={t("cameBack")} hint={back.length === HISTORY ? t("latest", { count: HISTORY }) : undefined}>
        {back.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("noneYet")}</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {back.map(({ out, what, href }) => (
              <li key={out.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 text-sm">
                <Link href={href} className="min-w-0 flex-1 basis-60 text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">
                  {what}
                  <span className="block text-xs text-charcoal/65">{[out.holder, purposeLabel(out.purpose), t("range", { from: ledgerDate(out.sentOn, locale), to: ledgerDate(out.backOn!, locale) }), out.backNote].filter(Boolean).join(" · ")}</span>
                </Link>
                <DeleteOut id={out.id} what={what} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
