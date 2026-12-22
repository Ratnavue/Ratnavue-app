import { prisma } from "@/lib/prisma";
import { sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { cartReminderEmail, newArrivalsEmail, type EmailItem } from "@/lib/email-templates";
import { unsubscribeLinks } from "@/lib/email-unsubscribe";
import { cartReminderDue, lastAddedAt, newArrivalsDue } from "@/lib/marketing-emails-shared";
import { getActivePromotionMaps, regularDisplayPrice } from "@/lib/promotion-items";
import { retailCartItemInclude, retailCartItemLabel, retailCartLinePrice } from "@/lib/retail-cart";
import { isUserDisabled } from "@/lib/user-status";
import { withMarket, type Market } from "@/lib/market-shared";
import { formatPrice } from "@/lib/utils";

// The two optional emails, sent by the daily job (app/api/cron/[job]):
//  - a reminder about items left in the cart (on unless turned off), and
//  - new arrivals, for customers who asked for them at
//    /account/email-preferences.
// Both carry a one-click unsubscribe (lib/email-unsubscribe.ts). A send
// that fails is left to try again on the next run.

const MAX_PER_RUN = 300;
const ITEMS_SHOWN = 6;

const base = () => process.env.AUTH_URL ?? "http://localhost:3000";
const absolute = (url: string) => (url.startsWith("/") ? base() + url : url);
const asMarket = (value: string): Market => (value === "lk" ? "lk" : "intl");
const currencyOf = (market: Market) => (market === "lk" ? "LKR" : "USD");
const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || null;

export interface MarketingEmailRun {
  sent: number;
  failed: number;
}

export async function sendCartReminders(now: Date = new Date()): Promise<MarketingEmailRun> {
  const carts = await prisma.retailCart.findMany({
    where: {
      items: { some: {} },
      user: { emailCartReminders: true },
    },
    select: {
      id: true,
      market: true,
      reminderSentAt: true,
      user: { select: { id: true, email: true, name: true, disabledAt: true, disabledUntil: true } },
      items: { include: retailCartItemInclude, orderBy: { createdAt: "desc" } },
    },
  });

  const promotions = new Map<Market, Awaited<ReturnType<typeof getActivePromotionMaps>>>();
  let sent = 0;
  let failed = 0;
  for (const cart of carts) {
    if (sent + failed >= MAX_PER_RUN) break;
    const last = lastAddedAt(cart.items);
    if (!last || !cartReminderDue({ lastAddedAt: last, reminderSentAt: cart.reminderSentAt }, now)) continue;
    if (!cart.user.email || isUserDisabled(cart.user, now)) continue;

    // Only what can still be bought; a cart of sold pieces gets no email.
    const available = cart.items.filter((item) => {
      const product = item.gemstone ?? item.jewelry;
      return product?.isPublished && product.stockStatus === "AVAILABLE";
    });
    if (available.length === 0) continue;

    const market = asMarket(cart.market);
    if (!promotions.has(market)) promotions.set(market, await getActivePromotionMaps(market));
    const items: EmailItem[] = available.slice(0, ITEMS_SHOWN).map((item) => {
      const product = (item.gemstone ?? item.jewelry)!;
      const path = item.gemstone ? `/gems/${item.gemstone.slug}` : `/jewelry/${item.jewelry!.slug}`;
      const image = product.media.find((m) => m.type === "IMAGE");
      return {
        name: retailCartItemLabel(item),
        url: base() + withMarket(path, market),
        imageUrl: image ? absolute(image.url) : null,
        price: formatPrice(retailCartLinePrice(item, market, promotions.get(market)!).unitPrice, currencyOf(market)),
      };
    });

    const { pageUrl, headers } = unsubscribeLinks(cart.user.id, "cart");
    const content = cartReminderEmail({
      firstName: firstName(cart.user.name),
      items,
      moreCount: available.length - items.length,
      cartUrl: base() + withMarket("/account/retail-cart", market),
      unsubscribeUrl: pageUrl,
      preferencesUrl: base() + withMarket("/account/email-preferences", market),
    });
    const result = await sendEmail({ to: cart.user.email, ...content, replyTo: SUPPORT_EMAIL, headers });
    if (result.ok) {
      await prisma.retailCart.update({ where: { id: cart.id }, data: { reminderSentAt: now } });
      sent++;
    } else {
      console.warn(`Cart reminder not sent for cart ${cart.id}: ${result.error}`);
      failed++;
    }
  }
  return { sent, failed };
}

const arrivalSelect = {
  id: true, slug: true, name: true, createdAt: true,
  showPrice: true, price: true, retailPrice: true, lkrPrice: true, lkrRetailPrice: true,
  media: { where: { type: "IMAGE" as const }, orderBy: { sortOrder: "asc" as const }, take: 1, select: { url: true } },
} as const;

export async function sendNewArrivals(now: Date = new Date()): Promise<MarketingEmailRun> {
  const subscribers = await prisma.user.findMany({
    where: { OR: [{ newArrivalsGems: true }, { newArrivalsJewelry: true }] },
    select: {
      id: true, email: true, disabledAt: true, disabledUntil: true,
      newArrivalsGems: true, newArrivalsJewelry: true, newArrivalsFrequency: true, newArrivalsMarket: true, newArrivalsSentAt: true,
    },
  });

  const promotions = new Map<Market, Awaited<ReturnType<typeof getActivePromotionMaps>>>();
  let sent = 0;
  let failed = 0;
  for (const user of subscribers) {
    if (sent + failed >= MAX_PER_RUN) break;
    if (!user.email || isUserDisabled(user, now) || !newArrivalsDue(user, now)) continue;

    const market = asMarket(user.newArrivalsMarket);
    // Only pieces listed since the last email (or since they signed up).
    const since = user.newArrivalsSentAt ?? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const where = { market, isPublished: true, stockStatus: "AVAILABLE" as const, createdAt: { gt: since } };
    const [gems, gemCount, pieces, pieceCount] = await Promise.all([
      user.newArrivalsGems ? prisma.gemstone.findMany({ where, select: arrivalSelect, orderBy: { createdAt: "desc" }, take: ITEMS_SHOWN }) : [],
      user.newArrivalsGems ? prisma.gemstone.count({ where }) : 0,
      user.newArrivalsJewelry ? prisma.jewelryPiece.findMany({ where, select: arrivalSelect, orderBy: { createdAt: "desc" }, take: ITEMS_SHOWN }) : [],
      user.newArrivalsJewelry ? prisma.jewelryPiece.count({ where }) : 0,
    ]);
    // Nothing new: no email, and the window stays open for the next run.
    if (gemCount + pieceCount === 0) continue;

    if (!promotions.has(market)) promotions.set(market, await getActivePromotionMaps(market));
    const promo = promotions.get(market)!;
    const toItem = (row: (typeof gems)[number], kind: "gems" | "jewelry"): EmailItem & { createdAt: Date } => {
      const salePrice = (kind === "gems" ? promo.gemstonePrices : promo.jewelryPrices).get(row.id);
      const price = salePrice ?? regularDisplayPrice(row, market);
      return {
        name: row.name,
        url: base() + withMarket(`/${kind}/${row.slug}`, market),
        imageUrl: row.media[0] ? absolute(row.media[0].url) : null,
        price: price == null ? null : formatPrice(price, currencyOf(market)),
        createdAt: row.createdAt,
      };
    };
    const items = [...gems.map((g) => toItem(g, "gems")), ...pieces.map((p) => toItem(p, "jewelry"))]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, ITEMS_SHOWN)
      .map((item): EmailItem => ({ name: item.name, url: item.url, imageUrl: item.imageUrl, price: item.price }));

    const browsePath = gemCount >= pieceCount ? "/gems?view=all" : "/jewelry";
    const { pageUrl, headers } = unsubscribeLinks(user.id, "arrivals");
    const content = newArrivalsEmail({
      items,
      totalCount: gemCount + pieceCount,
      browseUrl: base() + withMarket(browsePath, market),
      unsubscribeUrl: pageUrl,
      preferencesUrl: base() + withMarket("/account/email-preferences", market),
    });
    const result = await sendEmail({ to: user.email, ...content, replyTo: SUPPORT_EMAIL, headers });
    if (result.ok) {
      await prisma.user.update({ where: { id: user.id }, data: { newArrivalsSentAt: now } });
      sent++;
    } else {
      console.warn(`New arrivals email not sent to user ${user.id}: ${result.error}`);
      failed++;
    }
  }
  return { sent, failed };
}
