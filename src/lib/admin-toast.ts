// Short confirmations in the corner of the back office ("3 items set to
// Live", with an Undo). Any client component can raise one with toast();
// the site-wide ToastProvider (components/providers) shows them, in the
// same stack as useToast()'s, so there is only ever one.

export type ToastTone = "success" | "error" | "info";

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  /** One button beside the message, e.g. Undo. Clicking it closes the toast. */
  action?: { label: string; run: () => void | Promise<void> };
  /** How long it stays, in ms. Default 5s, or 8s with an action. */
  duration?: number;
}

export const TOAST_EVENT = "admin-toast";

export function toast(input: ToastInput | string): void {
  if (typeof window === "undefined") return;
  const detail: ToastInput = typeof input === "string" ? { message: input } : input;
  window.dispatchEvent(new CustomEvent<ToastInput>(TOAST_EVENT, { detail }));
}
