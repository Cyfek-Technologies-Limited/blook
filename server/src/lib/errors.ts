import { Prisma } from "@/generated/prisma/client";
import { ZodError } from "zod";
import { fail } from "./api-response";
export function handleError(error: unknown) {
  if (error instanceof ZodError) return fail("Request validation failed", 422, "VALIDATION_ERROR", error.flatten());
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return fail("A record with these details already exists", 409, "CONFLICT");
    if (error.code === "P2025") return fail("The requested record was not found", 404, "NOT_FOUND");
    if (error.code === "P2003") return fail("This change conflicts with related records", 409, "RELATION_CONFLICT");
  }
  console.error("API request failed", error);
  return fail("Internal server error", 500, "INTERNAL_ERROR");
}
