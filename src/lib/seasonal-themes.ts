import type { CSSProperties } from "react";
import type { AccentKey, DecorationKey, EffectKey } from "@/lib/site-effects";

// The seasons and events a promotion can be themed on. Each has the promotions
// page's look and starting copy (editable at /admin/promotions), and a matching
// look for the whole store that /admin/site-looks starts from. A key is saved
// in PageContent and PromotionItem.theme, so never rename one. Pure.

export const THEME_GROUPS = ["Seasons", "Sri Lanka", "New Year around the world", "Holidays and festivals", "Special events"] as const;

export interface SeasonalThemeCopy {
  kicker: string;
  heading: string;
  body: string;
  ctaLabel: string;
}

export interface SeasonalThemeDef {
  label: string;
  /** What shoppers see ("Nowruz Sale", "Nowruz Collection"), if not the label. */
  name?: string;
  group: (typeof THEME_GROUPS)[number];
  /** The colour the promotions page is washed in. */
  tint: string;
  /** A night-time hero with light text. Navbar also reads this: it can only
   * float its own light text over /promotions when the hero is dark. */
  isDark?: boolean;
  effects: EffectKey[];
  copy: SeasonalThemeCopy;
  decoration: DecorationKey;
  accent: AccentKey;
  greeting: string;
  /** First and last day, MM-DD, for events on fixed dates. */
  dates?: [from: string, to: string];
}

const copy = (kicker: string, heading: string, body: string, ctaLabel: string): SeasonalThemeCopy => ({ kicker, heading, body, ctaLabel });

