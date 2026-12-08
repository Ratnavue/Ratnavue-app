import { shapeMarkup, type ShapeKey } from "@/lib/effect-shapes";

// Everything an admin can put on the store for a season (/admin/site-looks):
// moving effects, a decoration under the header and an accent colour. The
// promotions page themes (lib/seasonal-themes.ts) use the same effects. Pure,
// safe for client components.

// ---------- Moving effects ----------

export const EFFECT_GROUPS = ["Winter", "Leaves and flowers", "Celebration", "Lights", "Love", "Sky and water", "Holidays", "Jewels and shopping"] as const;

export interface EffectDef {
  label: string;
  group: (typeof EFFECT_GROUPS)[number];
  /** fall and rise cross the screen top to bottom or back; blow is a gust and
   * then a drop; fly, walk and arc cross sideways; twinkle, bloom and burst
   * stay in place. */
  motion: "fall" | "rise" | "blow" | "fly" | "walk" | "arc" | "twinkle" | "bloom" | "burst";
  /** Drawn shapes, or `emoji`, or neither for a soft glow. */
  shapes?: ShapeKey[];
  emoji?: string;
  colors: string[];
  count: number;
  /** Pixels, smallest to largest. */
  size: [number, number];
  /** Seconds for one pass. */
  seconds: [number, number];
  /** Turns over as it goes, like a leaf. Otherwise it only rocks. */
  tumble?: boolean;
}

// The --fx-* colours (globals.css) change with the light and dark themes: white
// snow would vanish on the ivory page.
const SNOW = ["var(--fx-snow)"];
const PARTY = ["#e5484d", "#f2b632", "#3fa96b", "#3d84d6", "#a45bd0", "#ec6aa0"];
const GOLD = ["#d9a441", "#e9c46a", "#c58b2b"];

