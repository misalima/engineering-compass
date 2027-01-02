import { TopicsBrowser } from "@/components/path/topics-browser";
import { getPathOverview } from "@/data/path";

export const metadata = { title: "All topics" };

export default async function AllTopicsPage() {
  const { modules, nextTopic, overall } = await getPathOverview();

  return (
    <main className="wrap">
      <div className="path-head">
        <div>
          <h1>All topics</h1>
          <p>
            The same {overall.total} topics, grouped by module, in path order.
          </p>
        </div>
      </div>
      <TopicsBrowser modules={modules} currentTopicId={nextTopic?.id ?? null} />
    </main>
  );
}
