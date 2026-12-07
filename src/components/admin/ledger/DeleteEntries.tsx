"use client";

import { deleteLotAction, deleteTradeSaleAction } from "@/actions/trade";
import { DeleteButton } from "@/components/admin/ledger/shared";

export function DeleteSale({ id, code }: { id: string; code: string }) {
  return <DeleteButton action={() => deleteTradeSaleAction(id)} message={`Delete sale ${code}, with its expenses and the stones received on it? This can't be undone.`} label="Delete sale" />;
}

export function DeleteLot({ id, code }: { id: string; code: string }) {
  return <DeleteButton action={() => deleteLotAction(id)} message={`Delete ${code}? This can't be undone.`} label="Delete lot" />;
}
