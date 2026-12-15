import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { documentReadUrl } from "@/lib/business-documents";

// The business logo for thank-you cards, served from this site rather than
// redirected to storage, so the card's PNG/PDF export can read it. Open to
// staff too: they print cards, and a logo is no secret.
export async function GET() {
  const notFound = new Response("Not found", { status: 404 });
  const role = (await auth())?.user?.role;
  if (role !== "ADMIN" && role !== "STAFF") return notFound;

  const profile = await prisma.businessProfile.findUnique({ where: { id: "default" }, select: { logoKey: true } });
  if (!profile?.logoKey) return notFound;
  const res = await fetch(await documentReadUrl(profile.logoKey, "logo"));
  if (!res.ok) return notFound;
  return new Response(res.body, {
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/octet-stream", "Cache-Control": "private, max-age=300" },
  });
}
