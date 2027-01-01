"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { emailInUse, findUserByLoginEmail } from "@/lib/login-email";
import { linkManualCustomersToAccount } from "@/lib/manual-customers";
import { signIn, signOut } from "@/lib/auth";
import { registerSchema } from "@/lib/validation/auth";
import { safeCallbackPath } from "@/lib/utils";
import { getMarket, withMarket } from "@/lib/market";
import { captureReferral, REF_COOKIE } from "@/lib/rewards";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { clearPendingSignin, DECOY_PREFIX, readPendingSignin, startDecoySignin, startEmailCode } from "@/lib/email-codes";
import { isUserDisabled } from "@/lib/user-status";
import { clearTotpPending, readTotpPending, startTotpSignin } from "@/lib/authenticator";
import { requestLocale } from "@/lib/email-i18n";
import { authErrors } from "@/lib/auth-messages";

// redirectTo: where the calling form should navigate next. Create actions
// return it instead of calling redirect(): redirect() works by throwing, and
// the admin forms call their action inside try/catch, so the throw was caught
// as a failure — "Something went wrong" shown for a save that had succeeded.
export type ActionResult = { ok: true; redirectTo?: string } | { ok: false; error: string };

export async function registerCustomer(formData: FormData): Promise<ActionResult> {
  // Bulk fake-account creation is otherwise cheap (bcrypt's ~100ms cost is
  // the only friction) — a per-IP cap, not per-email, since the point is
  // slowing down a scripted flood, not any one address in particular.
  const e = await authErrors();
  const ip = await getClientIp();
  const ipLimit = await checkRateLimit(`register:${ip}`, { limit: 5, windowSeconds: 60 * 60 });
  if (!ipLimit.allowed) return { ok: false, error: e.t("tooManyAccounts") };

  const raw = {
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    phone: formData.get("phone") ?? "",
    customerType: formData.get("customerType") || "RETAIL",
    businessName: formData.get("businessName") ?? "",
    businessRegNo: formData.get("businessRegNo") ?? "",
    dateOfBirth: formData.get("dateOfBirth") ?? "",
    agreedToTerms: formData.get("agreedToTerms"),
  };

  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: e.issue(parsed.error.issues[0]?.message, "invalidInput") };
  }

  const { name, email, password, phone, customerType, businessName, businessRegNo, dateOfBirth } = parsed.data;

  // Taken as another account's main or second address alike.
  if (await emailInUse(email)) {
    return { ok: false, error: e.t("emailTaken") };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const isWholesale = customerType === "WHOLESALE";

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      phone: phone || undefined,
      // Their emails come in the language they signed up in.
      locale: await requestLocale(),
      role: "CUSTOMER",
      customerType,
      // Retail accounts are active immediately (today's behavior,
      // unchanged) — a wholesale registration instead sits PENDING until
      // an admin reviews it (see actions/wholesale.ts). Approval gates
      // nothing else in the app: a pending account can browse, quote, and
      // buy retail exactly like any other customer in the meantime.
      wholesaleStatus: isWholesale ? "PENDING" : undefined,
      businessName: isWholesale ? businessName || undefined : undefined,
      businessRegNo: isWholesale ? businessRegNo || undefined : undefined,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
      termsAcceptedAt: new Date(),
    },
  });

  await linkManualCustomersToAccount(user);

  // Best-effort — a missing/stale/garbled cookie should never block
  // account creation. See captureReferral's own comment for why it's
  // silent on any invalid value.
  const cookieStore = await cookies();
  const refCode = cookieStore.get(REF_COOKIE)?.value;
  if (refCode) await captureReferral(user.id, refCode);

  return { ok: true };
}

