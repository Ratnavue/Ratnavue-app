import { prisma } from "@/lib/prisma";

/** Variety, shape and clarity suggestions for the request form, from the master data. */
export async function requestSuggestions(): Promise<{ varieties: string[]; shapes: string[]; clarities: string[] }> {
  const [minerals, cuts, clarities] = await Promise.all([
    prisma.mineral.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true } }),
    prisma.cut.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true } }),
    prisma.clarityGrade.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true } }),
  ]);
  return { varieties: minerals.map((m) => m.name), shapes: cuts.map((c) => c.name), clarities: clarities.map((c) => c.name) };
}