const THEMES = {
  // ---------- Seasons ----------
  spring: { label: "Spring", group: "Seasons", tint: "#ef7f9f", effects: ["blossom"], decoration: "flowers", accent: "rose", greeting: "Spring has arrived", copy: copy("New Arrivals", "Bloom Into the Season", "Fresh cuts and soft hues, arriving as the season turns — browse the spring edit while it lasts.", "Shop Spring Arrivals") },
  summer: { label: "Summer", group: "Seasons", tint: "#f0b03a", effects: ["sparkles", "goldDust"], decoration: "bunting", accent: "saffron", greeting: "Hello, summer", copy: copy("Summer Radiance", "Sunlit Stones, Ready to Wear", "Bright sapphires and warm gold, made for long summer evenings — a curated edit, here for a limited time.", "Shop the Summer Edit") },
  autumn: { label: "Autumn", group: "Seasons", tint: "#df7a2c", effects: ["windyLeaves"], decoration: "autumnLeaves", accent: "copper", greeting: "The colours of autumn are here", copy: copy("Limited Time", "A Season of Colour", "Hand-selected Ceylon gemstones and jewelry, curated for the season — browse the collection while it's here.", "Shop the Collection") },
  winter: { label: "Winter", group: "Seasons", tint: "#6ea9dd", effects: ["snow", "santa"], decoration: "snowEdge", accent: "sapphire", greeting: "Warm wishes this winter", copy: copy("Winter Edit", "Gifts Worth Giving", "Cool blues and icy brilliance for the season ahead — a curated selection, ready for gifting.", "Shop Winter Gifts") },

  // ---------- Sri Lanka ----------
  avurudu: { label: "Sinhala & Tamil New Year", name: "Avurudu", group: "Sri Lanka", tint: "#e2542c", effects: ["erabadu", "kites"], decoration: "coconutLeaf", accent: "saffron", greeting: "සුබ අලුත් අවුරුද්දක් වේවා · இனிய புத்தாண்டு நல்வாழ்த்துக்கள்", dates: ["04-08", "04-16"], copy: copy("Avurudu Offers", "A New Year, A New Sparkle", "Welcome the Sinhala and Tamil New Year with Ceylon gemstones and jewelry chosen for the season of giving.", "Shop New Year Offers") },
  vesak: { label: "Vesak", group: "Sri Lanka", tint: "#f0b840", isDark: true, effects: ["vesakLanterns", "fireflies"], decoration: "vesakLanterns", accent: "saffron", greeting: "Wishing you a peaceful Vesak", copy: copy("Vesak", "A Season of Light", "A quiet selection of Ceylon gemstones, shared in the spirit of kindness and giving.", "View the Collection") },
  poson: { label: "Poson", group: "Sri Lanka", tint: "#d58fb8", isDark: true, effects: ["lotus", "fireflies"], decoration: "warmLights", accent: "silver", greeting: "Wishing you a blessed Poson", copy: copy("Poson", "Calm, Light and Grace", "Soft-toned Ceylon gemstones, gathered for the Poson season.", "View the Collection") },
  perahera: { label: "Esala Perahera", group: "Sri Lanka", tint: "#c9472b", isDark: true, effects: ["elephants", "goldDust"], decoration: "oilLamps", accent: "ruby", greeting: "Celebrating the Esala season", copy: copy("Esala Season", "Gold, Fire and Heritage", "Pieces with the richness of the procession: deep colour, warm gold and Ceylon stones.", "Shop the Heritage Edit") },
  pongal: { label: "Thai Pongal", group: "Sri Lanka", tint: "#ef9a1f", effects: ["marigolds"], decoration: "marigolds", accent: "saffron", greeting: "இனிய பொங்கல் நல்வாழ்த்துக்கள் · Happy Thai Pongal", dates: ["01-12", "01-16"], copy: copy("Thai Pongal", "Harvest Gold", "Bright stones and warm gold to share in the joy of the harvest.", "Shop Pongal Gifts") },
  lkIndependence: { label: "Sri Lanka Independence Day", name: "Independence Day", group: "Sri Lanka", tint: "#8d153a", effects: ["frangipani", "goldConfetti"], decoration: "lankaBunting", accent: "ruby", greeting: "Happy Independence Day, Sri Lanka", dates: ["02-01", "02-05"], copy: copy("Proudly Ceylon", "The Island of Gems", "Celebrate with stones from the island itself, in every colour Ceylon is known for.", "Shop Ceylon Stones") },

  // ---------- New Year around the world ----------
  newYear: { label: "New Year", group: "New Year around the world", tint: "#d9a441", isDark: true, effects: ["fireworks", "goldConfetti"], decoration: "warmLights", accent: "sapphire", greeting: "Happy New Year", dates: ["12-27", "01-05"], copy: copy("Happy New Year", "Begin the Year Brilliantly", "Start as you mean to go on, with a piece that marks the moment.", "Shop the New Year Edit") },
  lunarNewYear: { label: "Chinese & Lunar New Year", name: "Lunar New Year", group: "New Year around the world", tint: "#d2281f", isDark: true, effects: ["redLanterns", "coins"], decoration: "redLanterns", accent: "ruby", greeting: "新年快乐 · Happy Lunar New Year", copy: copy("Lunar New Year", "Fortune in Every Facet", "Rich reds and bright gold, chosen for luck, family and prosperity.", "Shop Lucky Gifts") },
  songkran: { label: "Thai New Year (Songkran)", name: "Songkran", group: "New Year around the world", tint: "#2fa3d9", effects: ["waterDrops", "frangipani"], decoration: "flowers", accent: "turquoise", greeting: "สวัสดีปีใหม่ไทย · Happy Songkran", dates: ["04-10", "04-16"], copy: copy("Songkran", "Fresh as Water", "Cool blues and clear stones for a bright, fresh start.", "Shop the Songkran Edit") },
  nowruz: { label: "Persian New Year (Nowruz)", name: "Nowruz", group: "New Year around the world", tint: "#3f9f66", effects: ["blossomsBlooming", "greenLeaves"], decoration: "flowers", accent: "emerald", greeting: "نوروز مبارک · Happy Nowruz", dates: ["03-18", "03-24"], copy: copy("Nowruz", "A New Day, In Full Bloom", "Greens, blossoms and light: gemstones for the first day of spring.", "Shop Nowruz Gifts") },
  japaneseNewYear: { label: "Japanese New Year", group: "New Year around the world", tint: "#d94a56", effects: ["blossom", "redLanterns"], decoration: "redLanterns", accent: "ruby", greeting: "明けましておめでとうございます · Happy New Year", dates: ["12-28", "01-07"], copy: copy("Oshogatsu", "A Graceful Beginning", "Clean lines and quiet colour to welcome the new year.", "Shop the New Year Edit") },
  islamicNewYear: { label: "Islamic New Year", group: "New Year around the world", tint: "#3c9b8c", isDark: true, effects: ["moonAndStars"], decoration: "moonAndStars", accent: "turquoise", greeting: "Wishing you a blessed new Hijri year", copy: copy("A New Year", "Peace and New Light", "A calm selection of Ceylon stones for a new year of blessings.", "View the Collection") },
  roshHashanah: { label: "Jewish New Year (Rosh Hashanah)", name: "Rosh Hashanah", group: "New Year around the world", tint: "#d99a2b", effects: ["goldDust", "whitePetals"], decoration: "stars", accent: "saffron", greeting: "Shana Tova", copy: copy("Shana Tova", "For a Sweet New Year", "Honeyed tones and bright stones to wish someone well.", "Shop New Year Gifts") },

  // ---------- Holidays and festivals ----------
  christmas: { label: "Christmas", group: "Holidays and festivals", tint: "#c9252d", isDark: true, effects: ["snow", "santa"], decoration: "holly", accent: "ruby", greeting: "Merry Christmas", dates: ["12-01", "12-26"], copy: copy("Merry Christmas", "The Gift They'll Never Forget", "Ceylon gemstones and fine jewelry, ready to sit under the tree.", "Shop Christmas Gifts") },
  halloween: { label: "Halloween", group: "Holidays and festivals", tint: "#8a3fb0", isDark: true, effects: ["bats"], decoration: "spooky", accent: "copper", greeting: "Happy Halloween", dates: ["10-15", "10-31"], copy: copy("Something Wicked", "A Darker Kind of Sparkle", "Deep reds, smoky stones, and after-dark elegance — a limited Halloween edit, here through the season.", "Shop the Halloween Edit") },
  deepavali: { label: "Deepavali (Diwali)", name: "Deepavali", group: "Holidays and festivals", tint: "#ee8a1c", isDark: true, effects: ["oilLamps", "goldFireworks"], decoration: "oilLamps", accent: "saffron", greeting: "Happy Deepavali", copy: copy("Festival of Lights", "Let It Shine", "Glowing gold and vivid stones for the festival of lights.", "Shop Deepavali Gifts") },
  ramadan: { label: "Ramadan", group: "Holidays and festivals", tint: "#4b7bd0", isDark: true, effects: ["moonAndStars"], decoration: "moonAndStars", accent: "sapphire", greeting: "Ramadan Kareem", copy: copy("Ramadan Kareem", "Under the Crescent Moon", "A thoughtful selection for a month of reflection and generosity.", "View the Collection") },
  eid: { label: "Eid", group: "Holidays and festivals", tint: "#2c9a68", isDark: true, effects: ["skyLanterns", "moonAndStars"], decoration: "moonAndStars", accent: "emerald", greeting: "Eid Mubarak", copy: copy("Eid Mubarak", "Gifts for a Joyful Eid", "Emerald greens and bright gold, for the people you celebrate with.", "Shop Eid Gifts") },
  holi: { label: "Holi", group: "Holidays and festivals", tint: "#e14b9a", effects: ["colourPowder"], decoration: "bunting", accent: "rose", greeting: "Happy Holi", copy: copy("Happy Holi", "Every Colour at Once", "Ceylon comes in every colour. So should today.", "Shop by Colour") },
  easter: { label: "Easter", group: "Holidays and festivals", tint: "#a98be0", effects: ["eggs", "butterflies"], decoration: "eggs", accent: "violet", greeting: "Happy Easter", copy: copy("Happy Easter", "A Little Something Precious", "Soft pastels and fresh sparkle, hidden gems included.", "Shop Easter Gifts") },
  hanukkah: { label: "Hanukkah", group: "Holidays and festivals", tint: "#4a86dc", isDark: true, effects: ["stars", "softLights"], decoration: "stars", accent: "sapphire", greeting: "Happy Hanukkah", copy: copy("Happy Hanukkah", "Eight Nights of Light", "Sapphire blues and silver brightness, one for each night.", "Shop Hanukkah Gifts") },
  thanksgiving: { label: "Thanksgiving", group: "Holidays and festivals", tint: "#c9702a", effects: ["autumnLeaves"], decoration: "autumnLeaves", accent: "copper", greeting: "Happy Thanksgiving", copy: copy("With Thanks", "Say Thank You, Beautifully", "Warm stones and golden light for the people you're grateful for.", "Shop Thank-You Gifts") },
  midAutumn: { label: "Mid-Autumn Festival", group: "Holidays and festivals", tint: "#e3a32f", isDark: true, effects: ["skyLanterns"], decoration: "redLanterns", accent: "saffron", greeting: "Happy Mid-Autumn Festival", copy: copy("Moon Festival", "By the Light of the Full Moon", "Moonlit stones and lantern gold for an evening together.", "Shop the Moonlight Edit") },
  stPatricks: { label: "St Patrick's Day", group: "Holidays and festivals", tint: "#2f8f4e", effects: ["shamrocks"], decoration: "shamrocks", accent: "emerald", greeting: "Happy St Patrick's Day", dates: ["03-12", "03-17"], copy: copy("Feeling Lucky", "Go Green", "Emeralds, tsavorites and every lucky green in between.", "Shop Green Stones") },
  carnival: { label: "Carnival", group: "Holidays and festivals", tint: "#8b4fd0", isDark: true, effects: ["streamers", "confetti"], decoration: "bunting", accent: "violet", greeting: "It's carnival time", copy: copy("Carnival", "Dress for the Parade", "Big colour, bold shapes and no reason to hold back.", "Shop Statement Pieces") },
  usIndependence: { label: "Fourth of July", group: "Holidays and festivals", tint: "#3b68c9", isDark: true, effects: ["fireworks", "stars"], decoration: "stars", accent: "sapphire", greeting: "Happy Fourth of July", dates: ["07-01", "07-05"], copy: copy("Fourth of July", "Red, White and Brilliant", "Rubies, white sapphires and blues for a summer celebration.", "Shop the July Edit") },

  // ---------- Special events ----------
  valentines: { label: "Valentine's Day", group: "Special events", tint: "#dc3f61", effects: ["heartsRise", "rosePetals"], decoration: "hearts", accent: "rose", greeting: "Happy Valentine's Day", dates: ["02-01", "02-14"], copy: copy("With Love", "Say It With a Gemstone", "For the one who has your heart: rubies, pink sapphires and more.", "Shop Valentine's Gifts") },
  womensDay: { label: "International Women's Day", name: "Women's Day", group: "Special events", tint: "#8a5bd0", effects: ["blooming", "butterflies"], decoration: "flowers", accent: "violet", greeting: "Happy International Women's Day", dates: ["03-01", "03-08"], copy: copy("For Her", "Strength, Worn Beautifully", "Celebrate a woman you admire, or treat yourself.", "Shop the Edit") },
  mothersDay: { label: "Mother's Day", group: "Special events", tint: "#e57898", effects: ["blooming"], decoration: "flowers", accent: "rose", greeting: "Happy Mother's Day", copy: copy("For Mum", "As Precious As She Is", "A gift she'll wear every day and think of you each time.", "Shop Mother's Day Gifts") },
  fathersDay: { label: "Father's Day", group: "Special events", tint: "#3f69b5", effects: ["sapphires"], decoration: "goldBunting", accent: "sapphire", greeting: "Happy Father's Day", copy: copy("For Dad", "Solid, Dependable, Timeless", "Signet rings, deep blue sapphires and pieces made to last.", "Shop Father's Day Gifts") },
  wedding: { label: "Wedding season", name: "Wedding", group: "Special events", tint: "#d8b36a", effects: ["whitePetals", "rings"], decoration: "flowers", accent: "silver", greeting: "Wedding season is here", copy: copy("Wedding Season", "For the Day, and Every Day After", "Engagement stones, wedding bands and gifts for the couple.", "Shop Wedding Jewelry") },
  graduation: { label: "Graduation", group: "Special events", tint: "#34548d", effects: ["gradCaps"], decoration: "goldBunting", accent: "sapphire", greeting: "Congratulations, graduates", copy: copy("Congratulations", "They Earned It", "Mark the achievement with something that lasts as long as the degree.", "Shop Graduation Gifts") },
  anniversary: { label: "Our anniversary", name: "Anniversary", group: "Special events", tint: "#d9a441", isDark: true, effects: ["goldBalloons", "goldConfetti"], decoration: "warmLights", accent: "saffron", greeting: "We're celebrating our anniversary", copy: copy("Our Anniversary", "Thank You for Being Here", "A celebration of the people who wear our stones, with special prices to match.", "Shop the Celebration") },
  grandOpening: { label: "Launch or grand opening", name: "Grand Opening", group: "Special events", tint: "#e0653f", effects: ["balloons", "confetti"], decoration: "bunting", accent: "copper", greeting: "Something new has arrived", copy: copy("Now Open", "Come and See What's New", "New stones, new pieces and opening prices.", "Shop What's New") },
  gemFestival: { label: "Gem festival", name: "Gem Festival", group: "Special events", tint: "#2f62c4", isDark: true, effects: ["gems", "sparkles"], decoration: "gems", accent: "sapphire", greeting: "Our gem festival is on", copy: copy("Gem Festival", "Straight From the Island", "Sapphires, spinels, garnets and rarer finds, all in one place.", "Explore the Gems") },
  midYear: { label: "Mid-Year", group: "Special events", tint: "#21a0a0", effects: ["saleTags", "confetti"], decoration: "bunting", accent: "turquoise", greeting: "Mid-year offers are on", copy: copy("Mid-Year Offers", "Halfway Through, Fully Brilliant", "Selected gemstones and jewelry at special prices.", "Shop the Offers") },
  blackFriday: { label: "Black Friday", group: "Special events", tint: "#d9a441", isDark: true, effects: ["goldDust", "saleTags"], decoration: "warmLights", accent: "silver", greeting: "Black Friday offers are on", copy: copy("Black Friday", "The Rare Kind of Deal", "Special prices on selected stones and jewelry, while they last.", "Shop Black Friday") },
  singlesDay: { label: "11.11 Singles' Day", name: "11.11", group: "Special events", tint: "#e0407c", effects: ["heartsFall", "saleTags"], decoration: "hearts", accent: "rose", greeting: "11.11 offers are on", dates: ["11-08", "11-11"], copy: copy("11.11", "A Gift From You to You", "No occasion needed. Special prices for one day of treating yourself.", "Shop 11.11") },
} satisfies Record<string, SeasonalThemeDef>;

