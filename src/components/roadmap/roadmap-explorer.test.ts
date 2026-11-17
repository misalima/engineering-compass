// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RoadmapExplorer } from "./roadmap-explorer";
import { GROWTH_CATALOG } from "@/growth/catalog";
vi.mock("@/app/(app)/topics/actions", () => ({
  setSubtopicStudiedAction: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => createElement("a", { href, ...props }, children),
}));
const topics = GROWTH_CATALOG.topics.map((t) => ({
  ...t,
  domainTitle: t.domainCode,
  independent: 0,
  abilities: t.competencyCodes.length,
  inTarget: true,
  studies: 0,
}));
let container: HTMLDivElement;
let root: Root;
let desktop = true;
beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  desktop = true;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  window.matchMedia = vi
    .fn()
    .mockImplementation(() => ({
      matches: desktop,
      addEventListener() {},
      removeEventListener() {},
    }));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
const button = (text: string) =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
    b.textContent?.trim().startsWith(text),
  )!;
async function render() {
  await act(async () =>
    root.render(
      createElement(RoadmapExplorer, {
        topics,
        completions: [],
        primaryStack: "go",
        focusCode: "topic.problem-solving",
      }),
    ),
  );
}
it("shows title-only map nodes, then preserves a selected topic across views", async () => {
  await render();
  const node = container.querySelector<HTMLButtonElement>(
    '[data-topic="topic.collections"]',
  )!;
  expect(node.textContent?.trim()).toBe("Collections and complexity");
  await act(async () => node.click());
  expect(container.querySelector("#roadmap-selected-title")?.textContent).toBe(
    "Collections and complexity",
  );
  await act(async () => button("List").click());
  expect(container.textContent).toContain("What to study");
  expect(container.textContent).toContain("0/9 studied");
  await act(async () => button("Roadmap").click());
  expect(
    container
      .querySelector<HTMLButtonElement>('[data-topic="topic.collections"]')
      ?.getAttribute("aria-pressed"),
  ).toBe("true");
});
it("defaults to List on mobile and remembers the chosen view after remounting", async () => {
  desktop = false;
  await render();
  expect(button("List").getAttribute("aria-pressed")).toBe("true");
  await act(async () => button("Roadmap").click());
  await act(async () => root.unmount());
  root = createRoot(container);
  await render();
  expect(button("Roadmap").getAttribute("aria-pressed")).toBe("true");
});
it("ignores corrupt saved preferences and keeps independent checklist headings unique", async () => {
  localStorage.setItem(
    "compass:roadmap:view:v1",
    '{"selected":"topic.unknown","tracks":["bad"],"expanded":"bad","view":"bad"}',
  );
  await render();
  expect(container.querySelector("#roadmap-selected-title")?.textContent).toBe(
    "Problem decomposition and control flow",
  );
  await act(async () => button("List").click());
  await act(async () =>
    button("Problem decomposition and control flow").click(),
  );
  await act(async () => button("Variable scope and how data changes").click());
  const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it("keeps every track accessible when three are already displayed", async () => {
  await render();
  const tools = button("Tools & environment");
  expect(tools.disabled).toBe(false);
  await act(async () => tools.click());
  expect(container.querySelectorAll("section[data-track]")).toHaveLength(3);
  expect(container.querySelector('[data-track="workflow"]')).not.toBeNull();
  expect(container.querySelector("#roadmap-selected-title")?.textContent).toBe("Terminal, paths and shell pipelines");
});
