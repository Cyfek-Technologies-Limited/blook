import "dotenv/config";
import { defineConfig } from "prisma/config";

const directUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED;
if (!directUrl) {
  throw new Error("Set DIRECT_URL or DATABASE_URL_UNPOOLED for Prisma migrations and generation.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: directUrl },
});
