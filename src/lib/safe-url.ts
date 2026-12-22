// Links typed in by people (tracking links, lab websites, social links)
// become clickable on the site. Only web addresses are allowed: a
// "javascript:" or "data:" address would run script in the visitor's
// browser when clicked, and the usual URL check accepts both.

/** True for an absolute http(s) web address. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** The link if it's safe to put in an href (a web address, or a path on
 * this site), otherwise undefined, so nothing clickable is rendered. */
export function safeHref(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.startsWith("/\\")) return trimmed;
  return isHttpUrl(trimmed) ? trimmed : undefined;
}
