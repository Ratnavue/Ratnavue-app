import { getTranslations } from "next-intl/server";

// The validation messages in lib/validation/auth.ts are English (they're
// shared with admin forms); this maps the ones a customer can hit on the
// sign-in, register and password pages to their auth.errors key, so the
// visitor reads them in their own language. Anything unmapped falls back
// to the English message itself.
const ISSUE_KEYS: Record<string, string> = {
  "Please enter your full name": "fullName",
  "Enter a valid email address": "validEmail",
  "Password must be at least 8 characters": "passwordLength",
  "New password must be at least 8 characters": "newPasswordLength",
  "Enter your current password": "currentPassword",
  "Missing reset token": "invalidRequest",
  "Please agree to the Terms & Conditions to continue.": "agreeTerms",
  "Business name is required for a wholesale account": "businessName",
  "Business registration number is required for a wholesale account": "businessRegNo",
};

/** auth.errors in the visitor's language, plus a translator for a zod issue message. */
export async function authErrors() {
  const t = await getTranslations("auth.errors");
  const issue = (message: string | undefined, fallbackKey: string) => {
    if (!message) return t(fallbackKey);
    const key = ISSUE_KEYS[message];
    return key ? t(key) : message;
  };
  return { t, issue };
}
