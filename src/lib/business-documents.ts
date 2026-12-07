import { randomUUID } from "crypto";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ensureBucket } from "@/lib/media";
import { storageClient } from "@/lib/supabase";
import { DOCUMENT_FILE_TYPES, MAX_DOCUMENT_BYTES } from "@/lib/business-documents-shared";

// Legal papers, receipts and payment slips get a bucket of their own: the public /media/[filename] route
// serves anything in the media bucket to anyone who has the name, and it can't
// reach this one. Every caller must have checked for an ADMIN first.
const BUCKET = "business-documents";
const KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|jpg|png|webp)$/;

export async function createDocumentUpload(contentType: string, size: number): Promise<{ key: string; uploadUrl: string }> {
  const ext = Object.hasOwn(DOCUMENT_FILE_TYPES, contentType) ? DOCUMENT_FILE_TYPES[contentType] : null;
  if (!ext) throw new Error("Use a PDF, JPEG, PNG or WEBP file.");
  if (!(size > 0)) throw new Error("That file is empty.");
  if (size > MAX_DOCUMENT_BYTES) throw new Error("Files can be at most 20MB.");
  await ensureBucket(BUCKET);
  const key = `${randomUUID()}.${ext}`;
  const uploadUrl = await getSignedUrl(storageClient(), new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }), { expiresIn: 600 });
  return { key, uploadUrl };
}

/** Checks the browser's upload really arrived, before a document points at it. */
export async function checkDocumentUpload(key: string): Promise<void> {
  if (!KEY.test(key)) throw new Error("That upload isn't valid. Choose the file again.");
  const head = await storageClient().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
  if (!head.ContentLength) throw new Error("The upload didn't complete. Please try again.");
  if (head.ContentLength > MAX_DOCUMENT_BYTES) {
    await deleteDocumentFile(key);
    throw new Error("Files can be at most 20MB.");
  }
}

export async function deleteDocumentFile(key: string): Promise<void> {
  await storageClient().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

export async function readDocumentFile(key: string): Promise<Uint8Array> {
  const object = await storageClient().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  return object.Body!.transformToByteArray();
}

/** A link to the file that works for one minute. */
export async function documentReadUrl(key: string, fileName: string | null): Promise<string> {
  const ext = key.split(".").pop();
  const type = Object.keys(DOCUMENT_FILE_TYPES).find((t) => DOCUMENT_FILE_TYPES[t] === ext);
  return getSignedUrl(
    storageClient(),
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ResponseContentType: type,
      ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName || `document.${ext}`).replace(/['()*]/g, escape)}`,
    }),
    { expiresIn: 60 },
  );
}
