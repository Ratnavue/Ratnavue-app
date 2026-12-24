import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AdminLanguageSelect } from "@/components/admin/AdminLanguageSelect";
import { setLocale } from "@/actions/locale";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/actions/locale", () => ({ setLocale: vi.fn(async () => {}) }));

describe("AdminLanguageSelect", () => {
  it("lists the built-in and added languages, with the current one chosen", () => {
    render(<AdminLanguageSelect locale="si" customLocales={[{ code: "nl", nativeName: "Nederlands" }]} />);
    const select = screen.getByLabelText("Language") as HTMLSelectElement;
    expect(select.value).toBe("si");
    expect([...select.options].map((o) => o.value)).toEqual(expect.arrayContaining(["en", "de", "es", "fr", "pt", "si", "ta", "nl"]));
  });

  it("saves the choice and redraws the page in it", async () => {
    render(<AdminLanguageSelect locale="en" customLocales={[]} />);
    fireEvent.change(screen.getByLabelText("Language"), { target: { value: "ta" } });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(setLocale).toHaveBeenCalledWith("ta");
  });
});
