import { describe, it, expect, vi, beforeEach } from "vitest";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";

// The form's words come from messages/en.json.
const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }) => <NextIntlClientProvider locale="en" messages={messages}>{children}</NextIntlClientProvider> });
import { GemstoneForm } from "./GemstoneForm";
import { createGemstone } from "@/actions/catalog-admin";

// Regression: a successful "Add Gemstone" showed "Something went wrong.
// Please try again." even though the gem had been saved — the action ended
// in redirect(), which throws, and this form's try/catch treated the throw
// as a failure. The action now returns { ok: true, redirectTo } and the form
// navigates itself.

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/actions/catalog-admin", () => ({ createGemstone: vi.fn(), updateGemstone: vi.fn(), deleteGemstone: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
const toast = vi.fn();
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => toast }));
// Uploads straight to storage — irrelevant to the submit flow under test.
vi.mock("@/components/admin/DraftMediaPicker", () => ({ DraftMediaPicker: () => null }));

const option = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id, slug: id, ...extra });

function renderForm() {
  const view = render(
    <GemstoneForm
      minerals={[option("blue-sapphire", { hueMin: 200, hueMax: 240 })]}
      cuts={[option("round-brilliant", { category: "FACETED" })]}
      clarityGrades={[option("eye-clean")]}
      treatments={[option("unheated")]}
      origins={[option("ratnapura")]}
      certificationLabs={[]}
      specialties={[{ id: "spec-star", name: "Star", description: "Asterism" }]}
      shippingWeightTiers={[]}
      defaultMarket="intl"
    />,
  );
  fireEvent.change(screen.getByLabelText(/name/i, { selector: "input#name" }), { target: { value: "Ceylon Blue Sapphire" } });
  return view;
}

function submit(container: HTMLElement) {
  fireEvent.submit(container.querySelector("form")!);
}

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  toast.mockClear();
  vi.mocked(createGemstone).mockReset();
});

describe("GemstoneForm — creating a gemstone", () => {
  it("goes to the new gem's page on success, with no error shown", async () => {
    vi.mocked(createGemstone).mockResolvedValue({ ok: true, redirectTo: "/admin/gems/gem-new" });
    const { container } = renderForm();

    submit(container);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/gems/gem-new"));
    expect(createGemstone).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
  });

  it("shows the server's validation error and stays on the form", async () => {
    vi.mocked(createGemstone).mockResolvedValue({ ok: false, error: "Carat weight must be positive." });
    const { container } = renderForm();

    submit(container);

    expect(await screen.findByText("Carat weight must be positive.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("still reports a genuine failure (the request itself throwing)", async () => {
    vi.mocked(createGemstone).mockRejectedValue(new Error("network down"));
    const { container } = renderForm();

    submit(container);

    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("listing a lot of stones", () => {
  it("swaps the retail price for per-carat pricing and shows the full-quantity total", () => {
    const { container } = renderForm();
    fireEvent.click(screen.getByLabelText(/Lot of stones/));
    fireEvent.change(screen.getByLabelText("Total Weight (ct)"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Price per carat (USD)"), { target: { value: "50" } });
    expect(screen.getByText("$500")).toBeInTheDocument();
    expect(container.querySelector("[name=retailPrice]")).toBeNull();
    const data = new FormData(container.querySelector("form")!);
    expect([data.get("isLot"), data.get("lotPricing"), data.get("pricePerCarat")]).toEqual(["true", "CARAT", "50"]);

    fireEvent.click(screen.getByLabelText("Price for the lot"));
    expect(container.querySelector("[name=retailPrice]")).not.toBeNull();
    expect(container.querySelector("[name=pricePerCarat]")).toBeNull();
  });
});

describe("GemstoneForm — the page preview", () => {
  const preview = () => screen.getByText("How the page will look").parentElement!;

  it("follows the form as it's filled in, dropdowns and line breaks included", async () => {
    render(
      <GemstoneForm
        minerals={[option("Blue Sapphire", { hueMin: 200, hueMax: 240 })]}
        cuts={[option("Oval", { category: "FACETED" })]}
        clarityGrades={[option("Eye clean")]}
        treatments={[option("Unheated"), option("Heated")]}
        origins={[option("Ratnapura")]}
        certificationLabs={[option("GIA")]}
        specialties={[{ id: "spec-star", name: "Star", description: null }]}
        shippingWeightTiers={[]}
        defaultMarket="intl"
        media={[{ url: "/media/a.jpg", type: "IMAGE" }]}
      />,
    );
    const form = document.querySelector("form")!;
    fireEvent.change(form.querySelector("#name")!, { target: { value: "Royal Blue" } });
    fireEvent.change(form.querySelector("#description")!, { target: { value: "Line one\nLine two" } });
    fireEvent.change(form.querySelector("#retailPrice")!, { target: { value: "4800" } });
    fireEvent.change(form.querySelector("#lengthMm")!, { target: { value: "8.1" } });
    fireEvent.click(screen.getByLabelText(/Star/));
    // A searchable dropdown: pick from its list.
    fireEvent.focus(screen.getByRole("combobox", { name: "Treatment" }));
    fireEvent.mouseDown(screen.getByRole("option", { name: "Heated" }));

    const p = preview();
    await waitFor(() => expect(p).toHaveTextContent("Royal Blue"));
    await waitFor(() => expect(p).toHaveTextContent("Heated"));
    expect(p).toHaveTextContent("$4,800");
    expect(p).toHaveTextContent("8.1 mm");
    expect(p).toHaveTextContent("Star");
    expect(p).toHaveTextContent("Blue Sapphire");
    expect([...p.querySelectorAll("p")].find((el) => el.textContent === "Line oneLine two")?.querySelector("br")).not.toBeNull();
    expect(p.querySelector("img")).toHaveAttribute("src", "/media/a.jpg");
    expect(p).toHaveTextContent(/can't see this page until/);
  });
});
