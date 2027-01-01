import "server-only";
import { eq } from "drizzle-orm";
import { pathTopicProgress } from "./schema";
import type { Db } from "./types";
import type { PathTopicStatus } from "@/path/types";

export type PathProgressRow = {
  topicId: string;
  status: PathTopicStatus;
  checkedItems: string[];
  updatedAt: Date;
};

export async function listPathProgress(db: Db): Promise<PathProgressRow[]> {
  const rows = await db.select().from(pathTopicProgress);
  return rows.map((row) => ({
    topicId: row.topicId,
    status: row.status,
    checkedItems: row.checkedItems ?? [],
    updatedAt: row.updatedAt,
  }));
}

export async function getPathProgress(
  db: Db,
  topicId: string,
): Promise<PathProgressRow | null> {
  const [row] = await db
    .select()
    .from(pathTopicProgress)
    .where(eq(pathTopicProgress.topicId, topicId))
    .limit(1);
  if (!row) return null;
  return {
    topicId: row.topicId,
    status: row.status,
    checkedItems: row.checkedItems ?? [],
    updatedAt: row.updatedAt,
  };
}

export async function upsertPathTopicStatus(
  db: Db,
  topicId: string,
  status: PathTopicStatus,
): Promise<PathProgressRow> {
  const now = new Date();
  const existing = await getPathProgress(db, topicId);
  if (!existing) {
    const [inserted] = await db
      .insert(pathTopicProgress)
      .values({
        topicId,
        status,
        checkedItems: [],
        updatedAt: now,
      })
      .returning();
    return {
      topicId: inserted.topicId,
      status: inserted.status,
      checkedItems: inserted.checkedItems ?? [],
      updatedAt: inserted.updatedAt,
    };
  }
  const [updated] = await db
    .update(pathTopicProgress)
    .set({ status, updatedAt: now })
    .where(eq(pathTopicProgress.topicId, topicId))
    .returning();
  return {
    topicId: updated.topicId,
    status: updated.status,
    checkedItems: updated.checkedItems ?? [],
    updatedAt: updated.updatedAt,
  };
}

export async function setPathChecklistItem(
  db: Db,
  topicId: string,
  itemId: string,
  checked: boolean,
): Promise<PathProgressRow> {
  const now = new Date();
  const existing = await getPathProgress(db, topicId);
  const current = new Set(existing?.checkedItems ?? []);
  if (checked) current.add(itemId);
  else current.delete(itemId);
  const checkedItems = [...current];

  if (!existing) {
    const [inserted] = await db
      .insert(pathTopicProgress)
      .values({
        topicId,
        status: "studying",
        checkedItems,
        updatedAt: now,
      })
      .returning();
    return {
      topicId: inserted.topicId,
      status: inserted.status,
      checkedItems: inserted.checkedItems ?? [],
      updatedAt: inserted.updatedAt,
    };
  }

  const [updated] = await db
    .update(pathTopicProgress)
    .set({
      checkedItems,
      updatedAt: now,
      // Checking an item implies active study unless already mastered.
      status: existing.status === "not_started" ? "studying" : existing.status,
    })
    .where(eq(pathTopicProgress.topicId, topicId))
    .returning();
  return {
    topicId: updated.topicId,
    status: updated.status,
    checkedItems: updated.checkedItems ?? [],
    updatedAt: updated.updatedAt,
  };
}
