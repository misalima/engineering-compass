import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import {
  getPathProgress,
  listPathProgress,
  setPathChecklistItem,
  upsertPathTopicStatus,
} from "./path";
import type { Db } from "./types";

let db: Db;

beforeAll(async () => {
  ({ db } = await createTestDb());
});

describe("path_topic_progress", () => {
  it("upserts status without touching legacy tables", async () => {
    const saved = await upsertPathTopicStatus(db, "go-safe-concurrency", "studying");
    expect(saved).toMatchObject({
      topicId: "go-safe-concurrency",
      status: "studying",
      checkedItems: [],
    });
    const again = await upsertPathTopicStatus(db, "go-safe-concurrency", "mastered");
    expect(again.status).toBe("mastered");
    expect(await getPathProgress(db, "go-safe-concurrency")).toMatchObject({
      status: "mastered",
    });
  });

  it("tracks checklist items and promotes not_started to studying", async () => {
    await setPathChecklistItem(db, "node-event-loop", "c1", true);
    const row = await getPathProgress(db, "node-event-loop");
    expect(row).toMatchObject({
      status: "studying",
      checkedItems: ["c1"],
    });
    await setPathChecklistItem(db, "node-event-loop", "c1", false);
    expect((await getPathProgress(db, "node-event-loop"))?.checkedItems).toEqual([]);
    expect(await listPathProgress(db)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ topicId: "go-safe-concurrency" }),
        expect.objectContaining({ topicId: "node-event-loop" }),
      ]),
    );
  });
});
