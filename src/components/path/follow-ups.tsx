import { Markdown } from "@/components/markdown";

export function FollowUps({
  items,
}: {
  items: { question: string; answerOutline: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="fu">
      {items.map((item, index) => (
        <details key={`${index}-${item.question}`}>
          <summary>
            <span>{item.question}</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </summary>
          <div className="ans">
            <Markdown className="prose">{item.answerOutline}</Markdown>
          </div>
        </details>
      ))}
    </div>
  );
}
