import { NextResponse, type NextRequest } from "next/server";
import { recordVisit } from "@/lib/visits";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { VISITOR_COOKIE, VISITOR_COOKIE_MAX_AGE_SECONDS, isBotUserAgent, isValidVisitorId, parseTrackedPath } from "@/lib/visits-shared";
import { CONSENT_COOKIE, analyticsAllowed, parseConsent } from "@/lib/consent-shared";
import { consentCountry } from "@/lib/consent";

// The storefront's page-view beacon (components/analytics/VisitTracker.tsx)
// posts { path } here on every page it shows. The visitor is told apart by a
// random id in a first-party cookie, set here on their first view. Always
// answers 204, counted or not, so it gives nothing away to whoever pokes it.
export async function POST(req: NextRequest) {
  const done = () => new NextResponse(null, { status: 204 });

  // Only the site's own pages; anything cross-site or from a crawler is dropped.
  const fetchSite = req.headers.get("sec-fetch-site");
  if ((fetchSite && fetchSite !== "same-origin") || isBotUserAgent(req.headers.get("user-agent"))) return done();

  // Checked here too, not only by leaving the beacon off the page: a cached or
  // older page can still call it, and the cookie must never be set without consent.
  if (!analyticsAllowed(parseConsent(req.cookies.get(CONSENT_COOKIE)?.value), consentCountry(req.headers))) return done();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return done();
  }
  const tracked = parseTrackedPath((body as { path?: unknown } | null)?.path);
  if (!tracked) return done();

  // Generous for a person browsing, but a script can't fill the table.
  const limit = await checkRateLimit(`track:${await getClientIp()}`, { limit: 120, windowSeconds: 60 });
  if (!limit.allowed) return done();

  const existing = req.cookies.get(VISITOR_COOKIE)?.value;
  const visitorId = isValidVisitorId(existing) ? existing : crypto.randomUUID();
  try {
    await recordVisit(visitorId, tracked);
  } catch (error) {
    // Counting must never break the page; a lost view is fine.
    console.error("recordVisit failed", error);
  }

  const res = done();
  if (visitorId !== existing) {
    res.cookies.set(VISITOR_COOKIE, visitorId, {
      maxAge: VISITOR_COOKIE_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }
  return res;
}
