"use server";

import { openShareWithCode, type OpenShareResult } from "@/lib/external-share";

/** The code form on a shared request page (/shared/<token>). Public: the
 * code is what guards the page, and tries are rate-limited. */
export async function enterShareCodeAction(token: string, code: string): Promise<OpenShareResult> {
  if (typeof token !== "string" || typeof code !== "string" || token.length > 64 || code.length > 64) {
    return { ok: false, error: "wrongCode" };
  }
  if (!code.trim()) return { ok: false, error: "enterCode" };
  return openShareWithCode(token, code);
}
