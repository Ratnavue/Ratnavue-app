// Moves an MP4/MOV's index (the `moov` box) ahead of its media data
// (`mdat`) — what ffmpeg calls "+faststart". Phones and most editors write
// moov last, so a browser can't start playing until it has fetched the
// file's tail with an extra Range round trip (slow, and flaky on iPhone).
// With moov first, playback starts after the first few KB.
//
// The media bytes are never read or copied: the result is a Blob built from
// slices of the input, so a 50MB video costs only its moov (tens of KB) in
// memory. Moving moov forward shifts every sample by moov's size, so the
// chunk offset tables (stco/co64) inside it are patched by that much.

interface Box {
  type: string;
  start: number;
  size: number;
}

// Boxes on the path from moov down to the chunk offset tables.
const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl"]);

async function readBytes(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

function boxType(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

/** Top-level boxes, reading only each 8–16 byte header. Null if the file
 * isn't a well-formed ISO-BMFF/QuickTime box sequence. */
async function topLevelBoxes(blob: Blob): Promise<Box[] | null> {
  const boxes: Box[] = [];
  let offset = 0;
  while (offset < blob.size) {
    if (blob.size - offset < 8) return null;
    const header = await readBytes(blob, offset, Math.min(offset + 16, blob.size));
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    let size = view.getUint32(0);
    if (size === 1) {
      if (header.length < 16) return null;
      size = Number(view.getBigUint64(8));
    } else if (size === 0) {
      size = blob.size - offset;
    }
    if (size < 8 || offset + size > blob.size) return null;
    boxes.push({ type: boxType(header, 4), start: offset, size });
    offset += size;
  }
  return boxes;
}

/** Adds `shift` to every chunk offset in moov, in place. Returns false if a
 * 32-bit stco entry would overflow (moving it would need converting the
 * table to co64, which isn't worth it for files under 4GB minus moov). */
function shiftChunkOffsets(moov: Uint8Array, shift: number): boolean {
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  const walk = (start: number, end: number): boolean => {
    let at = start;
    while (at + 8 <= end) {
      let size = view.getUint32(at);
      let headerSize = 8;
      if (size === 1) {
        size = Number(view.getBigUint64(at + 8));
        headerSize = 16;
      } else if (size === 0) {
        size = end - at;
      }
      if (size < headerSize || at + size > end) return false;
      const type = boxType(moov, at + 4);
      if (CONTAINERS.has(type)) {
        if (!walk(at + headerSize, at + size)) return false;
      } else if (type === "stco" || type === "co64") {
        // full box: version+flags (4), entry count (4), then entries
        const count = view.getUint32(at + headerSize + 4);
        const entries = at + headerSize + 8;
        const width = type === "stco" ? 4 : 8;
        if (entries + count * width > at + size) return false;
        for (let i = 0; i < count; i++) {
          const pos = entries + i * width;
          if (type === "stco") {
            const next = view.getUint32(pos) + shift;
            if (next > 0xffffffff) return false;
            view.setUint32(pos, next);
          } else {
            view.setBigUint64(pos, view.getBigUint64(pos) + BigInt(shift));
          }
        }
      }
      at += size;
    }
    return true;
  };
  return walk(8, moov.length);
}

/** Returns the file with moov moved ahead of mdat, or the input unchanged
 * when it is already fast-start, or isn't a layout this can safely rewrite
 * (fragmented, compressed moov, malformed). Never throws on bad input. */
export async function fastStartMp4(file: Blob): Promise<Blob> {
  try {
    const boxes = await topLevelBoxes(file);
    if (!boxes) return file;
    const moovIndex = boxes.findIndex((b) => b.type === "moov");
    const mdatIndex = boxes.findIndex((b) => b.type === "mdat");
    if (moovIndex === -1 || mdatIndex === -1 || moovIndex < mdatIndex) return file;
    if (boxes.some((b) => b.type === "moof")) return file;

    const moovBox = boxes[moovIndex];
    // A moov with a 64-bit size header would be >4GB: not a phone clip.
    const moov = await readBytes(file, moovBox.start, moovBox.start + moovBox.size);
    if (new DataView(moov.buffer).getUint32(0) !== moovBox.size) return file;
    if (containsType(moov, "cmov")) return file;

    // Everything between mdat's start and moov's start moves forward by
    // moov's size, which is what every chunk offset points into.
    if (!shiftChunkOffsets(moov, moovBox.size)) return file;

    const mdatStart = boxes[mdatIndex].start;
    return new Blob(
      [
        file.slice(0, mdatStart),
        moov as BlobPart,
        file.slice(mdatStart, moovBox.start),
        file.slice(moovBox.start + moovBox.size),
      ],
      { type: file.type },
    );
  } catch {
    return file;
  }
}

function containsType(bytes: Uint8Array, type: string): boolean {
  const codes = [...type].map((c) => c.charCodeAt(0));
  for (let i = 0; i + 4 <= bytes.length; i++) {
    if (bytes[i] === codes[0] && bytes[i + 1] === codes[1] && bytes[i + 2] === codes[2] && bytes[i + 3] === codes[3]) return true;
  }
  return false;
}
