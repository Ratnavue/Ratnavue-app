import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getClientIp } from "@/lib/rate-limit";
import { isReferralToken, recordReferralVisit } from "@/lib/referral-visits";
import { isBotUserAgent } from "@/lib/visits-shared";

// The referral-link beacon (components/analytics/ReferralVisitBeacon.tsx)
// posts { token } here when a page opens with ?ref=<token>. Always answers
// 204, counted or not, so it tells nobody whether a token is real.
export async function POST(req: NextRequest) {
  const done = () => new NextResponse(null, { status: 204 });

  const userAgent = req.headers.get("user-agent");
  const fetchSite = req.headers.get("sec-fetch-site");
  if ((fetchSite && fetchSite !== "same-origin") || isBotUserAgent(userAgent)) return done();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return done();
  }
  const token = (body as { token?: unknown } | null)?.token;
  if (!isReferralToken(token)) return done();

  try {
    const session = await auth();
    await recordReferralVisit(token, { ip: await getClientIp(), userAgent: userAgent ?? "", userId: session?.user?.id });
  } catch (error) {
    // Counting must never break the page; a lost visit is fine.
    console.error("recordReferralVisit failed", error);
  }
  return done();
}
