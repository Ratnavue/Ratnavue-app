import { NextResponse, type NextRequest } from "next/server";
import { CONSENT_COOKIE, CONSENT_COOKIE_MAX_AGE_SECONDS, parseConsent } from "@/lib/consent-shared";
import { VISITOR_COOKIE } from "@/lib/visits-shared";

// Saves the visitor's answer to the cookie banner (components/layout/
// CookieConsent.tsx). Done here rather than in the browser so that saying no
// also removes the visitor-count cookie, which scripts can't read or delete.
export async function POST(req: NextRequest) {
  if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") {
    return new NextResponse(null, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const choice = parseConsent((body as { choice?: string } | null)?.choice);
  if (!choice) return new NextResponse(null, { status: 400 });

  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(CONSENT_COOKIE, choice, {
    maxAge: CONSENT_COOKIE_MAX_AGE_SECONDS,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  if (choice === "essential") res.cookies.delete(VISITOR_COOKIE);
  return res;
}
