"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { translateAdminMessage } from "@/lib/admin-messages";

/** Turns an admin action's English message into the admin's language (see lib/admin-messages.ts). */
export function useAdminMessage() {
  const t = useTranslations("admin.messages");
  return useCallback(
    (text: string) => translateAdminMessage(text, (key, values) => (t.has(key) ? t(key, values) : null)),
    [t],
  );
}
