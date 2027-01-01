"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setChecklistItemAction } from "@/app/(app)/path/actions";

export function PathChecklist({
  topicId,
  items,
  checkedItems,
}: {
  topicId: string;
  items: { id: string; label: string }[];
  checkedItems: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const checked = new Set(checkedItems);

  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {items.map((item) => {
          const isChecked = checked.has(item.id);
          return (
            <li key={item.id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] px-2 py-2 hover:bg-surface-raised">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={isChecked}
                  disabled={pending}
                  onChange={(event) => {
                    const next = event.target.checked;
                    setError(null);
                    startTransition(async () => {
                      const result = await setChecklistItemAction({
                        topicId,
                        itemId: item.id,
                        checked: next,
                      });
                      if (!result.ok) setError(result.message);
                      else router.refresh();
                    });
                  }}
                />
                <span className="text-sm leading-relaxed text-ink-secondary">
                  {item.label}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
