import { isLkPath, stripMarket, type Market } from "@/lib/market-shared";

// Pure helpers behind visitor counting (lib/visits.ts, app/api/track) — no
// database or request access, so they can be tested on their own.

/** First-party cookie holding the anonymous visitor id (a random UUID). */
export const VISITOR_COOKIE = "rv_vid";
export const VISITOR_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

// Storefront sections worth counting. Anything else the beacon sends (admin,
// API, made-up paths) is ignored, so the table can't be filled with junk
// paths. The one-off redirectors (/i/<item>, /r/<code>) aren't pages a
// visitor reads, so they're left out too.
const TRACKED_SECTIONS = new Set([
  "",
  "about",
  "account",
  "auction",
  "checkout",
  "collections",
  "configurator",
  "contact",
  "design-studio",
  "gems",
  "jewelry",
  "promotions",
  "search",
  "size-guide",
  "sourcing",
  "terms",
]);

const MAX_PATH_LENGTH = 200;

export interface TrackedPath {
  market: Market;
  /** Without the /lk prefix, query string or trailing slash. */
  path: string;
  /** Set on a product page: the listing's slug, looked up to its id. */
  listing: { kind: "gem" | "jewelry"; slug: string } | null;
}

/** Turns the browser's pathname into what gets stored, or null if it isn't counted. */
export function parseTrackedPath(raw: unknown): TrackedPath | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null;
  let pathname = raw.split(/[?#]/)[0];
  if (pathname.length > MAX_PATH_LENGTH) return null;
  const market: Market = isLkPath(pathname) ? "lk" : "intl";
  pathname = stripMarket(pathname);
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "");

  const segments = pathname.split("/").slice(1);
  if (!TRACKED_SECTIONS.has(segments[0] ?? "")) return null;
  if (segments.some((s) => !/^[\w\-.~%]*$/.test(s))) return null;

  const listing =
    segments.length === 2 && (segments[0] === "gems" || segments[0] === "jewelry") && segments[1]
      ? { kind: segments[0] === "gems" ? ("gem" as const) : ("jewelry" as const), slug: decodeSafe(segments[1]) }
      : null;
  return { market, path: pathname || "/", listing };
}

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidVisitorId(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}

// Crawlers, link-preview fetchers and headless browsers that do run
// JavaScript — the beacon would otherwise count them as visitors.
const BOT_UA = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|whatsapp|telegram|phantomjs|puppeteer|playwright|selenium/i;

export function isBotUserAgent(userAgent: string | null): boolean {
  return !userAgent || BOT_UA.test(userAgent);
}

/** The Sri Lanka calendar day a visit falls on, as a UTC-midnight Date for a DATE column. */
export function visitDay(now = new Date()): Date {
  return new Date(`${now.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" })}T00:00:00Z`);
}
