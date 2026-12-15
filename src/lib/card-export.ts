// Turns a rendered thank-you card into a full-resolution PNG or PDF, in the
// browser. The resolution follows the photo: the card is drawn big enough
// that the photo keeps every pixel it has, never less than 300 dpi on the
// chosen paper, and capped at what a browser canvas can hold.

import { CARD_WIDTH_MM, CARD_HEIGHT_MM, PAPER_SIZES, type PaperSize } from "@/lib/thank-you-cards-shared";

const CSS_PX_PER_MM = 96 / 25.4;
const MM_PER_INCH = 25.4;
/** Print floor: below this a printed card starts to look soft. */
export const MIN_PRINT_DPI = 300;
/** Widest export, in pixels — a browser canvas tops out around 16k a side,
 * and memory well before that. ~10000 × 7100 is ~70 megapixels. */
const MAX_EXPORT_WIDTH = 10000;

export interface ExportPlan {
  /** Device pixels per CSS pixel to render the card at. */
  pixelRatio: number;
  widthPx: number;
  heightPx: number;
  /** Resolution on the chosen paper. */
  dpi: number;
  /** The most the photo itself supports on that paper (null without a photo). */
  photoDpi: number | null;
  /** The export had to be smaller than the photo deserves (canvas limit). */
  capped: boolean;
}

/**
 * How big to render the card. `photo` is the image's own pixel size and
 * `photoBoxMm` the box it fills on the card (object-cover), both optional.
 */
export function planExport(paper: PaperSize, photo: { width: number; height: number } | null, photoBoxMm: { width: number; height: number } | null): ExportPlan {
  const cardCssWidth = CARD_WIDTH_MM * CSS_PX_PER_MM;
  const paperWidthIn = PAPER_SIZES[paper].widthMm / MM_PER_INCH;
  // The card fills the paper's width (every size has nearly its shape).
  const dpiRatio = (paperWidthIn * MIN_PRINT_DPI) / cardCssWidth;

  let photoRatio = 0;
  if (photo && photoBoxMm && photo.width > 0 && photo.height > 0) {
    const boxW = photoBoxMm.width * CSS_PX_PER_MM;
    const boxH = photoBoxMm.height * CSS_PX_PER_MM;
    // object-cover scales the photo by max(box/photo); undoing that keeps it 1:1.
    photoRatio = Math.min(photo.width / boxW, photo.height / boxH);
  }

  const wanted = Math.max(dpiRatio, photoRatio);
  const maxRatio = MAX_EXPORT_WIDTH / cardCssWidth;
  const pixelRatio = Math.min(wanted, maxRatio);
  const widthPx = Math.round(cardCssWidth * pixelRatio);
  const heightPx = Math.round(CARD_HEIGHT_MM * CSS_PX_PER_MM * pixelRatio);
  return {
    pixelRatio,
    widthPx,
    heightPx,
    dpi: Math.round(widthPx / paperWidthIn),
    photoDpi: photoRatio > 0 ? Math.round((cardCssWidth * photoRatio) / paperWidthIn) : null,
    capped: wanted > maxRatio,
  };
}

/** Renders the card element to a canvas at the planned size. */
export async function renderCard(node: HTMLElement, plan: ExportPlan, background: string): Promise<HTMLCanvasElement> {
  const { toCanvas } = await import("html-to-image");
  // Twice: the first pass warms the image and font cache, which html-to-image
  // otherwise sometimes misses on the very first render.
  const options = { pixelRatio: plan.pixelRatio, backgroundColor: background, cacheBust: false, style: { boxShadow: "none", margin: "0" } };
  await toCanvas(node, { ...options, pixelRatio: 1 });
  return toCanvas(node, options);
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The browser couldn't create the image — try a smaller paper size."))), type, quality));
}

// ---------- PNG with its print resolution recorded ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Adds a pHYs chunk so print and design software open the PNG at its real size. */
export function withPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Straight after IHDR: 8-byte signature + 25-byte IHDR chunk.
  const at = 33;
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, at), 0);
  out.set(chunk, at);
  out.set(png.subarray(at), at + chunk.length);
  return out;
}

