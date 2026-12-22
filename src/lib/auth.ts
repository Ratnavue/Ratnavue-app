import NextAuth, { CredentialsSignin } from "next-auth";
import { isUserDisabled } from "@/lib/user-status";
import { getAccountStanding } from "@/lib/account-standing";
import type { Provider } from "@auth/core/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import type { User as DbUser } from "@prisma/client";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { linkManualCustomersToAccount } from "@/lib/manual-customers";
import authConfig from "@/lib/auth.config";
import { captureReferral, REF_COOKIE } from "@/lib/rewards";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { checkEmailCode, readPendingSignin } from "@/lib/email-codes";
import { rememberLocale } from "@/lib/email-i18n";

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

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user?.passwordHash) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        // Only reached with the right password, so this never confirms to
        // a stranger that an email belongs to a (disabled) account.
        if (isUserDisabled(user)) throw new AccountDisabledError();
        // Also only after the right password, for the same reason.
        if (!user.emailVerified || user.twoFactorEmail) throw new CodeRequiredError();

        return sessionUser(user);
      },
  })
);

// The second step: the code emailed after a right password. Only works in
// the browser holding the pending cookie that step set (lib/email-codes.ts).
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
      const existing = await prisma.user.findUnique({ where: { email: user.email }, select: { disabledAt: true, disabledUntil: true } });
      return !isUserDisabled(existing);
    },
    // Overrides auth.config.ts's jwt callback: same "embed role at
    // sign-in" behaviour, plus a Prisma fallback for tokens that predate
    // the role field. Prisma is only available here (Node runtime, not
    // Edge) — middleware uses the config without this branch.
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as { role?: string }).role ?? "CUSTOMER";
        token.id = user.id;
        token.staffMarketScope = (user as { staffMarketScope?: string | null }).staffMarketScope ?? null;
        token.staffPermissions = (user as { staffPermissions?: string[] }).staffPermissions ?? [];
      } else if (token.id && (!token.role || token.role === "STAFF")) {
        // A STAFF token is re-read from the database every time, so an
        // admin changing their permissions or market scope, or revoking
        // them, takes effect on their very next request rather than
        // whenever the token happens to be reissued. Only STAFF pays this
        // lookup; the edge proxy still sees the sign-in copy, which is why
        // the layout and every action re-check.
        const dbUser = await getAccountStanding(token.id as string);
        // A disabled staff member loses every back-office right at once.
        const disabled = isUserDisabled(dbUser);
        token.role = disabled ? "CUSTOMER" : (dbUser?.role ?? "CUSTOMER");
        token.staffMarketScope = disabled ? null : (dbUser?.staffMarketScope ?? null);
        token.staffPermissions = disabled ? [] : (dbUser?.staffPermissions ?? []);
      }
      return token;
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
