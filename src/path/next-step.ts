import type { PathModule, PathTopicStatus } from "./types";

export type TopicProgressMap = ReadonlyMap<string, PathTopicStatus>;

/** Flatten modules into path order. */
export function orderedTopicIds(modules: readonly PathModule[]): string[] {
  return modules.flatMap((module) => module.topicIds);
}

/**
 * Next step = first topic in path order whose status is not `mastered`.
 * Missing progress is treated as `not_started`.
 */
export function selectNextStep(
  modules: readonly PathModule[],
  progress: TopicProgressMap,
): string | null {
  for (const topicId of orderedTopicIds(modules)) {
    const status = progress.get(topicId) ?? "not_started";
    if (status !== "mastered") return topicId;
  }
  return null;
}

export function moduleProgress(
  module: PathModule,
  progress: TopicProgressMap,
): { mastered: number; total: number } {
  const total = module.topicIds.length;
  const mastered = module.topicIds.filter(
    (id) => (progress.get(id) ?? "not_started") === "mastered",
  ).length;
  return { mastered, total };
}

export function overallProgress(
  modules: readonly PathModule[],
  progress: TopicProgressMap,
): { mastered: number; total: number } {
  const ids = orderedTopicIds(modules);
  const mastered = ids.filter(
    (id) => (progress.get(id) ?? "not_started") === "mastered",
  ).length;
  return { mastered, total: ids.length };
}
