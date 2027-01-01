import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import {
  backupCodeHashes,
  base32Decode,
  base32Encode,
  codeAt,
  consumeAuthenticatorCode,
  decryptSecret,
  encryptSecret,
  groupSecret,
  hashBackupCode,
  matchCode,
  newBackupCodes,
  newSecret,
  openSecret,
  otpauthUrl,
  parseTotpPending,
  timeStep,
  totpPendingValue,
} from "./authenticator";

// RFC 6238's SHA-1 test secret, "12345678901234567890", in base32.
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("the codes", () => {
  it("match RFC 6238's test values (their last 6 digits)", () => {
    expect(codeAt(RFC_SECRET, timeStep(59_000))).toBe("287082");
    expect(codeAt(RFC_SECRET, timeStep(1_111_111_109_000))).toBe("081804");
    expect(codeAt(RFC_SECRET, timeStep(1_234_567_890_000))).toBe("005924");
    expect(codeAt(RFC_SECRET, timeStep(2_000_000_000_000))).toBe("279037");
  });

  it("base32 round-trips, and new secrets are 20 bytes", () => {
    expect(base32Encode(Buffer.from("12345678901234567890"))).toBe(RFC_SECRET);
    expect(base32Decode(RFC_SECRET).toString()).toBe("12345678901234567890");
    expect(base32Decode(newSecret())).toHaveLength(20);
    expect(base32Decode(groupSecret(RFC_SECRET)).toString()).toBe("12345678901234567890");
  });

  it("accepts a code one step either side for a clock a little off, no further", () => {
    const at = 1_234_567_890_000;
    const step = timeStep(at);
    expect(matchCode(RFC_SECRET, codeAt(RFC_SECRET, step), at)).toBe(step);
    expect(matchCode(RFC_SECRET, codeAt(RFC_SECRET, step - 1), at)).toBe(step - 1);
    expect(matchCode(RFC_SECRET, codeAt(RFC_SECRET, step + 1), at)).toBe(step + 1);
    expect(matchCode(RFC_SECRET, codeAt(RFC_SECRET, step - 2), at)).toBeNull();
    expect(matchCode(RFC_SECRET, "12345", at)).toBeNull();
    expect(matchCode(RFC_SECRET, "abcdef", at)).toBeNull();
  });

  it("never takes a code at or before the last one used", () => {
    const at = 1_234_567_890_000;
    const step = timeStep(at);
    expect(matchCode(RFC_SECRET, codeAt(RFC_SECRET, step), at, step)).toBeNull();
    expect(matchCode(RFC_SECRET, codeAt(RFC_SECRET, step), at, step - 1)).toBe(step);
  });

  it("puts the account and issuer in the QR link", () => {
    expect(otpauthUrl(RFC_SECRET, "jane@example.com")).toBe(
      `otpauth://totp/Ratnavue%3Ajane%40example.com?secret=${RFC_SECRET}&issuer=Ratnavue&algorithm=SHA1&digits=6&period=30`,
    );
  });
});

describe("the secret at rest", () => {
  it("is encrypted, and a changed copy doesn't decrypt", () => {
    const stored = encryptSecret(RFC_SECRET);
    expect(stored).not.toContain(RFC_SECRET);
    expect(encryptSecret(RFC_SECRET)).not.toBe(stored);
    expect(decryptSecret(stored)).toBe(RFC_SECRET);
    const [iv, tag, data] = stored.split(".");
    expect(decryptSecret(`${iv}.${tag}.${data.slice(0, -2)}AA`)).toBeNull();
    expect(decryptSecret("nonsense")).toBeNull();
  });
});

describe("backup codes", () => {
  it("are 10 distinct readable codes, matched however they're typed", () => {
    const codes = newBackupCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
    expect(hashBackupCode("u1", "abcd-efgh")).toBe(hashBackupCode("u1", " ABCD EFGH "));
    expect(hashBackupCode("u1", "abcd-efgh")).not.toBe(hashBackupCode("u2", "abcd-efgh"));
  });
});

describe("the sign-in step's cookie", () => {
  it("holds who, until when, signed", () => {
    const value = totpPendingValue("user-1", 2_000);
    expect(parseTotpPending(value, 1_000)).toEqual({ userId: "user-1" });
    expect(parseTotpPending(value, 3_000)).toBeNull();
    expect(parseTotpPending(value.replace("user-1", "user-2"), 1_000)).toBeNull();
    expect(parseTotpPending(undefined)).toBeNull();
  });
});