const EFFECT_DEFS = {
  snow: { label: "Falling snow", group: "Winter", motion: "fall", shapes: ["dot", "dot", "snowflake"], colors: SNOW, count: 80, size: [4, 16], seconds: [9, 18] },
  snowflakes: { label: "Large snowflakes", group: "Winter", motion: "fall", shapes: ["snowflake"], colors: SNOW, count: 26, size: [14, 30], seconds: [11, 20], tumble: true },
  blizzard: { label: "Windy snow", group: "Winter", motion: "blow", shapes: ["dot", "snowflake"], colors: SNOW, count: 70, size: [4, 15], seconds: [5, 10] },

  autumnLeaves: { label: "Falling autumn leaves", group: "Leaves and flowers", motion: "fall", shapes: ["maple", "leaf"], colors: ["#d2691e", "#c0392b", "#e0a030", "#a8541c"], count: 26, size: [16, 30], seconds: [9, 17], tumble: true },
  windyLeaves: { label: "Leaves in the wind", group: "Leaves and flowers", motion: "blow", shapes: ["maple", "leaf"], colors: ["#d2691e", "#c0392b", "#e0a030", "#7d8b3a"], count: 24, size: [16, 30], seconds: [7, 13], tumble: true },
  greenLeaves: { label: "Fresh green leaves", group: "Leaves and flowers", motion: "fall", shapes: ["leaf"], colors: ["#5c9a4a", "#7cb662", "#3f7d43"], count: 22, size: [14, 26], seconds: [10, 18], tumble: true },
  blossom: { label: "Cherry blossom petals", group: "Leaves and flowers", motion: "blow", shapes: ["blossomPetal"], colors: ["#f2a7be", "#f0b6c8", "#e98aa8"], count: 30, size: [9, 18], seconds: [9, 16], tumble: true },
  rosePetals: { label: "Rose petals", group: "Leaves and flowers", motion: "fall", shapes: ["petal"], colors: ["#c2263e", "#dd4b5f", "#a3182f"], count: 24, size: [12, 24], seconds: [10, 18], tumble: true },
  whitePetals: { label: "White petals", group: "Leaves and flowers", motion: "fall", shapes: ["petal"], colors: ["var(--fx-petal)"], count: 24, size: [12, 22], seconds: [11, 19], tumble: true },
  frangipani: { label: "Falling frangipani (araliya)", group: "Leaves and flowers", motion: "fall", shapes: ["frangipani"], colors: ["var(--fx-petal)", "#f6b8c6"], count: 18, size: [20, 34], seconds: [11, 19], tumble: true },
  erabadu: { label: "Red erabadu blossom", group: "Leaves and flowers", motion: "fall", shapes: ["petal", "flower"], colors: ["#d7301f", "#ef5a3c", "#b81d1d"], count: 24, size: [12, 26], seconds: [10, 17], tumble: true },
  marigolds: { label: "Falling marigolds", group: "Leaves and flowers", motion: "fall", shapes: ["marigold"], colors: ["#f08c1a", "#f6b420", "#e36a12"], count: 18, size: [18, 30], seconds: [10, 18], tumble: true },
  lotus: { label: "Floating lotus", group: "Leaves and flowers", motion: "rise", shapes: ["lotus"], colors: ["#ea8fb1", "#f3b4cb", "#c98be0"], count: 14, size: [22, 38], seconds: [15, 26] },
  blooming: { label: "Flowers blooming", group: "Leaves and flowers", motion: "bloom", shapes: ["flower", "frangipani", "marigold"], colors: ["#ee7fa3", "#f6a5bd", "#b58be0", "#f2994a"], count: 18, size: [26, 56], seconds: [7, 12] },
  blossomsBlooming: { label: "Cherry blossoms blooming", group: "Leaves and flowers", motion: "bloom", shapes: ["flower"], colors: ["#f2a7be", "#f0b6c8", "#e98aa8"], count: 22, size: [20, 46], seconds: [7, 12] },
  butterflies: { label: "Butterflies", group: "Leaves and flowers", motion: "fly", shapes: ["butterfly"], colors: ["#e8833a", "#4d8fd8", "#b06ad6", "#e5b52f"], count: 9, size: [18, 32], seconds: [16, 28] },

  confetti: { label: "Confetti", group: "Celebration", motion: "fall", shapes: ["paper", "dot"], colors: PARTY, count: 46, size: [6, 13], seconds: [6, 12], tumble: true },
  goldConfetti: { label: "Gold confetti", group: "Celebration", motion: "fall", shapes: ["paper", "dot", "star"], colors: GOLD, count: 42, size: [6, 13], seconds: [7, 13], tumble: true },
  streamers: { label: "Streamers", group: "Celebration", motion: "fall", shapes: ["streamer", "paper"], colors: PARTY, count: 28, size: [10, 30], seconds: [8, 14] },
  balloons: { label: "Balloons", group: "Celebration", motion: "rise", shapes: ["balloon"], colors: PARTY, count: 14, size: [30, 56], seconds: [14, 24] },
  goldBalloons: { label: "Gold and white balloons", group: "Celebration", motion: "rise", shapes: ["balloon"], colors: ["#d9a441", "#e9c46a", "var(--fx-petal)"], count: 14, size: [30, 56], seconds: [14, 24] },
  fireworks: { label: "Fireworks", group: "Celebration", motion: "burst", shapes: ["firework"], colors: ["#f2b632", "#e5484d", "#3d84d6", "#a45bd0", "#3fa96b"], count: 10, size: [110, 230], seconds: [4, 7] },
  goldFireworks: { label: "Gold fireworks", group: "Celebration", motion: "burst", shapes: ["firework"], colors: GOLD, count: 10, size: [110, 230], seconds: [4, 7] },
  kites: { label: "Kites", group: "Celebration", motion: "fly", shapes: ["kite"], colors: PARTY, count: 8, size: [30, 54], seconds: [18, 30] },

  sparkles: { label: "Sparkles", group: "Lights", motion: "twinkle", shapes: ["sparkle"], colors: GOLD, count: 34, size: [8, 22], seconds: [3, 6] },
  goldDust: { label: "Gold dust", group: "Lights", motion: "rise", shapes: ["dot"], colors: GOLD, count: 44, size: [2, 6], seconds: [11, 20] },
  fireflies: { label: "Fireflies", group: "Lights", motion: "twinkle", colors: ["#e9c832", "#f4dd6b"], count: 26, size: [10, 22], seconds: [4, 8] },
  softLights: { label: "Soft glowing lights", group: "Lights", motion: "twinkle", colors: ["#f2b632", "#ec7a5c", "#6fa8e8", "#b98be6"], count: 16, size: [50, 120], seconds: [7, 12] },
  skyLanterns: { label: "Sky lanterns rising", group: "Lights", motion: "rise", shapes: ["skyLantern"], colors: ["#ee8b2c", "#f2a23c", "#e36a2c"], count: 16, size: [20, 44], seconds: [16, 28] },
  vesakLanterns: { label: "Vesak lanterns", group: "Lights", motion: "rise", shapes: ["vesakLantern"], colors: ["#e5484d", "#3d84d6", "#f2b632", "#3fa96b", "#ec6aa0"], count: 14, size: [26, 46], seconds: [17, 28] },
  redLanterns: { label: "Red paper lanterns", group: "Lights", motion: "rise", shapes: ["paperLantern"], colors: ["#cf2b2b", "#e04636"], count: 13, size: [28, 48], seconds: [17, 28] },
  oilLamps: { label: "Oil lamps", group: "Lights", motion: "bloom", shapes: ["oilLamp"], colors: ["#b5652b", "#9c4a2a"], count: 16, size: [24, 42], seconds: [7, 12] },

  heartsRise: { label: "Hearts floating up", group: "Love", motion: "rise", shapes: ["heart"], colors: ["#e0405e", "#f07f95", "#c42847"], count: 22, size: [12, 30], seconds: [11, 19] },
  heartsFall: { label: "Falling hearts", group: "Love", motion: "fall", shapes: ["heart"], colors: ["#e0405e", "#f07f95", "#c42847"], count: 24, size: [12, 28], seconds: [10, 17] },
  rings: { label: "Rings", group: "Love", motion: "fall", shapes: ["ring"], colors: GOLD, count: 14, size: [20, 34], seconds: [12, 20] },

  stars: { label: "Falling stars", group: "Sky and water", motion: "fall", shapes: ["star"], colors: GOLD, count: 26, size: [8, 20], seconds: [9, 16], tumble: true },
  shootingStars: { label: "Shooting stars", group: "Sky and water", motion: "fly", shapes: ["comet"], colors: ["#e9c46a", "#8fb8ec"], count: 7, size: [60, 130], seconds: [5, 10] },
  moonAndStars: { label: "Moon and stars", group: "Sky and water", motion: "twinkle", shapes: ["star", "sparkle", "moon", "star"], colors: GOLD, count: 28, size: [10, 28], seconds: [4, 8] },
  rain: { label: "Rain", group: "Sky and water", motion: "fall", shapes: ["rain"], colors: ["#7fa9cf"], count: 50, size: [16, 34], seconds: [1.2, 2.4] },
  waterDrops: { label: "Water splashes", group: "Sky and water", motion: "fall", shapes: ["drop"], colors: ["#3f9fdc", "#6fc1ee", "#2b82bf"], count: 30, size: [9, 22], seconds: [4, 8] },
  bubbles: { label: "Bubbles", group: "Sky and water", motion: "rise", shapes: ["bubble"], colors: ["#5da7d8", "#8b9fe0"], count: 24, size: [12, 44], seconds: [10, 19] },
  feathers: { label: "Feathers", group: "Sky and water", motion: "fall", shapes: ["feather"], colors: SNOW, count: 16, size: [18, 34], seconds: [13, 22] },

  santa: { label: "Santa's sleigh", group: "Holidays", motion: "arc", emoji: "🎅🛷", colors: ["currentColor"], count: 1, size: [44, 44], seconds: [22, 22] },
  gifts: { label: "Falling gifts", group: "Holidays", motion: "fall", shapes: ["gift"], colors: ["#c9252d", "#2f7d4f", "#3d6fc4"], count: 16, size: [20, 34], seconds: [10, 17] },
  candyCanes: { label: "Candy canes", group: "Holidays", motion: "fall", shapes: ["candyCane"], colors: ["#d3222f"], count: 18, size: [20, 34], seconds: [10, 17], tumble: true },
  holly: { label: "Holly, bells and stars", group: "Holidays", motion: "fall", shapes: ["holly", "bell", "star"], colors: ["#2f7d4f", "#d9a441", "#d9a441"], count: 21, size: [18, 30], seconds: [11, 18] },
  eggs: { label: "Easter eggs", group: "Holidays", motion: "fall", shapes: ["egg"], colors: ["#ef9ab4", "#8cc5e8", "#f0cb55", "#9ad08f", "#b99be4"], count: 18, size: [18, 30], seconds: [10, 17] },
  bats: { label: "Bats", group: "Holidays", motion: "fly", shapes: ["bat"], colors: ["var(--fx-bat)"], count: 12, size: [22, 46], seconds: [9, 18] },
  ghosts: { label: "Ghosts", group: "Holidays", motion: "rise", shapes: ["ghost"], colors: ["var(--fx-ghost)"], count: 12, size: [24, 46], seconds: [13, 22] },
  pumpkins: { label: "Pumpkins", group: "Holidays", motion: "fall", shapes: ["pumpkin"], colors: ["#e8741c", "#f08a2a"], count: 16, size: [20, 36], seconds: [10, 17] },
  shamrocks: { label: "Shamrocks", group: "Holidays", motion: "fall", shapes: ["shamrock"], colors: ["#2f8f4e", "#4caf62", "#1f7340"], count: 24, size: [14, 28], seconds: [10, 17], tumble: true },
  colourPowder: { label: "Holi colours", group: "Holidays", motion: "bloom", colors: ["#e83e8c", "#f2b632", "#2fa8a0", "#8a4fd3", "#ef6a35", "#4caf50"], count: 16, size: [90, 220], seconds: [5, 9] },
  elephants: { label: "Elephant parade", group: "Holidays", motion: "walk", emoji: "🐘", colors: ["currentColor"], count: 5, size: [32, 44], seconds: [42, 42] },

  gems: { label: "Falling gems", group: "Jewels and shopping", motion: "fall", shapes: ["gem"], colors: ["#2f62c4", "#c22a4d", "#2a9563", "#e0a82f", "#8c55c9"], count: 22, size: [14, 28], seconds: [9, 16] },
  sapphires: { label: "Falling blue sapphires", group: "Jewels and shopping", motion: "fall", shapes: ["gem"], colors: ["#2450ad", "#3f74d8", "#6d9be8"], count: 22, size: [14, 28], seconds: [9, 16] },
  coins: { label: "Gold coins", group: "Jewels and shopping", motion: "fall", shapes: ["coin"], colors: GOLD, count: 22, size: [14, 26], seconds: [7, 13] },
  saleTags: { label: "Sale tags", group: "Jewels and shopping", motion: "fall", shapes: ["tag"], colors: ["#d3222f", "#e08a1c", "#6b7280"], count: 18, size: [18, 30], seconds: [9, 16] },
  gradCaps: { label: "Graduation caps", group: "Jewels and shopping", motion: "fall", shapes: ["gradCap", "star"], colors: ["#4d74b8", "#d9a441"], count: 20, size: [16, 34], seconds: [9, 16] },
} satisfies Record<string, EffectDef>;

