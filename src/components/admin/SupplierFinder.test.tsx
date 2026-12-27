import { describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { SupplierFinder } from "./SupplierFinder";

vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn() }));

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Colombo">{children}</NextIntlClientProvider> });

const suppliers = [
  { id: "s1", name: "Nimal", specialties: ["Spinel"], lots: [], offers: [] },
  { id: "s2", name: "Fazal", specialties: ["Unheated sapphires", "Blue sapphire"], lots: [], offers: [] },
];

describe("SupplierFinder", () => {
  it("ranks who deals in what's typed, with a ready enquiry", () => {
    render(<SupplierFinder suppliers={suppliers} contacts={{ s2: { whatsapp: "94771234567", email: null } }} known={["Blue sapphire", "Spinel"]} />);
    expect(screen.getByText(/Start typing a stone/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("What do you need?"), { target: { value: "blue sapphire" } });
    expect(screen.getByRole("link", { name: "Fazal" })).toHaveAttribute("href", "/admin/suppliers/s2");
    expect(screen.queryByText("Nimal")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href")).toContain("wa.me/94771234567");
  });
});
