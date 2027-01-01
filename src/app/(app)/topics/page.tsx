import Link from "next/link";
import { MainContentContainer } from "@/components/layout/main-content-container";
import { PageHeader } from "@/components/ui/page-header";
import { getPathOverview } from "@/data/path";
import { topicHref } from "@/path/catalog";
import { PATH_STATUS_LABEL } from "@/path/types";

export const metadata = { title: "All topics" };

/** Optional flat list of every path topic. */
export default async function AllTopicsPage() {
  const { modules } = await getPathOverview();
  return (
    <MainContentContainer>
      <PageHeader
        title="All topics"
        description="The same linear path, as a flat list."
      />
      <ol className="grid gap-2">
        {modules.flatMap((module) =>
          module.topics.map((topic, index) => (
            <li key={topic.id}>
              <Link
                href={topicHref(topic.id)}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-3 hover:bg-surface-raised"
              >
                <span className="text-sm">
                  <span className="text-ink-muted">
                    {module.title} · {index + 1}.{" "}
                  </span>
                  {topic.title}
                </span>
                <span className="text-xs text-ink-muted">
                  {PATH_STATUS_LABEL[topic.status]}
                </span>
              </Link>
            </li>
          )),
        )}
      </ol>
    </MainContentContainer>
  );
}
