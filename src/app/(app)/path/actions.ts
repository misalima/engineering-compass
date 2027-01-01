"use server";

import { unstable_rethrow } from "next/navigation";
import { setChecklistItem, setTopicStatus } from "@/data/path";
import { invalidateOwnerViews } from "@/data/invalidate";

export async function setTopicStatusAction(input: unknown) {
  try {
    await setTopicStatus(input);
    invalidateOwnerViews();
    return { ok: true as const, message: "Topic status saved." };
  } catch (error) {
    unstable_rethrow(error);
    return {
      ok: false as const,
      message: "Could not save topic status. Please try again.",
    };
  }
}

export async function setChecklistItemAction(input: unknown) {
  try {
    await setChecklistItem(input);
    invalidateOwnerViews();
    return { ok: true as const, message: "Checklist saved." };
  } catch (error) {
    unstable_rethrow(error);
    return {
      ok: false as const,
      message: "Could not save checklist item. Please try again.",
    };
  }
}
