import { prisma } from "@/lib/prisma";

// Matching hand-registered customers (ManualCustomer) to real accounts.
// Linking only tells the admin who's who: a customer's account never shows
// anything from the private ledger.

const normalize = (value: string | null | undefined) => (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Both the email and the name have to match — one alone isn't enough to be
 * sure it's the same person, so that's left for an admin to merge. */
export function isSamePerson(a: { name: string | null; email: string | null }, b: { name: string | null; email: string | null }): boolean {
  const email = normalize(a.email);
  const name = normalize(a.name);
  return email !== "" && name !== "" && email === normalize(b.email) && name === normalize(b.name);
}

/** Called when an account is created. Never throws: a ledger match must not
 * be able to break someone's sign-up. */
export async function linkManualCustomersToAccount(user: { id: string; name?: string | null; email?: string | null }): Promise<void> {
  try {
    const email = user.email?.trim();
    if (!email || !user.name) return;
    const candidates = await prisma.manualCustomer.findMany({
      where: { userId: null, email: { equals: email, mode: "insensitive" } },
      select: { id: true, name: true, email: true },
    });
    const ids = candidates.filter((c) => isSamePerson(c, { name: user.name!, email })).map((c) => c.id);
    if (ids.length > 0) await prisma.manualCustomer.updateMany({ where: { id: { in: ids }, userId: null }, data: { userId: user.id, linkedAt: new Date() } });
  } catch (err) {
    console.error("Could not match a new account to manual customers:", err);
  }
}

/** The account a manual customer being saved already has, if any. */
export async function findMatchingAccount(customer: { name: string; email: string | null }): Promise<string | null> {
  if (!customer.email) return null;
  const users = await prisma.user.findMany({
    where: { role: "CUSTOMER", email: { equals: customer.email, mode: "insensitive" } },
    select: { id: true, name: true, email: true },
  });
  return users.find((u) => isSamePerson(u, customer))?.id ?? null;
}