export async function authenticateWithCredentials(formData: FormData): Promise<ActionResult> {
  // Two independent limits, since credential attacks come in two shapes:
  // many guesses against one account (email-keyed catches this even from
  // a botnet spread across many IPs) and one source spraying guesses
  // across many accounts (IP-keyed catches this even against a fresh
  // email each time). Checked before touching NextAuth at all.
  const e = await authErrors();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const ip = await getClientIp();
  const [emailLimit, ipLimit] = await Promise.all([
    email ? checkRateLimit(`login-email:${email}`, { limit: 5, windowSeconds: 15 * 60 }) : Promise.resolve({ allowed: true, remaining: 0 }),
    checkRateLimit(`login-ip:${ip}`, { limit: 20, windowSeconds: 15 * 60 }),
  ]);
  if (!emailLimit.allowed || !ipLimit.allowed) {
    return { ok: false, error: e.t("tooManySignIns") };
  }

  // callbackUrl always comes from a URL query param (see login/register
  // page.tsx) — never trust it as-is. This redirect() call is Next's own,
  // not NextAuth's (redirect: false below opts out of NextAuth's built-in
  // same-origin redirect sanitization on purpose, since sign-in itself
  // reports success/failure back to the form instead of redirecting), so
  // nothing upstream is sanitizing this value unless it happens here.
  // withMarket: with no callback the fallback is "/account", which must
  // still land inside the visitor's own storefront (/lk/account on the
  // Sri Lanka store) — idempotent on an already-prefixed callback.
  const callbackUrl = withMarket(safeCallbackPath(formData.get("callbackUrl")), await getMarket());

  let codeRequired = false;
  let totpRequired = false;
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirect: false,
    });
  } catch (error) {
    if (error instanceof AuthError && (error as { code?: string }).code === "code_required") {
      codeRequired = true;
    } else if (error instanceof AuthError && (error as { code?: string }).code === "totp_required") {
      totpRequired = true;
    } else if (error instanceof AuthError) {
      if ((error as { code?: string }).code === "account_disabled") {
        return { ok: false, error: e.t("disabled") };
      }
      if ((error as { code?: string }).code === "rate_limited") {
        return { ok: false, error: e.t("tooManySignIns") };
      }
      return { ok: false, error: e.t("wrongPassword") };
    } else {
      throw error;
    }
  }

  // The password was right, and the authenticator app's code comes next (lib/authenticator.ts).
  if (totpRequired) {
    const user = await findUserByLoginEmail(email);
    if (!user) return { ok: false, error: e.t("wrongPassword") };
    await startTotpSignin(user.id);
    redirect(withMarket(`/account/authenticator-code?callbackUrl=${encodeURIComponent(callbackUrl)}`, await getMarket()));
  }

  // The password was right, but the account needs the emailed code first:
  // to verify a new address, or for two-step sign-in (lib/email-codes.ts).
  if (codeRequired) {
    const user = await findUserByLoginEmail(email);
    if (!user) return { ok: false, error: e.t("wrongPassword") };
    const sendLimit = await checkRateLimit(`email-code-send:${user.id}`, { limit: 6, windowSeconds: 60 * 60 });
    if (!sendLimit.allowed) return { ok: false, error: e.t("tooManyCodes") };
    // A two-step code goes to the address they signed in with; verifying
    // the main address needs its own code, at the main address.
    await startEmailCode(user.emailVerified ? { id: user.id, email } : user, user.emailVerified ? "login" : "verify");
    redirect(withMarket(`/account/verify-code?callbackUrl=${encodeURIComponent(callbackUrl)}`, await getMarket()));
  }

  redirect(callbackUrl);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "Email me a sign-in code": signs in with a code sent to the account's
 * address instead of the password. Every address goes on to the code page
 * the same way, whether or not a code was sent, so this never tells anyone
 * which addresses have accounts. No code for an account with two-step
 * sign-in on (it asked for its password too), or a disabled one. */
