import type { AccentKey, DecorationKey, EffectKey, EffectTuning, PlaysKey } from "@/lib/site-effects";

// A "look": what a store wears for a season — up to two moving effects, a
// decoration under the header, an accent colour and a greeting. Each store has
// its own list, with dates so one can be prepared ahead. Pure.

export interface SiteLook extends EffectTuning {
  id: string;
  name: string;
  enabled: boolean;
  /** First and last day, YYYY-MM-DD in Sri Lanka. Null = no limit. */
  from: string | null;
  to: string | null;
  effects: EffectKey[];
  /** Where the effects move: every shopping page, or only the home page. */
  pages: "all" | "home";
  plays: PlaysKey;
  onPhones: boolean;
  decoration: DecorationKey | null;
  accent: AccentKey | null;
  /** Wash the header and footer in the accent (or the usual gold), a
   * lighter shade by day and a deeper one at night. */
  tintChrome: boolean;
  greeting: string | null;
  /** The greeting links to the promotions page, when that's not hidden. */
  greetingLink: boolean;
}

export type LookStatus = "showing" | "waiting" | "scheduled" | "ended" | "off";

const running = (look: SiteLook, today: string) => look.enabled && (!look.from || look.from <= today) && (!look.to || look.to >= today);

/** The one to show. When several are on, the one that started last wins, so a
 * Christmas week sits on top of a look that's on all year. */
export function activeLook(looks: readonly SiteLook[], today: string): SiteLook | null {
  return looks.filter((l) => running(l, today)).reduce<SiteLook | null>((best, l) => (!best || (l.from ?? "") > (best.from ?? "") ? l : best), null);
}

export function lookStatus(look: SiteLook, looks: readonly SiteLook[], today: string): LookStatus {
  if (!look.enabled) return "off";
  if (look.to && look.to < today) return "ended";
  if (look.from && look.from > today) return "scheduled";
  return activeLook(looks, today)?.id === look.id ? "showing" : "waiting";
}

// Nothing moves where someone is paying or reading their account, or on pages
// that already have their own.
const STILL_PAGES = ["/checkout", "/account", "/promotions", "/collections", "/design-studio", "/configurator", "/terms", "/admin"];

/** Whether the effects move on this page. `path` has no /lk prefix. */
export function effectsOnPage(look: Pick<SiteLook, "pages">, path: string): boolean {
  if (look.pages === "home") return path === "/";
  return !STILL_PAGES.some((p) => path === p || path.startsWith(`${p}/`));
}
