import Link from "next/link";
import { notFound } from "next/navigation";
import { MainContentContainer } from "@/components/layout/main-content-container";
import { PageHeader, Section } from "@/components/ui/page-header";
import { Markdown } from "@/components/markdown";
import { FollowUps } from "@/components/path/follow-ups";
import { PathChecklist } from "@/components/path/checklist";
import { ReadingSection } from "@/components/path/reading-section";
import { StatusControls } from "@/components/path/status-controls";
import { getPathTopic } from "@/data/path";
import { getTopic, listTopics, topicHref } from "@/path/catalog";
import { PATH_STATUS_LABEL } from "@/path/types";

export async function generateStaticParams() {
  return listTopics().map((topic) => ({ topicId: topic.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/path/[topicId]">) {
  const { topicId } = await params;
  try {
    return { title: getTopic(topicId).title };
  } catch {
    return { title: "Topic" };
  }
}

export default async function PathTopicPage({
  params,
}: PageProps<"/path/[topicId]">) {
  const { topicId } = await params;
  let data;
  try {
    data = await getPathTopic(topicId);
  } catch {
    notFound();
  }
  const { topic, status, checkedItems, previousId, nextId, moduleTitle } = data;

  return (
    <MainContentContainer>
      <PageHeader
        eyebrow={
          <Link href="/" className="hover:text-accent">
            Path · {moduleTitle}
          </Link>
        }
        title={topic.title}
        description={topic.summary}
        aside={<StatusControls topicId={topic.id} status={status} />}
      />

      <div className="flex flex-wrap items-center gap-3 text-sm text-ink-muted">
        <span>Current status: {PATH_STATUS_LABEL[status]}</span>
        {topic.status === "draft" ? (
          <span className="rounded-[var(--radius-sm)] border border-line px-2.5 py-1 text-xs text-ink-muted">
            Draft content, being researched
          </span>
        ) : null}
      </div>

      {topic.reading.trim() ? (
        <Section title="Reading">
          <ReadingSection reading={topic.reading} />
        </Section>
      ) : null}

      {topic.sources.length > 0 ? (
        <Section title="Sources">
          <ul className="grid gap-3">
            {topic.sources.map((source) => (
              <li key={`${source.url}-${source.title}`} className="text-sm">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent hover:text-accent-hover"
                >
                  {source.title}
                </a>
                <p className="text-ink-muted">
                  {source.author} · {source.type}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {topic.videos.length > 0 ? (
        <Section title="Videos">
          <ul className="grid gap-3">
            {topic.videos.map((video) => (
              <li key={`${video.url}-${video.title}`} className="text-sm">
                <a
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent hover:text-accent-hover"
                >
                  {video.title}
                </a>
                <p className="text-ink-muted">
                  {video.channel}
                  {video.duration ? ` · ${video.duration}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Interview question">
        <p className="text-base font-medium text-ink">
          {topic.interviewQuestion.question}
        </p>
        <div className="mt-5 grid gap-2">
          <h3 className="text-sm font-semibold text-ink">
            {topic.sourceQuestion != null ? "Dicas pra responder" : "Hints"}
          </h3>
          <Markdown>{topic.interviewQuestion.tips}</Markdown>
        </div>
      </Section>

      {topic.followUps.length > 0 ? (
        <Section title="Follow-ups">
          <p className="mb-4 text-sm text-ink-muted">
            Try answering first, then expand for an outline.
          </p>
          <FollowUps items={topic.followUps} />
        </Section>
      ) : null}

      {topic.exercise.trim() ? (
        <Section title="Exercise">
          <Markdown>{topic.exercise}</Markdown>
        </Section>
      ) : null}

      <Section title="Checklist">
        <p className="mb-4 text-sm text-ink-muted">
          Mark these when they are true. This is what “Mastered” means for this
          topic.
        </p>
        <PathChecklist
          topicId={topic.id}
          items={topic.checklist}
          checkedItems={checkedItems}
        />
      </Section>

      <nav
        className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
        aria-label="Topic navigation"
      >
        {previousId ? (
          <Link
            href={topicHref(previousId)}
            className="inline-flex min-h-11 items-center text-sm text-ink-secondary hover:text-accent"
          >
            ← Previous topic
          </Link>
        ) : (
          <span />
        )}
        {nextId ? (
          <Link
            href={topicHref(nextId)}
            className="inline-flex min-h-11 items-center text-sm text-ink-secondary hover:text-accent"
          >
            Next topic →
          </Link>
        ) : (
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm text-ink-secondary hover:text-accent"
          >
            Back to Path
          </Link>
        )}
      </nav>
    </MainContentContainer>
  );
}
