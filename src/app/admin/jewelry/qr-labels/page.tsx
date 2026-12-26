import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QrLabelSheet, parseIdsParam } from "@/components/admin/QrLabelSheet";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.catalog");
  return { title: t("jewelry.labelsTitle") };
}

export default async function JewelryQrLabelsPage({ searchParams }: PageProps<"/admin/jewelry/qr-labels">) {
  return <QrLabelSheet kind="jewelry" ids={parseIdsParam((await searchParams).ids)} />;
}
