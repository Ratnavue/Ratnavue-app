// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BusyOverlay } from "./BusyOverlay";
import { beginBusy, clearBusy, setBusyLabel } from "@/lib/busy";
import { useBusyState, useBusyTransition } from "@/lib/hooks/useBusy";

vi.mock("@/components/providers/MarketProvider", () => ({ useAppPathname: () => "/admin/gems" }));

afterEach(() => {
  cleanup();
  clearBusy();
});

const overlay = () => screen.queryByRole("status", { name: "Loading" });
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function Save({ job }: { job: () => Promise<void> }) {
  const [, start] = useBusyTransition();
  return <button onClick={() => start(job)}>Save</button>;
}

it("covers the page from the click until the save is done", async () => {
  const job = deferred();
  render(<><Save job={() => job.promise} /><BusyOverlay /></>);
  expect(overlay()).toBeNull();
  fireEvent.click(screen.getByText("Save"));
  expect(overlay()).not.toBeNull();
  await act(async () => job.resolve());
  expect(overlay()).toBeNull();
});

// A form's own action is a transition, where ordinary state isn't drawn until
// it ends. The overlay has to show regardless.
function ActionForm({ job }: { job: () => Promise<void> }) {
  const [, setPending] = useBusyState(false);
  return (
    <form action={async () => {
      setPending(true);
      await job();
      setPending(false);
    }}>
      <button>Save</button>
    </form>
  );
}

it("shows during a form action", async () => {
  const job = deferred();
  render(<><ActionForm job={() => job.promise} /><BusyOverlay /></>);
  await act(async () => fireEvent.click(screen.getByText("Save")));
  expect(overlay()).not.toBeNull();
  await act(async () => job.resolve());
  expect(overlay()).toBeNull();
});

it("goes away after a save whose form has gone", async () => {
  const job = deferred();
  const view = render(<><ActionForm job={() => job.promise} /><BusyOverlay /></>);
  await act(async () => fireEvent.click(screen.getByText("Save")));
  await act(async () => view.rerender(<><></><BusyOverlay /></>));
  await act(async () => job.resolve());
  expect(overlay()).toBeNull();
});

it("waits for every job, and shows upload progress", async () => {
  render(<BusyOverlay />);
  let first!: () => void;
  let second!: () => void;
  act(() => {
    first = beginBusy();
    second = beginBusy();
    setBusyLabel("Uploading 40%");
  });
  expect(overlay()?.textContent).toContain("Uploading 40%");
  await act(async () => first());
  expect(overlay()).not.toBeNull();
  await act(async () => second());
  expect(overlay()).toBeNull();
});

it("doesn't stay up after a handler fails without clearing its flag", () => {
  render(<BusyOverlay />);
  act(() => void beginBusy());
  act(() => void window.dispatchEvent(new Event("unhandledrejection")));
  expect(overlay()).toBeNull();
});
