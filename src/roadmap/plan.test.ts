import { describe, expect, it } from "vitest";
import { GROWTH_CATALOG } from "@/growth/catalog";
import { ROADMAP_TRACKS, ROADMAP_RELATIONS, LOCATION } from "./plan";

describe("published roadmap", () => {
  it("includes every existing topic exactly once and keeps language routes separate", () => {
    const codes = ROADMAP_TRACKS.flatMap((t) =>
      t.groups.flatMap((g) => g.topics.map((t) => t.code)),
    );
    expect(ROADMAP_TRACKS).toHaveLength(8);
    expect([...codes].sort()).toEqual(
      GROWTH_CATALOG.topics.map((t) => t.code).sort(),
    );
    expect(new Set(codes).size).toBe(codes.length);
    expect(LOCATION.size).toBe(92);
    const languages = ROADMAP_TRACKS[0].groups.filter((g) => g.stack);
    expect(languages.map((g) => g.stack).sort()).toEqual([
      "go",
      "python",
      "typescript",
    ]);
    for (const group of languages)
      expect(
        group.topics.every(
          (t) =>
            GROWTH_CATALOG.topics.find((c) => c.code === t.code)!.domainCode ===
            (
              {
                go: "domain.go",
                typescript: "domain.typescript-node-js",
                python: "domain.python",
              } as Record<string, string>
            )[group.stack!],
        ),
      ).toBe(true);
  });
  it("has valid directional bases without cycles, while parallel relations remain independent", () => {
    for (const relation of ROADMAP_RELATIONS) {
      expect(LOCATION.has(relation.from)).toBe(true);
      expect(LOCATION.has(relation.to)).toBe(true);
      expect(relation.from).not.toBe(relation.to);
      expect(relation.note.length).toBeGreaterThan(20);
    }
    const visiting = new Set<string>();
    const visited = new Set<string>();
    function visit(code: string) {
      expect(visiting.has(code), `cycle at ${code}`).toBe(false);
      if (visited.has(code)) return;
      visiting.add(code);
      ROADMAP_RELATIONS.filter(
        (r) => r.from === code && r.kind !== "parallel",
      ).forEach((r) => visit(r.to));
      visiting.delete(code);
      visited.add(code);
    }
    for (const code of LOCATION.keys()) visit(code);
    expect(
      ROADMAP_RELATIONS.find(
        (r) => r.from === "topic.sql-queries" && r.to === "topic.go-services",
      )?.kind,
    ).toBe("conditional");
    expect(
      ROADMAP_RELATIONS.find(
        (r) => r.from === "topic.test-isolation" && r.to === "topic.boundaries",
      )?.kind,
    ).toBe("parallel");
  });
});
