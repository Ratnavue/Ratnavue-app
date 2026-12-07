import { BalanceBadge } from "@/components/admin/ledger/BalanceBadge";
import { Panel } from "@/components/admin/ledger/Panel";
import { PayLaterDialog, PaymentDialog, PaymentList } from "@/components/admin/ledger/Payments";
import { dealBalance, dealMoney, dueStatus, methodLabel, type Deal } from "@/lib/payments-shared";
import { ledgerDate, toDateInput } from "@/lib/trade-shared";

interface PaymentRecord {
  id: string;
  amount: number;
  paidOn: Date;
  method: string;
  reference: string | null;
  note: string | null;
  fileKey: string | null;
}

/** What's been paid on a sale or lot, and what's left. */
export function PaymentsPanel({ kind, deal, today }: { kind: "sale" | "lot"; deal: Omit<Deal, "payments"> & { id: string; payments: PaymentRecord[] }; today: string }) {
  const balance = dealBalance(deal);
  const money = (v: number) => dealMoney(v, balance.currency);
  const due = balance.owed > 0 ? dueStatus(deal.dueOn, today) : null;
  return (
    <Panel
      className="mt-6"
      title={kind === "sale" ? "Payments from the customer" : "Payments to the supplier"}
      action={balance.owed !== 0 && <PaymentDialog key={balance.owed} deal={{ kind, id: deal.id, owed: balance.owed, currency: balance.currency }} today={today} />}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-charcoal">
        <BalanceBadge state={balance.state} />
        {deal.payInParts && (
          <span>
            {`Paid ${money(balance.paid)} of ${money(balance.total - balance.returned)}`}
            {balance.owed > 0 && <strong className="font-medium">{`, ${money(balance.owed)} still owed`}</strong>}
            {balance.owed < 0 && <strong className="font-medium">{`, ${money(-balance.owed)} to give back`}</strong>}
          </span>
        )}
        {due && <span className={due.late ? "text-red-700" : "text-charcoal/75"}>{due.label}</span>}
        {(balance.owed > 0 || !deal.payInParts) && <PayLaterDialog kind={kind} id={deal.id} payInParts={deal.payInParts} dueOn={deal.dueOn && toDateInput(deal.dueOn)} canUndo={deal.payments.length === 0 && !deal.returns?.length} />}
      </div>
      {deal.payInParts && (
        <div className="mt-4">
          <PaymentList
            payments={deal.payments.map((p) => ({
              id: p.id,
              amount: p.amount < 0 ? `${money(-p.amount)} given back` : money(p.amount),
              details: [ledgerDate(p.paidOn), methodLabel(p.method), p.reference, p.note].filter(Boolean).join(" · "),
              hasFile: !!p.fileKey,
            }))}
          />
        </div>
      )}
    </Panel>
  );
}
