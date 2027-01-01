import NextAuth, { CredentialsSignin } from "next-auth";
import { isUserDisabled } from "@/lib/user-status";
import type { Provider } from "@auth/core/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import type { User as DbUser } from "@prisma/client";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { emailInUse, findUserByLoginEmail } from "@/lib/login-email";
import { linkManualCustomersToAccount } from "@/lib/manual-customers";
import authConfig from "@/lib/auth.config";
import { captureReferral, REF_COOKIE } from "@/lib/rewards";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { checkEmailCode, readPendingSignin } from "@/lib/email-codes";
import { consumeAuthenticatorCode, readTotpPending } from "@/lib/authenticator";
import { warnIfBackupCodesLow } from "@/lib/authenticator-notices";
import { rememberLocale } from "@/lib/email-i18n";
import { refreshSessionToken } from "@/lib/session-token";

export class AccountDisabledError extends CredentialsSignin {
  code = "account_disabled";
}

export class TooManyAttemptsError extends CredentialsSignin {
  code = "rate_limited";
}

/** Right password, but the account must still enter an emailed code: its
 * address isn't verified yet, or it has two-step sign-in on. The sign-in
 * action sends the code (actions/auth.ts). */
export class CodeRequiredError extends CredentialsSignin {
  code = "code_required";
}

/** Right password, and the account has an authenticator app on: its code
 * (or a backup code) comes next, at /account/authenticator-code. */
export class TotpRequiredError extends CredentialsSignin {
  code = "totp_required";
}

export class CodeRejectedError extends CredentialsSignin {
  constructor(reason: "wrong" | "expired" | "locked") {
    super();
    this.code = `code_${reason}`;
  }
}

const sessionUser = (user: DbUser) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  image: user.image,
  role: user.role,
  staffMarketScope: user.staffMarketScope as "intl" | "lk" | "both" | null,
  staffPermissions: user.staffPermissions,
  sessionVersion: user.sessionVersion,
});

const providers: Provider[] = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    })
  );
}

providers.push(
  Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;
        if (typeof email !== "string" || typeof password !== "string" || !email || !password) return null;

        // The sign-in form's action has its own limit, but Auth.js also
        // accepts a password straight at /api/auth/callback/credentials,
        // which never goes through that action. This limit sits where every
        // password check happens, so guessing can't go around it. Separate
        // buckets from the action's, so a form sign-in isn't counted twice.
        const ip = await getClientIp();
        const [emailLimit, ipLimit] = await Promise.all([
          checkRateLimit(`login-check-email:${email.trim().toLowerCase()}`, { limit: 5, windowSeconds: 15 * 60 }),
          checkRateLimit(`login-check-ip:${ip}`, { limit: 20, windowSeconds: 15 * 60 }),
        ]);
        if (!emailLimit.allowed || !ipLimit.allowed) throw new TooManyAttemptsError();

        // The main address or the confirmed second one (lib/login-email.ts).
        const user = await findUserByLoginEmail(email);
        if (!user?.passwordHash) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        // Only reached with the right password, so this never confirms to
        // a stranger that an email belongs to a (disabled) account.
        if (isUserDisabled(user)) throw new AccountDisabledError();
        // Also only after the right password, for the same reason. An
        // authenticator app, when on, takes the place of an emailed code.
        if (!user.emailVerified) throw new CodeRequiredError();
        if (user.totpEnabledAt) throw new TotpRequiredError();
        if (user.twoFactorEmail) throw new CodeRequiredError();

        return sessionUser(user);
      },
  })
);

// The code step: the code emailed after a right password, or instead of
// one ("Email me a sign-in code"). Only works in the browser holding the
// pending cookie that step set (lib/email-codes.ts).
providers.push(
  Credentials({
    id: "email-code",
    name: "Email code",
    credentials: { code: { label: "Code", type: "text" } },
    async authorize(credentials) {
      const code = credentials?.code;
      if (typeof code !== "string" || !code) return null;
      const pending = await readPendingSignin();
      if (!pending) throw new CodeRejectedError("expired");
      const ip = await getClientIp();
      const limit = await checkRateLimit(`email-code-ip:${ip}`, { limit: 20, windowSeconds: 15 * 60 });
      if (!limit.allowed) throw new TooManyAttemptsError();

      const result = await checkEmailCode(pending.userId, pending.purpose, code);
      if (result !== "ok") throw new CodeRejectedError(result);
      const user = await prisma.user.findUnique({ where: { id: pending.userId } });
      if (!user) return null;
      if (isUserDisabled(user)) throw new AccountDisabledError();
      // A code alone never signs in an account that asked for its password
      // as well (none is sent for one; this holds if two-step was switched
      // on while a code was out).
      if (pending.purpose === "signin" && user.twoFactorEmail) throw new CodeRejectedError("expired");
      // Nor does an emailed code ever stand in for the authenticator app.
      if (pending.purpose !== "verify" && user.totpEnabledAt) throw new CodeRejectedError("expired");
      return sessionUser(user);
    },
  })
);

