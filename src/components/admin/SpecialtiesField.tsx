"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_SPECIALTIES, SUPPLIER_SPECIALTIES, cleanSpecialty, suggestSpecialties } from "@/lib/supplier-specialties";

/**
 * Tags for what a supplier deals in. Typing searches the ready-made list
 * and the tags other suppliers already have; Enter or a comma adds what's
 * typed as a tag of its own. Sent as one hidden field, a tag per line.
 */
export function SpecialtiesField({ name = "specialties", initial = [], known = [], inputId }: { name?: string; initial?: string[]; known?: string[]; inputId?: string }) {
  const t = useTranslations("admin.supplierTags");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [tags, setTags] = useState<string[]>(initial);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const pool = [...SUPPLIER_SPECIALTIES, ...known];
  const suggestions = suggestSpecialties(query, tags, pool);
  const typed = cleanSpecialty(query);
  const isNew = !!typed && !tags.some((x) => x.toLowerCase() === typed.toLowerCase()) && !pool.some((x) => x.toLowerCase() === typed.toLowerCase());
  // The rows of the list: suggestions, then "Add <typed>" when it's new.
  const rows = [...suggestions.map((tag) => ({ tag, add: false })), ...(isNew ? [{ tag: typed, add: true }] : [])];
  const current = Math.min(active, Math.max(0, rows.length - 1));
  const full = tags.length >= MAX_SPECIALTIES;

  function add(tag: string) {
    const clean = cleanSpecialty(tag);
    if (!clean || full || tags.some((x) => x.toLowerCase() === clean.toLowerCase())) return;
    setTags([...tags, clean]);
    setQuery("");
    setActive(0);
    input.current?.focus();
  }

  return (
    <div>
      <input type="hidden" name={name} value={tags.join("\n")} />
      <div
        className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2 py-1.5 focus-within:border-gold"
        onClick={() => input.current?.focus()}
      >
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-gold/15 py-0.5 pl-2.5 pr-1 text-xs text-charcoal">
            {tag}
            <button type="button" onClick={() => setTags(tags.filter((x) => x !== tag))} aria-label={t("remove", { tag })} className="rounded-full p-0.5 hover:bg-gold/25">
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          ref={input}
          id={inputId ?? `${id}-input`}
          role="combobox"
          aria-expanded={open && rows.length > 0}
          aria-controls={`${id}-list`}
          aria-label={t("label")}
          aria-activedescendant={open && rows[current] ? `${id}-opt-${current}` : undefined}
          value={query}
          disabled={full}
          placeholder={full ? t("full", { max: MAX_SPECIALTIES }) : tags.length ? t("addMore") : t("placeholder")}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((current + 1) % Math.max(1, rows.length));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((current - 1 + rows.length) % Math.max(1, rows.length));
            } else if (e.key === "Enter" || e.key === ",") {
              // Never submits the form: Enter here means "add this tag".
              e.preventDefault();
              if (open && rows[current] && query.trim()) add(rows[current].tag);
              else if (typed) add(typed);
            } else if (e.key === "Backspace" && !query && tags.length) {
              setTags(tags.slice(0, -1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="min-w-32 flex-1 bg-transparent py-1 text-sm text-charcoal outline-none placeholder:text-charcoal/45"
        />
      </div>
      {open && rows.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="relative z-10 mt-1 max-h-56 overflow-y-auto rounded-md border border-border-subtle bg-surface py-1 shadow-lg">
          {rows.map((row, i) => (
            <li
              key={`${row.add}-${row.tag}`}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === current}
              onMouseDown={(e) => {
                e.preventDefault();
                add(row.tag);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-charcoal", i === current && "bg-gold/10")}
            >
              {row.add ? (
                <>
                  <Plus size={13} aria-hidden className="text-gold-deep" />
                  {t("addCustom", { tag: row.tag })}
                </>
              ) : (
                row.tag
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-xs text-charcoal/60">{t("hint")}</p>
    </div>
  );
}
