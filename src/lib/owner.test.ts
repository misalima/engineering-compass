import { describe, expect, it } from "vitest";
import { isDevAuthBypass } from "./dev-bypass";
import { isOwnerGithubId, sessionIsOwner } from "./owner";

describe("isOwnerGithubId", () => {
  it("accepts only the configured owner", () => {
    expect(isOwnerGithubId("123", "123")).toBe(true);
    expect(isOwnerGithubId(123, "123")).toBe(true);
    expect(isOwnerGithubId("124", "123")).toBe(false);
  });

  it("fails closed when the owner is not configured or the id is missing", () => {
    expect(isOwnerGithubId("123", undefined)).toBe(false);
    expect(isOwnerGithubId("", "")).toBe(false);
    expect(isOwnerGithubId(undefined, "123")).toBe(false);
    expect(isOwnerGithubId(null, "123")).toBe(false);
  });
});

describe("isDevAuthBypass", () => {
  it("is only enabled outside production", () => {
    expect(isDevAuthBypass("1", "development")).toBe(true);
    expect(isDevAuthBypass("1", "production")).toBe(false);
    expect(isDevAuthBypass(undefined, "development")).toBe(false);
  });
});

describe("sessionIsOwner", () => {
  it("still requires a matching github id when bypass is off", () => {
    const previous = process.env.AUTH_DEV_BYPASS;
    delete process.env.AUTH_DEV_BYPASS;
    process.env.AUTH_OWNER_GITHUB_ID = "99";
    expect(sessionIsOwner({ githubId: "99" })).toBe(true);
    expect(sessionIsOwner({ githubId: "1" })).toBe(false);
    if (previous === undefined) delete process.env.AUTH_DEV_BYPASS;
    else process.env.AUTH_DEV_BYPASS = previous;
  });
});
