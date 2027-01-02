import "server-only";
import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";
import type { Db } from "./types";

const globalForDb = globalThis as unknown as {
  db?: Db;
  dbReady?: Promise<Db>;
};

// Standalone queries do not need a persistent WebSocket. Pool.connect() still
// uses WebSocket sessions for the interactive transactions in our repositories.
neonConfig.poolQueryViaFetch = true;

function createNeonDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return drizzle({
    client: new Pool({
      connectionString: url,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 10_000,
      maxLifetimeSeconds: 300,
    }),
    schema,
  });
}

/** Apply committed SQL migrations without drizzle-kit's migrator (Next bundles break its fs paths). */
async function applySqlMigrations(exec: (sql: string) => Promise<unknown>) {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const journalPath = path.join(process.cwd(), "drizzle/meta/_journal.json");
  const journal = JSON.parse(await fs.readFile(journalPath, "utf8")) as {
    entries: { tag: string }[];
  };
  for (const entry of journal.entries) {
    const file = path.join(process.cwd(), "drizzle", `${entry.tag}.sql`);
    const sql = await fs.readFile(file, "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) {
      const trimmed = statement.trim();
      if (trimmed) await exec(trimmed);
    }
  }
}

async function createPgliteDb(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const { seedStandard } = await import("./seed");
  const { seedGrowth } = await import("./seed-growth");
  const { STANDARD_V1_1 } = await import("@/standard");
  const client = new PGlite();
  await applySqlMigrations(async (sql) => {
    await client.exec(sql);
  });
  const db = drizzlePglite({ client, schema });
  const typed = db as unknown as Db;
  const { versionId } = await seedStandard(typed, STANDARD_V1_1);
  await seedGrowth(typed, versionId);
  return typed;
}

function shouldUsePglite() {
  return (
    process.env.DEV_USE_PGLITE === "1" && process.env.NODE_ENV !== "production"
  );
}

/** Sync accessor for an already-created Neon handle. Prefer `getDbAsync` in app code. */
export function getDb(): Db {
  if (shouldUsePglite()) {
    if (!globalForDb.db) {
      throw new Error(
        "PGlite database is not ready yet. Use getDbAsync()/ownerDb() first.",
      );
    }
    return globalForDb.db;
  }
  return (globalForDb.db ??= createNeonDb());
}

export async function getDbAsync(): Promise<Db> {
  if (globalForDb.db) return globalForDb.db;
  if (!globalForDb.dbReady) {
    globalForDb.dbReady = shouldUsePglite()
      ? createPgliteDb().then((db) => (globalForDb.db = db))
      : Promise.resolve((globalForDb.db = createNeonDb()));
  }
  return globalForDb.dbReady;
}
