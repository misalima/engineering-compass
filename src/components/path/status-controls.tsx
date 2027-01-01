"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setTopicStatusAction } from "@/app/(app)/path/actions";
import { PATH_STATUS_LABEL, type PathTopicStatus } from "@/path/types";

const statuses: PathTopicStatus[] = ["not_started", "studying", "mastered"];

export function StatusControls({
  topicId,
  status,
}: {
  topicId: string;
  status: PathTopicStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="grid gap-2">
      <p className="text-xs text-ink-muted">Status</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Topic status">
        {statuses.map((value) => {
          const active = value === status;
          return (
            <button
              key={value}
              type="button"
              disabled={pending || active}
              className={`min-h-11 rounded-[var(--radius-sm)] px-3.5 text-sm transition ${
                active
                  ? "bg-accent font-bold text-accent-ink"
                  : "border border-line-strong text-ink hover:bg-surface-active"
              } disabled:opacity-60`}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const result = await setTopicStatusAction({
                    topicId,
                    status: value,
                  });
                  if (!result.ok) setError(result.message);
                  else router.refresh();
                });
              }}
            >
              {PATH_STATUS_LABEL[value]}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
