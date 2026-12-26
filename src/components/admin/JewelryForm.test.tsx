import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";

// The form's words come from messages/en.json.
const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }) => <NextIntlClientProvider locale="en" messages={messages}>{children}</NextIntlClientProvider> });
import { JewelryForm } from "./JewelryForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/catalog-admin", () => ({ createJewelry: vi.fn(), updateJewelry: vi.fn(), deleteJewelry: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn() }));
vi.mock("@/components/admin/DraftMediaPicker", () => ({ DraftMediaPicker: () => <input type="hidden" name="mediaKeys" defaultValue={JSON.stringify([{ key: "new/v.mp4", type: "VIDEO" }])} /> }));

describe("JewelryForm — the page preview", () => {
  it("shows the piece as typed, with a ring size's diameter and the photos just added", async () => {
    render(<JewelryForm shippingWeightTiers={[]} defaultMarket="lk" />);
    const form = document.querySelector("form")!;
    fireEvent.change(form.querySelector("#name")!, { target: { value: "Halo Ring" } });
    fireEvent.change(form.querySelector("#ringSize")!, { target: { value: "US 7" } });
    fireEvent.change(form.querySelector("#metalPurity")!, { target: { value: "18K" } });
    fireEvent.change(form.querySelector("#lkrRetailPrice")!, { target: { value: "1450000" } });

    const p = screen.getByText("How the page will look").parentElement!;
    await waitFor(() => expect(p).toHaveTextContent("Halo Ring"));
    expect(p).toHaveTextContent("US 7 (17.3 mm)");
    expect(p).toHaveTextContent("18K");
    expect(p).toHaveTextContent("Rs 1,450,000");
    expect(p.querySelector("video")).toHaveAttribute("src", "/media/new/v.mp4");
  });
});
