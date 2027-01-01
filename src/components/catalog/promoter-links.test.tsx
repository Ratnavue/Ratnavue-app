import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../messages/en.json";
import { withReferral } from "@/lib/sales-referrals-shared";
import { PromoterLinkButton } from "./PromoterLinkButton";
import { AccountMenu } from "@/components/layout/AccountMenu";

vi.mock("@/actions/auth", () => ({ signOutAction: vi.fn() }));
vi.mock("@/components/layout/BusyOverlay", () => ({ FormBusy: () => null }));
vi.mock("@/components/ui/MarketLink", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a> }));
const market = vi.hoisted(() => ({ current: "intl" as "intl" | "lk" }));
vi.mock("@/components/providers/MarketProvider", () => ({ useAppPathname: () => "/", useMarket: () => market.current }));

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <NextIntlClientProvider locale="en" messages={en}>{children}</NextIntlClientProvider> });

const writeText = vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  window.history.replaceState(null, "", "/lk/gems/blue-sapphire?view=photos");
  market.current = "intl";
});

describe("withReferral", () => {
  it("adds the code, replacing any earlier one", () => {
    expect(withReferral("https://ratnavue.com/gems/ruby", "abc")).toBe("https://ratnavue.com/gems/ruby?ref=abc");
    expect(withReferral("https://ratnavue.com/gems/ruby?ref=old", "abc")).toBe("https://ratnavue.com/gems/ruby?ref=abc");
  });
});

describe("a promoter's item link", () => {
  it("copies this item's page with the promoter's code", async () => {
    render(<PromoterLinkButton token="tok123" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy my referral link to this item" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/lk/gems/blue-sapphire?ref=tok123`));
    expect(await screen.findByText("Link copied")).toBeInTheDocument();
  });
});

describe("the account menu", () => {
  it("offers a promoter their own referral link to this storefront", async () => {
    market.current = "lk";
    render(<AccountMenu user={{ name: "Ishan", referralToken: "tok123" }} transparent={false} />);
    fireEvent.click(screen.getByRole("button", { name: /Ishan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Copy my referral link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/lk?ref=tok123`));
  });

  it("shows no referral link to anyone else", () => {
    render(<AccountMenu user={{ name: "Ana" }} transparent={false} />);
    fireEvent.click(screen.getByRole("button", { name: /Ana/ }));
    expect(screen.queryByRole("button", { name: "Copy my referral link" })).not.toBeInTheDocument();
  });
});
