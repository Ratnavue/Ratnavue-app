import { describe, expect, it } from "vitest";
import { fastStartMp4 } from "./mp4-faststart";

function box(type: string, ...payload: Uint8Array[]): Uint8Array {
  const length = 8 + payload.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(length);
  new DataView(out.buffer).setUint32(0, length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  let at = 8;
  for (const p of payload) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function stco(offsets: number[]): Uint8Array {
  const body = new Uint8Array(8 + offsets.length * 4);
  const view = new DataView(body.buffer);
  view.setUint32(4, offsets.length);
  offsets.forEach((o, i) => view.setUint32(8 + i * 4, o));
  return box("stco", body);
}

function moovWith(offsets: number[]): Uint8Array {
  return box("moov", box("mvhd", new Uint8Array(12)), box("trak", box("mdia", box("minf", box("stbl", stco(offsets))))));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const typeAt = (b: Uint8Array, at: number) => String.fromCharCode(...b.slice(at + 4, at + 8));

describe("fastStartMp4", () => {
  // ftyp(16) + mdat(8 header + 6 samples) + moov at the end
  const ftyp = box("ftyp", new Uint8Array(8));
  const samples = new Uint8Array([1, 2, 3, 4, 5, 6]);
  const mdat = box("mdat", samples);
  const sampleStart = ftyp.length + 8;

  it("moves moov ahead of mdat and shifts chunk offsets by moov's size", async () => {
    const moov = moovWith([sampleStart, sampleStart + 3]);
    const input = new Blob([concat(ftyp, mdat, moov) as BlobPart], { type: "video/mp4" });

    const out = await bytes(await fastStartMp4(input));

    expect(out.length).toBe(input.size);
    expect(typeAt(out, 0)).toBe("ftyp");
    expect(typeAt(out, ftyp.length)).toBe("moov");
    expect(typeAt(out, ftyp.length + moov.length)).toBe("mdat");
    const view = new DataView(out.buffer);
    const stcoAt = ftyp.length + moov.length - 8; // the stco's two 4-byte entries end moov
    const first = view.getUint32(stcoAt);
    const second = view.getUint32(stcoAt + 4);
    expect(out.slice(first, first + 3)).toEqual(new Uint8Array([1, 2, 3]));
    expect(out.slice(second, second + 3)).toEqual(new Uint8Array([4, 5, 6]));
  });

  it("leaves an already fast-start file untouched", async () => {
    const moov = moovWith([0]);
    const input = new Blob([concat(ftyp, moov, mdat) as BlobPart]);
    expect(await fastStartMp4(input)).toBe(input);
  });

  it("leaves a malformed file untouched", async () => {
    const input = new Blob([new Uint8Array([0, 0, 0, 99, 1, 2, 3, 4, 5])]);
    expect(await fastStartMp4(input)).toBe(input);
  });
});
