"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type TransitionStartFunction } from "react";
import { beginBusy } from "@/lib/busy";

/** useTransition, with the loading overlay up while it runs. Never open a
 * confirm() inside it: ask first, then start. */
export function useBusyTransition(): [boolean, TransitionStartFunction] {
  const [pending, start] = useTransition();
  const startBusy = useCallback<TransitionStartFunction>((callback) => {
    const done = beginBusy();
    start(async () => {
      try {
        await callback();
      } finally {
        done();
      }
    });
  }, []);
  return [pending, startBusy];
}

/** useState for a hand-kept "saving" flag: the overlay is up while it's truthy. */
export function useBusyState<T>(initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState(initial);
  const done = useRef<(() => void) | null>(null);
  const set = useCallback((next: T) => {
    const finish = done.current;
    done.current = next ? beginBusy() : null;
    finish?.();
    setValue(next);
  }, []);
  useEffect(() => () => done.current?.(), []);
  return [value, set];
}

/** Keeps the overlay up while `active`. */
export function useBusy(active: boolean) {
  useEffect(() => (active ? beginBusy() : undefined), [active]);
}
