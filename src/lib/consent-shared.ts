// Cookie consent. The only cookie that needs it is the anonymous visitor
// count (VISITOR_COOKIE in lib/visits-shared.ts); everything else the site
// sets is needed for it to work (sign-in, cart, theme, store, language, lite
// version, a referral link the visitor followed). Visitors in the EU/EEA, UK
// and Switzerland are asked first; elsewhere counting is on unless the
// visitor has said no. Pure, shared by server and browser.

export const CONSENT_COOKIE = "rv_consent";
// Asked again after six months, as EU regulators expect.
export const CONSENT_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 182;

/** "all" = analytics allowed; "essential" = only what the site needs. */
export type ConsentChoice = "all" | "essential";

// EU 27, the rest of the EEA (Iceland, Liechtenstein, Norway), the UK and Switzerland.
const CONSENT_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO",
  "GB", "CH",
]);

export function parseConsent(value: string | undefined | null): ConsentChoice | null {
  return value === "all" || value === "essential" ? value : null;
}

/** Whether a visitor from this country has to be asked. An unknown country is asked too, to be safe. */
export function needsConsent(country: string | null): boolean {
  return country === null || CONSENT_COUNTRIES.has(country);
}

/** Whether the visitor may be counted: their own choice wins, otherwise it depends on where they are. */
export function analyticsAllowed(choice: ConsentChoice | null, country: string | null): boolean {
  if (choice) return choice === "all";
  return !needsConsent(country);
}

/** Whether to show the banner without being asked: only where consent is needed and nothing was chosen yet. */
export function shouldAskConsent(choice: ConsentChoice | null, country: string | null): boolean {
  return choice === null && needsConsent(country);
}
