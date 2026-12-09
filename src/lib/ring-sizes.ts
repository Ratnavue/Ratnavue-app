// Ring sizes: the size guide's chart, and the inside diameter shown beside a
// ring's size on its page. Pure.

/** Inside diameter in mm for a US size, by the standard formula (US 7 = 17.3 mm). */
export const usSizeDiameter = (us: number) => 11.63 + 0.8128 * us;

export const RING_SIZES: { us: string; uk: string; eu: string; diameterMm: number; circumferenceMm: number }[] = [
  { us: "4", uk: "H", eu: "47" },
  { us: "5", uk: "J½", eu: "49" },
  { us: "6", uk: "L½", eu: "52" },
  { us: "7", uk: "N½", eu: "54" },
  { us: "8", uk: "P½", eu: "57" },
  { us: "9", uk: "R½", eu: "59" },
  { us: "10", uk: "T½", eu: "62" },
  { us: "11", uk: "V½", eu: "64" },
  { us: "12", uk: "X½", eu: "67" },
].map((row) => {
  const d = usSizeDiameter(Number(row.us));
  return { ...row, diameterMm: Math.round(d * 10) / 10, circumferenceMm: Math.round(d * Math.PI * 10) / 10 };
});

/** "7", "US 7", "7.5", "7½" or "7 US" → its inside diameter in mm (one
 * decimal); anything else, such as "Adjustable", → null. */
export function ringSizeDiameter(size: string | null | undefined): number | null {
  const m = size?.trim().match(/^(?:US\s*)?(\d{1,2})(\.5|½)?(?:\s*US)?$/i);
  if (!m) return null;
  const us = Number(m[1]) + (m[2] ? 0.5 : 0);
  if (us < 1 || us > 16) return null;
  return Math.round(usSizeDiameter(us) * 10) / 10;
}

/** The ring size as shown on the page: "7 (17.3 mm across)" when known. */
export function ringSizeLabel(size: string): string {
  const d = ringSizeDiameter(size);
  return d === null ? size : `${size} (${d} mm)`;
}
