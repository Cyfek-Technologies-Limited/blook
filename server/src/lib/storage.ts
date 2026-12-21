import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env } from "./env";

const mimeExt: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "video/mp4": "mp4", "video/webm": "webm" };
const maxBytes: Record<string, number> = { "image/jpeg": 12_000_000, "image/png": 12_000_000, "image/webp": 12_000_000, "image/avif": 12_000_000, "video/mp4": 150_000_000, "video/webm": 150_000_000 };
function client() {
  if (!env.CLOUDFLARE_R2_ACCOUNT_ID || !env.CLOUDFLARE_R2_ACCESS_KEY_ID || !env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || !env.CLOUDFLARE_R2_BUCKET_NAME) throw new Error("Cloudflare R2 is not configured");
  return new S3Client({ region: "auto", endpoint: `https://${env.CLOUDFLARE_R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.CLOUDFLARE_R2_ACCESS_KEY_ID, secretAccessKey: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY } });
}
export async function createUploadUrl(input: { contentType: string; size: number; ownerId: string; purpose: string }) {
  const ext = mimeExt[input.contentType];
  if (!ext || input.size < 1 || input.size > maxBytes[input.contentType]) throw new Error("Unsupported media type or file size");
  if (!/^(avatar|cover|post|message)$/.test(input.purpose)) throw new Error("Unsupported upload purpose");
  const key = `${input.purpose}/${input.ownerId}/${randomUUID()}.${ext}`;
  const command = new PutObjectCommand({ Bucket: env.CLOUDFLARE_R2_BUCKET_NAME!, Key: key, ContentType: input.contentType, ContentLength: input.size });
  const uploadUrl = await getSignedUrl(client(), command, { expiresIn: 300 });
  const publicBase = env.CLOUDFLARE_R2_PUBLIC_URL?.replace(/\/$/, "");
  return { uploadUrl, key, publicUrl: publicBase ? `${publicBase}/${key}` : null, expiresIn: 300 };
}
