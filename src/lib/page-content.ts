import { prisma } from "@/lib/prisma";
import { parseSaleSettings, type SaleSettings } from "@/lib/promotion-sale";
import { SEASONAL_THEMES, SEASONAL_THEME_KEYS, type SeasonalThemeCopy, type SeasonalThemeKey } from "@/lib/seasonal-themes";
import { marketKey, type Market } from "@/lib/market-shared";

// Marketing copy/images for the Home and About pages, editable by admins at
// /admin/content/{home,about}. Deliberately NOT the product catalog — item
// data (gemstones/jewelry) stays in its own tables and admin screens.
//
// Stored as one loosely-typed JSON blob per page (see PageContent in
// schema.prisma) rather than rigid columns, so this shape can grow without a
// migration. `getPageContent` merges whatever's saved over the defaults
// below, so a field added here later is still safely defaulted for pages
// nobody has edited yet (or that predate the field).

export interface HeroSlide {
  src: string;
  alt: string;
  // Horizontal focal point, 0-100 (percent from the left), used as the
  // image's object-position when object-cover crops it — undefined means
  // 50 (centered). Matters far more than it would look like at a glance:
  // every hero photo here is a very wide ~2.23:1 crop, and the hero itself
  // is object-cover'd into a much taller box on a phone (h-dvh at a
  // portrait aspect ratio), so mobile ends up showing only roughly the
  // middle quarter of the image's width. A subject that isn't near
  // dead-center in the original photo — see 03-sapphire-diamond-ring.jpg,
  // centered around 65% — gets cropped almost entirely out of frame on a
  // phone even though it looks fine on a wide desktop viewport, where the
  // crop is far less aggressive to begin with.
  focusX?: number;
}

export interface HomeContent {
  heroSlides: HeroSlide[];
  heroKicker: string;
  heroHeadingLine1: string;
  heroHeadingLine2: string;
  heroHeadingHighlight: string;
  heroSubtext: string;
  heritageImage: string;
  heritageKicker: string;
  heritageHeading: string;
  heritageBody: string;
  sourcingImage: string;
  sourcingKicker: string;
  sourcingHeading: string;
  sourcingBody: string;
  editorialQuote: string;
  editorialQuoteHighlight: string;
  editorialAttribution: string;
  closingKicker: string;
  closingHeading: string;
  closingBody: string;
  // Independent on/off switches for the two curated sections — the items
  // themselves are picked separately (Gemstone.isFeatured /
  // JewelryPiece.isFeatured, toggled from their admin list pages). A
  // section only actually renders when its switch is on AND at least one
  // item has been marked featured.
  showFeaturedGems: boolean;
  showFeaturedJewelry: boolean;
  // The "What customers are saying" row of Social Reviews (admin → Social
  // Reviews); hidden while this store has none to show.
  showSocialReviews: boolean;
  // The "Shop by collection" row — each collection also has its own
  // "Show on the home page" switch (Admin → Collections).
  showCollections: boolean;
}

