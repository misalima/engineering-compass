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
  orderedTopicIds,
  overallProgress,
  selectNextStep,
} from "@/path/next-step";
import { readingChapters } from "@/path/reading";
import type { PathTopicStatus } from "@/path/types";
import { z } from "zod";

const statusSchema = z.enum(["not_started", "studying", "mastered"]);

export async function getPathOverview() {
  const db = await ownerDb();
  const rows = await listPathProgress(db);
  const progress = new Map(rows.map((row) => [row.topicId, row.status]));
  const checkedByTopic = new Map(rows.map((row) => [row.topicId, row.checkedItems]));
  const nextTopicId = selectNextStep(PATH_MODULES, progress);
  const nextTopic = nextTopicId ? getTopic(nextTopicId) : null;
  const allIds = orderedTopicIds(PATH_MODULES);
  const currentIndex = nextTopicId
    ? allIds.indexOf(nextTopicId)
    : allIds.length > 0
      ? allIds.length - 1
      : -1;

  let globalIndex = 0;
  const modules = PATH_MODULES.map((module, moduleIndex) => ({
    ...module,
    moduleNumber: moduleIndex + 1,
    progress: moduleProgress(module, progress),
    topics: module.topicIds.map((id) => {
      globalIndex += 1;
      const topic = getTopic(id);
      return {
        id,
        index: globalIndex,
        title: topic.title,
        summary: topic.summary,
        status: progress.get(id) ?? ("not_started" as PathTopicStatus),
      };
    }),
  }));

  return {
    modules,
    moduleCount: PATH_MODULES.length,
    overall: overallProgress(PATH_MODULES, progress),
    currentTopicIndex: currentIndex >= 0 ? currentIndex + 1 : 0,
    nextTopic: nextTopic
      ? {
          id: nextTopic.id,
          title: nextTopic.title,
          summary: nextTopic.summary,
          status: progress.get(nextTopic.id) ?? ("not_started" as PathTopicStatus),
          moduleTitle:
            PATH_MODULES.find((m) => m.id === nextTopic.moduleId)?.title ?? "",
          moduleNumber:
            PATH_MODULES.findIndex((m) => m.id === nextTopic.moduleId) + 1,
          chapterCount: readingChapters(nextTopic.reading).length,
          checklistTotal: nextTopic.checklist.length,
          checklistDone: (checkedByTopic.get(nextTopic.id) ?? []).length,
          index: currentIndex + 1,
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
  const moduleIndex = PATH_MODULES.findIndex((m) => m.id === topic.moduleId);
  const pathModule = PATH_MODULES[moduleIndex];
  const previousId = index > 0 ? ids[index - 1] : null;
  const nextId = index >= 0 && index < ids.length - 1 ? ids[index + 1] : null;
  return {
    topic,
    status: row?.status ?? ("not_started" as PathTopicStatus),
    checkedItems: row?.checkedItems ?? [],
    previousId,
    nextId,
    previousTitle: previousId ? getTopic(previousId).title : null,
    nextTitle: nextId ? getTopic(nextId).title : null,
    moduleTitle: pathModule?.title ?? "",
    moduleNumber: moduleIndex + 1,
    moduleCount: PATH_MODULES.length,
    topicIndex: index + 1,
    topicTotal: ids.length,
    chapters: readingChapters(topic.reading),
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
