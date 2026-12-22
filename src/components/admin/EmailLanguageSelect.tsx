import { Label, Select, FieldHint } from "@/components/ui/Field";
import { LANGUAGE_LABELS } from "@/lib/language-names";

/** "Email language" for an account an admin sets up: the welcome email is
 * written in it, and so are their emails until they pick a language on
 * the site themselves. Submits as "locale". */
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
      <FieldHint>The welcome email and their later emails are written in this language, until they choose one on the site.</FieldHint>
    </div>
  );
}
