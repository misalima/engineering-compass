import "server-only";
import { ownerDb } from "./auth";
import {
  getPathProgress,
  listPathProgress,
  setPathChecklistItem,
  upsertPathTopicStatus,
} from "@/db/path";
import { PATH_MODULES } from "@/path/modules";
import { getTopic, listTopics } from "@/path/catalog";
import {
  moduleProgress,
  overallProgress,
  selectNextStep,
} from "@/path/next-step";
import type { PathTopicStatus } from "@/path/types";
import { z } from "zod";

const statusSchema = z.enum(["not_started", "studying", "mastered"]);

export async function getPathOverview() {
  const db = await ownerDb();
  const rows = await listPathProgress(db);
  const progress = new Map(rows.map((row) => [row.topicId, row.status]));
  const nextTopicId = selectNextStep(PATH_MODULES, progress);
  const nextTopic = nextTopicId ? getTopic(nextTopicId) : null;
  return {
    modules: PATH_MODULES.map((module) => ({
      ...module,
      progress: moduleProgress(module, progress),
      topics: module.topicIds.map((id) => {
        const topic = getTopic(id);
        return {
          id,
          title: topic.title,
          summary: topic.summary,
          status: progress.get(id) ?? ("not_started" as PathTopicStatus),
        };
      }),
    })),
    overall: overallProgress(PATH_MODULES, progress),
    nextTopic: nextTopic
      ? {
          id: nextTopic.id,
          title: nextTopic.title,
          summary: nextTopic.summary,
          status: progress.get(nextTopic.id) ?? ("not_started" as PathTopicStatus),
          moduleTitle:
            PATH_MODULES.find((m) => m.id === nextTopic.moduleId)?.title ?? "",
        }
      : null,
    topics: listTopics(),
  };
}

export async function getPathTopic(topicId: string) {
  const topic = getTopic(topicId);
  const db = await ownerDb();
  const row = await getPathProgress(db, topicId);
  const ids = listTopics().map((t) => t.id);
  const index = ids.indexOf(topicId);
  return {
    topic,
    status: row?.status ?? ("not_started" as PathTopicStatus),
    checkedItems: row?.checkedItems ?? [],
    previousId: index > 0 ? ids[index - 1] : null,
    nextId: index >= 0 && index < ids.length - 1 ? ids[index + 1] : null,
    moduleTitle:
      PATH_MODULES.find((m) => m.id === topic.moduleId)?.title ?? "",
  };
}

export async function setTopicStatus(input: unknown) {
  const parsed = z
    .object({ topicId: z.string().min(1), status: statusSchema })
    .parse(input);
  getTopic(parsed.topicId);
  const db = await ownerDb();
  return upsertPathTopicStatus(db, parsed.topicId, parsed.status);
}

export async function setChecklistItem(input: unknown) {
  const parsed = z
    .object({
      topicId: z.string().min(1),
      itemId: z.string().min(1),
      checked: z.boolean(),
    })
    .parse(input);
  const topic = getTopic(parsed.topicId);
  if (!topic.checklist.some((item) => item.id === parsed.itemId)) {
    throw new Error(`Unknown checklist item: ${parsed.itemId}`);
  }
  const db = await ownerDb();
  return setPathChecklistItem(db, parsed.topicId, parsed.itemId, parsed.checked);
}
