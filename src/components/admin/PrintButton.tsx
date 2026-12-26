"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";

/** print:hidden so it vanishes from the actual printed/PDF output — it has
 * no reason to exist on paper, only on screen as the trigger. */
export function PrintButton() {
  const t = useTranslations("admin.common");
  return (
    <Button type="button" variant="gold" className="print:hidden" onClick={() => window.print()}>
      <Printer size={16} /> {t("print")}
    </Button>
  );
}
