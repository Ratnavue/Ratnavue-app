import { describe, it, expect, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { AdminToaster } from "./AdminToaster";
import { toast } from "@/lib/admin-toast";

function renderToaster() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AdminToaster />
    </NextIntlClientProvider>,
  );
}

describe("AdminToaster", () => {
  it("shows a toast and runs its action once, then closes it", async () => {
    const run = vi.fn();
    const user = userEvent.setup();
    renderToaster();
    act(() => toast({ message: "3 items set to Live.", action: { label: "Undo", run } }));
    expect(screen.getByText("3 items set to Live.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("3 items set to Live.")).not.toBeInTheDocument();
  });

  it("goes by itself after a few seconds", () => {
    vi.useFakeTimers();
    try {
      renderToaster();
      act(() => toast("Saved."));
      expect(screen.getByText("Saved.")).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(5100));
      expect(screen.queryByText("Saved.")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
