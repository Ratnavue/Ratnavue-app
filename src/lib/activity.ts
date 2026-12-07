import { prisma } from "@/lib/prisma";

interface Actor {
  id?: string;
  name?: string | null;
  email?: string | null;
}

export const actorName = (user: Actor) => user.name || user.email || "Admin";

/** Notes who did what, for /admin/activity. The work is already done by now,
 * so a failure here is only logged, never shown as a failed save. */
export async function logActivity(user: Actor, summary: string, href?: string): Promise<void> {
  try {
    await prisma.activityLog.create({ data: { userId: user.id ?? null, byName: actorName(user), summary: summary.slice(0, 500), href: href ?? null } });
  } catch (error) {
    console.error("Could not write to the activity log:", error);
  }
}
