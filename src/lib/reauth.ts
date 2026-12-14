import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export type ReauthResult = { ok: true } | { ok: false; error: string };

/**
 * Re-checks the signed-in admin's own username (their sign-in email) and
 * password before a sensitive change, such as editing an expense. Shares
 * the five-tries-per-15-minutes limit of verifyOwnPassword (lib/sales.ts),
 * so a left-open session can't be used to guess either. A wrong username
 * and a wrong password get the same answer.
 */
export async function verifyOwnCredentials(userId: string, username: string, password: string): Promise<ReauthResult> {
  if (!username.trim() || !password) return { ok: false, error: "Enter your username (the email you sign in with) and password." };
  const limit = await checkRateLimit(`sensitive-action:${userId}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
  if (!user?.passwordHash) {
    return { ok: false, error: "Your account has no password (you sign in with Google). Set one under Account → Change password first." };
  }
  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk || username.trim().toLowerCase() !== user.email.toLowerCase()) return { ok: false, error: "That username or password isn't right." };
  return { ok: true };
}
