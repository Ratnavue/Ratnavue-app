import { describe, expect, it } from "vitest";
import { ADMIN_MESSAGE_TEMPLATES, matchAdminMessage, translateAdminMessage } from "./admin-messages";
import en from "../../messages/en.json";
import de from "../../messages/de.json";

function german(key: string, values: Record<string, string>) {
  const text = (de.admin.messages as Record<string, string>)[key];
  return text ? text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "") : null;
}

describe("admin messages", () => {
  it("has every template in the English catalog, word for word", () => {
    expect(en.admin.messages).toEqual(ADMIN_MESSAGE_TEMPLATES);
  });

  it("matches a plain message", () => {
    expect(matchAdminMessage("Order not found.")).toEqual([{ key: "orderNotFound", values: {} }]);
  });

  it("pulls out the parts that vary, amounts with decimal points included", () => {
    expect(matchAdminMessage("RV-2026-0012 only owes Rs 1,200.50 — this payment is Rs 2,000.00.")).toEqual([
      { key: "targetOwesLess", values: { order: "RV-2026-0012", owed: "Rs 1,200.50", amount: "Rs 2,000.00" } },
    ]);
  });

  it("translates a message made of several sentences", () => {
    expect(translateAdminMessage("Moved to RV-2. Paid in full. RV-1 now has $40.00 owing — change its status if needed.", german)).toBe(
      "Verschoben auf RV-2. Vollständig bezahlt. RV-1 hat jetzt $40.00 offen — ändere bei Bedarf den Status.",
    );
  });

  it("leaves a message alone when any part of it is unknown", () => {
    expect(translateAdminMessage("Moved to RV-2. Something new happened.", german)).toBe("Moved to RV-2. Something new happened.");
    expect(translateAdminMessage("Set a price first.", german)).toBe("Set a price first.");
  });

  it("doesn't let a short template swallow the start of a longer sentence", () => {
    expect(matchAdminMessage("Add at least one item.")).toEqual([{ key: "addItem", values: {} }]);
    expect(matchAdminMessage("Add at least one item")).toEqual([{ key: "addItemShort", values: {} }]);
  });
});
