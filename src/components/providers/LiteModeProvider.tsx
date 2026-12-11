"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { LITE_COOKIE, LITE_COOKIE_MAX_AGE_SECONDS, type LiteChoice } from "@/lib/lite-mode-shared";

interface LiteMode {
  lite: boolean;
  /** null until the visitor picks, so a phone gets offered it once. */
  choice: LiteChoice | null;
  setLite: (on: boolean) => void;
}

const LiteModeContext = createContext<LiteMode>({ lite: false, choice: null, setLite: () => {} });

export function useLiteMode(): LiteMode {
  return useContext(LiteModeContext);
}

export function LiteModeProvider({ initialChoice, children }: { initialChoice: LiteChoice | null; children: React.ReactNode }) {
  const router = useRouter();
  const [choice, setChoice] = useState(initialChoice);

  const setLite = useCallback(
    (on: boolean) => {
      const next: LiteChoice = on ? "on" : "off";
      document.cookie = `${LITE_COOKIE}=${next}; path=/; max-age=${LITE_COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
      // The CSS side takes effect at once; the refresh re-renders the server
      // parts (effects, decoration) for the new choice.
      if (on) document.documentElement.dataset.lite = "";
      else delete document.documentElement.dataset.lite;
      setChoice(next);
      router.refresh();
    },
    [router],
  );

  return <LiteModeContext.Provider value={{ lite: choice === "on", choice, setLite }}>{children}</LiteModeContext.Provider>;
}
