"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setTopicStatusAction } from "@/app/(app)/path/actions";
import { PATH_STATUS_LABEL, type PathTopicStatus } from "@/path/types";

const statuses: PathTopicStatus[] = ["not_started", "studying", "mastered"];

export function StatusControls({
  topicId,
  status,
  className,
}: {
  topicId: string;
  status: PathTopicStatus;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className={className} style={{ marginLeft: "auto" }}>
      <div className="seg" role="group" aria-label="Topic status">
        {statuses.map((value) => {
          const active = value === status;
          return (
            <button
              key={value}
              type="button"
              disabled={pending}
              aria-pressed={active}
              onClick={() => {
                if (active) return;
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
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
