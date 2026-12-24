"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useOptionalToast } from "@/components/providers/ToastProvider";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Runs a server action with pending/error state, and a try/catch safety
 * net around it. Without the catch, an action that *throws* (a network
 * hiccup, a DB timeout — not the same as it returning `{ok:false}`) skips
 * straight past any error-handling code the caller had after the await,
 * leaving nothing shown to the user; under `useTransition` `pending`
 * still resolves, but under a plain `useState` pending flag it doesn't
 * either, so the button is stuck on its loading label forever.
 *
 * On success, also fires a brief confirmation toast (see ToastProvider) —
 * `successMessage` defaults to "Saved" since most call sites are a plain
 * edit-and-save; pass a more specific one (e.g. "Order marked paid") where
 * it's worth being precise. useOptionalToast (not useToast) so this still
 * works in an isolated unit test that renders the hook with no provider
 * tree around it — it just silently skips the toast in that case.
 *
 * Admin-only: the default toast, the fallback error and any English the
 * action sends back come out in the admin's language (admin.common and
 * admin.messages), so it needs the admin layout's messages around it.
 */
export function useAdminAction() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const toast = useOptionalToast();
  const t = useTranslations("admin.common");
  const message = useAdminMessage();

  function run(fn: () => Promise<ActionResult>, onSuccess?: () => void, successMessage = t("saved")) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await fn();
        if (!result.ok) {
          setError(message(result.error));
          return;
        }
        toast?.(successMessage, "success");
        onSuccess?.();
      } catch {
        setError(t("failed"));
      }
    });
  }

  return { pending, error, run, setError };
}