export const DEFAULT_HOME_CONTENT: HomeContent = {
  // focusX values measured directly against each source photo (all a
  // very wide ~1905x855, 2.23:1 crop) — see HeroSlide.focusX. Most
  // subjects sit close enough to center that the default (50, omitted
  // below) is fine; 03's ring is the one that's dramatically off-center.
  heroSlides: [
    { src: "/images/hero/03-sapphire-diamond-ring.jpg", alt: "Oval blue sapphire ring with diamond halo", focusX: 70 },
    { src: "/images/hero/01-loose-ruby-crystals.jpg", alt: "Raw ruby crystals on a dark surface", focusX: 46 },
    { src: "/images/hero/05-diamond-emerald-necklace.jpg", alt: "Diamond necklace with emerald floral pendant" },
    { src: "/images/hero/02-raw-emerald-crystal.jpg", alt: "Raw emerald crystal, macro shot", focusX: 43 },
    { src: "/images/hero/04-gemstone-ring-on-hand.jpg", alt: "Pear-cut blue gemstone ring worn on hand" },
    { src: "/images/hero/06-loose-diamonds-arrangement.jpg", alt: "Loose round-cut diamonds arranged in a cluster", focusX: 45 },
  ],
  heroKicker: "Ceylon Gemstones & Fine Jewelry",
  heroHeadingLine1: "Colour, cut, and",
  heroHeadingLine2: "provenance —",
  heroHeadingHighlight: "chosen by you, sourced by us.",
  heroSubtext:
    "Explore ethically sourced Ceylon sapphires, rubies, and rare colour stones — each one honestly graded and clearly disclosed. Configure your own stone in real time, then request a private quote from our gemologists.",
  heritageImage: "/images/heritage/blue-crystal-macro.jpg",
  heritageKicker: "Heritage",
  heritageHeading: "Two thousand years of Ceylon gems",
  heritageBody:
    "Sri Lanka's gem gravels — illam, as they're known locally — have produced some of history's most celebrated sapphires and rubies for over two millennia, pulled from the same riverbeds that once supplied ancient trading ports. Ratnavue is built around that legacy: every gem is honestly graded, and treatment status is always disclosed.",
  sourcingImage: "/images/heritage/gemologist-sorting-emeralds.jpg",
  sourcingKicker: "Sourcing",
  sourcingHeading: "Can't find the exact stone?",
  sourcingBody:
    "Tell us the mineral, size, cut, or colour you have in mind, and our sourcing team will search Sri Lanka's gem markets on your behalf — no obligation until you see what we find.",
  editorialQuote: "Every stone carries two thousand years of Ceylon's gem-bearing earth — we simply",
  editorialQuoteHighlight: "reveal what was already there.",
  editorialAttribution: "Ratnavue Gemological House",
  closingKicker: "Design Your Gem",
  closingHeading: "Begin with a colour in mind.",
  closingBody: "Mineral, cut, size, tone, and clarity — configured live, quoted privately.",
  showFeaturedGems: true,
  showFeaturedJewelry: true,
  showSocialReviews: true,
  showCollections: true,
};

// The Sri Lanka store's home page (/lk) — its own PageContent row ("lk:home",
// see market-shared's marketKey), editable per market in the admin's Home
// Page editor. Until an admin edits it, the imagery and the long-form
// sections are shared with the international page; only the hero and the
// closing call-to-action are written for a local audience.
export const LK_DEFAULT_HOME_CONTENT: HomeContent = {
  ...DEFAULT_HOME_CONTENT,
  heroKicker: "Ceylon Gems · Made for Sri Lanka",
  heroHeadingLine1: "Sri Lanka's gems,",
  heroHeadingLine2: "from our island",
  heroHeadingHighlight: "to your hands.",
  heroSubtext:
    "Shop Ceylon sapphires, rubies, and fine jewelry priced in rupees, delivered across Sri Lanka and paid by bank transfer. Can't find the stone you have in mind? Our sourcing team searches the local gem markets for you.",
  closingKicker: "Your Gem, Your Way",
  closingHeading: "Begin with a colour you love.",
  closingBody: "Choose a stone, or tell us what you're looking for — priced in rupees, quoted privately.",
};

export function getHomeContent(market: Market = "intl"): Promise<HomeContent> {
  return market === "lk"
    ? getPageContent(marketKey("home", market), LK_DEFAULT_HOME_CONTENT)
    : getPageContent("home", DEFAULT_HOME_CONTENT);
}

// Shown to a customer on /account/cart once they submit it, and reused
// as-is on the printed CartInvoice — a plain admin-editable paragraph
// rather than structured bank-detail fields, since exactly what to say
// (which bank, which currency, whether it varies by amount) is entirely
// up to the business and not this app's concern to model.
export interface CartContent {
  wireTransferInstructions: string;
}

export const DEFAULT_CART_CONTENT: CartContent = {
  wireTransferInstructions:
    "Wire transfer details have not been set up yet — an admin needs to add them in Cart Settings before a customer can complete payment.",
};

// The Sri Lanka store's bank-transfer instructions (PageContent key
// "lk:payments"), shown on /checkout/wire after a customer places a
// wire-transfer order. Same plain admin-editable paragraph as the wholesale
// cart's, edited from the admin Retail Orders page.
export const LK_PAYMENTS_KEY = "lk:payments";

