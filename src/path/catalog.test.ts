import { describe, expect, it } from "vitest";
import { getTopic, listTopics } from "./catalog";
import { PATH_MODULES } from "./modules";
import { orderedTopicIds } from "./next-step";

describe("path catalog", () => {
  it("lists every module topic exactly once in path order", () => {
    const ids = listTopics().map((topic) => topic.id);
    expect(ids).toEqual(orderedTopicIds(PATH_MODULES));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps Q4 in Nest module right after the event loop topic", () => {
    const nest = PATH_MODULES.find((module) => module.id === "node-nestjs");
    expect(nest?.topicIds.slice(0, 2)).toEqual([
      "node-event-loop",
      "nestjs-di-scopes-lifecycle",
    ]);
    expect(getTopic("nestjs-di-scopes-lifecycle").sourceQuestion).toBe(4);
  });

  it("ships topics with interview content and a bounded checklist", () => {
    for (const topic of listTopics()) {
      expect(["draft", "researched"]).toContain(topic.status);
      expect(topic.reading.trim().length).toBeGreaterThan(0);
      expect(topic.interviewQuestion.question.trim().length).toBeGreaterThan(0);
      expect(topic.checklist.length).toBeGreaterThanOrEqual(3);
      expect(topic.checklist.length).toBeLessThanOrEqual(8);
      if (topic.status === "draft") {
        expect(topic.sources).toEqual([]);
        expect(topic.videos).toEqual([]);
        expect(topic.followUps).toEqual([]);
      }
    }
    const q4 = getTopic("nestjs-di-scopes-lifecycle");
    expect(q4.status).toBe("researched");
    expect(q4.interviewQuestion.tips.length).toBeGreaterThan(0);
  });
});
