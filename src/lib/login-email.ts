import { prisma } from "@/lib/prisma";

// An account signs in with its main address or its confirmed second one
// (User.secondaryEmail). No address belongs to two accounts: a second
// address is refused when another account already uses it either way
// (actions/account.ts), a new account is refused an address that's
// someone's second one, and secondaryEmail is unique in the database.

/** The account this address signs in to: its main address first, else a
 * confirmed second address. */
export async function findUserByLoginEmail(email: string) {
  const address = email.trim().toLowerCase();
  if (!address) return null;
  return (await prisma.user.findUnique({ where: { email: address } })) ?? (await prisma.user.findUnique({ where: { secondaryEmail: address } }));
}

/** True when an address already belongs to an account (other than
 * `exceptUserId`), as its main or its second address. */
export async function emailInUse(email: string, exceptUserId?: string): Promise<boolean> {
  const address = email.trim().toLowerCase();
  const count = await prisma.user.count({
    where: {
      OR: [{ email: { equals: address, mode: "insensitive" } }, { secondaryEmail: { equals: address, mode: "insensitive" } }],
      ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
    },
  });
  return count > 0;
}
