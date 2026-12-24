import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { AdminLanguageSelect } from "@/components/admin/AdminLanguageSelect";
import messages from "../../../messages/en.json";
import { setLocale } from "@/actions/locale";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/actions/locale", () => ({ setLocale: vi.fn(async () => {}) }));

describe("AdminLanguageSelect", () => {
  it("lists the built-in and added languages, with the current one chosen", () => {
    render(<NextIntlClientProvider locale="en" messages={messages}><AdminLanguageSelect locale="si" customLocales={[{ code: "nl", nativeName: "Nederlands" }]} /></NextIntlClientProvider>);
    const select = screen.getByLabelText("Language") as HTMLSelectElement;
    expect(select.value).toBe("si");
    expect([...select.options].map((o) => o.value)).toEqual(expect.arrayContaining(["en", "de", "es", "fr", "pt", "si", "ta", "nl"]));
  });

  it("saves the choice and redraws the page in it", async () => {
    render(<NextIntlClientProvider locale="en" messages={messages}><AdminLanguageSelect locale="en" customLocales={[]} /></NextIntlClientProvider>);
    fireEvent.change(screen.getByLabelText("Language"), { target: { value: "ta" } });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(setLocale).toHaveBeenCalledWith("ta");
  });
});
