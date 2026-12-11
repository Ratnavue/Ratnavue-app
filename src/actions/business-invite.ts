"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirectInMarket } from "@/lib/market";

// Joining a business team, from the invite page
// (app/account/business/join/[id]/page.tsx). A team's owner sees each
// member's name, email and every order they place, so joining has to be a
// choice the customer makes on that page: opening the link alone (which
// anyone could send them) changes nothing. A server action only accepts a
// same-origin POST, so another site can't press the button for them.
export async function joinBusinessTeam(formData: FormData): Promise<void> {
  const session = await auth();
  if (!session?.user) return redirectInMarket("/account/login");

  const id = String(formData.get("businessId") ?? "");
  const business = id ? await prisma.businessAccount.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!business) return redirectInMarket("/account");

  await prisma.user.updateMany({
    where: { id: session.user.id, businessAccountId: null },
    data: { businessAccountId: business.id, businessRole: "MEMBER" },
  });
  return redirectInMarket("/account/business");
}
