import Link from "next/link";
import { PrintButton } from "@/components/admin/PrintButton";
import { getBusinessProfile } from "@/lib/business-profile";

/** The page every printed paper shares: the business's own details (from
 * /admin/business-profile) at the top, then what kind of paper it is.
 *
 * print:[color-adjust:exact] forces the gold accents to survive into the
 * printed/saved-PDF output: browsers strip background colors during print
 * by default unless told otherwise. */
export async function DocumentFrame({ kind, reference, dates, backHref, backLabel, showFooter = false, children }: {
  kind: string;
  reference: string;
  /** Lines under the reference: the date, "Valid until ..." */
  dates: string[];
  backHref: string;
  backLabel: string;
  /** The profile's own note, e.g. bank details. */
  showFooter?: boolean;
  children: React.ReactNode;
}) {
  const business = await getBusinessProfile();
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link href={backHref} className="text-sm text-charcoal/60 underline decoration-charcoal/30 underline-offset-2 hover:text-charcoal">
          ← {backLabel}
        </Link>
        <PrintButton />
      </div>

      <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm print:rounded-none print:border-0 print:shadow-none print:[-webkit-print-color-adjust:exact] print:[color-adjust:exact] print:[print-color-adjust:exact]">
        <div className="h-1.5 bg-gradient-to-r from-gold via-gold-soft to-gold" />

        <div className="p-6 sm:p-14 print:p-10">
          <div className="flex flex-wrap items-start justify-between gap-6 pb-8">
            <div className="min-w-0 max-w-sm">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a one-minute link */}
              {business.hasLogo && <img src="/admin/files/logo/default" alt="" className="mb-3 h-16 w-auto max-w-48 object-contain object-left" />}
              <p className="font-serif text-3xl tracking-wide text-charcoal [overflow-wrap:anywhere]">{business.name}</p>
              {business.tagline && <p className="mt-1.5 text-xs uppercase tracking-[0.25em] text-charcoal/60">{business.tagline}</p>}
              {business.address && <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-charcoal/65">{business.address}</p>}
              {business.contact && <p className="mt-1 text-xs text-charcoal/65 [overflow-wrap:anywhere]">{business.contact}</p>}
              {business.registration && <p className="mt-1 text-xs text-charcoal/65">{business.registration}</p>}
            </div>
            <div className="sm:text-right">
              <p className="font-serif text-2xl uppercase tracking-[0.15em] text-gold">{kind}</p>
              <p className="mt-2 inline-block rounded-full bg-gold/10 px-3 py-1 font-mono text-xs tracking-wide text-charcoal/70">{reference}</p>
              {dates.map((line) => <p key={line} className="mt-1 text-sm text-charcoal/65">{line}</p>)}
            </div>
          </div>

          <div className="h-px bg-gradient-to-r from-gold/40 via-border-subtle to-transparent" />
          {children}
          {showFooter && business.footer && <p className="mt-12 whitespace-pre-line border-t border-border-subtle pt-6 text-xs leading-relaxed text-charcoal/65">{business.footer}</p>}
        </div>
      </div>
    </div>
  );
}

export function DocumentParty({ label, name, details }: { label: string; name: string; details: (string | null | undefined)[] }) {
  return (
    <div className="mt-8">
      <p className="text-xs uppercase tracking-wide text-charcoal/60">{label}</p>
      <p className="mt-1.5 font-serif text-lg text-charcoal">{name}</p>
      {details.filter(Boolean).map((line) => <p key={line} className="text-sm text-charcoal/65">{line}</p>)}
    </div>
  );
}

/** Item lines, then totals with the last one large. */
export function DocumentTable({ items, totals }: { items: { label: string; detail?: string | null; quantity?: string; amount: string }[]; totals: { label: string; value: string }[] }) {
  return (
    <>
      <table className="mt-10 w-full text-sm">
        <thead>
          <tr className="border-b border-gold/30 text-left text-xs uppercase tracking-wide text-charcoal/60">
            <th className="pb-2.5 font-normal">Item</th>
            <th className="pb-2.5 text-right font-normal">Qty</th>
            <th className="pb-2.5 pl-4 text-right font-normal">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i} className="border-b border-border-subtle">
              <td className="py-5 align-top text-charcoal [overflow-wrap:anywhere]">
                {item.label}
                {item.detail && <span className="mt-1 block text-xs text-charcoal/60">{item.detail}</span>}
              </td>
              <td className="whitespace-nowrap py-5 text-right align-top text-charcoal/70">{item.quantity}</td>
              <td className="whitespace-nowrap py-5 pl-4 text-right align-top text-charcoal">{item.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 h-px bg-gradient-to-r from-transparent via-border-subtle to-gold/50" />
      <dl className="ml-auto mt-4 w-full max-w-xs space-y-2">
        {totals.map((t, i) => (
          <div key={t.label} className="flex items-baseline justify-between gap-4">
            <dt className="text-sm uppercase tracking-wide text-charcoal/65">{t.label}</dt>
            <dd className={i === totals.length - 1 ? "font-serif text-2xl text-gold" : "text-sm text-charcoal"}>{t.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
