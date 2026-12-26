"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { CheckCircle2 } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/Field";
import { cn } from "@/lib/utils";
import { PHONE_COUNTRIES, cleanLocalNumber, flagOf, isCountryCode, normalizePhone, splitPhone } from "@/lib/phone";

/**
 * A phone number: the country's calling code picked from a list, then the
 * number the way it's said locally — a leading 0 is dropped as you type, and
 * a pasted "+44 …" picks its country by itself. What the form sends (in a
 * hidden input called `name`) is the whole number, +94771234567. A number
 * that can't be right for the country stops the form being sent.
 */
export function PhoneField({ id, name, defaultValue, required = false, onValue }: { id: string; name?: string; defaultValue?: string | null; required?: boolean; /** For a field outside a form: told the whole number each time it changes. */ onValue?: (value: string) => void }) {
  const t = useTranslations("admin.phone");
  const locale = useLocale();
  const start = splitPhone(defaultValue);
  const [country, setCountry] = useState<CountryCode>(start.country);
  const [national, setNational] = useState(start.national);
  const [touched, setTouched] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  const names = useMemo(() => {
    let display: Intl.DisplayNames | null = null;
    try {
      display = new Intl.DisplayNames([locale, "en"], { type: "region" });
    } catch {
      display = null;
    }
    return PHONE_COUNTRIES.map((c) => ({ ...c, name: display?.of(c.code) ?? c.code })).sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);
  const countryName = names.find((c) => c.code === country)?.name ?? country;
  const dial = PHONE_COUNTRIES.find((c) => c.code === country)?.dial ?? "";

  const full = national ? normalizePhone(national, country) : null;
  const invalid = !!national && !full;
  const value = full ?? (national ? `+${dial}${national.replace(/\D/g, "")}` : "");
  const report = useRef(onValue);
  useEffect(() => {
    report.current = onValue;
  });
  const reported = useRef(value);
  useEffect(() => {
    if (reported.current === value) return;
    reported.current = value;
    report.current?.(value);
  }, [value]);

  // The browser's own check, so the form can't be sent with a wrong number.
  useEffect(() => {
    box.current?.setCustomValidity(invalid ? t("invalid", { country: countryName }) : "");
  }, [invalid, countryName, t]);

  function type(value: string) {
    const trimmed = value.trim();
    // A whole international number: take its country from it.
    if (/^(\+|00)/.test(trimmed)) {
      const parsed = parsePhoneNumberFromString(trimmed.replace(/^00/, "+"));
      if (parsed?.country) {
        setCountry(parsed.country);
        setNational(parsed.nationalNumber);
        return;
      }
      const digits = trimmed.replace(/^(\+|00)/, "").replace(/\D/g, "");
      const byCode = PHONE_COUNTRIES.filter((c) => digits.startsWith(c.dial)).sort((a, b) => b.dial.length - a.dial.length)[0];
      if (byCode) {
        // Several countries share +1, +7, +44…: keep the one picked if it's among them.
        if (PHONE_COUNTRIES.find((c) => c.code === country)?.dial !== byCode.dial) setCountry(byCode.code);
        setNational(cleanLocalNumber(digits.slice(byCode.dial.length)));
        return;
      }
    }
    setNational(cleanLocalNumber(value));
  }

  return (
    <div>
      <div className="flex gap-2">
        {/* Narrow when closed (flag and code only), so the number keeps the room; the list shows full names. */}
        <div className="w-[6.75rem] shrink-0">
          <Select
            aria-label={t("country")}
            title={countryName}
            closedLabel={`${flagOf(country)} +${PHONE_COUNTRIES.find((c) => c.code === country)?.dial ?? ""}`}
            listClassName="w-72 max-w-[80vw]"
            value={country}
            onChange={(e) => {
              if (isCountryCode(e.target.value)) setCountry(e.target.value);
            }}
          >
            {names.map((c) => (
              <option key={c.code} value={c.code}>{`${flagOf(c.code)} +${c.dial} ${c.name}`}</option>
            ))}
          </Select>
        </div>
        <Input
          ref={box}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required={required}
          value={national}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={t("placeholder")}
          aria-invalid={invalid && touched ? true : undefined}
          aria-describedby={`${id}-status`}
          className={cn("min-w-0 flex-1 tabular-nums", invalid && touched && "border-red-400 focus:border-red-500 focus:ring-red-200")}
        />
      </div>
      {name && <input type="hidden" name={name} value={value} />}
      <p id={`${id}-status`} aria-live="polite" className="mt-1 min-h-4 text-xs">
        {full ? (
          <span className="inline-flex items-center gap-1 text-emerald-700">
            <CheckCircle2 size={12} aria-hidden /> {parsePhoneNumberFromString(full)?.formatInternational()}
          </span>
        ) : invalid && touched ? (
          <span className="text-red-700">{t("invalid", { country: countryName })}</span>
        ) : null}
      </p>
    </div>
  );
}


/** "WhatsApp (optional)", with the hint that it can be left blank when it's the phone number. */
export function WhatsAppLabel({ htmlFor }: { htmlFor: string }) {
  const t = useTranslations("admin.phone");
  return (
    // One line, like the labels beside it: a long hint is cut short (in full on hover).
    <Label htmlFor={htmlFor} title={`${t("whatsapp")} · ${t("whatsappHint")}`} className="flex min-w-0 gap-1">
      <span className="shrink-0">{t("whatsapp")}</span>
      <span className="truncate font-normal normal-case tracking-normal text-charcoal/55">· {t("whatsappHint")}</span>
    </Label>
  );
}
