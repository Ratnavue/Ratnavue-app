import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

// Phone numbers in the back office: kept in one form (+94771234567, the
// international "E.164" form) so they can be dialled and messaged on
// WhatsApp from anywhere. A number typed the local way (077 123 4567) is
// read for the country picked beside it, its leading 0 dropped.

/** Most contacts are in Sri Lanka. */
export const DEFAULT_PHONE_COUNTRY: CountryCode = "LK";

export interface PhoneCountry {
  code: CountryCode;
  dial: string;
}

/** Every country with its calling code, in code order (the field sorts by the country's name in the page's language). */
export const PHONE_COUNTRIES: PhoneCountry[] = getCountries().map((code) => ({ code, dial: getCountryCallingCode(code) }));

export const isCountryCode = (v: string): v is CountryCode => PHONE_COUNTRIES.some((c) => c.code === v);

/** 🇱🇰 for "LK". */
export function flagOf(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/**
 * What's typed in the number box, tidied: digits and spaces only, and no
 * leading 0 (the "trunk" 0 is dialled only inside the country; with the
 * country code in front it must go).
 */
export function cleanLocalNumber(typed: string): string {
  return typed.replace(/[^\d ]/g, "").replace(/^[\s0]+/, "");
}

/**
 * A number as stored: +94771234567. Reads "+44 20…" or "0044 20…" as given,
 * and a local "077…" for `country`. Null when it isn't a real number there.
 */
export function normalizePhone(raw: string, country: CountryCode = DEFAULT_PHONE_COUNTRY): string | null {
  const text = raw.trim().replace(/^00(?=\d)/, "+");
  if (!text) return null;
  const parsed = parsePhoneNumberFromString(text, country);
  return parsed?.isValid() ? parsed.number : null;
}

/** A stored number split for the field: its country and the rest. Unknown old text stays in the box as it is. */
export function splitPhone(value: string | null | undefined, fallback: CountryCode = DEFAULT_PHONE_COUNTRY): { country: CountryCode; national: string } {
  const text = (value ?? "").trim();
  if (!text) return { country: fallback, national: "" };
  const parsed = parsePhoneNumberFromString(text.replace(/^00(?=\d)/, "+"), fallback);
  if (parsed?.country) return { country: parsed.country, national: parsed.nationalNumber };
  return { country: fallback, national: text };
}

/** "+94 77 123 4567" to read; anything that isn't a number comes back as it was. */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return "";
  const parsed = parsePhoneNumberFromString(value);
  return parsed ? parsed.formatInternational() : value;
}

/** A tap-to-chat WhatsApp link, or null when there's no usable number. */
export function whatsappLink(value: string | null | undefined, text?: string): string | null {
  const parsed = value ? parsePhoneNumberFromString(value.replace(/^00(?=\d)/, "+"), DEFAULT_PHONE_COUNTRY) : undefined;
  if (!parsed?.isValid()) return null;
  return `https://wa.me/${parsed.number.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
