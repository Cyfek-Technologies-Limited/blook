import { apiRequest } from './api';

export type UploadPurpose = 'avatar' | 'cover' | 'post' | 'message';

type SignedUpload = {
  uploadUrl: string;
  publicUrl: string | null;
  expiresIn: number;
  headers?: Record<string, string>;
};

/** Uploads a file straight to Cloudflare R2 using a short-lived signed URL. */
export async function uploadMedia(file: File, purpose: UploadPurpose): Promise<string> {
  const signed = await apiRequest<SignedUpload>('/v1/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({ contentType: file.type, size: file.size, purpose }),
  });
  if (!signed.data.publicUrl) throw new Error('Media storage is not configured.');

  let response: Response;
  try {
    response = await fetch(signed.data.uploadUrl, {
      method: 'PUT',
      headers: signed.data.headers ?? { 'Content-Type': file.type },
      body: file,
    });
  } catch {
    throw new Error('Could not reach media storage. Check your connection and try again.');
  }
  if (!response.ok) throw new Error('The upload failed. Please try again.');
  return signed.data.publicUrl;
}
