// Thank-you card templates: shapes, looks and defaults shared by the
// designer, the print pages and the card itself (client-safe). Templates
// are saved by lib/thank-you-cards.ts.

export const CARD_THEMES = {
  "ivory-gold": { label: "Ivory & gold", paper: "#fbf7ef", ink: "#2b2622", accent: "#9a7a45", line: "#b3915a", muted: "#8a7350", photoFrom: "#efe5d2", photoTo: "#dcc8a3" },
  "midnight-gold": { label: "Midnight & gold", paper: "#15171f", ink: "#f3ece0", accent: "#d4b47a", line: "#c9a96a", muted: "#bfa77c", photoFrom: "#232633", photoTo: "#343747" },
  "blush-rose": { label: "Blush & rose gold", paper: "#fbf1ee", ink: "#3a2a2a", accent: "#b5737a", line: "#c99a8f", muted: "#9c6e6a", photoFrom: "#f4dcd6", photoTo: "#e6bdb3" },
  "emerald-cream": { label: "Emerald & cream", paper: "#f6f3e8", ink: "#1f2b26", accent: "#2f6b55", line: "#a3925c", muted: "#5d7a6c", photoFrom: "#dfe8df", photoTo: "#b9ccbd" },
  "sapphire-silver": { label: "Sapphire & silver", paper: "#f4f6fa", ink: "#1d2433", accent: "#2b4a8b", line: "#9aa3b5", muted: "#5b6680", photoFrom: "#dde3ef", photoTo: "#bcc7dd" },
  "pure-white": { label: "Minimal white", paper: "#ffffff", ink: "#1f1f1f", accent: "#1f1f1f", line: "#c9c9c9", muted: "#7a7a7a", photoFrom: "#f0f0f0", photoTo: "#dedede" },
  // Seasonal looks
  "festive-red": { label: "Festive red & pine", paper: "#fbf6ee", ink: "#2a1f1c", accent: "#a3242b", line: "#b8974f", muted: "#4f6b4a", photoFrom: "#f3e3d3", photoTo: "#e0c4a8" },
  "winter-frost": { label: "Winter frost", paper: "#f2f6fa", ink: "#1c2737", accent: "#3d6a9c", line: "#a9bdd3", muted: "#6a7d95", photoFrom: "#e2ebf4", photoTo: "#c6d5e6" },
  valentine: { label: "Valentine crimson", paper: "#fff4f4", ink: "#3b1d22", accent: "#b3203a", line: "#e09aa4", muted: "#a2525e", photoFrom: "#fbdde0", photoTo: "#f2b8bf" },
  "new-year-sun": { label: "New Year sunshine", paper: "#fff8e8", ink: "#3a2412", accent: "#c25a14", line: "#d9a441", muted: "#8f5a2a", photoFrom: "#fde9c4", photoTo: "#f6cf8a" },
  "lantern-night": { label: "Lantern night", paper: "#141a2e", ink: "#f5ecd8", accent: "#f0b44c", line: "#d99a3c", muted: "#c9b48a", photoFrom: "#232b45", photoTo: "#33395a" },
  marigold: { label: "Marigold & plum", paper: "#fdf5e9", ink: "#2e1a2b", accent: "#7a2e6e", line: "#e09a2b", muted: "#8a5a3a", photoFrom: "#fbe3bf", photoTo: "#f2c27c" },
  "spring-blossom": { label: "Spring blossom", paper: "#fdf7f8", ink: "#2f2a2b", accent: "#c0587a", line: "#9bb48a", muted: "#7c8f6e", photoFrom: "#f8e4ea", photoTo: "#e9c9d3" },
} as const;
export type CardThemeKey = keyof typeof CARD_THEMES;
export const CARD_THEME_KEYS = Object.keys(CARD_THEMES) as CardThemeKey[];

export const CARD_LAYOUTS = {
  "full-photo": "Full photo, note on the right",
  "photo-left": "Photo on the left",
  "photo-right": "Photo on the right",
  "no-photo": "No photo, centred",
} as const;
export type CardLayout = keyof typeof CARD_LAYOUTS;
export const CARD_LAYOUT_KEYS = Object.keys(CARD_LAYOUTS) as CardLayout[];

export const CARD_BORDERS = {
  double: "Double line with corners",
  single: "Single fine line",
  none: "No border",
} as const;
export type CardBorder = keyof typeof CARD_BORDERS;
export const CARD_BORDER_KEYS = Object.keys(CARD_BORDERS) as CardBorder[];

/** Small seasonal ornaments scattered round the card's edges. */
export const CARD_DECORATIONS = {
  none: "None",
  snowflakes: "Snowflakes",
  stars: "Sparkles",
  hearts: "Hearts",
  blossoms: "Blossoms",
  lanterns: "Hanging lanterns",
  lamps: "Oil lamps",
} as const;
export type CardDecoration = keyof typeof CARD_DECORATIONS;
export const CARD_DECORATION_KEYS = Object.keys(CARD_DECORATIONS) as CardDecoration[];

