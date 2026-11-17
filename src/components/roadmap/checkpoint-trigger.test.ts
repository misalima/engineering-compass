// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CheckpointTrigger } from "./checkpoint-trigger";
import { PROJECT_CHECKPOINTS } from "@/roadmap/checkpoints";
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
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = false;
    },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
it("opens optional project and communication suggestions without a completion or publication action", async () => {
  await act(async () =>
    root.render(
      createElement(CheckpointTrigger, {
        checkpoint: PROJECT_CHECKPOINTS[0],
        topics: new Map(),
      }),
    ),
  );
  const dialog = container.querySelector("dialog")!;
  expect(dialog.open).toBe(false);
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[data-checkpoint="first-cli"]')!
      .click(),
  );
  expect(dialog.open).toBe(true);
  expect(dialog.textContent).toContain("Check your result");
  expect(dialog.textContent).toContain("Explain what you learned");
  expect(dialog.textContent).toContain("blog post, a video or a private note");
  expect(dialog.textContent).toContain(
    "never complete a competency automatically",
  );
  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector('a[href="/projects"]')).not.toBeNull();
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Close checkpoint"]')!
      .click(),
  );
  expect(dialog.open).toBe(false);
});