describe("consumeAuthenticatorCode", () => {
  const at = 1_234_567_890_000;
  const on = (over: Record<string, unknown> = {}) => ({
    totpSecret: encryptSecret(RFC_SECRET), totpEnabledAt: new Date(), totpLastStep: null, totpBackupCodes: [hashBackupCode("u1", "abcd-efgh")], ...over,
  });

  it("uses up a right app code by moving the last step past it", async () => {
    prismaMock.user.findUnique.mockResolvedValue(on() as never);
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
    expect(await consumeAuthenticatorCode("u1", codeAt(RFC_SECRET, timeStep(at)), at)).toBe("ok");
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", OR: [{ totpLastStep: null }, { totpLastStep: { lt: timeStep(at) } }] },
      data: { totpLastStep: timeStep(at) },
    });
  });

  it("refuses the same code sent twice at once", async () => {
    prismaMock.user.findUnique.mockResolvedValue(on() as never);
    prismaMock.user.updateMany.mockResolvedValue({ count: 0 });
    expect(await consumeAuthenticatorCode("u1", codeAt(RFC_SECRET, timeStep(at)), at)).toBe("wrong");
  });

  it("takes a backup code once", async () => {
    prismaMock.user.findUnique.mockResolvedValue(on() as never);
    prismaMock.$executeRaw.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    expect(await consumeAuthenticatorCode("u1", "ABCD-EFGH", at)).toBe("backup");
    expect(await consumeAuthenticatorCode("u1", "abcd-efgh", at)).toBe("wrong");
    expect(await consumeAuthenticatorCode("u1", "zzzz-zzzz", at)).toBe("wrong");
  });

  it("says when the account has none, and refuses a wrong code", async () => {
    prismaMock.user.findUnique.mockResolvedValue(on({ totpEnabledAt: null }) as never);
    expect(await consumeAuthenticatorCode("u1", "123456", at)).toBe("off");
    prismaMock.user.findUnique.mockResolvedValue(on() as never);
    expect(await consumeAuthenticatorCode("u1", "000000", at)).toBe("wrong");
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });
});

describe("its own key, separate from AUTH_SECRET", () => {
  const withEnv = async (env: { TOTP_ENCRYPTION_KEY?: string; AUTH_SECRET?: string }, run: () => void | Promise<void>) => {
    const before = { TOTP_ENCRYPTION_KEY: process.env.TOTP_ENCRYPTION_KEY, AUTH_SECRET: process.env.AUTH_SECRET };
    Object.assign(process.env, env);
    for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k];
    try {
      await run();
    } finally {
      for (const [k, v] of Object.entries(before)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  };

  it("keeps working when AUTH_SECRET changes", async () => {
    let stored = "";
    let backup = "";
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-1", AUTH_SECRET: "auth-old" }, () => {
      stored = encryptSecret(RFC_SECRET);
      backup = hashBackupCode("u1", "abcd-efgh");
    });
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-1", AUTH_SECRET: "auth-new" }, () => {
      expect(openSecret(stored)).toEqual({ secret: RFC_SECRET, stale: false });
      expect(backupCodeHashes("u1", "abcd-efgh")).toContain(backup);
    });
  });

  it("rotates: a new key in front still opens secrets and backup codes from the old one, which count as stale", async () => {
    let stored = "";
    let backup = "";
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-1", AUTH_SECRET: "auth" }, () => {
      stored = encryptSecret(RFC_SECRET);
      backup = hashBackupCode("u1", "abcd-efgh");
    });
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-2, totp-key-1", AUTH_SECRET: "auth" }, () => {
      expect(openSecret(stored)).toEqual({ secret: RFC_SECRET, stale: true });
      expect(openSecret(encryptSecret(RFC_SECRET))).toEqual({ secret: RFC_SECRET, stale: false });
      expect(backupCodeHashes("u1", "abcd-efgh")).toContain(backup);
    });
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-2", AUTH_SECRET: "auth" }, () => {
      expect(openSecret(stored)).toBeNull(); // only once the old key is taken out
    });
  });

  it("opens what was locked with AUTH_SECRET before the setting existed, as stale", async () => {
    let stored = "";
    await withEnv({ TOTP_ENCRYPTION_KEY: undefined, AUTH_SECRET: "auth" }, () => {
      stored = encryptSecret(RFC_SECRET);
    });
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-1", AUTH_SECRET: "auth" }, () => {
      expect(openSecret(stored)).toEqual({ secret: RFC_SECRET, stale: true });
    });
  });

  it("locks a stale secret again with the newest key when its code is used", async () => {
    const at = 1_234_567_890_000;
    await withEnv({ TOTP_ENCRYPTION_KEY: "totp-key-2,totp-key-1", AUTH_SECRET: "auth" }, async () => {
      const old = (() => {
        const keep = process.env.TOTP_ENCRYPTION_KEY;
        process.env.TOTP_ENCRYPTION_KEY = "totp-key-1";
        const s = encryptSecret(RFC_SECRET);
        process.env.TOTP_ENCRYPTION_KEY = keep;
        return s;
      })();
      prismaMock.user.findUnique.mockResolvedValue({ totpSecret: old, totpEnabledAt: new Date(), totpLastStep: null, totpBackupCodes: [] } as never);
      prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
      expect(await consumeAuthenticatorCode("u1", codeAt(RFC_SECRET, timeStep(at)), at)).toBe("ok");
      const saved = (prismaMock.user.updateMany.mock.calls[0][0].data as { totpSecret: string }).totpSecret;
      expect(openSecret(saved)).toEqual({ secret: RFC_SECRET, stale: false });
    });
  });
});