/** A yearly date window, "MM-DD" to "MM-DD" inclusive. It may run over
 * the new year (12-27 to 01-07). */
export interface CardSeason {
  from: string;
  to: string;
}

/** The card is drawn at A6 (148 × 105 mm) and scaled up to fill larger
 * paper — every size here has nearly the same shape. */
export const CARD_WIDTH_MM = 148;
export const CARD_HEIGHT_MM = 105;

export const PAPER_SIZES = {
  a6: { label: "A6 card — 148 × 105 mm", widthMm: 148, heightMm: 105 },
  "5x7": { label: "5 × 7 in card — 178 × 127 mm", widthMm: 177.8, heightMm: 127 },
  a5: { label: "A5 — 210 × 148 mm", widthMm: 210, heightMm: 148 },
  a4: { label: "A4 — 297 × 210 mm", widthMm: 297, heightMm: 210 },
} as const;
export type PaperSize = keyof typeof PAPER_SIZES;
export const PAPER_SIZE_KEYS = Object.keys(PAPER_SIZES) as PaperSize[];

export interface ThankYouTemplate {
  id: string;
  name: string;
  theme: CardThemeKey;
  layout: CardLayout;
  border: CardBorder;
  decoration: CardDecoration;
  /** When set, this template is picked on its own for orders in the window. */
  season: CardSeason | null;
  heading: string;
  /** "Dear {name}," — left out when there's no name. */
  greeting: string;
  /** May use {name}, {piece} and {business}. */
  message: string;
  signOff: string;
  showLogo: boolean;
  showItems: boolean;
  showContact: boolean;
}

export const PLACEHOLDER_HELP = "{name} = customer's first name · {piece} = what they bought · {business} = your business name";

export const DEFAULT_TEMPLATE: ThankYouTemplate = {
  id: "classic",
  name: "Classic",
  theme: "ivory-gold",
  layout: "photo-left",
  border: "double",
  decoration: "none",
  season: null,
  heading: "Thank you",
  greeting: "Dear {name},",
  message:
    "Thank you for choosing {business}. We hope {piece} brings you joy for many years to come — every stone we offer is chosen and finished with care, and it means a great deal to us that it is now yours.",
  signOff: "With gratitude, {business}",
  showLogo: true,
  showItems: true,
  showContact: true,
};

export interface CardValues {
  name: string;
  /** Item names, for {piece}. */
  items: string[];
  business: string;
}

/** Fills {name}, {piece} and {business}. "{piece}" reads "your Ruby Ring",
 * or "your new pieces" for several. */
export function fillCardText(text: string, values: CardValues): string {
  const piece = values.items.length === 1 ? `your ${values.items[0]}` : values.items.length > 1 ? "your new pieces" : "your new piece";
  return text
    .replaceAll("{name}", values.name)
    .replaceAll("{piece}", piece)
    .replaceAll("{business}", values.business);
}

/** The customer's first name, for "Dear …". */
export function firstName(full: string | null | undefined): string {
  return (full ?? "").trim().split(/\s+/)[0] ?? "";
}

/** Keeps a stored template usable even if it's partial or out of date. */
export function normalizeTemplate(raw: Partial<ThankYouTemplate> & { id: string }): ThankYouTemplate {
  return {
    ...DEFAULT_TEMPLATE,
    ...raw,
    theme: raw.theme && raw.theme in CARD_THEMES ? raw.theme : DEFAULT_TEMPLATE.theme,
    layout: raw.layout && raw.layout in CARD_LAYOUTS ? raw.layout : DEFAULT_TEMPLATE.layout,
    border: raw.border && raw.border in CARD_BORDERS ? raw.border : DEFAULT_TEMPLATE.border,
    decoration: raw.decoration && raw.decoration in CARD_DECORATIONS ? raw.decoration : "none",
    season: raw.season && isMonthDay(raw.season.from) && isMonthDay(raw.season.to) ? { from: raw.season.from, to: raw.season.to } : null,
  };
}

// ---- Seasons ---------------------------------------------------------------

/** The business's own calendar, so an order late on 31 Dec counts as 31 Dec. */
export const CARD_TIME_ZONE = "Asia/Colombo";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(month: number): number {
  return DAYS_IN_MONTH[month - 1] ?? 31;
}

/** "12-25" — a real day of the year (29 Feb allowed). */
export function isMonthDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{2}-\d{2}$/.test(value)) return false;
  const [m, d] = value.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(m);
}

