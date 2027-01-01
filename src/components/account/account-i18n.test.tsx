import { describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";
import { LoginForm } from "@/components/quote/LoginForm";
import { AccountSidebar } from "./AccountSidebar";
import { RefundRequestForm } from "./RefundRequestForm";
import { SecondEmailCard } from "./SecondEmailCard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/auth", () => ({ authenticateWithCredentials: vi.fn(), requestSignInCode: vi.fn(), signInWithGoogle: vi.fn(), signOutAction: vi.fn() }));
vi.mock("@/actions/account", () => ({ startSecondaryEmail: vi.fn(), confirmSecondaryEmail: vi.fn(), cancelSecondaryEmail: vi.fn(), removeSecondaryEmail: vi.fn() }));
vi.mock("@/actions/refunds", () => ({ requestRefundAction: vi.fn() }));
vi.mock("@/components/ui/MarketLink", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/components/providers/MarketProvider", () => ({ useAppPathname: () => "/account/orders" }));
vi.mock("@/components/layout/BusyOverlay", () => ({ FormBusy: () => null }));

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <NextIntlClientProvider locale="de" messages={de} timeZone="Asia/Colombo">{children}</NextIntlClientProvider> });

const counts = { unreadMessages: 2, ordersAwaitingPayment: 1, ordersPaid: 0, ordersTotal: 1, cartItems: 0, quotePayments: 0, catalogQuotes: 0, sourcingRequests: 0, customDesigns: 0 };

describe("the account area in the visitor's language", () => {
  it("shows the sign-in form in German", () => {
    render(<LoginForm callbackUrl="/account" googleEnabled />);
    expect(screen.getByLabelText("Passwort")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anmelden" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Weiter mit Google" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Konto erstellen" })).toHaveAttribute("href", "/account/register");
  });

  it("offers signing in with an emailed code instead, in German", () => {
    render(<LoginForm callbackUrl="/account" googleEnabled={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Stattdessen einen Anmeldecode per E-Mail erhalten" }));
    expect(screen.queryByLabelText("Passwort")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Code per E-Mail senden" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Stattdessen mit meinem Passwort anmelden" }));
    expect(screen.getByLabelText("Passwort")).toBeInTheDocument();
  });

  it("shows the second address card in each of its states, in German", () => {
    const { rerender } = render(<SecondEmailCard current={null} pending={null} />);
    expect(screen.getByRole("button", { name: "Bestätigungscode senden" })).toBeInTheDocument();
    rerender(<SecondEmailCard current={null} pending="ana.work@example.com" />);
    expect(screen.getByText(/an ana\.work@example\.com gesendet/)).toBeInTheDocument();
    rerender(<SecondEmailCard current="ana.work@example.com" pending={null} />);
    expect(screen.getByText("Kopien Ihrer Konto-E-Mails gehen auch an ana.work@example.com.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entfernen" })).toBeInTheDocument();
  });

  it("shows the account menu in German", () => {
    render(<AccountSidebar user={{ name: "Ana", email: "ana@example.com" }} counts={counts as never} />);
    expect(screen.getAllByText("Meine Bestellungen").length).toBeGreaterThan(0);
    expect(screen.getByText("Nachrichten & Anfragen")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
  });

  it("lists refund reasons in German", async () => {
    render(<RefundRequestForm orderId="o1" />);
    fireEvent.click(screen.getByRole("button", { name: "Rückerstattung beantragen" }));
    expect(await screen.findByText("Artikel kam beschädigt an")).toBeInTheDocument();
    expect(screen.getByText("Grund")).toBeInTheDocument();
  });
});