// The authenticator step: the app's 6-digit code, or a backup code, after a
// right password (lib/authenticator.ts). Only in the browser holding the
// pending cookie that password step set.
providers.push(
  Credentials({
    id: "authenticator",
    name: "Authenticator",
    credentials: { code: { label: "Code", type: "text" } },
    async authorize(credentials) {
      const code = credentials?.code;
      if (typeof code !== "string" || !code.trim()) return null;
      const pending = await readTotpPending();
      if (!pending) throw new CodeRejectedError("expired");
      // A code is one in a million: five tries per account a quarter hour,
      // and twenty per address across accounts, leave guessing hopeless.
      const ip = await getClientIp();
      const [userLimit, ipLimit] = await Promise.all([
        checkRateLimit(`totp-signin:${pending.userId}`, { limit: 5, windowSeconds: 15 * 60 }),
        checkRateLimit(`totp-signin-ip:${ip}`, { limit: 20, windowSeconds: 15 * 60 }),
      ]);
      if (!userLimit.allowed || !ipLimit.allowed) throw new TooManyAttemptsError();

      const user = await prisma.user.findUnique({ where: { id: pending.userId } });
      if (!user) throw new CodeRejectedError("expired");
      if (isUserDisabled(user)) throw new AccountDisabledError();
      const result = await consumeAuthenticatorCode(user.id, code);
      // Turned off since the password step: sign in with the password alone again.
      if (result === "off") throw new CodeRejectedError("expired");
      if (result === "wrong") throw new CodeRejectedError("wrong");
      // Signed in with a backup code: tell them if they're running out.
      if (result === "backup") await warnIfBackupCodesLow(user.id);
      return sessionUser(user);
    },
  })
);

// NextAuth's JWT strategy is one rolling session token, not a separate
// access/refresh pair — but maxAge + updateAge together (set in
// auth.config.ts, shared with middleware) produce the same effect as one:
// `updateAge` is how long the token is good for before it's silently
// re-signed (the "access" window), and each re-sign resets `maxAge` from
// that moment (the "refresh" window). So an active user is re-issued a
// fresh token every 30 minutes, and each reissue buys another full hour —
// miss that hour with no activity at all and the token is simply expired,
// no separate refresh step to run.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers,
  callbacks: {
    ...authConfig.callbacks,
    // Google sign-in has no password step to hang the disabled check on, so
    // it's refused here for an existing account that's currently disabled.
    // (Credentials sign-in is handled in authorize() above with its own,
    // clearer message.)
    async signIn({ user, account }) {
      if (account?.provider !== "google" || !user.email) return true;
      const existing = await prisma.user.findUnique({ where: { email: user.email }, select: { disabledAt: true, disabledUntil: true, totpEnabledAt: true } });
      // Google can't ask for the authenticator code, so an account with the
      // app on signs in with its password and the code instead.
      if (existing?.totpEnabledAt) return "/account/login?error=authenticator";
      // A Google address that's another account's second address would
      // otherwise open a new account under it: that one signs in with its
      // password or an emailed code instead.
      if (!existing && (await emailInUse(user.email))) return false;
      return !isUserDisabled(existing);
    },
    // Overrides auth.config.ts's jwt callback. Prisma is only available
    // here (Node runtime, not Edge): the edge proxy sees the sign-in copy,
    // which is why the layouts and every action re-check.
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as { role?: string }).role ?? "CUSTOMER";
        token.id = user.id;
        token.staffMarketScope = (user as { staffMarketScope?: string | null }).staffMarketScope ?? null;
        token.staffPermissions = (user as { staffPermissions?: string[] }).staffPermissions ?? [];
        token.sessionVersion = (user as { sessionVersion?: number }).sessionVersion ?? 0;
        return token;
      }
      return refreshSessionToken(token);
    },
  },
  events: {
    // The PrismaAdapter creates a Google sign-up's User row directly,
    // bypassing registerCustomer entirely — this is the equivalent
    // referral-capture hook for that path (see actions/auth.ts for the
    // email/password side). Runs inside the OAuth callback route's own
    // request, so the ref_code cookie /r/[code] set during browsing is
    // still readable here.
    async createUser({ user }) {
      if (!user.id) return;
      // Google has already checked this address.
      await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
      await linkManualCustomersToAccount({ id: user.id, name: user.name, email: user.email });
      const cookieStore = await cookies();
      const refCode = cookieStore.get(REF_COOKIE)?.value;
      if (refCode) await captureReferral(user.id, refCode);
    },
    // Every completed sign-in (password, emailed code or Google) saves the
    // site language they use, so their emails come in it too.
    async signIn({ user }) {
      if (user.id) await rememberLocale(user.id);
    },
  },
});
