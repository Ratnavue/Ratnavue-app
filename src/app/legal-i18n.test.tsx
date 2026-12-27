import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import de from "../../messages/de.json";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../messages/de.json")).default;
  return {
    getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages, namespace: namespace as never }),
    getLocale: async () => "de",
    getRequestConfig: (f: unknown) => f,
  };
});
vi.mock("@/components/ui/MarketLink", () => ({ default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => <a href={href} className={className}>{children}</a> }));

const { default: PrivacyPage } = await import("./privacy/page");
const { default: TermsPage } = await import("./terms/page");

const inGerman = (ui: React.ReactElement) =>
  render(
    <NextIntlClientProvider locale="de" messages={de}>
      {ui}
    </NextIntlClientProvider>,
  );

describe("legal pages in German", () => {
  it("privacy policy", async () => {
    inGerman(await PrivacyPage());
    expect(screen.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeInTheDocument();
    expect(screen.getByText(/Zuletzt aktualisiert am 11\. Dezember 2026/)).toBeInTheDocument();
    expect(screen.getByText(/gilt die englische Fassung/)).toBeInTheDocument();
    expect(screen.getByText("Merkt sich Ihre Sprache.")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Kontaktseite" }).length).toBeGreaterThan(0);
  });

  it("terms", async () => {
    inGerman(await TermsPage());
    expect(screen.getByRole("heading", { level: 1, name: "Allgemeine Geschäftsbedingungen" })).toBeInTheDocument();
    expect(screen.getByText("Meine Bestellungen")).toBeInTheDocument();
  });
});
