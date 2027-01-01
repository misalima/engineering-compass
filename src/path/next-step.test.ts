import { describe, expect, it } from "vitest";
import type { PathModule } from "./types";
import {
  moduleProgress,
  orderedTopicIds,
  overallProgress,
  selectNextStep,
} from "./next-step";

const modules: PathModule[] = [
  {
    id: "m1",
    title: "One",
    summary: "",
    topicIds: ["a", "b"],
  },
  {
    id: "m2",
    title: "Two",
    summary: "",
    topicIds: ["c"],
  },
];

describe("orderedTopicIds", () => {
  it("flattens modules in path order", () => {
    expect(orderedTopicIds(modules)).toEqual(["a", "b", "c"]);
  });
});

describe("selectNextStep", () => {
  it("returns the first topic when nothing is started", () => {
    expect(selectNextStep(modules, new Map())).toBe("a");
  });

  it("skips mastered topics and returns the first incomplete one", () => {
    expect(
      selectNextStep(
        modules,
        new Map([
          ["a", "mastered"],
          ["b", "studying"],
        ]),
      ),
    ).toBe("b");
  });

  it("treats missing progress as not started after a mastered topic", () => {
    expect(selectNextStep(modules, new Map([["a", "mastered"]]))).toBe("b");
  });

  it("returns null when every topic is mastered", () => {
    expect(
      selectNextStep(
        modules,
        new Map([
          ["a", "mastered"],
          ["b", "mastered"],
          ["c", "mastered"],
        ]),
      ),
    ).toBeNull();
  });
});

describe("progress helpers", () => {
  it("counts mastered topics per module and overall", () => {
    const progress = new Map<string, "not_started" | "studying" | "mastered">([
      ["a", "mastered"],
      ["b", "studying"],
      ["c", "mastered"],
    ]);
    expect(moduleProgress(modules[0], progress)).toEqual({
      mastered: 1,
      total: 2,
    });
    expect(overallProgress(modules, progress)).toEqual({
      mastered: 2,
      total: 3,
    });
  });
});
