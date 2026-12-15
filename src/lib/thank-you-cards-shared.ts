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
  };
}
