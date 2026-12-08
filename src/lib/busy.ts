// What the loading overlay (components/layout/BusyOverlay) shows. Kept outside
// React so it appears on the click itself: state set inside a form action or
// transition isn't drawn until that action has finished.

const jobs = new Set<symbol>();
const listeners = new Set<() => void>();
let label: string | null = null;
let settle: (() => void) | null = null;
let quiet = false;

const changed = () => listeners.forEach((listener) => listener());

export function subscribeBusy(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const isBusy = () => jobs.size > 0;
export const busyLabel = () => label;

/** Puts the overlay up until the returned function is called. It then stays
 * until any refresh or page change the job asked for is on screen. */
export function beginBusy(): () => void {
  const job = Symbol();
  jobs.add(job);
  changed();
  return () => {
    if (!jobs.delete(job)) return;
    if (jobs.size === 0) {
      label = null;
      settle?.();
    }
    changed();
  };
}

/** Upload progress, shown on the overlay while it's up. */
export function setBusyLabel(text: string | null) {
  label = text;
  changed();
}

export function clearBusy() {
  jobs.clear();
  label = null;
  changed();
}

/** For leaving to a page the browser loads itself. */
export function busyUntilLeft() {
  setTimeout(beginBusy(), 10_000);
}

/** The overlay registers how to wait for the page to catch up. */
export function onSettle(wait: (() => void) | null) {
  settle = wait;
}

/** The router is going to another page (see instrumentation-client.ts). */
export function navigationStarted(url: string) {
  if (quiet) return;
  const to = new URL(url, window.location.href);
  if (to.pathname === window.location.pathname && to.search === window.location.search) return;
  settle?.();
}

/** Navigates without the overlay, e.g. for a list that filters as you type. */
export function withoutOverlay(navigate: () => void) {
  quiet = true;
  try {
    navigate();
  } finally {
    quiet = false;
  }
}
