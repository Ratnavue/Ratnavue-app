import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QrLabelSheet, parseIdsParam } from "@/components/admin/QrLabelSheet";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.catalog");
  return { title: t("gems.labelsTitle") };
}

export default async function GemstoneQrLabelsPage({ searchParams }: PageProps<"/admin/gems/qr-labels">) {
  return <QrLabelSheet kind="gemstone" ids={parseIdsParam((await searchParams).ids)} />;
}
