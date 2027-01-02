import Link from "next/link";
import { getPathOverview } from "@/data/path";
import { topicHref } from "@/path/catalog";
import { PATH_STATUS_LABEL } from "@/path/types";

export default async function PathPage() {
  const { modules, overall, nextTopic, currentTopicIndex, moduleCount } =
    await getPathOverview();
  const progressPct = overall.total
    ? (overall.mastered / overall.total) * 100
    : 0;

  return (
    <main className="wrap">
      <div className="path-head">
        <div>
          <h1>Path</h1>
          <p>One linear study path. Master topics in order, then move on.</p>
        </div>
        <div className="overall">
          <div className="row">
            <span>
              <b>{overall.mastered}</b> of {overall.total} mastered
            </span>
            <span>
              Topic {currentTopicIndex || overall.total} of {overall.total}
            </span>
          </div>
          <div
            className="meter"
            role="meter"
            aria-label="Overall path progress"
            aria-valuemin={0}
            aria-valuemax={overall.total}
            aria-valuenow={overall.mastered}
          >
            <span style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      <section className="next" aria-labelledby="ns">
        {nextTopic ? (
          <>
            <div>
              <div className="kicker">
                Next step{" "}
                <span>
                  Module {nextTopic.moduleNumber} of {moduleCount},{" "}
                  {nextTopic.moduleTitle}
                </span>
              </div>
              <h2 id="ns">{nextTopic.title}</h2>
              <p className="sum">{nextTopic.summary}</p>
              <div className="meta">
                <span
                  className={
                    nextTopic.status === "studying"
                      ? "st studying"
                      : nextTopic.status === "mastered"
                        ? "st done"
                        : "st next"
                  }
                >
                  {PATH_STATUS_LABEL[nextTopic.status]}
                </span>
                {nextTopic.chapterCount > 0 ? (
                  <span>
                    {nextTopic.chapterCount} chapter
                    {nextTopic.chapterCount === 1 ? "" : "s"}
                  </span>
                ) : null}
                <span>
                  Checklist {nextTopic.checklistDone}/{nextTopic.checklistTotal}
                </span>
              </div>
            </div>
            <div className="actions">
              <Link className="btn btn-primary" href={topicHref(nextTopic.id)}>
                Continue reading
              </Link>
            </div>
          </>
        ) : (
          <div>
            <div className="kicker">Path complete</div>
            <h2 id="ns">Every topic is mastered</h2>
            <p className="sum">
              Revisit any topic when you want to refresh.
            </p>
          </div>
        )}
      </section>

      <div className="modules">
        {modules.map((module) => (
          <section key={module.id} className="module" id={module.id}>
            <div className="module-h">
              <span className="num">{module.moduleNumber}</span>
              <h2>{module.title}</h2>
              <span className="prog">
                {module.progress.mastered}/{module.progress.total} mastered
              </span>
            </div>
            <p className="module-sum">{module.summary}</p>
            {module.note ? <p className="module-note">{module.note}</p> : null}
            <ol className="tlist">
              {module.topics.map((topic) => {
                const current = nextTopic?.id === topic.id;
                const done = topic.status === "mastered";
                const cls = done ? "done" : current ? "current" : "notstarted";
                return (
                  <li key={topic.id} className={cls}>
                    <Link href={topicHref(topic.id)}>
                      <span className="n">
                        {done ? "✓" : topic.index}
                      </span>
                      <span>
                        <span className="t">{topic.title}</span>
                        <span className="s">{topic.summary}</span>
                      </span>
                      <span
                        className={
                          topic.status === "studying"
                            ? "st studying"
                            : topic.status === "mastered"
                              ? "st done"
                              : "st"
                        }
                      >
                        {topic.status === "studying" && current
                          ? "Studying · next step"
                          : PATH_STATUS_LABEL[topic.status]}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </main>
  );
}
