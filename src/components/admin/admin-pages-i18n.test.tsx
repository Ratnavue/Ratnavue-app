import { describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent } from "@testing-library/react";
import { searchPromoterCandidates } from "@/actions/sales-referrals";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";
import { ThankYouCardDesigner } from "./ThankYouCardDesigner";
import { DocumentDialog } from "./BusinessDocuments";
import { DEFAULT_TEMPLATE } from "@/lib/thank-you-cards-shared";
import { SalesReferralManager } from "./SalesReferralManager";
import { SalesReferralPayoutQueue } from "./SalesReferralPayoutQueue";
import { PromoterPayoutBalances } from "./PromoterPayoutBalances";
import { payPromoterNowAction } from "@/actions/sales-referrals";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/thank-you-cards", () => ({ saveThankYouTemplate: vi.fn(), deleteThankYouTemplate: vi.fn(), setDefaultThankYouTemplate: vi.fn() }));
vi.mock("@/actions/business-documents", () => ({ saveBusinessDocument: vi.fn(), deleteBusinessDocument: vi.fn() }));
vi.mock("@/actions/sales-referrals", () => ({ searchPromoterCandidates: vi.fn(), createPromoter: vi.fn(), togglePromoterActive: vi.fn(), resolvePayoutRequest: vi.fn(), payPromoterNowAction: vi.fn() }));
vi.mock("@/lib/client-upload", () => ({ uploadPrivateFile: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn(), useOptionalToast: () => null }));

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

  it("shows sales-referral promoters and their totals in German", () => {
    render(
      <SalesReferralManager
        promoters={[{ id: "p1", name: "Nimal", email: "n@example.com", active: false, link: "https://x/?ref=t", salesCount: 3, visits: { recent: 42, total: 310 }, commissionRate: 30, totals: [{ currency: "USD", earned: 120, pending: 30, requested: 40, paid: 50 }],
          itemsOut: [
            { id: "m1", number: "OUT-2027-0001", customerName: "Sunil", dueBack: "2026-12-20T00:00:00Z", overdue: true, items: ["Blue Sapphire", "Ruby"] },
            { id: "m2", number: "OUT-2027-0002", customerName: "Kamala", dueBack: null, overdue: false, items: ["Emerald"] },
          ] }]}
      />,
    );
    expect(screen.getByText("Vermittler ernennen")).toBeInTheDocument();
    expect(screen.getByText(/3 zugeordnete Verkäufe/)).toBeInTheDocument();
    expect(screen.getByText(/42 Link-Aufrufe in 30 Tagen \(310 insgesamt\)/)).toBeInTheDocument();
    expect(screen.getByText("USD: 120.00 verdient · 30.00 ausstehend · 40.00 angefordert · 50.00 bezahlt")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reaktivieren" })).toBeInTheDocument();
    expect(screen.getByLabelText("Gewinnanteil")).toHaveValue(30);
    expect(screen.getByRole("link", { name: "3 Artikel ausgegeben" })).toHaveAttribute("href", "/admin/sales-referrals/p1#items-out");
    expect(screen.getByText("1 Liste überfällig")).toBeInTheDocument();
    expect(screen.getByText(/OUT-2027-0001 · Sunil: Blue Sapphire, Ruby/)).toBeInTheDocument();
    expect(screen.getByText(/überfällig seit 20\.12\.2026/)).toBeInTheDocument();
  });

  it("labels promoter candidates with their role in German", async () => {
    vi.mocked(searchPromoterCandidates).mockResolvedValue([
      { id: "u1", name: "Kamala", email: "k@example.com", role: "ADMIN" },
      { id: "u2", name: "Sunil", email: "s@example.com", role: "STAFF" },
    ]);
    render(<SalesReferralManager promoters={[]} />);
    fireEvent.change(screen.getByPlaceholderText("Nach Name oder E-Mail suchen"), { target: { value: "ka" } });
    fireEvent.click(screen.getByRole("button", { name: "Suchen" }));
    expect(await screen.findByText("(k@example.com, Admin)")).toBeInTheDocument();
    expect(screen.getByText("(s@example.com, Mitarbeiter)")).toBeInTheDocument();
  });

  it("shows the payout queue in German", () => {
    render(<SalesReferralPayoutQueue requests={[{ id: "r1", promoterName: "Nimal", currency: "USD", amount: 40, createdAt: "2026-12-20T00:00:00Z" }]} />);
    expect(screen.getByText("Auszahlungsanfragen")).toBeInTheDocument();
    expect(screen.getByText("Nimal")).toBeInTheDocument();
    expect(screen.getByText(/hat am 20\.12\.2026 USD 40\.00 angefordert/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Als bezahlt markieren" })).toBeInTheDocument();
  });

  it("shows promoter balances and pays what's ready, in German", async () => {
    vi.mocked(payPromoterNowAction).mockResolvedValue({ ok: true });
    render(
      <PromoterPayoutBalances
        rows={[{ promoterId: "p1", name: "Ishan", currency: "LKR", ready: 1500, onHold: 800, nextReadyAt: "2027-01-20T00:00:00Z", requested: 0, paid: 4000 }]}
      />,
    );
    expect(screen.getByText("Auszahlbar: LKR 1500.00")).toBeInTheDocument();
    expect(screen.getByText(/Zurückgehalten: LKR 800.00 · auszahlbar ab 20\.1\.2027/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "LKR 1500.00 auszahlen" }));
    fireEvent.change(screen.getByLabelText("Zahlungsreferenz"), { target: { value: "BOC-77" } });
    fireEvent.click(screen.getByRole("button", { name: "Zahlung erfassen" }));
    await vi.waitFor(() => expect(payPromoterNowAction).toHaveBeenCalled());
    const [id, currency, fd] = vi.mocked(payPromoterNowAction).mock.calls[0];
    expect([id, currency, (fd as FormData).get("paymentReference")]).toEqual(["p1", "LKR", "BOC-77"]);
  });
});
