import { NextResponse } from "next/server";
export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) { return NextResponse.json({ success: true, data, ...(meta ? { meta } : {}) }, { status }); }
export function fail(message: string, status = 400, code = "BAD_REQUEST", details?: unknown) { return NextResponse.json({ success: false, error: { code, message, ...(details ? { details } : {}) } }, { status }); }
export function pageMeta(nextCursor: string | null, hasMore: boolean) { return { nextCursor, hasMore }; }
