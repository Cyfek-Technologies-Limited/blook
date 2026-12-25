const API_PREFIX = '/api/backend';

type ApiEnvelope<T> = { success: true; data: T; meta?: { nextCursor: string | null; hasMore: boolean } } | { success: false; error: { message: string; code: string } };

export type FeedPost = {
  id: string;
  caption?: string | null;
  vendor?: { id: string; slug: string; businessName: string; profileImage?: string | null };
  service?: { name: string; price: number; currency: string } | null;
  category?: { name: string; slug: string };
  template?: { id?: string; name: string } | null;
  media?: { mediaUrl: string; thumbnailUrl?: string | null; mediaType?: "IMAGE" | "VIDEO"; width?: number | null; height?: number | null }[];
  location?: { city?: string; state?: string } | null;
  _count?: { likes: number; comments: number };
  likes?: { id: string }[];
  saves?: { id: string }[];
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<{ data: T; meta?: { nextCursor: string | null; hasMore: boolean } }> {
  const response = await fetch(`${API_PREFIX}${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
  const result = await response.json().catch(() => null) as ApiEnvelope<T> | null;
  if (!response.ok || !result?.success) {
    const error = result && !result.success ? result.error : undefined;
    throw new ApiError(error?.message ?? `Request failed (${response.status})`, response.status, error?.code);
  }
  return { data: result.data, ...('meta' in result && result.meta ? { meta: result.meta } : {}) };
}

export function postSlug(category: string) {
  return category.toLowerCase().replace(/\s+/g, '-');
}
