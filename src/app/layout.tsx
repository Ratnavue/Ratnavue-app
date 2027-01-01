import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Cormorant_Garamond, Inter, Noto_Sans_Sinhala, Noto_Serif_Sinhala, Noto_Sans_Tamil, Noto_Serif_Tamil } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { clientMessages } from "@/lib/client-messages";
import { getLocale, getTranslations } from "next-intl/server";
import "./globals.css";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { marketVisibilityKey } from "@/lib/page-visibility";
import { getCachedPageVisibilities, getCachedSeasonalContent, getCachedSiteBanner } from "@/lib/site-config-cache";
import { getCachedSiteLooks } from "@/lib/site-looks";
import { activeLook } from "@/lib/site-looks-shared";
import { accentCss } from "@/lib/site-effects";
import { todayInColombo } from "@/lib/trade-shared";
import { getActiveCustomLocales } from "@/lib/locales";
import { resolvePaymentMethods, paymentMethodsFor } from "@/lib/payment-methods";
import { getPaymentMethodOverrides } from "@/lib/payment-method-settings";
import { SEASONAL_THEMES } from "@/lib/seasonal-themes";
import { localizedTheme } from "@/lib/seasonal-i18n";
import { hasSaleEnded, saleEndsAt, type PromotionPopupData } from "@/lib/promotion-sale";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { MainWrapper } from "@/components/layout/MainWrapper";
import { BusyOverlay } from "@/components/layout/BusyOverlay";
import { getFooterMessages } from "@/lib/i18n-messages";
import { getCachedSocialProfiles } from "@/lib/social";
import { getMarket } from "@/lib/market";
import { hasAdminPortalAccess } from "@/lib/admin-access";
import { APP_PATH_HEADER, withMarket } from "@/lib/market-shared";
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_URL, siteNameFor } from "@/lib/seo";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { VisitTracker } from "@/components/analytics/VisitTracker";
import { ReferralVisitBeacon } from "@/components/analytics/ReferralVisitBeacon";
import { LiteModeProvider } from "@/components/providers/LiteModeProvider";
import { LITE_COOKIE, parseLiteChoice } from "@/lib/lite-mode-shared";
import { CONSENT_COOKIE, analyticsAllowed, parseConsent, shouldAskConsent } from "@/lib/consent-shared";
import { consentCountry } from "@/lib/consent";
import { MarketProvider } from "@/components/providers/MarketProvider";
import { ConfirmProvider } from "@/components/providers/ConfirmProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import type { AppLocale } from "@/i18n/request";
import { DEVICE_CLOCK_THEME_SCRIPT, THEME_COOKIE, locationFromHeaders, parseTheme, resolveTheme } from "@/lib/theme";
import { getActivePromoterToken } from "@/lib/sales-referrals";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Cormorant and Inter have no Sinhala or Tamil glyphs, so those scripts fall
// back to Noto. Declared after the Latin fonts in the per-language font
// stacks (see globals.css) so English words and numbers keep the brand
// typefaces. preload is off — the files are only fetched when a Sinhala or
// Tamil character is actually on the page (unicode-range), so English and
// the other languages never pay for them.
const notoSansSinhala = Noto_Sans_Sinhala({ variable: "--font-noto-sans-sinhala", subsets: ["sinhala"], display: "swap", preload: false });
const notoSerifSinhala = Noto_Serif_Sinhala({ variable: "--font-noto-serif-sinhala", subsets: ["sinhala"], display: "swap", preload: false });
const notoSansTamil = Noto_Sans_Tamil({ variable: "--font-noto-sans-tamil", subsets: ["tamil"], display: "swap", preload: false });
const notoSerifTamil = Noto_Serif_Tamil({ variable: "--font-noto-serif-tamil", subsets: ["tamil"], display: "swap", preload: false });

// Signed-in / transactional areas — never indexed, never worth a canonical or hreflang.
const PRIVATE_PREFIXES = ["/account", "/checkout", "/admin", "/api"];
// Listings that exist on ONE storefront only (a gem/jewelry piece/auction
// belongs to either /… or /lk/…, never both) — so they get a canonical but no
// hreflang alternates, which would otherwise point at a 404 in the other store.
const SINGLE_STORE_ROUTE = /^\/(gems|jewelry|auction)\/[^/]+$/;

