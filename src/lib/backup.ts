import { Prisma } from "@prisma/client";
import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from "fflate";
import { prisma } from "@/lib/prisma";
import { readDocumentFile } from "@/lib/business-documents";

// A copy of the whole database, and the private files it points at, as one
// zip. Admin only.

// Sign-in secrets (a copy of these would let someone in), and counters that
// mean nothing later.
const LEFT_OUT = new Set(["Account", "Session", "VerificationToken", "PasswordResetToken", "RateLimitBucket", "IngestRun"]);
const SECRET_FIELDS = new Set(["passwordHash"]);

export const backupModels = () => Prisma.dmmf.datamodel.models.filter((m) => !LEFT_OUT.has(m.name));

type Reader = { findMany(args: { select: Record<string, true> }): Promise<Record<string, unknown>[]> };

async function readTable(model: Prisma.DMMF.Model): Promise<Record<string, unknown>[]> {
  const select = Object.fromEntries(model.fields.filter((f) => f.kind !== "object" && !SECRET_FIELDS.has(f.name)).map((f) => [f.name, true as const]));
  const key = `${model.name[0].toLowerCase()}${model.name.slice(1)}` as keyof typeof prisma;
  return (prisma[key] as unknown as Reader).findMany({ select });
}

const README = `Ratnavue backup

data/    Every table of the database, one JSON file each. Passwords and sign-in
         sessions are left out on purpose.
files/   Business documents, receipts, payment slips and the logo, under the
         names used in the data ("fileKey" and "logoKey").

Not included: product photos and videos, which stay in the store's media
storage.

Keep this somewhere safe. It holds your customers' details and your accounts.
There is no restore button: a developer can load these files back into the
database if it's ever needed.
`;

/** Streams it: each table and file is sent on before the next is read, so the
 * whole never has to fit in memory. Stops when the download is cancelled. */
export function backupStream(now = new Date()): ReadableStream<Uint8Array> {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  // Failures (a cancelled download) surface at the next `writer.ready`.
  const zip = new Zip((error, chunk) => void (error ? writer.abort(error) : writer.write(chunk)).catch(() => {}));
  const add = async (entry: ZipDeflate | ZipPassThrough, bytes: Uint8Array) => {
    entry.mtime = now;
    zip.add(entry);
    entry.push(bytes, true);
    await writer.ready;
  };
  const addText = (name: string, text: string) => add(new ZipDeflate(name, { level: 6 }), strToU8(text));

  async function write() {
    await addText("README.txt", README);
    const fileKeys = new Set<string>();
    const counts: Record<string, number> = {};
    for (const model of backupModels()) {
      const rows = await readTable(model);
      counts[model.name] = rows.length;
      for (const row of rows) {
        for (const key of [row.fileKey, row.logoKey, ...(Array.isArray(row.fileKeys) ? row.fileKeys : [])]) if (typeof key === "string") fileKeys.add(key);
      }
      await addText(`data/${model.name}.json`, JSON.stringify(rows, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 1));
    }
    const missing: string[] = [];
    for (const key of fileKeys) {
      const bytes = await readDocumentFile(key).catch((error) => {
        console.error(`Backup: could not read file ${key}:`, error);
        return null;
      });
      // Photos and PDFs are compressed already.
      if (bytes) await add(new ZipPassThrough(`files/${key}`), bytes);
      else missing.push(key);
    }
    // Written last: a backup without it was cut short.
    await addText("complete.json", JSON.stringify({ madeAt: now.toISOString(), rows: counts, files: fileKeys.size - missing.length, filesMissing: missing }, null, 1));
    zip.end();
    await writer.close();
  }
  write().catch((error) => {
    console.error("Backup stopped:", error);
    writer.abort(error).catch(() => {});
  });
  return readable;
}
