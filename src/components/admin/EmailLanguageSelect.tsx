import { useTranslations } from "next-intl";
import { Label, Select, FieldHint } from "@/components/ui/Field";
import { LANGUAGE_LABELS } from "@/lib/language-names";

/** "Email language" for an account an admin sets up: the welcome email is
 * written in it. From their first sign-in on, their emails follow the
 * language they use the site in (rememberLocale). Submits as "locale"
 * unless given another name; hint replaces the account wording. */
export function EmailLanguageSelect({ id, name = "locale", hint }: { id: string; name?: string; hint?: string }) {
  const t = useTranslations("admin.people.emailLanguage");
  return (
    <div>
      <Label htmlFor={id}>{t("label")}</Label>
      <Select id={id} name={name} defaultValue="en">
        {Object.entries(LANGUAGE_LABELS).map(([code, { name }]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </Select>
      <FieldHint>{hint ?? t("hint")}</FieldHint>
    </div>
  );
}
