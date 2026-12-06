import "dotenv/config";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { fastStartMp4 } from "../src/lib/mp4-faststart";
const APPLY = process.argv.includes("--apply");
const p = new PrismaClient();
const s3 = new S3Client({ forcePathStyle: true, region: process.env.SUPABASE_STORAGE_REGION!, endpoint: process.env.SUPABASE_STORAGE_ENDPOINT!, credentials: { accessKeyId: process.env.SUPABASE_STORAGE_ACCESS_KEY_ID!, secretAccessKey: process.env.SUPABASE_STORAGE_SECRET_ACCESS_KEY! } });
function tops(b: Buffer) { const r: [string, number, number][] = []; let o = 0; while (o + 8 <= b.length) { const s = b.readUInt32BE(o); r.push([b.toString("latin1", o+4, o+8), o, s]); o += s; } return r; }
function offsets(b: Buffer, moovStart: number, moovSize: number) { const out: number[] = []; let i = moovStart; const end = moovStart + moovSize; while ((i = b.indexOf("stco", i + 1)) > 0 && i < end) { const n = b.readUInt32BE(i + 8); for (let k = 0; k < n; k++) out.push(b.readUInt32BE(i + 12 + k * 4)); } return out; }
const log: { id: string; oldUrl: string; newUrl: string }[] = [];
const assets = await p.mediaAsset.findMany({ where: { type: "VIDEO" }, select: { id: true, url: true } });
for (const a of assets) {
  const key = a.url.replace("/media/", "");
  const obj = await s3.send(new GetObjectCommand({ Bucket: "media", Key: key }));
  const orig = Buffer.from(await obj.Body!.transformToByteArray());
  const out = Buffer.from(await (await fastStartMp4(new Blob([orig], { type: "video/mp4" }))).arrayBuffer());
  const ot = tops(orig), nt = tops(out);
  const oMoov = ot.find(t => t[0] === "moov")!, nMoov = nt.find(t => t[0] === "moov")!;
  const oOff = offsets(orig, oMoov[1], oMoov[2]), nOff = offsets(out, nMoov[1], nMoov[2]);
  const okOrder = nt.findIndex(t => t[0] === "moov") < nt.findIndex(t => t[0] === "mdat");
  const okOffsets = oOff.length > 0 && oOff.length === nOff.length && oOff.every((o, i) => nOff[i] === o + oMoov[2] && (() => { const n = Math.min(64, oMoov[1] - o); return n > 0 && orig.subarray(o, o + n).equals(out.subarray(nOff[i], nOff[i] + n)); })());
  const ok = out.length === orig.length && okOrder && okOffsets && !orig.includes("co64");
  console.log(key, nt.map(t => t[0]).join(" "), "chunks", oOff.length, ok ? "OK" : "FAIL");
  if (!ok) continue;
  if (APPLY) {
    const newKey = `${randomUUID()}.mp4`;
    await s3.send(new PutObjectCommand({ Bucket: "media", Key: newKey, Body: out, ContentType: "video/mp4" }));
    await p.mediaAsset.update({ where: { id: a.id }, data: { url: `/media/${newKey}` } });
    log.push({ id: a.id, oldUrl: a.url, newUrl: `/media/${newKey}` });
    writeFileSync(process.argv[process.argv.length - 1], JSON.stringify(log, null, 2));
  }
}
await p.$disconnect();
