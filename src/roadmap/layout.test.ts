import { expect, it } from "vitest";
import { LOCATION, ROADMAP_RELATIONS } from "./plan";
import { layoutRoadmap } from "./layout";

it.each([320, 700, 960])(
  "lays out real topics without overlaps or overflow at %ipx",
  (width) => {
    const graph = layoutRoadmap([...LOCATION.keys()], ROADMAP_RELATIONS, width);
    expect(graph.nodes).toHaveLength(92);
    for (const node of graph.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x + node.width).toBeLessThanOrEqual(width + 0.001);
      expect(node.y + node.height).toBeLessThanOrEqual(graph.height);
      for (const other of graph.nodes.filter((n) => n.code !== node.code)) {
        expect(
          node.x + node.width <= other.x ||
            other.x + other.width <= node.x ||
            node.y + node.height <= other.y ||
            other.y + other.height <= node.y,
        ).toBe(true);
      }
    }
    const byCode = new Map(graph.nodes.map((n) => [n.code, n]));
    for (const edge of graph.edges) {
      expect(edge.path).not.toMatch(/NaN|Infinity/);
      if (edge.kind !== "parallel")
        expect(byCode.get(edge.to)!.y).toBeGreaterThan(
          byCode.get(edge.from)!.y,
        );
    }
  },
);
it("preserves the distinction between partial requirements and parallel branches", () => {
  const graph = layoutRoadmap(
    [
      "topic.http-basics",
      "topic.network-transport",
      "topic.sql-queries",
      "topic.go-services",
    ],
    ROADMAP_RELATIONS,
    960,
  );
  expect(graph.edges.find((e) => e.from === "topic.sql-queries")?.kind).toBe(
    "conditional",
  );
  expect(
    graph.edges.find((e) => e.to === "topic.network-transport")?.kind,
  ).toBe("parallel");
  expect(graph.nodes.map((n) => n.code).sort()).toEqual(
    [
      "topic.http-basics",
      "topic.network-transport",
      "topic.sql-queries",
      "topic.go-services",
    ].sort(),
  );
  expect(layoutRoadmap([], ROADMAP_RELATIONS, 320).nodes).toEqual([]);
});
