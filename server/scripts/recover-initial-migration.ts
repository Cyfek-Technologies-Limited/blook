import { execFileSync } from "node:child_process";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";

const migrationName = "20261221000000_init";
const expectedTables = [
  "User",
  "Account",
  "Session",
  "Verification",
  "Vendor",
  "VendorLocation",
  "VendorStaff",
  "Category",
  "Service",
  "Post",
  "PostMedia",
  "PostLike",
  "Comment",
  "SavedPost",
  "Follow",
  "Booking",
  "BookingHold",
  "BusinessHour",
  "StaffHour",
  "AvailabilityException",
  "Payment",
  "Review",
  "Conversation",
  "ConversationParticipant",
  "Message",
  "Notification",
  "Report",
  "RateLimit",
  "WebhookEvent",
  "PlatformSetting",
];

const databaseUrl =
  process.env.DIRECT_URL ??
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "A database connection URL is required to recover Prisma migration state."
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: databaseUrl }),
});

async function recoverFailedMigration() {
  const migrationTable = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('public."_prisma_migrations"') IS NOT NULL AS exists
  `;
  if (!migrationTable[0]?.exists) return;

  const failures = await prisma.$queryRaw<Array<{ logs: string | null }>>`
    SELECT logs
    FROM "_prisma_migrations"
    WHERE migration_name = ${migrationName}
      AND finished_at IS NULL
      AND rolled_back_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1
  `;
  const failureLog = failures[0]?.logs ?? "";

  // This one-time recovery only applies to the known duplicate-index failure.
  if (
    !failureLog.includes('relation "User_username_key" already exists') ||
    !failureLog.includes("42P07")
  ) {
    return;
  }

  const tables = await Promise.all(
    expectedTables.map(async (name) => {
      const [result] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
      SELECT to_regclass(format('%I.%I', 'public', ${name}::text)) IS NOT NULL AS exists
    `;
      return { name, exists: Boolean(result?.exists) };
    })
  );

  const missingTables = tables
    .filter((table) => !table.exists)
    .map((table) => table.name);
  const usernameIndex = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('public."User_username_key"') IS NOT NULL AS exists
  `;

  if (missingTables.length > 0 || !usernameIndex[0]?.exists) {
    throw new Error(
      `The failed initial migration is incomplete (missing tables: ${
        missingTables.join(", ") || "none"
      }). ` + "Refusing to mark it as applied."
    );
  }

  console.info(
    `Reconciling the completed ${migrationName} migration after its duplicate-index failure.`
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "resolve",
      "--applied",
      migrationName,
    ],
    { stdio: "inherit", env: process.env }
  );
}

async function main() {
  try {
    await recoverFailedMigration();
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Prisma migration recovery failed", error);
  process.exitCode = 1;
});
