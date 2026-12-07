import { Badge } from "@/components/ui/Badge";
import { BALANCE_LABELS, type Balance } from "@/lib/payments-shared";

const STYLES = {
  paid: "border-emerald-200 bg-emerald-50 text-emerald-800",
  part: "border-amber-200 bg-amber-50 text-amber-800",
  unpaid: "border-red-200 bg-red-50 text-red-700",
  over: "border-amber-200 bg-amber-50 text-amber-800",
};

export function BalanceBadge({ state }: { state: Balance["state"] }) {
  return <Badge className={STYLES[state]}>{BALANCE_LABELS[state]}</Badge>;
}
