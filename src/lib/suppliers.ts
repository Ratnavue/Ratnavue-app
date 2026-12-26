import { prisma } from "@/lib/prisma";

/** Every speciality tag given to a supplier so far, most used first, for suggestions and filters. */
export async function getKnownSpecialties(): Promise<{ tag: string; count: number }[]> {
  const rows = await prisma.supplier.findMany({ select: { specialties: true } });
  const counts = new Map<string, { tag: string; count: number }>();
  for (const tag of rows.flatMap((r) => r.specialties)) {
    const key = tag.toLowerCase();
    const entry = counts.get(key) ?? { tag, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
