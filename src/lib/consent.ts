import { countryFromHeaders } from "@/lib/geo-landing";

/** The visitor's country for the cookie banner. Locally there's no geo header;
 * DEV_GEO_COUNTRY stands in, the same as in proxy.ts. */
export function consentCountry(headers: Headers): string | null {
  return countryFromHeaders(headers) ?? (process.env.NODE_ENV !== "production" ? (process.env.DEV_GEO_COUNTRY ?? null) : null);
}
