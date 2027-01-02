import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { getDbAsync } from "@/db/client";
import { isDevAuthBypass } from "@/lib/dev-bypass";
import { sessionIsOwner } from "@/lib/owner";

const DEV_SESSION = {
  user: { name: "Dev Owner", email: "dev@localhost" },
  githubId: "dev-bypass",
  expires: "2099-01-01T00:00:00.000Z",
};

export const requireOwner = cache(async () => {
  if (isDevAuthBypass()) return DEV_SESSION;
  const session = await auth();
  if (!sessionIsOwner(session)) redirect("/login");
  return session!;
});

/** The only way to get a database handle: the owner check always runs first. */
export const ownerDb = cache(async () => {
  await requireOwner();
  return getDbAsync();
});
