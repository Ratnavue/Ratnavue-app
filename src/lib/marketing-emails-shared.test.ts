import { describe, expect, it } from "vitest";
import { cartReminderDue, lastAddedAt, newArrivalsDue, parseFrequency } from "@/lib/marketing-emails-shared";

const now = new Date("2026-12-22T01:30:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

describe("cartReminderDue", () => {
  it("waits a day after the last addition, and gives up after a week", () => {
    expect(cartReminderDue({ lastAddedAt: hoursAgo(5), reminderSentAt: null }, now)).toBe(false);
    expect(cartReminderDue({ lastAddedAt: hoursAgo(25), reminderSentAt: null }, now)).toBe(true);
    expect(cartReminderDue({ lastAddedAt: hoursAgo(8 * 24), reminderSentAt: null }, now)).toBe(false);
  });

  it("sends once per batch of additions", () => {
    expect(cartReminderDue({ lastAddedAt: hoursAgo(50), reminderSentAt: hoursAgo(26) }, now)).toBe(false);
    // Something added after the last reminder makes it due again.
    expect(cartReminderDue({ lastAddedAt: hoursAgo(30), reminderSentAt: hoursAgo(48) }, now)).toBe(true);
  });
});

describe("newArrivalsDue", () => {
  it("follows the chosen frequency", () => {
    expect(newArrivalsDue({ newArrivalsFrequency: "daily", newArrivalsSentAt: null }, now)).toBe(true);
    expect(newArrivalsDue({ newArrivalsFrequency: "daily", newArrivalsSentAt: hoursAgo(23.9) }, now)).toBe(true);
    expect(newArrivalsDue({ newArrivalsFrequency: "daily", newArrivalsSentAt: hoursAgo(10) }, now)).toBe(false);
    expect(newArrivalsDue({ newArrivalsFrequency: "weekly", newArrivalsSentAt: hoursAgo(3 * 24) }, now)).toBe(false);
    expect(newArrivalsDue({ newArrivalsFrequency: "weekly", newArrivalsSentAt: hoursAgo(7 * 24 - 1) }, now)).toBe(true);
  });

  it("treats anything unknown as weekly", () => {
    expect(parseFrequency("hourly")).toBe("weekly");
    expect(parseFrequency("daily")).toBe("daily");
  });
});

describe("lastAddedAt", () => {
  it("is the newest item's time", () => {
    expect(lastAddedAt([{ createdAt: hoursAgo(5) }, { createdAt: hoursAgo(1) }, { createdAt: hoursAgo(9) }])).toEqual(hoursAgo(1));
    expect(lastAddedAt([])).toBeNull();
  });
});
