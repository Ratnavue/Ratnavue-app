"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { UploadText } from "@/lib/client-media-upload";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** uploadProductFile's progress and error lines in the admin's language. */
export function useUploadText(): UploadText {
  const t = useTranslations("admin.catalog.upload");
  const message = useAdminMessage();
  return useMemo(
    () => ({
      preparing: (name) => t("preparing", { name }),
      uploading: (name, percent) => t("uploading", { name, percent }),
      unsupported: (name) => t("unsupported", { name }),
      failed: (name) => t("failed", { name }),
      serverError: message,
    }),
    [t, message],
  );
}
