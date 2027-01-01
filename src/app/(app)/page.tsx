import Link from "next/link";
import { MainContentContainer } from "@/components/layout/main-content-container";
import { PageHeader, Section } from "@/components/ui/page-header";
import { ProgressBar } from "@/components/ui/meter";
import { getPathOverview } from "@/data/path";
import { topicHref } from "@/path/catalog";
import { PATH_STATUS_LABEL } from "@/path/types";

export default async function PathPage() {
  const { modules, overall, nextTopic } = await getPathOverview();

  return (
    <MainContentContainer>
      <PageHeader
        title="Path"
        description="One linear study path. Master topics in order, then move on."
        aside={
          <div className="w-full max-w-xs">
            <p className="mb-2 text-xs text-ink-secondary">
              {overall.mastered}/{overall.total} topics mastered
            </p>
            <ProgressBar
              value={overall.mastered}
              total={overall.total}
              label="Overall path progress"
            />
          </div>
        }
      />

      <section
        className="border-l-[3px] border-accent bg-accent/[0.06] px-5 py-6 sm:px-8"
        aria-labelledby="next-step-heading"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-accent">
          Next step
        </p>
        {nextTopic ? (
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-ink-muted">{nextTopic.moduleTitle}</p>
              <h2
                id="next-step-heading"
                className="mt-1 font-display text-2xl font-medium tracking-tight"
              >
                {nextTopic.title}
              </h2>
              <p className="mt-2 max-w-[60ch] text-sm text-ink-secondary">
                {nextTopic.summary}
              </p>
              <p className="mt-2 text-xs text-ink-muted">
                {PATH_STATUS_LABEL[nextTopic.status]}
              </p>
            </div>
            <Link
              href={topicHref(nextTopic.id)}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-bold text-accent-ink hover:bg-accent-strong"
            >
              Continue
            </Link>
          </div>
        ) : (
          <div className="mt-3">
            <h2
              id="next-step-heading"
              className="font-display text-2xl font-medium tracking-tight"
            >
              Path complete
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Every topic is marked Mastered. Revisit any topic when you want to
              refresh.
            </p>
          </div>
        )}
      </section>

      {modules.map((module) => (
        <Section
          key={module.id}
          id={module.id}
          title={
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span>{module.title}</span>
              <span className="text-sm font-normal text-ink-muted">
                {module.progress.mastered}/{module.progress.total} mastered
              </span>
            </span>
          }
        >
          <p className="mb-4 max-w-[70ch] text-sm text-ink-secondary">
            {module.summary}
          </p>
          {module.note ? (
            <p className="mb-5 max-w-[70ch] border-l-2 border-line pl-3 text-sm text-ink-muted">
              {module.note}
            </p>
          ) : null}
          <div className="mb-5 max-w-sm">
            <ProgressBar
              value={module.progress.mastered}
              total={module.progress.total}
              label={`${module.title} progress`}
            />
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {module.topics.map((topic) => (
              <li key={topic.id}>
                <Link
                  href={topicHref(topic.id)}
                  className="block h-full rounded-[var(--radius-sm)] bg-surface-raised px-4 py-4 transition hover:bg-surface-active focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <p className="text-xs text-ink-muted">
                    {PATH_STATUS_LABEL[topic.status]}
                  </p>
                  <h3 className="mt-2 font-display text-base font-semibold tracking-tight">
                    {topic.title}
                  </h3>
                  <p className="mt-2 text-sm text-ink-secondary">
                    {topic.summary}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </MainContentContainer>
  );
}