export async function cardPng(canvas: HTMLCanvasElement, dpi: number): Promise<Blob> {
  const png = new Uint8Array(await (await toBlob(canvas, "image/png")).arrayBuffer());
  return new Blob([withPngDpi(png, dpi) as BlobPart], { type: "image/png" });
}

// ---------- PDF: one page, the paper's size, the card filling it ----------

/** A one-page PDF holding a JPEG, centred and filling the page. */
export function jpegPdf(jpeg: Uint8Array, imageWidth: number, imageHeight: number, pageWidthMm: number, pageHeightMm: number): Uint8Array {
  const pt = (mm: number) => (mm / MM_PER_INCH) * 72;
  const pageW = pt(pageWidthMm);
  const pageH = pt(pageHeightMm);
  const scale = Math.min(pageW / imageWidth, pageH / imageHeight);
  const drawW = imageWidth * scale;
  const drawH = imageHeight * scale;
  const x = (pageW - drawW) / 2;
  const y = (pageH - drawH) / 2;
  const n = (v: number) => v.toFixed(3);
  const content = `q ${n(drawW)} 0 0 ${n(drawH)} ${n(x)} ${n(y)} cm /Im0 Do Q`;

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (p: Uint8Array | string) => {
    const bytes = typeof p === "string" ? enc.encode(p) : p;
    parts.push(bytes);
    length += bytes.length;
  };
  const obj = (body: () => void) => {
    offsets.push(length);
    push(`${offsets.length} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(() => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(() => push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  obj(() => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pageW)} ${n(pageH)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`));
  obj(() => push(`<< /Length ${enc.encode(content).length} >>\nstream\n${content}\nendstream`));
  obj(() => {
    push(`<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push("\nendstream");
  });
  const xref = length;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function cardPdf(canvas: HTMLCanvasElement, paper: PaperSize): Promise<Blob> {
  // Highest JPEG quality: print shops take it, and it keeps the file sane at 70 MP.
  const jpeg = new Uint8Array(await (await toBlob(canvas, "image/jpeg", 0.97)).arrayBuffer());
  const { widthMm, heightMm } = PAPER_SIZES[paper];
  return new Blob([jpegPdf(jpeg, canvas.width, canvas.height, widthMm, heightMm) as BlobPart], { type: "application/pdf" });
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------- Printing the card alone ----------

/** A standalone page holding just the card, scaled to fill one sheet of the paper. */
export function cardPrintHtml(node: HTMLElement, paper: PaperSize): string {
  const { widthMm, heightMm } = PAPER_SIZES[paper];
  // Fit the sheet both ways (sizes differ by a hair in shape), centred.
  const scale = Math.min(widthMm / CARD_WIDTH_MM, heightMm / CARD_HEIGHT_MM);
  const left = (widthMm - CARD_WIDTH_MM * scale) / 2;
  const top = (heightMm - CARD_HEIGHT_MM * scale) / 2;
  // The site's own styles and fonts (next/font puts its font variables on <html>).
  const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((n) => n.outerHTML).join("");
  return `<!doctype html><html class="${document.documentElement.className}"><head><meta charset="utf-8">${styles}<style>
@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; width: ${widthMm}mm; height: ${heightMm}mm; overflow: hidden; }
#card { position: absolute; left: ${left.toFixed(3)}mm; top: ${top.toFixed(3)}mm; width: ${CARD_WIDTH_MM}mm; height: ${CARD_HEIGHT_MM}mm; transform: scale(${scale}); transform-origin: top left; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style></head><body><div id="card">${node.outerHTML}</div></body></html>`;
}

/** Opens the print dialog for just the card — one sheet, nothing else from the page. */
export async function printCard(node: HTMLElement, paper: PaperSize): Promise<void> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(cardPrintHtml(node, paper));
  doc.close();

  // Wait for styles, fonts and the full-size photo before printing.
  await Promise.all(
    [...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((link) =>
      link.sheet ? Promise.resolve() : new Promise((resolve) => { link.onload = link.onerror = resolve; }),
    ),
  );
  await doc.fonts.ready;
  await Promise.all([...doc.images].map((img) => img.decode().catch(() => undefined)));

  const win = frame.contentWindow!;
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup, { once: true });
  win.focus();
  win.print();
  // Some browsers never fire afterprint; don't leave the frame behind.
  setTimeout(() => frame.isConnected && frame.remove(), 120_000);
}
