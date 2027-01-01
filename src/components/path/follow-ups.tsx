export function FollowUps({
  items,
}: {
  items: { question: string; answerOutline: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <ul className="grid gap-3">
      {items.map((item, index) => (
        <li key={`${index}-${item.question}`}>
          <details className="rounded-[var(--radius-sm)] bg-surface-raised px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-ink">
              {item.question}
            </summary>
            <div className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-ink-secondary whitespace-pre-wrap">
              {item.answerOutline}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
