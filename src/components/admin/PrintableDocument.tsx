import { DocumentFrame, DocumentParty, DocumentTable } from "@/components/admin/DocumentFrame";
import { formatPrice } from "@/lib/utils";

const dateFormat: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" };

export interface PrintableLineItem {
  label: string;
  specLine?: string | null;
  quantity: number;
  amount: number;
}

/** The printable Quote and Invoice views, for quotes and carts from the
 * store. Private sales have their own (ledger/[id]/receipt). */
export function PrintableDocument({
  kind,
  reference,
  issuedDate,
  validUntil,
  customerName,
  customerEmail,
  customerPhone,
  items,
  amount,
  footerNote,
  backHref,
  backLabel,
}: {
  kind: "Quote" | "Invoice";
  reference: string;
  issuedDate: Date;
  validUntil?: Date | null;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  /** One row per accepted quote/sourcing request — a plain per-quote Quote
   * or Invoice always has exactly one; a cart invoice can have several,
   * which is the whole reason this is an array rather than flat props. */
  items: PrintableLineItem[];
  /** The document's total — always the sum of items' own amounts, but
   * passed explicitly rather than derived so callers don't each redo that
   * arithmetic (and floating-point summation) themselves. */
  amount: number;
  footerNote?: string;
  backHref: string;
  backLabel: string;
}) {
  const date = (d: Date) => d.toLocaleDateString("en-US", dateFormat);
  return (
    <DocumentFrame kind={kind} reference={reference} dates={[date(issuedDate), ...(validUntil ? [`Valid until ${date(validUntil)}`] : [])]} backHref={backHref} backLabel={backLabel}>
      <DocumentParty label={kind === "Invoice" ? "Billed to" : "Prepared for"} name={customerName} details={[customerEmail, customerPhone]} />
      <DocumentTable items={items.map((i) => ({ label: i.label, detail: i.specLine, quantity: String(i.quantity), amount: formatPrice(i.amount) }))} totals={[{ label: "Total", value: formatPrice(amount) }]} />
      {footerNote && (
        <div className="mt-14 border-t border-border-subtle pt-6">
          <p className="font-serif text-base italic text-charcoal/70">Thank you for choosing Ratnavue.</p>
          <p className="mt-2 text-xs leading-relaxed text-charcoal/60">{footerNote}</p>
        </div>
      )}
    </DocumentFrame>
  );
}
