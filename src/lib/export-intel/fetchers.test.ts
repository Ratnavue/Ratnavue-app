import { afterEach, describe, expect, it, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { fetchComtrade, fetchFares, fetchFxRates, fetchWitsTariffs } from "./fetchers";

// The response shapes below are trimmed copies of what the live APIs
// returned when this was built (Frankfurter v2, Comtrade public preview,
// WITS SDMX JSON).

function mockFetch(handler: (url: string) => unknown) {
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => {
    const body = handler(String(url));
    if (body instanceof Error) throw body;
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TRAVELPAYOUTS_TOKEN;
  delete process.env.COMTRADE_KEY;
});

describe("fetchFxRates", () => {
  it("stores USD rates for LKR and each destination's currency", async () => {
    prismaMock.exportDestination.findMany.mockResolvedValue([{ currency: "AED" }, { currency: "USD" }] as never);
    mockFetch(() => [
      { date: "2026-11-29", base: "USD", quote: "AED", rate: 3.6725 },
      { date: "2026-11-29", base: "USD", quote: "LKR", rate: 332.45 },
    ]);

    const out = await fetchFxRates();

    expect(vi.mocked(fetch).mock.calls[0][0]).toBe("https://api.frankfurter.dev/v2/rates?base=USD&quotes=LKR,AED");
    expect(prismaMock.fxRate.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { base_quote_asOf_source: { base: "USD", quote: "LKR", asOf: new Date("2026-11-29T00:00:00Z"), source: "frankfurter" } },
      create: expect.objectContaining({ rate: 332.45 }),
    }));
    expect(out).toEqual({ status: "SUCCESS", rowsWritten: 2, message: "2 rates" });
  });
});

describe("fetchComtrade", () => {
  it("stores Sri Lanka's exports by partner for six years, the world total as WLD", async () => {
    mockFetch((url) =>
      url.includes("period=2025")
        ? { data: [
            { period: "2025", cmdCode: "7103", partnerISO: "USA", partnerDesc: "USA", primaryValue: 107403813, netWgt: 931 },
            { period: "2025", cmdCode: "7103", partnerISO: "W00", partnerDesc: "World", primaryValue: 189000000, netWgt: null },
            { period: "2025", cmdCode: "7113", partnerISO: "", partnerDesc: "", primaryValue: 5, netWgt: null },
          ] }
        : { data: [] },
    );

    const out = await fetchComtrade(new Date("2026-11-29"));

    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(6);
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain("https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=144&period=2025&cmdCode=7103,7113&flowCode=X&includeDesc=true");
    expect(prismaMock.exportStat.upsert).toHaveBeenCalledTimes(2);
    expect(prismaMock.exportStat.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ partnerIso3: "WLD", valueUsd: 189000000, period: "2025" }) }));
    expect(out).toMatchObject({ status: "SUCCESS", rowsWritten: 2 });
  });

  it("reports an API error instead of storing nothing quietly", async () => {
    mockFetch(() => ({ error: "Maximum number of periods for preview is 1" }));
    await expect(fetchComtrade(new Date("2026-11-29"))).rejects.toThrow("Comtrade: Maximum number of periods");
  });
});

describe("fetchWitsTariffs", () => {
  it("stores the MFN rate, using the EU's code for EU members, and moves the cursor on", async () => {
    prismaMock.exportDestination.findMany.mockResolvedValue([{ iso2: "DE", isoNumeric: "276" }] as never);
    mockFetch(() => ({ dataSets: [{ series: { "0:0:0:0:0": { observations: { "0": [2.5, 0, null, 0] } } } }] }));

    const out = await fetchWitsTariffs(null, 10_000, new Date("2026-11-29"));

    const urls = vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(urls[0]).toContain("/reporter/918/partner/000/product/710391/year/2024/");
    expect(prismaMock.tariffRate.create).toHaveBeenCalledWith({ data: expect.objectContaining({ destIso2: "DE", hsCode: "710391", kind: "DUTY", ratePct: 2.5, source: "WITS", year: 2024 }) });
    expect(out).toMatchObject({ status: "SUCCESS", rowsWritten: 4, cursor: "0" });
  });

  it("falls back a year when the newest has no records", async () => {
    prismaMock.exportDestination.findMany.mockResolvedValue([{ iso2: "US", isoNumeric: "840" }] as never);
    mockFetch((url) => (url.includes("/year/2024/") ? new Error("no records") : { dataSets: [{ series: { a: { observations: { "0": [0] } } } }] }));

    await fetchWitsTariffs(null, 10_000, new Date("2026-11-29"));

    expect(prismaMock.tariffRate.create).toHaveBeenCalledWith({ data: expect.objectContaining({ destIso2: "US", year: 2023, ratePct: 0 }) });
  });
});

describe("fetchFares", () => {
  it("skips without a Travelpayouts token", async () => {
    expect(await fetchFares()).toMatchObject({ status: "SKIPPED" });
  });

  it("stores next month's cheapest one-way fares to each hub", async () => {
    process.env.TRAVELPAYOUTS_TOKEN = "t0k";
    prismaMock.exportDestination.findMany.mockResolvedValue([{ hubIata: "BKK" }] as never);
    mockFetch(() => ({ success: true, data: [{ destination: "BKK", price: 212, airline: "UL", departure_at: "2026-12-04T10:00:00+05:30", transfers: 0, link: "/search/CMB0412BKK1" }] }));

    const out = await fetchFares(new Date("2026-11-29"));

    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain("origin=CMB&destination=BKK&departure_at=2026-12");
    expect(prismaMock.fareQuote.create).toHaveBeenCalledWith({ data: expect.objectContaining({ destination: "BKK", priceUsd: 212, airline: "UL", stops: 0, source: "travelpayouts", link: "https://www.aviasales.com/search/CMB0412BKK1" }) });
    expect(out).toMatchObject({ status: "SUCCESS", rowsWritten: 1 });
  });
});
