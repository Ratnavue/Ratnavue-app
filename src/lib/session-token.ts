import { getAccountStanding } from "@/lib/account-standing";
import { isUserDisabled } from "@/lib/user-status";
import { carryAllows, readSessionCarry } from "@/lib/session-carry";

/**
 * Re-checks a signed-in session against its account, on every request (one
 * query, shared with requireUser through getAccountStanding's per-request
 * cache). The session is a rolling token re-signed while it's in use, so
 * without this a change to the account would never reach it. Null signs
 * the session out.
 * - A deleted, suspended or banned account is signed out at once.
 * - A reset or changed password (sessionVersion raised) signs out every
 *   session from before it, a stolen one included. The browser that
 *   changed the password carries on (lib/session-carry.ts).
 * - Role, staff areas and store scope always come from the database, so
 *   demoting an admin or revoking staff takes effect immediately.
 */
type SessionToken = { id?: unknown; role?: unknown; staffMarketScope?: unknown; staffPermissions?: unknown; sessionVersion?: unknown };

export async function refreshSessionToken<T extends object>(session: T): Promise<T | null> {
  const token = session as SessionToken;
  if (typeof token.id !== "string" || !token.id) return session;
  const account = await getAccountStanding(token.id);
  if (!account || isUserDisabled(account)) return null;
  if ((typeof token.sessionVersion === "number" ? token.sessionVersion : 0) !== account.sessionVersion) {
    if (!carryAllows(await readSessionCarry(), token.id, account.sessionVersion)) return null;
    token.sessionVersion = account.sessionVersion;
  }
  token.role = account.role;
  token.staffMarketScope = account.staffMarketScope;
  token.staffPermissions = account.staffPermissions;
  return session;
}
