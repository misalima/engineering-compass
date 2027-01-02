import { notFound } from "next/navigation";
import { TopicReader } from "@/components/path/topic-reader";
import { getPathTopic } from "@/data/path";
import { getTopic, listTopics } from "@/path/catalog";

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

  return (
    <TopicReader
      topic={data.topic}
      status={data.status}
      checkedItems={data.checkedItems}
      moduleTitle={data.moduleTitle}
      moduleNumber={data.moduleNumber}
      topicIndex={data.topicIndex}
      topicTotal={data.topicTotal}
      chapters={data.chapters}
      previousId={data.previousId}
      nextId={data.nextId}
      previousTitle={data.previousTitle}
      nextTitle={data.nextTitle}
    />
  );
}
