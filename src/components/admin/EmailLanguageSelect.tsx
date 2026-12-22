import { Label, Select, FieldHint } from "@/components/ui/Field";
import { LANGUAGE_LABELS } from "@/lib/language-names";

/** "Email language" for an account an admin sets up: the welcome email is
 * written in it. From their first sign-in on, their emails follow the
 * language they use the site in (rememberLocale). Submits as "locale". */
export function EmailLanguageSelect({ id }: { id: string }) {
  return (
    <div>
      <Label htmlFor={id}>Email language</Label>
      <Select id={id} name="locale" defaultValue="en">
        {Object.entries(LANGUAGE_LABELS).map(([code, { name }]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </Select>
      <FieldHint>The welcome email is written in this language. Once they sign in, their emails follow the language they use the site in.</FieldHint>
    </div>
  );
}
