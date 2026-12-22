import { beforeEach, describe, expect, it, vi } from "vitest";

const { standingMock, carryMock } = vi.hoisted(() => ({ standingMock: vi.fn(), carryMock: vi.fn() }));
vi.mock("@/lib/account-standing", () => ({ getAccountStanding: standingMock }));
vi.mock("@/lib/session-carry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/session-carry")>()),
  readSessionCarry: carryMock,
}));

import { refreshSessionToken } from "@/lib/session-token";
import { carryValue } from "@/lib/session-carry";

const account = (over: Record<string, unknown> = {}) => ({
  role: "CUSTOMER", staffMarketScope: null, staffPermissions: [], disabledAt: null, disabledUntil: null, sessionVersion: 0, ...over,
});

describe("refreshSessionToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    carryMock.mockResolvedValue(undefined);
  });

  it("takes the role and staff rights from the database, so a demoted admin loses them at once", async () => {
    standingMock.mockResolvedValue(account({ role: "CUSTOMER" }));
    const token = await refreshSessionToken({ id: "u1", role: "ADMIN", staffPermissions: ["orders"], sessionVersion: 0 });
    expect(token).toMatchObject({ role: "CUSTOMER", staffPermissions: [] });
  });

  it("signs out a suspended or deleted account", async () => {
    standingMock.mockResolvedValue(account({ disabledAt: new Date(), disabledUntil: null }));
    expect(await refreshSessionToken({ id: "u1", role: "CUSTOMER" })).toBeNull();
    standingMock.mockResolvedValue(null);
    expect(await refreshSessionToken({ id: "u1", role: "CUSTOMER" })).toBeNull();
  });

  it("signs out a session from before the password was changed", async () => {
    standingMock.mockResolvedValue(account({ sessionVersion: 2 }));
    expect(await refreshSessionToken({ id: "u1", sessionVersion: 1 })).toBeNull();
    // A session from before this feature counts as version 0.
    expect(await refreshSessionToken({ id: "u1" })).toBeNull();
  });

  it("keeps the browser that changed the password signed in", async () => {
    standingMock.mockResolvedValue(account({ sessionVersion: 2 }));
    carryMock.mockResolvedValue(carryValue("u1", 2, Date.now() + 60_000));
    expect(await refreshSessionToken({ id: "u1", sessionVersion: 1 })).toMatchObject({ sessionVersion: 2 });
    // The pass is for one account only.
    expect(await refreshSessionToken({ id: "u2", sessionVersion: 1 })).toBeNull();
  });

  it("leaves a token with no account alone", async () => {
    expect(await refreshSessionToken({ name: "x" })).toEqual({ name: "x" });
    expect(standingMock).not.toHaveBeenCalled();
  });
});
