// Small drawings (24×24) for the seasonal effects and header decorations
// (lib/site-effects.ts). Drawn rather than emoji so they look the same on every
// device and take the effect's colour. Pure.

export interface ShapePart {
  d: string;
  /** Omitted = the particle's own colour. */
  color?: string;
  /** Line width. Omitted = filled. */
  stroke?: number;
  opacity?: number;
  dash?: string;
}

const round = (v: number) => Math.round(v * 100) / 100;
/** A point on a circle round the centre; 0° is up. */
const polar = (r: number, deg: number): [number, number] => [round(12 + r * Math.sin((deg * Math.PI) / 180)), round(12 - r * Math.cos((deg * Math.PI) / 180))];
const at = (r: number, deg: number) => polar(r, deg).join(" ");
const around = (count: number, draw: (deg: number) => string) => Array.from({ length: count }, (_, i) => draw((i * 360) / count)).join("");
const circle = (x: number, y: number, r: number) => `M${round(x - r)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const dots = (count: number, reach: number, r: number, turn = 0) => around(count, (a) => circle(...polar(reach, a + turn), r));
const outline = (points: [deg: number, r: number][]) => `M${points.map(([deg, r]) => at(r, deg)).join("L")}Z`;
const petals = (count: number, spread: number, reach = 8) => around(count, (a) => `M12 12Q${at(reach, a - spread)} ${at(11, a)}Q${at(reach, a + spread)} 12 12Z`);

const MAPLE: [number, number][] = [[0, 11], [14, 6.5], [30, 8.5], [38, 5], [62, 10.5], [75, 6], [95, 7.5], [112, 4.5], [135, 7], [170, 3]];
const WHITE = "#ffffff";
const DARK = "#1b1420";
const GOLD = "#f0c04a";

export const SHAPES = {
  dot: [{ d: circle(12, 12, 8) }],
  snowflake: [{ d: around(6, (a) => `M12 12L${at(11, a)}M${at(6.5, a)}L${at(9.5, a - 20)}M${at(6.5, a)}L${at(9.5, a + 20)}`), stroke: 1.5 }],
  leaf: [{ d: "M12 1C19 6 20 13 12 20C4 13 5 6 12 1Z" }, { d: "M12 5V23", stroke: 1, color: DARK, opacity: 0.35 }],
  maple: [{ d: outline([...MAPLE, ...MAPLE.slice(1).reverse().map(([deg, r]): [number, number] => [-deg, r])]) }, { d: "M12 12V23", stroke: 1.2 }],
  petal: [{ d: "M12 2C19 7 18 17 12 22C6 17 5 7 12 2Z" }, { d: "M12 6C15 10 15 15 12 19", stroke: 1, color: WHITE, opacity: 0.4 }],
  blossomPetal: [{ d: "M12 21C3 15 4 7 9 3L12 6L15 3C20 7 21 15 12 21Z" }],
  flower: [{ d: petals(5, 42, 12) }, { d: circle(12, 12, 2.6), color: "#f2c14e" }],
  frangipani: [{ d: petals(5, 38, 11) }, { d: circle(12, 12, 4.6), color: "#f5c542", opacity: 0.45 }, { d: circle(12, 12, 2.4), color: "#f2b632" }],
  lotus: [
    { d: "M1 14C7 14 11 17 12 20C7 22 2 19 1 14ZM23 14C17 14 13 17 12 20C17 22 22 19 23 14Z", opacity: 0.65 },
    { d: "M4 8C10 10 12 15 12 20C6 20 3 14 4 8ZM20 8C14 10 12 15 12 20C18 20 21 14 20 8Z", opacity: 0.85 },
    { d: "M12 4C16 9 16 16 12 20C8 16 8 9 12 4Z" },
  ],
  marigold: [{ d: petals(14, 20, 11) }, { d: dots(10, 4, 1.8), color: WHITE, opacity: 0.25 }, { d: circle(12, 12, 2), color: "#a8480b", opacity: 0.6 }],
  heart: [{ d: "M12 21C3 14 1 9 4 5.5C6.5 3 10.5 3.5 12 7C13.5 3.5 17.5 3 20 5.5C23 9 21 14 12 21Z" }],
  star: [{ d: outline(Array.from({ length: 10 }, (_, i) => [i * 36, i % 2 ? 4.6 : 11])) }],
  sparkle: [{ d: "M12 1Q13 11 23 12Q13 13 12 23Q11 13 1 12Q11 11 12 1Z" }],
  paper: [{ d: "M7 4H17V20H7Z" }],
  streamer: [{ d: "M12 1Q18 3.5 12 6T12 11.5T12 17T12 23", stroke: 2.2 }],
  balloon: [
    { d: "M12 1C17 1 20 5 20 9C20 13.5 15.5 17.5 12 17.5C8.5 17.5 4 13.5 4 9C4 5 7 1 12 1ZM10.4 19.4L12 17.5L13.6 19.4Z" },
    { d: "M12 19.4Q14 21.5 12 24", stroke: 0.7, opacity: 0.7 },
    { d: "M7 8.5C7 6 8.5 4.4 10 4", stroke: 1.4, color: WHITE, opacity: 0.6 },
  ],
  skyLantern: [{ d: "M5 4Q12 0 19 4L16.8 20H7.2Z" }, { d: "M8.6 12Q12 8 15.4 12L14.6 20H9.4Z", color: "#fff1b0", opacity: 0.85 }],
  vesakLantern: [{ d: "M12 1L20 9L12 17L4 9Z" }, { d: "M12 5L16 9L12 13L8 9Z", color: "#fff3bf", opacity: 0.9 }, { d: "M12 17V24M8.5 13.5V20M15.5 13.5V20", stroke: 1.2 }],
  paperLantern: [
    { d: "M12 4.5C19 4.5 21.5 7.5 21.5 11C21.5 14.5 19 17.5 12 17.5C5 17.5 2.5 14.5 2.5 11C2.5 7.5 5 4.5 12 4.5Z" },
    { d: "M8.5 2.8H15.5V4.8H8.5ZM8.5 17.2H15.5V19.2H8.5Z", color: GOLD },
    { d: "M12 4.8V17.2M7.5 5.6C5.8 9 5.8 13 7.5 16.4M16.5 5.6C18.2 9 18.2 13 16.5 16.4M12 19V24", stroke: 0.9, color: GOLD },
  ],
  oilLamp: [
    { d: "M2 13.5H22Q20 21 12 21Q4 21 2 13.5Z" },
    { d: "M12 2Q16.5 8 14.4 11.6Q12 14 9.6 11.6Q7.5 8 12 2Z", color: "#ffb627" },
    { d: "M12 6.5Q14 9.5 12.9 11.5Q12 12.4 11.1 11.5Q10 9.5 12 6.5Z", color: "#fff4c2" },
  ],
  drop: [{ d: "M12 2C16 9 18.5 12 18.5 15.5A6.5 6.5 0 0 1 5.5 15.5C5.5 12 8 9 12 2Z" }, { d: "M8.5 15.5A3.5 3.5 0 0 0 11 18.8", stroke: 1.2, color: WHITE, opacity: 0.7 }],
  rain: [{ d: "M12 0V24", stroke: 1.4 }],
  feather: [{ d: "M21 1C12 2 6 7 6 13L8.5 12L6 16V19L12.5 18L11.5 15.8L16.5 14.5L15 12.2L19.5 10C21 7 21 4 21 1Z" }, { d: "M3 23L16 7", stroke: 1, color: DARK, opacity: 0.35 }],
  butterfly: [
    { d: "M12 12C8 2 1 2 2 8.5C3 13 8 13 12 12ZM12 12C6.5 13 4 18 7 20.5C10 22 12 16.5 12 12ZM12 12C16 2 23 2 22 8.5C21 13 16 13 12 12ZM12 12C17.5 13 20 18 17 20.5C14 22 12 16.5 12 12Z" },
    { d: "M12 7V18M12 7L10 4M12 7L14 4", stroke: 1.2, color: DARK, opacity: 0.7 },
  ],
  bat: [{ d: "M12 9L13 6.5L14.3 8.3C17 5 21 5.5 23.5 9C20.5 9 19.3 11 19.3 13C17 11.2 15 12 14 15L12 18L10 15C9 12 7 11.2 4.7 13C4.7 11 3.5 9 0.5 9C3 5.5 7 5 9.7 8.3L11 6.5Z" }],
  ghost: [{ d: "M12 2C17 2 19 6 19 10V22L16.7 19.5L14.3 22L12 19.5L9.7 22L7.3 19.5L5 22V10C5 6 7 2 12 2Z" }, { d: circle(9.5, 9.5, 1.3) + circle(14.5, 9.5, 1.3) + circle(12, 13.4, 1.5), color: DARK }],
  pumpkin: [
    { d: "M12 6C20 3 23 9 22 14C21 20 16 22 12 21C8 22 3 20 2 14C1 9 4 3 12 6Z" },
    { d: "M12 6V21M8 6C5.5 10 5.5 17 8 21M16 6C18.5 10 18.5 17 16 21", stroke: 0.8, color: "#8f3d05", opacity: 0.6 },
    { d: "M11 6Q11 3 13.5 1.5L15 3Q13.2 4 13.2 6Z", color: "#4c7a34" },
  ],
  egg: [{ d: "M12 2C17 2 20 9.5 20 14A8 8 0 0 1 4 14C4 9.5 7 2 12 2Z" }, { d: "M5 11L8 8.5L11 11L14 8.5L17 11L19 9.5M4.5 16L8 13.5L11 16L14 13.5L17 16L19.5 14", stroke: 1.4, color: WHITE, opacity: 0.8 }],
  coin: [{ d: circle(12, 12, 10.5) }, { d: circle(12, 12, 7.5), stroke: 1.2, color: "#8a5a10", opacity: 0.6 }, { d: "M9.5 9.5H14.5V14.5H9.5Z", color: "#8a5a10", opacity: 0.6 }],
  shamrock: [{ d: circle(12, 6.5, 4.6) }, { d: circle(6.5, 13, 4.6) }, { d: circle(17.5, 13, 4.6) }, { d: "M12 8L17 13L12 15L7 13Z" }, { d: "M12 13Q12 19 15 23", stroke: 1.8 }],
  gift: [{ d: "M2 7H22V11H2ZM3.5 12H20.5V22H3.5Z" }, { d: "M10.4 7H13.6V22H10.4Z", color: "#f5d27a" }, { d: "M12 7C8 7 6 5.5 7 3.5C8.2 1.5 11 3 12 7C13 3 15.8 1.5 17 3.5C18 5.5 16 7 12 7Z", color: "#f5d27a" }],
  candyCane: [{ d: "M8.5 22V8A4 4 0 0 1 16.5 8V10", stroke: 4, color: "#efd5d6" }, { d: "M8.5 22V8A4 4 0 0 1 16.5 8V10", stroke: 3.4, dash: "1.5 5" }],
  bell: [{ d: "M12 3C16.5 3 18 7 18 12L20.5 17.5H3.5L6 12C6 7 7.5 3 12 3Z" }, { d: circle(12, 19.5, 2) + circle(12, 2.6, 1.6) }, { d: "M8.6 12C8.6 8.5 9.4 6.6 11 5.6", stroke: 1.2, color: WHITE, opacity: 0.6 }],
  holly: [{ d: "M12 13C9 9 7 10 5 7C3 8 2 6 0.5 6.5C2 12 6 16 12 13ZM12 13C15 9 17 10 19 7C21 8 22 6 23.5 6.5C22 12 18 16 12 13Z" }, { d: circle(10, 15, 2.3) + circle(14, 15, 2.3) + circle(12, 18.4, 2.3), color: "#c9252d" }],
  gem: [
    { d: "M6 3H18L23.5 9L12 22L0.5 9Z" },
    { d: "M0.5 9H23.5M6 3L8 9L12 22L16 9L18 3M8 9L12 3L16 9", stroke: 0.8, color: WHITE, opacity: 0.75 },
    { d: "M6 3L8 9H0.5Z", color: WHITE, opacity: 0.3 },
  ],
  ring: [{ d: circle(12, 15, 7), stroke: 2.2 }, { d: "M9 2.5H15L17 5L12 9.5L7 5Z", color: "#a9d5f5" }, { d: "M7 5H17M12 2.5V9.5", stroke: 0.6, color: WHITE }],
  kite: [{ d: "M12 0.5L19.5 8L12 17L4.5 8Z" }, { d: "M12 0.5V17M4.5 8H19.5", stroke: 0.8, color: WHITE, opacity: 0.8 }, { d: "M12 17Q16 19 12 21T13 24", stroke: 1.1 }],
  moon: [{ d: "M15.5 2.5A10 10 0 1 0 21.5 15.5A8.2 8.2 0 0 1 15.5 2.5Z" }],
  bubble: [{ d: circle(12, 12, 10), opacity: 0.18 }, { d: circle(12, 12, 10), stroke: 1 }, { d: "M6 10C6.6 7.5 8 6.2 10 5.6", stroke: 1.5, color: WHITE, opacity: 0.9 }],
  firework: [{ d: around(12, (a) => `M${at(4, a)}L${at(8, a)}`), stroke: 0.4 }, { d: dots(12, 10.4, 0.45) + dots(8, 6, 0.3, 15) }],
  comet: [{ d: "M0 12L19 11.6V12.4Z", opacity: 0.45 }, { d: "M20 9.5Q20.4 11.6 22.5 12Q20.4 12.4 20 14.5Q19.6 12.4 17.5 12Q19.6 11.6 20 9.5Z" }],
  gradCap: [{ d: "M12 3.5L23.5 9L12 14.5L0.5 9ZM5.5 12.5L12 15.8L18.5 12.5V17.5C15 20.5 9 20.5 5.5 17.5Z" }, { d: "M12 9L20.5 11.5V18", stroke: 1, color: "#e5b64c" }],
  tag: [{ d: `M2 2H12L22.5 12.5L12.5 22.5L2 12Z${circle(7, 7, 1.8)}` }, { d: "M10 15.5L15.5 10", stroke: 1.2, color: WHITE, opacity: 0.8 }],
  flag: [{ d: "M2 0H22L12 22Z" }],
  palmLeaf: [{ d: "M8 0H16L12 24Z" }],
} satisfies Record<string, ShapePart[]>;

export type ShapeKey = keyof typeof SHAPES;

/** A shape as SVG markup, for a data-URI background. */
export function shapeMarkup(shape: ShapeKey, color: string): string {
  return (SHAPES[shape] as ShapePart[])
    .map((p) => {
      const paint = p.color ?? color;
      const ink = p.stroke ? `fill="none" stroke="${paint}" stroke-width="${p.stroke}" stroke-linecap="round"${p.dash ? ` stroke-dasharray="${p.dash}"` : ""}` : `fill="${paint}" fill-rule="evenodd"`;
      return `<path d="${p.d}" ${ink}${p.opacity ? ` opacity="${p.opacity}"` : ""}/>`;
    })
    .join("");
}
