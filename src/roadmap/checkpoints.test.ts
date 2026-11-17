import { expect, it } from "vitest";
import { GROWTH_CATALOG } from "@/growth/catalog";
import { PROJECT_CHECKPOINTS, checkpointPlacements } from "./checkpoints";
import { layoutRoadmap } from "./layout";
import { ROADMAP_RELATIONS } from "./plan";

const codes = GROWTH_CATALOG.topics.map((t) => t.code);
it("keeps project suggestions tied to real topics and separate from capability requirements", () => {
  expect(PROJECT_CHECKPOINTS).toHaveLength(6);
  expect(new Set(PROJECT_CHECKPOINTS.map((c) => c.id)).size).toBe(6);
  for (const checkpoint of PROJECT_CHECKPOINTS) {
    for (const code of [
      ...checkpoint.anchors,
      ...checkpoint.bases.map((b) => b.code),
    ])
      expect(codes).toContain(code);
    expect(checkpoint.project.verify.length).toBeGreaterThanOrEqual(2);
    expect(checkpoint.ideas).toHaveLength(2);
    expect(checkpoint.when.length).toBeGreaterThan(30);
  }
});
it.each([
  ["go", "topic.go-services"],
  ["typescript", "topic.node-services"],
  ["python", "topic.python-services"],
])(
  "uses the %s service route without duplicating checkpoints",
  (stack, anchor) => {
    const placements = checkpointPlacements(codes, stack);
    expect(placements).toHaveLength(6);
    expect(placements.find((p) => p.id === "first-api")?.anchor).toBe(anchor);
    expect(checkpointPlacements(["topic.api-contracts"], stack)).toEqual([
      { id: "first-api", anchor: "topic.api-contracts" },
    ]);
    expect(checkpointPlacements([], stack)).toEqual([]);
  },
);
it.each([288, 700, 960])(
  "places optional project branches without overlapping topic nodes at %ipx",
  (width) => {
    const graph = layoutRoadmap(
      codes,
      ROADMAP_RELATIONS,
      width,
      checkpointPlacements(codes, "go"),
    );
    expect(graph.nodes).toHaveLength(92);
    expect(graph.checkpoints).toHaveLength(6);
    const all = [...graph.nodes, ...graph.checkpoints];
    for (const item of all) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.x + item.width).toBeLessThanOrEqual(width + 0.001);
      expect(item.y + item.height).toBeLessThanOrEqual(graph.height);
      for (const other of all.filter((n) => n.code !== item.code))
        expect(
          item.x + item.width <= other.x ||
            other.x + other.width <= item.x ||
            item.y + item.height <= other.y ||
            other.y + other.height <= item.y,
        ).toBe(true);
    }
    for (const checkpoint of graph.checkpoints)
      expect(checkpoint.path).not.toMatch(/NaN|Infinity/);
    expect(
      graph.edges.every((e) => codes.includes(e.from) && codes.includes(e.to)),
    ).toBe(true);
  },
);
