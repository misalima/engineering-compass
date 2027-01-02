"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setChecklistItemAction } from "@/app/(app)/path/actions";
import { setTopicStatusAction } from "@/app/(app)/path/actions";

export function PathChecklist({
  topicId,
  items,
  checkedItems,
  showMasterAction = false,
}: {
  topicId: string;
  items: { id: string; label: string }[];
  checkedItems: string[];
  showMasterAction?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const checked = new Set(checkedItems);
  const done = items.filter((item) => checked.has(item.id)).length;
  const pct = items.length ? (done / items.length) * 100 : 0;

  return (
    <div className="grid gap-3">
      <div className="check-prog">
        <span>
          {done}/{items.length} complete
        </span>
        <div className="meter" role="meter" aria-label="Checklist progress" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
          <span style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className="check">
        {items.map((item) => {
          const isChecked = checked.has(item.id);
          return (
            <li key={item.id} className={isChecked ? "on" : undefined}>
              <label>
                <input
                  type="checkbox"
                  className="box"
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
                <span>{item.label}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {showMasterAction ? (
        <div className="finish">
          <p>When every item is true, mark the topic mastered.</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending || done < items.length}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await setTopicStatusAction({
                  topicId,
                  status: "mastered",
                });
                if (!result.ok) setError(result.message);
                else router.refresh();
              });
            }}
          >
            Mark as mastered
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