export function toMonthDay(month: number, day: number): string {
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The "MM-DD" of a moment, in the business's time zone. */
export function monthDayOf(date: Date, timeZone = CARD_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "01";
  return `${get("month")}-${get("day")}`;
}

/** "1 Dec – 26 Dec" */
export function formatSeason(season: CardSeason): string {
  const one = (md: string) => {
    const [m, d] = md.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]}`;
  };
  return `${one(season.from)} – ${one(season.to)}`;
}

export function seasonContains(season: CardSeason, monthDay: string): boolean {
  return season.from <= season.to
    ? monthDay >= season.from && monthDay <= season.to
    : monthDay >= season.from || monthDay <= season.to; // runs over the new year
}

/** How many days the window spans, so the narrowest one wins an overlap. */
export function seasonLength(season: CardSeason): number {
  const day = (md: string) => {
    const [m, d] = md.split("-").map(Number);
    return Date.UTC(2000, m - 1, d) / 86_400_000;
  };
  const span = day(season.to) - day(season.from);
  return (span >= 0 ? span : span + 366) + 1;
}

/**
 * The template for a card dated `date`: a seasonal one whose window holds
 * the day (the narrowest window if several do, so "Christmas Eve" beats
 * "December"), otherwise the default.
 */
export function pickTemplate(
  templates: ThankYouTemplate[],
  defaultId: string,
  date: Date,
): { template: ThankYouTemplate; seasonal: boolean } {
  const today = monthDayOf(date);
  let best: ThankYouTemplate | null = null;
  for (const t of templates) {
    if (t.season && seasonContains(t.season, today) && (!best || seasonLength(t.season) < seasonLength(best.season!))) best = t;
  }
  if (best) return { template: best, seasonal: true };
  return { template: templates.find((t) => t.id === defaultId) ?? templates[0] ?? DEFAULT_TEMPLATE, seasonal: false };
}

type Preset = Omit<ThankYouTemplate, "id">;
const presetBase = { layout: "photo-left", border: "double", greeting: "Dear {name},", showLogo: true, showItems: true, showContact: true } as const;

/** Ready-made seasonal templates to start from. Festivals that follow the
 * moon (Avurudu, Vesak, Deepavali) move a little each year — check the
 * dates when the season comes round. */
export const SEASONAL_PRESETS: { key: string; label: string; template: Preset }[] = [
  {
    key: "christmas",
    label: "Christmas",
    template: {
      ...presetBase, name: "Christmas", theme: "festive-red", decoration: "snowflakes", season: { from: "12-01", to: "12-26" },
      heading: "Merry Christmas",
      message: "Thank you for choosing {business} this Christmas. We hope {piece} adds a little extra sparkle to the season — and to every one that follows.",
      signOff: "Warm wishes for the holidays, {business}",
    },
  },
  {
    key: "new-year",
    label: "New Year",
    template: {
      ...presetBase, name: "New Year", theme: "midnight-gold", decoration: "stars", season: { from: "12-27", to: "01-07" },
      heading: "Happy New Year",
      message: "Thank you for starting the year with {business}. May {piece} be the first of many beautiful things the new year brings you.",
      signOff: "Here's to a bright year ahead, {business}",
    },
  },
  {
    key: "valentine",
    label: "Valentine's Day",
    template: {
      ...presetBase, name: "Valentine's Day", theme: "valentine", decoration: "hearts", season: { from: "02-01", to: "02-15" },
      heading: "With love",
      message: "Thank you for choosing {business}. Some gifts say what words can't — we hope {piece} says it beautifully.",
      signOff: "With love, {business}",
    },
  },
  {
    key: "spring",
    label: "Spring",
    template: {
      ...presetBase, name: "Spring", theme: "spring-blossom", decoration: "blossoms", season: { from: "03-01", to: "03-31" },
      heading: "Thank you",
      message: "Thank you for choosing {business}. Like the first flowers of spring, we hope {piece} brings a fresh bit of joy to every day.",
      signOff: "In full bloom, {business}",
    },
  },
  {
    key: "avurudu",
    label: "Sinhala & Tamil New Year",
    template: {
      ...presetBase, name: "Avurudu", theme: "new-year-sun", decoration: "lamps", season: { from: "04-05", to: "04-20" },
      heading: "Happy New Year",
      message: "Thank you for celebrating Avurudu with {business}. May {piece} bring you light, luck and happiness in the year ahead.",
      signOff: "Suba Aluth Avuruddak! — {business}",
    },
  },
  {
    key: "vesak",
    label: "Vesak",
    template: {
      ...presetBase, name: "Vesak", theme: "lantern-night", decoration: "lanterns", season: { from: "05-05", to: "05-25" },
      heading: "Happy Vesak",
      message: "Thank you for choosing {business}. In this season of light and kindness, we hope {piece} brings you peace and joy.",
      signOff: "With Vesak blessings, {business}",
    },
  },
  {
    key: "deepavali",
    label: "Deepavali",
    template: {
      ...presetBase, name: "Deepavali", theme: "marigold", decoration: "lamps", season: { from: "10-20", to: "11-10" },
      heading: "Happy Deepavali",
      message: "Thank you for choosing {business}. As the lamps are lit, may {piece} add its own little light to your celebrations.",
      signOff: "Wishing you light and prosperity, {business}",
    },
  },
];
