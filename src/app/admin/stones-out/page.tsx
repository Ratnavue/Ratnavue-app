import Link from "next/link";
import { BackLink } from "@/components/admin/BackLink";
import { Panel } from "@/components/admin/ledger/Panel";
import { DeleteOut, MarkBackDialog, SendOutDialog } from "@/components/admin/ledger/StonesOutForms";
import { dueStatus } from "@/lib/payments-shared";
import { getStockBook } from "@/lib/stock";
import { getHolders, getStonesOut, outChoices } from "@/lib/stones-out";
import { purposeLabel } from "@/lib/stones-out-shared";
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
  const daysOut = (sent: Date) => Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - sent.getTime()) / 86_400_000));

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Stones Out</h1>
          <p className="mt-1 max-w-prose text-sm text-charcoal/65">Stones that are yours but with a cutter, a lab, a broker or a buyer on approval. They stay in your stock, so nothing here changes the store.</p>
        </div>
        <SendOutDialog stones={outChoices(book)} holders={holders} today={today} />
      </div>

      <Panel className="mt-6" title={`Out now${open.length > 0 ? ` (${open.length})` : ""}`}>
        {open.length === 0 ? (
          <p className="text-sm text-charcoal/65">Everything is with you.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {open.map(({ out, what, href }) => {
              const due = dueStatus(out.dueOn, today);
              return (
                <li key={out.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link href={href} className="text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">{what}</Link>
                    <p className="text-charcoal/75">
                      With {out.holder}
                      {out.phone && <> · <a href={`tel:${out.phone.replace(/[^\d+]/g, "")}`} className="text-gold-deep underline">{out.phone}</a></>}
                      {` · ${purposeLabel(out.purpose)}`}
                    </p>
                    <p className="text-xs text-charcoal/65">{`Since ${ledgerDate(out.sentOn)} (${daysOut(out.sentOn)} days)`}{due && <span className={due.late ? "text-red-700" : ""}>{` · ${due.late ? due.label : due.label.replace("Due", "due back")}`}</span>}</p>
                    {out.note && <p className="mt-1 whitespace-pre-line text-xs text-charcoal/75">{out.note}</p>}
                  </div>
                  <MarkBackDialog id={out.id} what={`${what}, from ${out.holder}`} today={today} />
                  <SendOutDialog holders={holders} today={today} initial={{ id: out.id, what, purpose: out.purpose, holder: out.holder, phone: out.phone, sentOn: toDateInput(out.sentOn), dueOn: out.dueOn && toDateInput(out.dueOn), note: out.note }} />
                  <DeleteOut id={out.id} what={what} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel className="mt-6" title="Came back" hint={back.length === HISTORY ? `The latest ${HISTORY}.` : undefined}>
        {back.length === 0 ? (
          <p className="text-sm text-charcoal/65">None yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {back.map(({ out, what, href }) => (
              <li key={out.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 text-sm">
                <Link href={href} className="min-w-0 flex-1 basis-60 text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">
                  {what}
                  <span className="block text-xs text-charcoal/65">{[out.holder, purposeLabel(out.purpose), `${ledgerDate(out.sentOn)} to ${ledgerDate(out.backOn!)}`, out.backNote].filter(Boolean).join(" · ")}</span>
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
