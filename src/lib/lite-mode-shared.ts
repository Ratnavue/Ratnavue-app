// The lite version of the store: no moving effects, animations, page
// transitions, parallax or blur, for phones and slow connections. The choice
// is kept in a cookie so the server can render the right page straight away
// (RootLayout sets <html data-lite>). Pure, shared by server and browser.

export const LITE_COOKIE = "rv_lite";
export const LITE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** "on"/"off" once the visitor has chosen; null means they haven't yet, and a phone gets asked. */
export type LiteChoice = "on" | "off";

export function parseLiteChoice(value: string | undefined | null): LiteChoice | null {
  return value === "on" || value === "off" ? value : null;
}

/** Whether a phone visitor should be offered the lite version on this page. */
export function shouldOfferLite({ choice, path, isPhone, dismissed }: { choice: LiteChoice | null; path: string; isPhone: boolean; dismissed: boolean }): boolean {
  if (choice !== null || dismissed || !isPhone) return false;
  // Never interrupt paying or signing in.
  return !/^\/(checkout|account\/(login|register|forgot-password|reset-password))(\/|$)/.test(path);
}
