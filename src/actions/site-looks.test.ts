import { describe, it, expect, vi, beforeEach } from "vitest";
import { copySiteLook, saveSiteLook, setSiteLookEnabled } from "@/actions/site-looks";
import { auth } from "@/lib/auth";
import { getSiteLooks, saveSiteLooks } from "@/lib/site-looks";
import { DEFAULT_TUNING } from "@/lib/site-effects";
import type { SiteLook } from "@/lib/site-looks-shared";

// Real rbac on purpose — only the session and the stored looks are faked.
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/site-looks", () => ({ getSiteLooks: vi.fn(), saveSiteLooks: vi.fn() }));

const look = (id: string, enabled: boolean, name = id): SiteLook => ({
  ...DEFAULT_TUNING, id, name, enabled, from: null, to: null, effects: ["snow"], pages: "all", plays: "always",
  onPhones: true, decoration: null, accent: null, tintChrome: false, greeting: null, greetingLink: true,
});

const saved = () => vi.mocked(saveSiteLooks).mock.calls.at(-1)![1];
const draft = (overrides: Partial<SiteLook> = {}) => ({ ...look("x", false, "Winter"), id: undefined, ...overrides });

beforeEach(() => {
  vi.mocked(auth).mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } } as never);
  vi.mocked(saveSiteLooks).mockReset();
});

describe("site looks: one on at a time", () => {
  it("adds a new look turned off, even if asked to turn it on", async () => {
    vi.mocked(getSiteLooks).mockResolvedValue([look("a", true)]);
    const result = await saveSiteLook("lk", null, draft({ enabled: true }));
    expect(result.ok).toBe(true);
    expect(saved().map((l) => [l.name, l.enabled])).toEqual([["a", true], ["Winter", false]]);
  });

  it("keeps a look's on/off state when it's edited", async () => {
    vi.mocked(getSiteLooks).mockResolvedValue([look("a", true)]);
    await saveSiteLook("lk", "a", draft({ name: "Renamed", enabled: false }));
    expect(saved()[0]).toMatchObject({ id: "a", name: "Renamed", enabled: true });
  });

  it("turning one look on turns every other look off", async () => {
    vi.mocked(getSiteLooks).mockResolvedValue([look("a", true), look("b", false), look("c", true)]);
    await setSiteLookEnabled("lk", "b", true);
    expect(saved().map((l) => l.enabled)).toEqual([false, true, false]);
  });

  it("turning a look off leaves the others alone", async () => {
    vi.mocked(getSiteLooks).mockResolvedValue([look("a", true), look("b", false)]);
    await setSiteLookEnabled("lk", "a", false);
    expect(saved().map((l) => l.enabled)).toEqual([false, false]);
  });

  it("copies a look to the other store turned off", async () => {
    vi.mocked(getSiteLooks).mockImplementation(async (market) => (market === "lk" ? [look("a", true, "Christmas")] : [look("b", true, "Winter")]));
    const result = await copySiteLook("lk", "a");
    expect(result.ok).toBe(true);
    expect(vi.mocked(saveSiteLooks).mock.calls.at(-1)![0]).toBe("intl");
    expect(saved().map((l) => [l.name, l.enabled])).toEqual([["Winter", true], ["Christmas", false]]);
  });
});
