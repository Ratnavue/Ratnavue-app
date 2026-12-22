import { NextResponse, type NextRequest } from "next/server";
import { verifyUnsubscribeToken } from "@/lib/email-unsubscribe";
import { unsubscribeUser } from "@/lib/email-preferences";

// One-click unsubscribe from a mail app's own "Unsubscribe" button
// (List-Unsubscribe-Post, RFC 8058): a POST to the URL in the email's
// List-Unsubscribe header. POST only, so a link scanner opening the URL
// can't unsubscribe anyone; people clicking the link in the email get the
// page at /email/unsubscribe instead.
export async function POST(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const userId = params.get("u") ?? "";
  const list = params.get("l") ?? "";
  if (!verifyUnsubscribeToken(userId, list, params.get("t") ?? "")) return new NextResponse("Invalid link", { status: 400 });
  await unsubscribeUser(userId, list);
  return new NextResponse(null, { status: 204 });
}
