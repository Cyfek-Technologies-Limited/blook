import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { fail } from "@/lib/api-response";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { Params } from "@/modules/api";

type DomainHandler = (params: Params) => Promise<Response | undefined>;

/** Bind a feature handler to one App Router endpoint and centralize API errors/rate limits. */
export function bindApi(handler: DomainHandler, segments: string[] = []) {
  return async (request: Request, context?: { params: Promise<Record<string, string | string[]>> | Record<string, string | string[]> }) => {
    try {
      const routeParams = context ? await context.params : {};
      const resolvedSegments = segments.flatMap((segment) => {
        const catchAll = /^\[\.\.\.([\w]+)\]$/.exec(segment);
        if (catchAll) {
          const value = routeParams[catchAll[1]];
          if (Array.isArray(value)) return value;
          return value ? [value] : [];
        }
        const match = /^\[([\w]+)\]$/.exec(segment);
        if (!match) return [segment];
        const value = routeParams[match[1]];
        return [Array.isArray(value) ? value.join("/") : value ?? segment];
      });
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        const result = await enforceRateLimit(`${ip}:${resolvedSegments[0] ?? "root"}`, 60);
        if (!result.allowed) return fail("Too many requests. Try again shortly.", 429, "RATE_LIMITED", { retryAfterSeconds: result.retryAfterSeconds });
      }
      return (await handler({ request, segments: resolvedSegments })) ?? fail("Route not found", 404, "NOT_FOUND");
    } catch (error) {
      if (error instanceof z.ZodError) {
        const issue = error.issues[0];
        const field = issue?.path?.map(String).join(".");
        return fail(issue ? `${field ? `${field}: ` : ""}${issue.message}` : "Request validation failed", 422, "VALIDATION_ERROR", error.flatten());
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") return fail("This record already exists", 409, "CONFLICT");
        if (error.code === "P2025") return fail("Record not found", 404, "NOT_FOUND");
        if (error.code === "P2003") return fail("This change conflicts with related records", 409, "RELATION_CONFLICT");
      }
      console.error("API request failed", error);
      return fail("Internal server error", 500, "INTERNAL_ERROR");
    }
  };
}
