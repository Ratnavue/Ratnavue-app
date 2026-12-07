"use client";

import { deleteLotAction, deleteTradeSaleAction } from "@/actions/trade";
import { DeleteButton } from "@/components/admin/ledger/shared";

export function DeleteSale({ id, code }: { id: string; code: string }) {
  return <DeleteButton action={() => deleteTradeSaleAction(id)} message={`Delete sale ${code}, with its payments, expenses and the stones received on it? You can restore it from the recycle bin for 30 days.`} label="Delete sale" />;
}

export function DeleteLot({ id, code }: { id: string; code: string }) {
  return <DeleteButton action={() => deleteLotAction(id)} message={`Delete ${code}? You can restore it from the recycle bin for 30 days.`} label="Delete lot" />;
}
