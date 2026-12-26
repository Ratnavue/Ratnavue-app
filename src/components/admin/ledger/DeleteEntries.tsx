"use client";

import { useTranslations } from "next-intl";
import { deleteLotAction, deleteTradeSaleAction } from "@/actions/trade";
import { DeleteButton } from "@/components/admin/ledger/shared";

export function DeleteSale({ id, code }: { id: string; code: string }) {
  const t = useTranslations("admin.ledger.common");
  return <DeleteButton action={() => deleteTradeSaleAction(id)} message={t("deleteSaleConfirm", { code })} label={t("deleteSale")} />;
}

export function DeleteLot({ id, code }: { id: string; code: string }) {
  const t = useTranslations("admin.ledger.common");
  return <DeleteButton action={() => deleteLotAction(id)} message={t("deleteLotConfirm", { code })} label={t("deleteLot")} />;
}
