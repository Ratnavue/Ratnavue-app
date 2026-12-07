import { it, expect } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { buildXlsx } from "@/lib/xlsx";
import { backupModels } from "@/lib/backup";

it("writes text as text, numbers as numbers and days as dates", () => {
  const files = unzipSync(buildXlsx([{ name: "Sales & more", head: ["Date", "What", "Amount"], rows: [[new Date("2026-12-07T00:00:00Z"), '=HYPERLINK("x") <b>\u0001', 12.5], [null, "", 0]] }]));
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  expect(sheet).toContain('<c r="A2" s="2"><v>46363</v></c>');
  expect(sheet).toContain('<c r="B2" t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;x&quot;) &lt;b&gt;</t></is></c>');
  expect(sheet).toContain('<c r="C2" s="3"><v>12.5</v></c>');
  expect(sheet).not.toContain("<f>");
  expect(strFromU8(files["xl/workbook.xml"])).toContain('name="Sales &amp; more"');
});

it("leaves sign-in secrets out of a backup", () => {
  const names = backupModels().map((m) => m.name);
  expect(names).toEqual(expect.arrayContaining(["User", "TradeSale", "Order", "StockLot"]));
  for (const secret of ["Account", "Session", "VerificationToken", "PasswordResetToken"]) expect(names).not.toContain(secret);
});
