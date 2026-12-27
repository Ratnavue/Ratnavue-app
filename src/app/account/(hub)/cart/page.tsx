import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/MarketLink";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPageContent, DEFAULT_CART_CONTENT } from "@/lib/page-content";
import { cartTotal } from "@/lib/discount-codes";
import { cartItemMediaInclude, cartItemVisual } from "@/lib/cart";
import { PaymentStatusBadge } from "@/components/ui/Badge";
import { SubmitCartButton } from "@/components/quote/SubmitCartButton";
import { DiscountCodeControl } from "@/components/quote/DiscountCodeControl";
import { CartItemThumbnail } from "@/components/quote/CartItemThumbnail";
import { formatPrice } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.cart");
  return { title: t("title") };
}

export default async function AccountCartPage() {
  const session = await auth();
  if (!session?.user) return null;

  const itemsInclude = { items: { include: cartItemMediaInclude } };

  const [openCart, submittedCarts, cartContent] = await Promise.all([
    prisma.cart.findFirst({ where: { userId: session.user.id, status: "OPEN" }, include: { ...itemsInclude, discountCode: true } }),
    prisma.cart.findMany({
      where: { userId: session.user.id, status: "SUBMITTED" },
      orderBy: { submittedAt: "desc" },
      include: { ...itemsInclude, invoice: true, discountCode: true },
    }),
    getPageContent("cart", DEFAULT_CART_CONTENT),
  ]);

  const [t, locale] = await Promise.all([getTranslations("account.cart"), getLocale()]);
  const tAccount = await getTranslations("account");
  const openTotal = openCart ? cartTotal(openCart.items, openCart.discountAmount) : 0;
  const anyAwaitingPayment = submittedCarts.some((c) => c.paymentStatus === "AWAITING_PAYMENT");

  return (
    <div className="w-full">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tAccount("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("title")}</h1>
      <p className="mt-2 text-sm text-charcoal/60">
        {t("intro")}
      </p>

      {/* ---------- Open cart ---------- */}
      <div className="mt-8">
        <h2 className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("ready")}</h2>
        {!openCart || openCart.items.length === 0 ? (
          <p className="mt-3 rounded-xl border border-border-subtle bg-surface p-5 text-sm text-charcoal/60">
            {t.rich("empty", {
              quotes: (chunks) => <Link href="/account/quotes" className="underline">{chunks}</Link>,
              sourcing: (chunks) => <Link href="/account/sourcing" className="underline">{chunks}</Link>,
            })}
          </p>
        ) : (
          <div className="mt-3 rounded-xl border border-border-subtle bg-surface p-5">
            <div className="divide-y divide-border-subtle">
              {openCart.items.map((item) => {
                const visual = cartItemVisual(item);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <CartItemThumbnail media={visual.media} gemVisual={visual.gemVisual} seedKey={item.id} href={visual.href} />
                      <p className="truncate text-charcoal">{item.label}</p>
                    </div>
                    <p className="whitespace-nowrap font-serif text-charcoal">{formatPrice(item.amount)}</p>
                  </div>
                );
              })}
              {openCart.discountAmount != null && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <p className="text-charcoal/70">{t("discount", { code: openCart.discountCode?.code ?? "" })}</p>
                  <p className="whitespace-nowrap font-serif text-charcoal/70">−{formatPrice(openCart.discountAmount)}</p>
                </div>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-gold/30 pt-3">
              <p className="text-sm uppercase tracking-wide text-charcoal/60">{t("total")}</p>
              <p className="font-serif text-2xl text-gold-deep">{formatPrice(openTotal)}</p>
            </div>
            <div className="mt-4 border-t border-border-subtle pt-4">
              <DiscountCodeControl appliedCode={openCart.discountCode?.code ?? null} />
            </div>
            <div className="mt-5">
              <SubmitCartButton />
            </div>
          </div>
        )}
      </div>

      {/* ---------- Wire transfer instructions, once anything's awaiting payment ---------- */}
      {anyAwaitingPayment && (
        <div className="mt-8 rounded-xl border border-gold/30 bg-gold/5 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("wire")}</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-charcoal/80">
            {cartContent.wireTransferInstructions}
          </p>
        </div>
      )}

      {/* ---------- Submitted history ---------- */}
      {submittedCarts.length > 0 && (
        <div className="mt-10">
          <h2 className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("submittedTitle")}</h2>
          <div className="mt-3 space-y-4">
            {submittedCarts.map((cart) => {
              const total = cartTotal(cart.items, cart.discountAmount);
              return (
                <div key={cart.id} className="rounded-xl border border-border-subtle bg-surface p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-serif text-lg text-charcoal">{formatPrice(total)}</p>
                      <p className="mt-1 text-xs text-charcoal/65">
                        {t("submittedLine", { date: cart.submittedAt?.toLocaleDateString(locale) ?? "", count: cart.items.length })}
                      </p>
                    </div>
                    <PaymentStatusBadge status={cart.paymentStatus} />
                  </div>
                  <ul className="mt-3 space-y-3 text-sm text-charcoal/70">
                    {cart.items.map((item) => {
                      const visual = cartItemVisual(item);
                      return (
                        <li key={item.id} className="flex items-center justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <CartItemThumbnail media={visual.media} gemVisual={visual.gemVisual} seedKey={item.id} href={visual.href} />
                            <span className="truncate">{item.label}</span>
                          </div>
                          <span className="whitespace-nowrap">{formatPrice(item.amount)}</span>
                        </li>
                      );
                    })}
                    {cart.discountAmount != null && (
                      <li className="flex items-center justify-between gap-4">
                        <span>{t("discount", { code: cart.discountCode?.code ?? "" })}</span>
                        <span className="whitespace-nowrap">−{formatPrice(cart.discountAmount)}</span>
                      </li>
                    )}
                  </ul>
                  {cart.invoice && (
                    <p className="mt-3 text-xs text-charcoal/65">{t("invoice", { number: cart.invoice.invoiceNumber })}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
