import type { RoadmapRelation } from "./plan";

export type MapNode = {
  code: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type MapCheckpoint = MapNode & { anchor: string; path: string };
export type MapEdge = {
  from: string;
  to: string;
  kind: RoadmapRelation["kind"];
  path: string;
};

/** Layer a partial-order graph, not one vertical dashboard column per domain. */
export function layoutRoadmap(
  codes: string[],
  relations: RoadmapRelation[],
  width: number,
  attachments: { id: string; anchor: string }[] = [],
) {
  const visible = new Set(codes);
  const links = relations.filter(
    (r) => visible.has(r.from) && visible.has(r.to),
  );
  const directed = links.filter((r) => r.kind !== "parallel");
  const rank = new Map<string, number>();
  function depth(code: string, visiting = new Set<string>()): number {
    if (rank.has(code)) return rank.get(code)!;
    // Defensive fallback for an invalid future plan. The published graph is checked by tests.
    if (visiting.has(code)) return 0;
    const next = new Set(visiting).add(code);
    const parents = directed.filter((r) => r.to === code);
    const result = parents.length
      ? Math.max(...parents.map((r) => depth(r.from, next) + 1))
      : 0;
    rank.set(code, result);
    return result;
  }
  codes.forEach((code) => depth(code));
  const columns = width < 620 ? 1 : width < 850 ? 2 : 3;
  const padding = columns === 1 ? 22 : 28;
  const nodeWidth = Math.min(
    242,
    (width - padding * 2 - (columns - 1) * 44) / columns,
  );
  const nodeHeight = 76;
  const step = 130;
  const nodes: MapNode[] = [];
  const checkpoints: MapCheckpoint[] = [];
  let row = 0;
  for (const level of [...new Set(rank.values())].sort((a, b) => a - b)) {
    const levelCodes = codes.filter((code) => rank.get(code) === level);
    // Put the main starting points first, with their parallel companions branching below.
    if (level === 0)
      levelCodes.sort(
        (a, b) =>
          directed.filter((r) => r.from === b).length -
          directed.filter((r) => r.from === a).length,
      );
    for (let offset = 0; offset < levelCodes.length; offset += columns) {
      const chunk = levelCodes.slice(offset, offset + columns);
      for (let i = 0; i < chunk.length; i++) {
        const x =
          chunk.length === 1
            ? (width - nodeWidth) / 2
            : padding +
              (i * (width - padding * 2 - nodeWidth)) / (chunk.length - 1);
        nodes.push({
          code: chunk[i],
          x,
          y: 88 + row * step,
          width: nodeWidth,
          height: nodeHeight,
        });
      }
      row++;
      // Optional practice milestones are leaves, never prerequisites for later topics.
      for (const attachment of attachments.filter((a) =>
        chunk.includes(a.anchor),
      )) {
        const anchor = nodes.find((n) => n.code === attachment.anchor)!;
        const checkpointWidth = Math.min(360, width - padding * 2);
        const x =
          columns === 1
            ? (width - checkpointWidth) / 2
            : anchor.x + anchor.width / 2 < width / 2
              ? width - padding - checkpointWidth
              : padding;
        const y = 88 + row * step;
        const sx = anchor.x + anchor.width / 2;
        const sy = anchor.y + anchor.height;
        const tx = x + checkpointWidth / 2;
        checkpoints.push({
          code: attachment.id,
          anchor: attachment.anchor,
          x,
          y,
          width: checkpointWidth,
          height: 64,
          path: `M ${sx} ${sy} V ${sy + 26} H ${tx} V ${y}`,
        });
        row++;
      }
    }
  }
  const byCode = new Map(nodes.map((n) => [n.code, n]));
  const edges: MapEdge[] = links.map((relation) => {
    const a = byCode.get(relation.from)!;
    const b = byCode.get(relation.to)!;
    const down = b.y >= a.y;
    const sx = a.x + a.width / 2;
    const sy = down ? a.y + a.height : a.y;
    const tx = b.x + b.width / 2;
    const ty = down ? b.y : b.y + b.height;
    // Different parent routes use separate channels, so crossing paths do not merge into false dependencies.
    const channel = codes.indexOf(relation.from) % 5;
    const gutter = 16 + channel * 4;
    const crossesCheckpoint = checkpoints.some(
      (c) =>
        c.y > Math.min(a.y, b.y) + nodeHeight &&
        c.y + c.height < Math.max(a.y, b.y),
    );
    const corridor = crossesCheckpoint
      ? sx < width / 2
        ? padding / 2
        : width - padding / 2
      : a.x + a.width + gutter < width - padding
        ? a.x + a.width + gutter
        : a.x - gutter;
    const short = Math.abs(a.y - b.y) <= step;
    const mid =
      relation.kind === "parallel"
        ? sy + (ty - sy) / 2 + (channel - 2) * 4
        : Math.min(sy + 18 + channel * 6, ty - 10);
    const path = short
      ? `M ${sx} ${sy} V ${mid} H ${tx} V ${ty}`
      : `M ${sx} ${sy} V ${sy + (down ? 18 + channel * 6 : -18 - channel * 6)} H ${corridor} V ${ty + (down ? -18 - channel * 6 : 18 + channel * 6)} H ${tx} V ${ty}`;
    return { ...relation, path };
  });
  const roots = nodes.filter((n) => !directed.some((r) => r.to === n.code));
  // A visual origin connects the independent routes, without adding curriculum prerequisites.
  const starts = roots.filter(
    (n) =>
      !links.some(
        (r) =>
          r.kind === "parallel" &&
          (r.from === n.code || r.to === n.code) &&
          (byCode.get(r.from === n.code ? r.to : r.from)?.y ?? 0) < n.y,
      ),
  );
  const origin = { x: width / 2, y: 25 };
  const startPaths = starts.map(
    (n) => `M ${origin.x} ${origin.y} V 55 H ${n.x + n.width / 2} V ${n.y}`,
  );
  return {
    width,
    height: Math.max(200, 88 + row * step),
    nodes,
    checkpoints,
    edges,
    startPaths,
    origin,
  };
}