export const DEFAULT_LK_PAYMENTS_CONTENT: CartContent = {
  wireTransferInstructions:
    "Bank transfer details have not been set up yet — please contact us and we'll send them to you, quoting your order number.",
};

// The dedicated seasonal promotions page (/promotions) — editable at
// /admin/promotions. Visibility (hidden/coming-soon/live) is tracked
// separately via PageVisibility (key "seasonal"), not here — this is
// just what to say and how to look once it's on.
//
// Each theme carries its own kicker/heading/body/button, not
// one shared set of copy that happens to get restyled — "Shop the
// Collection" reads fine in autumn, not so much announcing a Halloween
// edit. Every theme's copy comes predefined (see
// lib/seasonal-themes.ts) and every one is independently editable;
// `activeTheme` just picks which one is currently live on the page,
// same as swapping a slide, not which one exists.
//
// No ctaHref field — the button always scrolls to this theme's own
// promotional collection (#collection on /promotions), never somewhere
// an admin typed by hand. See PromotionItem for the collection itself.
export interface SeasonalContent {
  activeTheme: SeasonalThemeKey;
  themes: Record<SeasonalThemeKey, SeasonalThemeCopy>;
  /** Each theme's sale: percent off, what it covers, and its end date (see
   * lib/promotion-sale.ts). A theme never saved has DEFAULT_SALE_SETTINGS. */
  sales: Record<SeasonalThemeKey, SaleSettings>;
}

// getPageContent's shallow merge (below) is right for flat fields but
// wrong for `themes`: a saved row's `themes` would replace the whole
// defaults object, not merge key-by-key — a theme nobody's edited yet
// would lose its predefined copy entirely instead of falling back to it.
// This does that merge per-theme, so every theme is always fully
// populated: predefined, then overridden per-field by whatever's saved.
export async function getSeasonalContent(market: Market = "intl"): Promise<SeasonalContent> {
  const saved = await getPageContent<Partial<SeasonalContent>>(marketKey("seasonal", market), {});
  const themes = Object.fromEntries(
    SEASONAL_THEME_KEYS.map((key) => [key, { ...SEASONAL_THEMES[key].copy, ...saved.themes?.[key] }]),
  ) as Record<SeasonalThemeKey, SeasonalThemeCopy>;
  const activeTheme = saved.activeTheme && SEASONAL_THEME_KEYS.includes(saved.activeTheme) ? saved.activeTheme : "autumn";
  const sales = Object.fromEntries(
    SEASONAL_THEME_KEYS.map((key) => [key, parseSaleSettings(saved.sales?.[key])]),
  ) as Record<SeasonalThemeKey, SaleSettings>;
  return { activeTheme, themes, sales };
}

// The About page moved to a block-based drag-and-drop CMS builder — its
// content shape (AboutContent = { blocks: AboutBlock[] }) and defaults now
// live in about-blocks.ts, re-exported here so callers only need one import
// path for either page's content.
export type { AboutContent } from "@/lib/about-blocks";
export { DEFAULT_ABOUT_CONTENT } from "@/lib/about-blocks";

// The five hidden subculture collection pages (/collections/[slug]) — one
// PageContent row per collection, keyed "collection:<slug>". Content shape
// and defaults live in subculture-content.ts, re-exported here for the
// same single-import-path reason as AboutContent above.
export type { SubcultureContent, SubcultureImage } from "@/lib/subculture-content";
export { DEFAULT_SUBCULTURE_CONTENT, getSubcultureContent, saveSubcultureContent } from "@/lib/subculture-content";

export async function getPageContent<T extends object>(page: string, defaults: T): Promise<T> {
  const row = await prisma.pageContent.findUnique({ where: { page } });
  if (!row || typeof row.data !== "object" || row.data === null) return defaults;
  return { ...defaults, ...(row.data as Partial<T>) };
}

export async function savePageContent(page: string, data: object): Promise<void> {
  await prisma.pageContent.upsert({
    where: { page },
    update: { data: data as never },
    create: { page, data: data as never },
  });
}
