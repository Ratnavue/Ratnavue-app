"use client";

import { useTranslations } from "next-intl";

/** The ledger hooks' toast, error and Cancel wording, in the page's language. */
export function useWords() {
  const t = useTranslations("externalBuyers.common");
  return { saved: t("saved"), failed: t("failed"), cancel: t("cancel") };
}
