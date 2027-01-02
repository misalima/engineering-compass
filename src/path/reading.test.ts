import { describe, expect, it } from "vitest";
import { readingChapters } from "./reading";

describe("readingChapters", () => {
  it("extracts unique ## headings as TOC entries", () => {
    expect(
      readingChapters(`# Title

## Why it matters

text

## Practice

more

## Why it matters
`),
    ).toEqual([
      { id: "why-it-matters", title: "Why it matters" },
      { id: "practice", title: "Practice" },
      { id: "why-it-matters-2", title: "Why it matters" },
    ]);
  });

  it("returns an empty list when there are no chapter headings", () => {
    expect(readingChapters("Just a short draft paragraph.")).toEqual([]);
  });
});
