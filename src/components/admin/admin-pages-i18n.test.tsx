import { describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";
import { ThankYouCardDesigner } from "./ThankYouCardDesigner";
import { DocumentDialog } from "./BusinessDocuments";
import { DEFAULT_TEMPLATE } from "@/lib/thank-you-cards-shared";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/thank-you-cards", () => ({ saveThankYouTemplate: vi.fn(), deleteThankYouTemplate: vi.fn(), setDefaultThankYouTemplate: vi.fn() }));
vi.mock("@/actions/business-documents", () => ({ saveBusinessDocument: vi.fn(), deleteBusinessDocument: vi.fn() }));
vi.mock("@/lib/client-upload", () => ({ uploadPrivateFile: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn() }));

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <NextIntlClientProvider locale="de" messages={de} timeZone="Asia/Colombo">{children}</NextIntlClientProvider> });

describe("admin pages in the admin's language", () => {
  it("shows the card designer's controls in German, but keeps the card's own wording", () => {
    const template = { ...DEFAULT_TEMPLATE, season: { from: "12-01", to: "12-26" } };
    render(<ThankYouCardDesigner templates={[template]} defaultId={template.id} business={{ name: "Ratnavue", tagline: null, contact: null, hasLogo: false }} sample={{ name: "Ring", imageUrl: null }} />);
    expect(screen.getByText("+ Neue Vorlage")).toBeInTheDocument();
    expect(screen.getByText("Elfenbein & Gold")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Weihnachten" })).toBeInTheDocument();
    expect(screen.getAllByRole("option", { name: "Dezember" }).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Nachricht")).toHaveValue(DEFAULT_TEMPLATE.message);
  });

  it("shows the document form and its types in German", () => {
    render(<DocumentDialog />);
    fireEvent.click(screen.getByText("Dokument hinzufügen"));
    expect(screen.getByText("Alles darunter ist optional.")).toBeInTheDocument();
    expect(screen.getByLabelText("Ausgestellt von")).toBeInTheDocument();
  });
});