export type EffectKey = keyof typeof EFFECT_DEFS;
export const EFFECTS: Record<EffectKey, EffectDef> = EFFECT_DEFS;
export const EFFECT_KEYS = Object.keys(EFFECTS) as EffectKey[];

export const AMOUNTS = { few: { label: "A few", factor: 0.45 }, some: { label: "Normal", factor: 1 }, many: { label: "A lot", factor: 1.7 } };
export const SPEEDS = { slow: { label: "Slow", factor: 1.6 }, normal: { label: "Normal", factor: 1 }, fast: { label: "Fast", factor: 0.6 } };
export const SIZES = { small: { label: "Small", factor: 0.7 }, normal: { label: "Normal", factor: 1 }, large: { label: "Large", factor: 1.4 } };
export const STRENGTHS = { faint: { label: "Faint", factor: 0.5 }, normal: { label: "Normal", factor: 0.8 }, bold: { label: "Bold", factor: 1 } };
/** How long a store's effects move after a page is opened or refreshed. */
export const PLAYS = {
  always: { label: "Keep going", seconds: null },
  s10: { label: "Stop after 10 seconds", seconds: 10 },
  s20: { label: "Stop after 20 seconds", seconds: 20 },
  s30: { label: "Stop after 30 seconds", seconds: 30 },
  s60: { label: "Stop after 1 minute", seconds: 60 },
} satisfies Record<string, { label: string; seconds: number | null }>;
export type PlaysKey = keyof typeof PLAYS;
export interface EffectTuning {
  amount: keyof typeof AMOUNTS;
  speed: keyof typeof SPEEDS;
  size: keyof typeof SIZES;
  strength: keyof typeof STRENGTHS;
}
export const DEFAULT_TUNING: EffectTuning = { amount: "some", speed: "normal", size: "normal", strength: "normal" };

