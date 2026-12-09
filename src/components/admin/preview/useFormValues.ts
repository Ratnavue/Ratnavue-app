"use client";

import { useEffect, useState, type RefObject } from "react";

export interface FormValues {
  /** The field's value as it would be sent ("" when it isn't). */
  get(name: string): string;
  /** Every value sent under the name (ticked checkboxes). */
  all(name: string): string[];
}

type Snapshot = Record<string, string[]>;

function read(form: HTMLFormElement): Snapshot {
  const out: Snapshot = {};
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") (out[name] ??= []).push(value);
  }
  return out;
}

const wrap = (snap: Snapshot): FormValues => ({
  // The last one: a checkbox follows its hidden "false" stand-in.
  get: (name) => snap[name]?.at(-1) ?? "",
  all: (name) => snap[name] ?? [],
});

/** What a form would send right now, kept up to date as it's filled in: typing,
 * ticking, the searchable dropdowns (which announce a change on their hidden
 * select), and fields the form sets itself (hidden inputs, added rows). */
export function useFormValues(form: RefObject<HTMLFormElement | null>): FormValues {
  const [snap, setSnap] = useState<Snapshot>({});

  useEffect(() => {
    const el = form.current;
    if (!el) return;
    let frame = 0;
    let last = "";
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = read(el);
        const key = JSON.stringify(next);
        if (key === last) return;
        last = key;
        setSnap(next);
      });
    };
    update();
    el.addEventListener("input", update);
    el.addEventListener("change", update);
    const observer = new MutationObserver(update);
    observer.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["value", "checked", "disabled", "name"] });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("input", update);
      el.removeEventListener("change", update);
      observer.disconnect();
    };
  }, [form]);

  return wrap(snap);
}