export type SeasonalThemeKey = keyof typeof THEMES;
export const SEASONAL_THEMES: Record<SeasonalThemeKey, SeasonalThemeDef> = THEMES;
export const SEASONAL_THEME_KEYS = Object.keys(SEASONAL_THEMES) as SeasonalThemeKey[];

export const themeName = (theme: SeasonalThemeDef) => theme.name ?? theme.label;

/** The promotions page in a theme's colours. A light theme is a wash over the
 * page's own background, so it follows the visitor's light or dark mode. */
export function themeLook(theme: SeasonalThemeDef): { heading: string; body: string; background: CSSProperties; kicker: CSSProperties } {
  // Washed in the store's accent (--color-gold, which the active seasonal
  // look recolours), not the theme's own tint — the two would otherwise
  // clash (a red Christmas page under an emerald Christmas look).
  const mix = (percent: number, over: string) => `color-mix(in srgb, var(--color-gold) ${percent}%, ${over})`;
  return theme.isDark
    ? {
        heading: "text-cream",
        body: "text-cream/75",
        background: { background: `linear-gradient(to bottom, #10162a, ${mix(24, "#10162a")} 55%, #0c1120)` },
        kicker: { color: mix(45, "#f7f2e8") },
      }
    : {
        heading: "text-charcoal",
        body: "text-charcoal/75",
        background: { background: `linear-gradient(to bottom, ${mix(20, "var(--color-ivory)")}, ${mix(8, "var(--color-ivory)")} 55%, var(--color-ivory-soft))` },
        kicker: { color: mix(40, "var(--color-charcoal)") },
      };
}

/** The next time a fixed-date event comes round (or the one on now), for
 * filling in a schedule. `today` is YYYY-MM-DD. */
export function nextDates(theme: SeasonalThemeDef, today: string): { from: string; to: string } | null {
  if (!theme.dates) return null;
  const [from, to] = theme.dates;
  const year = Number(today.slice(0, 4));
  for (const start of [year - 1, year, year + 1]) {
    const end = `${to < from ? start + 1 : start}-${to}`;
    if (end >= today) return { from: `${start}-${from}`, to: end };
  }
  return null;
}