export async function generateMetadata(): Promise<Metadata> {
  const [headerStore, market] = await Promise.all([headers(), getMarket()]);
  const path = headerStore.get(APP_PATH_HEADER) ?? "/";
  const isPrivate = PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + "/"));
  const canonical = SITE_URL + withMarket(path, market);

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: "Ratnavue — Ceylon Gemstones & Jewelry",
      template: `%s · ${siteNameFor(market)}`,
    },
    description: DEFAULT_DESCRIPTION,
    // Defaults for link previews; pages replace them with their own via
    // pageMetadata() (lib/seo.ts). The share image is app/opengraph-image.tsx.
    openGraph: {
      title: "Ratnavue — Ceylon Gemstones & Jewelry",
      description: DEFAULT_DESCRIPTION,
      url: canonical,
      siteName: siteNameFor(market),
      type: "website",
      images: [DEFAULT_OG_IMAGE],
      locale: market === "lk" ? "en_LK" : "en_US",
    },
    twitter: { card: "summary_large_image", images: [DEFAULT_OG_IMAGE.url] },
    // The same page exists on both storefronts (dollars at /…, rupees at
    // /lk/…). Each is canonical to itself, and they're declared as
    // alternates of each other so search engines show Sri Lankan searchers
    // the rupee store and everyone else the international one, instead of
    // treating one as a duplicate of the other.
    ...(isPrivate
      ? { robots: { index: false, follow: false } }
      : {
          alternates: {
            canonical,
            ...(SINGLE_STORE_ROUTE.test(path)
              ? {}
              : { languages: { "en-LK": SITE_URL + withMarket(path, "lk"), "x-default": SITE_URL + path } }),
          },
        }),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [market, headerStore, cookieStore] = await Promise.all([getMarket(), headers(), cookies()]);
  // Both storefronts share one palette. The visitor's own ThemeToggle choice
  // wins; until they make one, it's light by day and dark by night at their
  // IP location (lib/theme.ts). Rendered here so the first paint is right.
  const { theme, source: themeSource } = resolveTheme({
    path: headerStore.get(APP_PATH_HEADER) ?? "/",
    saved: parseTheme(cookieStore.get(THEME_COOKIE)?.value),
    location: locationFromHeaders(headerStore),
    at: new Date(),
  });
  const seasonalKey = marketVisibilityKey("seasonal", market);
  const auctionKey = marketVisibilityKey("auction", market);
  const [session, visibilities, seasonalContent, locale, customLocales, paymentMethodOverrides, siteBanner, socialProfiles, siteLooks, messages] = await Promise.all([
    auth(),
    getCachedPageVisibilities([seasonalKey, auctionKey, "design-studio"]),
    getCachedSeasonalContent(market),
    getLocale(),
    getActiveCustomLocales(),
    getPaymentMethodOverrides(),
    getCachedSiteBanner(market),
    getCachedSocialProfiles(market),
    getCachedSiteLooks(market),
    getMessages(),
  ]);
  const siteLook = activeLook(siteLooks, todayInColombo());
  // Both need only the session, so they're read together: every round of
  // waiting here holds back the page's first byte.
  // - A promoter's own referral code, for "Copy my referral link" in the account menu.
  // - The nav's cart badge — cheap enough to read fresh on every navigation
  //   rather than push it into the session/JWT. Summed quantity, not a row
  //   count, to match the cart page's own "N items" wording
  //   (retailCartSubtotal's sibling reduce in lib/retail-cart.ts).
  const [referralToken, cartItemCount] = await Promise.all([
    getActivePromoterToken(session?.user?.id),
    session?.user
      ? prisma.retailCartItem
          .aggregate({ where: { cart: { userId: session.user.id, market } }, _sum: { quantity: true } })
          .then((r) => r._sum.quantity ?? 0)
      : Promise.resolve(0),
  ]);
  // The lite version for phones (lib/lite-mode-shared.ts): chosen by the
  // visitor, kept in a cookie so the first paint is already light.
  const liteChoice = parseLiteChoice(cookieStore.get(LITE_COOKIE)?.value);
  // Cookie consent (lib/consent-shared.ts): EU/EEA, UK and Swiss visitors are
  // asked before the visitor counter runs; anyone who said no is never counted.
  const consentChoice = parseConsent(cookieStore.get(CONSENT_COOKIE)?.value);
  const country = consentCountry(headerStore);
  const askConsent = shouldAskConsent(consentChoice, country);
  const countVisits = analyticsAllowed(consentChoice, country) && !(session?.user && hasAdminPortalAccess(session.user));
  // The Sri Lanka footer's own "Payment Options" blurb (Footer.tsx) used to
  // hardcode every non-wire method as "Coming soon" — stale the moment an
  // admin actually turns one on via /admin/commerce-settings. Resolved here
  // the same way /checkout itself does, so the two can't say different
  // things about what's actually live.
  const lkMethods = paymentMethodsFor("lk", resolvePaymentMethods(paymentMethodOverrides));
  const lkPaymentMethodsLive = {
    card: lkMethods.find((m) => m.key === "PAYHERE_CARD")?.status === "live",
    cod: lkMethods.find((m) => m.key === "COD")?.status === "live",
  };
  // Navbar's transparent-over-hero treatment on /promotions is only safe
  // when that season's hero is actually dark (Halloween, Christmas) — others
  // are light, where transparent ivory nav text would go
  // illegible. Computed here (cheap, and this already fetches session/
  // visibility fresh on every navigation) rather than Navbar querying it
  // itself, same "compute where it's cheap" reasoning as cartItemCount.
  const promotionsThemeIsDark = SEASONAL_THEMES[seasonalContent.activeTheme]?.isDark ?? false;
  // The live sale's popup (lib/promotion-sale.ts), when the admin turned it
  // on: only while the page is Live and before the sale's end date. The
  // dismiss key carries who is looking, so signing in shows it again.
  const activeSale = seasonalContent.sales[seasonalContent.activeTheme];
  const saleEnd = saleEndsAt(activeSale.endsOn);
  // The predefined copy in the visitor's language; an admin's own wording as typed.
  const activeCopy = localizedTheme(seasonalContent.activeTheme, seasonalContent.themes[seasonalContent.activeTheme], await getTranslations("seasonalThemes"));
  const promotionPopup: PromotionPopupData | null =
    visibilities[seasonalKey] === "LIVE" && activeSale.popup && !hasSaleEnded(saleEnd)
      ? {
          dismissKey: `rv_promo_popup:${market}:${seasonalContent.activeTheme}:${activeSale.endsOn ?? "open"}:${session?.user?.id ?? "guest"}`,
          kicker: activeCopy.kicker,
          heading: activeCopy.heading,
          offer:
            activeSale.scope !== "none" && activeSale.priceSource === "percent"
              ? { kind: "percent", percent: activeSale.percentOff, everything: activeSale.scope === "all" }
              : { kind: "special" },
          endsAt: saleEnd?.toISOString() ?? null,
        }
      : null;
  // Computed once here (a Server Component, so this only ever runs on the
  // server) and threaded down through SiteChrome to Footer as plain
  // prop values — see src/lib/i18n-messages.ts for why Footer can't
  // resolve its own translations.
  const footerMessages = await getFooterMessages(new Date().getFullYear());

  return (
    // suppressHydrationWarning: with no known location, the inline script below
    // may switch data-theme before React hydrates (it's meant to).
    <html lang={locale} data-market={market} data-theme={theme} data-chrome-tint={siteLook?.tintChrome ? "" : undefined} data-lite={liteChoice === "on" ? "" : undefined} suppressHydrationWarning className={`${cormorant.variable} ${inter.variable} ${notoSansSinhala.variable} ${notoSerifSinhala.variable} ${notoSansTamil.variable} ${notoSerifTamil.variable} h-full antialiased`}>
      {themeSource === "unknown" && (
        <head>
          {/* No IP location to go on (local dev, an unknown IP): let the
              device's own clock pick day/night before first paint. */}
          <script dangerouslySetInnerHTML={{ __html: DEVICE_CLOCK_THEME_SCRIPT }} />
        </head>
      )}
      <body className="min-h-full flex flex-col bg-ivory text-charcoal">
        {/* The season's accent colour, over the store's gold. The admin panel
            sets its own data-theme further in, so it keeps the gold. */}
        {siteLook?.accent && <style>{accentCss(siteLook.accent)}</style>}
        <MarketProvider market={market}>
        <NextIntlClientProvider messages={clientMessages(messages, { admin: false })}>
          <LiteModeProvider initialChoice={liteChoice}>
          <ConfirmProvider>
          <ToastProvider>
            <SiteChrome
              user={session?.user ? { name: session.user.name, email: session.user.email, hasAdminAccess: hasAdminPortalAccess(session.user), referralToken } : null}
              footerMessages={footerMessages}
              showPromotions={visibilities[seasonalKey] !== "HIDDEN"}
              showAuction={visibilities[auctionKey] !== "HIDDEN"}
              showDesignStudio={visibilities["design-studio"] === "LIVE"}
              cartItemCount={cartItemCount}
              promotionsThemeIsDark={promotionsThemeIsDark}
              locale={locale as AppLocale}
              customLocales={customLocales}
              lkPaymentMethodsLive={lkPaymentMethodsLive}
              siteBannerMessage={siteBanner.enabled ? siteBanner.message : null}
              siteLook={siteLook}
              socialProfiles={socialProfiles}
              askConsent={askConsent}
              promotionPopup={promotionPopup}
            >
              <MainWrapper>{children}</MainWrapper>
            </SiteChrome>
            <BusyOverlay />
          </ToastProvider>
          </ConfirmProvider>
          </LiteModeProvider>
        </NextIntlClientProvider>
        </MarketProvider>
        {/* Real-visitor page speed (Core Web Vitals) for the Vercel dashboard's
            Speed Insights tab; reports nothing outside a Vercel deployment. */}
        <SpeedInsights />
        {/* Unique-visitor counting for admin → Analytics. Not for staff, and
            only with consent where that is needed (see countVisits above). */}
        {countVisits && <VisitTracker />}
        {/* Visits to promoters' ?ref= links: a count only, so always on. */}
        <ReferralVisitBeacon />
      </body>
    </html>
  );
}
