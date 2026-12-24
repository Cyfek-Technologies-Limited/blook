import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env } from "./env";
import { r2PublicBaseUrl } from "./media-url";

const MEDIA_TYPES = {
  "image/jpeg": { extension: "jpg", maxBytes: 12_000_000 },
  "image/png": { extension: "png", maxBytes: 12_000_000 },
  "image/webp": { extension: "webp", maxBytes: 12_000_000 },
  "image/avif": { extension: "avif", maxBytes: 12_000_000 },
  "video/mp4": { extension: "mp4", maxBytes: 150_000_000 },
  "video/webm": { extension: "webm", maxBytes: 150_000_000 },
} as const;

export const UPLOAD_PURPOSES = ["avatar", "cover", "post", "message"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

const UPLOAD_URL_TTL_SECONDS = 300;

export type StorageErrorCode = "STORAGE_NOT_CONFIGURED" | "UNSUPPORTED_MEDIA_TYPE" | "UPLOAD_TOO_LARGE" | "INVALID_UPLOAD_PURPOSE";

export class StorageError extends Error {
  constructor(readonly code: StorageErrorCode, readonly status: number, message: string) {
    super(message);
    this.name = "StorageError";
  }
}

type R2Storage = { client: S3Client; bucketName: string; publicBaseUrl: string };
let cachedStorage: R2Storage | null = null;

function storage(): R2Storage {
  if (cachedStorage) return cachedStorage;
  const accountId = env.CLOUDFLARE_R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = env.CLOUDFLARE_R2_BUCKET_NAME?.trim();
  const rawPublicUrl = env.CLOUDFLARE_R2_PUBLIC_URL?.trim();
  const publicBaseUrl = r2PublicBaseUrl();
  const missing = [
    !accountId && "CLOUDFLARE_R2_ACCOUNT_ID",
    !accessKeyId && "CLOUDFLARE_R2_ACCESS_KEY_ID",
    !secretAccessKey && "CLOUDFLARE_R2_SECRET_ACCESS_KEY",
    !bucketName && "CLOUDFLARE_R2_BUCKET_NAME",
    !rawPublicUrl && "CLOUDFLARE_R2_PUBLIC_URL",
    rawPublicUrl && !publicBaseUrl && "CLOUDFLARE_R2_PUBLIC_URL (must be the bucket's public r2.dev or custom-domain URL, not the S3 API endpoint)",
  ].filter((name): name is string => Boolean(name));
  if (missing.length || !accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicBaseUrl) {
    console.error("[storage] Cloudflare R2 is not configured; missing:", missing.join(", "));
    throw new StorageError("STORAGE_NOT_CONFIGURED", 503, "Media storage is not configured");
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    // The SDK otherwise adds an empty-body CRC32 checksum to presigned PUT URLs, which R2 rejects for real uploads.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  cachedStorage = { client, bucketName, publicBaseUrl };
  return cachedStorage;
}

export function isStorageConfigured() {
  try {
    storage();
    return true;
  } catch {
    return false;
  }
}

export async function createUploadUrl(input: { contentType: string; size: number; ownerId: string; purpose: UploadPurpose }) {
  const media = MEDIA_TYPES[input.contentType as keyof typeof MEDIA_TYPES];
  if (!media) throw new StorageError("UNSUPPORTED_MEDIA_TYPE", 415, "Unsupported media type");
  if (!Number.isInteger(input.size) || input.size < 1) throw new StorageError("UNSUPPORTED_MEDIA_TYPE", 422, "Invalid file size");
  if (input.size > media.maxBytes) throw new StorageError("UPLOAD_TOO_LARGE", 413, `Files must be ${Math.floor(media.maxBytes / 1_000_000)} MB or smaller`);
  if (!UPLOAD_PURPOSES.includes(input.purpose)) throw new StorageError("INVALID_UPLOAD_PURPOSE", 422, "Unsupported upload purpose");

  const { client, bucketName, publicBaseUrl } = storage();
  const key = `${input.purpose}/${input.ownerId}/${randomUUID()}.${media.extension}`;
  const command = new PutObjectCommand({ Bucket: bucketName, Key: key, ContentType: input.contentType, ContentLength: input.size });
  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: UPLOAD_URL_TTL_SECONDS,
    signableHeaders: new Set(["content-type"]),
  });
  return {
    uploadUrl,
    key,
    publicUrl: `${publicBaseUrl}/${key}`,
    expiresIn: UPLOAD_URL_TTL_SECONDS,
    headers: { "Content-Type": input.contentType },
  };
}
