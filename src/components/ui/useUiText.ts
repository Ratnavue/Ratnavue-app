"use client";

import { useTranslations } from "next-intl";

// English for the handful of words the shared client UI (Modal, Select, the
// confirm and toast providers...) needs, used only when it renders outside a
// NextIntlClientProvider, as it does in unit tests and portalled corners. The
// translated wording lives under "ui" in messages/*.json.
const EN = {
  loading: "Loading",
  close: "Close",
  dismiss: "Dismiss",
  scrollPrev: "Scroll to previous items",
  scrollNext: "Scroll to next items",
  noMatches: "No matches",
  areYouSure: "Are you sure?",
  cancel: "Cancel",
  confirm: "Confirm",
  backToTop: "Back to top",
  changeLanguage: "Change language",
  gridView: "Grid view",
  listView: "List view",
  playEffects: "Play effects",
  stopEffects: "Stop effects",
} as const;

export type UiWord = keyof typeof EN;

export function useUiText(): (key: UiWord) => string {
  try {
    const t = useTranslations("ui");
    return (key) => t(key);
  } catch (error) {
    // useTranslations throws a plain Error when there's no provider; anything
    // else (a suspending thenable) must keep propagating.
    if (!(error instanceof Error)) throw error;
    return (key) => EN[key];
  }
}