// ---------- Decoration hanging under the header ----------

export const DECORATION_HEIGHT = 34;
const tile = (width: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${DECORATION_HEIGHT}" viewBox="0 0 ${width} ${DECORATION_HEIGHT}">${body}</svg>`)}")`;

/** Shapes hung along a drooping string, one swag per repeat. */
function strung(items: [ShapeKey, string][], { gap = 34, scale = 0.72, string = "#8a7a5c" } = {}) {
  const width = items.length * gap;
  const body = items
    .map(([shape, color], i) => {
      const t = (i + 0.5) / items.length;
      return `<g transform="translate(${((i + 0.5) * gap - 12 * scale).toFixed(1)} ${(1 + 36 * t * (1 - t)).toFixed(1)}) scale(${scale})">${shapeMarkup(shape, color)}</g>`;
    })
    .join("");
  return tile(width, `<path d="M0 1Q${width / 2} 19 ${width} 1" fill="none" stroke="${string}" stroke-width="1.2"/>${body}`);
}
const each = (shape: ShapeKey, colors: string[]): [ShapeKey, string][] => colors.map((c) => [shape, c]);

const SNOW_EDGE = "M0 0H120V9C114 9 113 17 107 17C101 17 102 10 96 10C90 10 91 25 84 25C77 25 79 12 72 12C66 12 66 18 60 18C54 18 55 9 48 9C42 9 43 21 36 21C29 21 31 11 24 11C18 11 18 15 12 15C6 15 6 9 0 9Z";

export const DECORATIONS = {
  fairyLights: { label: "Fairy lights", image: strung(each("drop", ["#e5484d", "#f2b632", "#3fa96b", "#3d84d6", "#ec6aa0"]), { gap: 30, scale: 0.6, string: "#3f5a45" }) },
  warmLights: { label: "Warm gold lights", image: strung(each("drop", ["#f2c14e", "#e9a93a", "#f2c14e", "#e9a93a"]), { gap: 30, scale: 0.6 }) },
  holly: { label: "Holly and bells", image: strung([["holly", "#2f7d4f"], ["bell", "#d9a441"], ["holly", "#2f7d4f"], ["star", "#d9a441"]], { string: "#2f7d4f" }) },
  snowEdge: { label: "Snow along the top", image: tile(120, `<path d="${SNOW_EDGE}" fill="#a9c3dc" transform="translate(0 2)"/><path d="${SNOW_EDGE}" fill="#fbfdff"/>`) },
  bunting: { label: "Party flags", image: strung(each("flag", ["#e5484d", "#f2b632", "#3fa96b", "#3d84d6", "#a45bd0"]), { gap: 30, scale: 0.8 }) },
  goldBunting: { label: "Gold and navy flags", image: strung(each("flag", ["#d9a441", "#34548d", "#e9c46a", "#34548d"]), { gap: 30, scale: 0.8 }) },
  lankaBunting: { label: "Sri Lanka colours (flags)", image: strung(each("flag", ["#8d153a", "#f2b632", "#00724c", "#e56a1f"]), { gap: 30, scale: 0.8 }) },
  coconutLeaf: { label: "Young coconut leaf (gokkola)", image: tile(48, `<path d="M0 0H48V4H0Z" fill="#b9a93f"/>${[0, 12, 24, 36].map((x, i) => `<g transform="translate(${x - 6} 3) scale(1 ${i % 2 ? 1.15 : 0.8})">${shapeMarkup("palmLeaf", i % 2 ? "#d8cb62" : "#c2b34a")}</g>`).join("")}`) },
  flowers: { label: "Flower garland", image: strung([["flower", "#ee7fa3"], ["leaf", "#5c9a4a"], ["flower", "#f2a7be"], ["leaf", "#7cb662"]], { string: "#5c9a4a" }) },
  marigolds: { label: "Marigold garland", image: strung(each("marigold", ["#f08c1a", "#f6b420", "#f08c1a", "#f6b420", "#e36a12"]), { gap: 22, scale: 0.8, string: "#5c9a4a" }) },
  redLanterns: { label: "Red lanterns", image: strung([["paperLantern", "#cf2b2b"], ["coin", "#e9c46a"], ["paperLantern", "#e04636"]], { gap: 46, scale: 0.8, string: "#a3202c" }) },
  vesakLanterns: { label: "Vesak lanterns", image: strung(each("vesakLantern", ["#e5484d", "#3d84d6", "#f2b632", "#3fa96b", "#ec6aa0"]), { gap: 40, scale: 0.8 }) },
  moonAndStars: { label: "Moons and stars", image: strung([["moon", "#d9a441"], ["star", "#e9c46a"], ["sparkle", "#d9a441"], ["star", "#e9c46a"]], { gap: 36, scale: 0.66 }) },
  oilLamps: { label: "Oil lamps", image: strung(each("oilLamp", ["#b5652b", "#9c4a2a", "#b5652b"]), { gap: 42, scale: 0.8 }) },
  hearts: { label: "Hearts", image: strung(each("heart", ["#e0405e", "#f07f95", "#c42847", "#f07f95"]), { scale: 0.66 }) },
  stars: { label: "Gold stars", image: strung(each("star", ["#d9a441", "#e9c46a", "#c58b2b"]), { scale: 0.66 }) },
  gems: { label: "Gems", image: strung(each("gem", ["#2f62c4", "#c22a4d", "#2a9563", "#e0a82f", "#8c55c9"]), { scale: 0.7 }) },
  eggs: { label: "Easter eggs", image: strung(each("egg", ["#ef9ab4", "#8cc5e8", "#f0cb55", "#9ad08f", "#b99be4"])) },
  spooky: { label: "Pumpkins, bats and ghosts", image: strung([["pumpkin", "#e8741c"], ["bat", "#6a5490"], ["pumpkin", "#f08a2a"], ["ghost", "#c9c6d6"]], { gap: 40 }) },
  autumnLeaves: { label: "Autumn leaves", image: strung([["maple", "#d2691e"], ["leaf", "#e0a030"], ["maple", "#c0392b"], ["leaf", "#a8541c"]]) },
  shamrocks: { label: "Shamrocks", image: strung(each("shamrock", ["#2f8f4e", "#4caf62", "#1f7340"])) },
};
export type DecorationKey = keyof typeof DECORATIONS;
export const DECORATION_KEYS = Object.keys(DECORATIONS) as DecorationKey[];

// ---------- Accent colour ----------

/** Replaces the store's gold (links, highlights) and its main buttons. `deep`
 * is text and buttons by day; `night` does both on the dark theme. Contrast is
 * checked in site-looks.test.ts. */
export const ACCENTS = {
  ruby: { label: "Ruby red", gold: "#e58a86", soft: "#f3c1be", deep: "#a3202c", night: "#f08c88", nightSoft: "#f7bab7" },
  rose: { label: "Rose pink", gold: "#e59ab3", soft: "#f4cad8", deep: "#a02c58", night: "#f3a0bb", nightSoft: "#f9cbd9" },
  copper: { label: "Autumn copper", gold: "#e0976a", soft: "#f1c9ae", deep: "#8c3e11", night: "#eda27a", nightSoft: "#f6cdb4" },
  saffron: { label: "Saffron", gold: "#eda545", soft: "#f7d39c", deep: "#8a4b06", night: "#f5b04f", nightSoft: "#fad49b" },
  emerald: { label: "Emerald green", gold: "#6fb98f", soft: "#b5dcc6", deep: "#1a6340", night: "#6fcf9a", nightSoft: "#aee6c6" },
  turquoise: { label: "Turquoise", gold: "#66bdbd", soft: "#b0dedd", deep: "#10606a", night: "#6fd0cf", nightSoft: "#b0e8e6" },
  sapphire: { label: "Sapphire blue", gold: "#86aede", soft: "#c3d8f1", deep: "#23559c", night: "#8fb8ec", nightSoft: "#c3daf6" },
  violet: { label: "Violet", gold: "#b39ade", soft: "#d8cbf0", deep: "#5f3a9e", night: "#bfa5ee", nightSoft: "#dacbf7" },
  silver: { label: "Silver", gold: "#a9b4c4", soft: "#d5dbe4", deep: "#465468", night: "#c3cddb", nightSoft: "#e0e6ee" },
};
export type AccentKey = keyof typeof ACCENTS;
export const ACCENT_KEYS = Object.keys(ACCENTS) as AccentKey[];

/** The accent as CSS for both themes. `scope` is the element with data-theme. */
export function accentCss(accent: AccentKey, scope = "html"): string {
  const a = ACCENTS[accent];
  return (
    `${scope}[data-theme="light"]{--color-gold:${a.gold};--color-gold-soft:${a.soft};--color-gold-deep:${a.deep};--color-action:${a.deep};--color-action-hover:color-mix(in srgb,${a.deep} 85%,black)}` +
    `${scope}[data-theme="dark"]{--color-gold:${a.night};--color-gold-soft:${a.nightSoft};--color-gold-deep:${a.night};--color-action:${a.night};--color-action-hover:${a.nightSoft}}`
  );
}