export async function requestSignInCode(formData: FormData): Promise<ActionResult> {
  const e = await authErrors();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 200) return { ok: false, error: e.t("validEmail") };
  const ip = await getClientIp();
  const [emailLimit, ipLimit] = await Promise.all([
    checkRateLimit(`signin-code-email:${email}`, { limit: 5, windowSeconds: 15 * 60 }),
    checkRateLimit(`signin-code-ip:${ip}`, { limit: 20, windowSeconds: 15 * 60 }),
  ]);
  if (!emailLimit.allowed || !ipLimit.allowed) return { ok: false, error: e.t("tooManyCodes") };

  const market = await getMarket();
  const callbackUrl = withMarket(safeCallbackPath(formData.get("callbackUrl")), market);
  // The main address or the confirmed second one; the code goes to the one typed.
  const user = await findUserByLoginEmail(email);
  const sendLimit = user ? await checkRateLimit(`email-code-send:${user.id}`, { limit: 6, windowSeconds: 60 * 60 }) : null;
  // Never for an account with two-step sign-in or an authenticator app on: those asked for their password too.
  if (user && !user.twoFactorEmail && !user.totpEnabledAt && !isUserDisabled(user) && sendLimit?.allowed) {
    await startEmailCode({ id: user.id, email }, "signin");
  } else {
    await startDecoySignin();
  }
  redirect(withMarket(`/account/verify-code?callbackUrl=${encodeURIComponent(callbackUrl)}`, market));
}

// NextAuth error code → auth.errors key.
const CODE_ERRORS: Record<string, string> = {
  code_wrong: "codeWrong",
  code_expired: "codeExpired",
  code_locked: "codeLocked",
  rate_limited: "tooManyCodeTries",
  account_disabled: "disabled",
};

/** The code page's form (/account/verify-code): finishes signing in. */
export async function submitEmailCode(formData: FormData): Promise<ActionResult> {
  const callbackUrl = withMarket(safeCallbackPath(formData.get("callbackUrl")), await getMarket());
  try {
    await signIn("email-code", { code: String(formData.get("code") ?? ""), redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as { code?: string }).code ?? "";
      const e = await authErrors();
      return { ok: false, error: e.t(CODE_ERRORS[code] ?? "codeWrong") };
    }
    throw error;
  }
  await clearPendingSignin();
  redirect(callbackUrl);
}

/** The authenticator step's form (/account/authenticator-code): finishes signing in. */
export async function submitAuthenticatorCode(formData: FormData): Promise<ActionResult> {
  const callbackUrl = withMarket(safeCallbackPath(formData.get("callbackUrl")), await getMarket());
  const e = await authErrors();
  if (!(await readTotpPending())) return { ok: false, error: e.t("timedOut") };
  try {
    await signIn("authenticator", { code: String(formData.get("code") ?? ""), redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as { code?: string }).code ?? "";
      if (code === "code_expired") return { ok: false, error: e.t("timedOut") };
      if (code === "rate_limited") return { ok: false, error: e.t("tooManyCodeTries") };
      if (code === "account_disabled") return { ok: false, error: e.t("disabled") };
      return { ok: false, error: e.t("authenticatorWrong") };
    }
    throw error;
  }
  await clearTotpPending();
  redirect(callbackUrl);
}

/** "Send a new code" on the code page. */
export async function resendEmailCode(): Promise<ActionResult> {
  const e = await authErrors();
  const pending = await readPendingSignin();
  if (!pending) return { ok: false, error: e.t("timedOut") };
  // A code-only sign-in for an address that gets no code: answer as if a
  // new one went out (see requestSignInCode).
  if (pending.userId.startsWith(DECOY_PREFIX)) return { ok: true };
  const limit = await checkRateLimit(`email-code-send:${pending.userId}`, { limit: 6, windowSeconds: 60 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyCodes") };
  const user = await prisma.user.findUnique({ where: { id: pending.userId }, select: { id: true, email: true } });
  if (!user) return { ok: false, error: e.t("timedOut") };
  await startEmailCode(user, pending.purpose);
  return { ok: true };
}

export async function signInWithGoogle(formData: FormData) {
  // NextAuth's own redirectTo already gets same-origin-checked by its
  // default redirect callback, but sanitizing here too means that
  // protection isn't the only thing standing between this value and a
  // redirect — consistent with authenticateWithCredentials above rather
  // than relying on two different code paths staying safe for two
  // different reasons.
  const callbackUrl = withMarket(safeCallbackPath(formData.get("callbackUrl")), await getMarket());
  await signIn("google", { redirectTo: callbackUrl });
}

export async function signOutAction() {
  await signOut({ redirectTo: withMarket("/", await getMarket()) });
}
