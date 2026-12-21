import { NextRequest, NextResponse } from "next/server";
import { cors } from "./lib/cors";
import { allowedOrigins } from "./lib/env";
export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && !allowedOrigins.includes(origin) && !["GET", "HEAD", "OPTIONS"].includes(request.method)) return cors(request, NextResponse.json({ success: false, error: { code: "ORIGIN_NOT_ALLOWED", message: "Origin is not allowed" } }, { status: 403 }));
  if (request.method === "OPTIONS") return cors(request, new NextResponse(null, { status: 204 }));
  return cors(request, NextResponse.next());
}
export const config = { matcher: ["/api/:path*"] };
