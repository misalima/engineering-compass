import type { Metadata } from "next";
import { MainContentContainer } from "@/components/layout/main-content-container";
import { PageHeader } from "@/components/ui/page-header";
import { RoadmapExplorer } from "@/components/roadmap/roadmap-explorer";
import { getGrowth, getRoadmapCompletions } from "@/data/growth";
import { getActiveStandard } from "@/data/standard";
import { GOALS, STACKS } from "@/growth/model";

export const metadata: Metadata = { title: "Study roadmap" };
export default async function RoadmapPage() {
  const [growth, completions, { standard }] = await Promise.all([
    getGrowth(),
    getRoadmapCompletions(),
    getActiveStandard(),
  ]);
  const names = new Map(standard.domains.map((d) => [d.code, d.title]));
  return (
    <MainContentContainer>
      <PageHeader
        title="Your study roadmap"
        description={`${GOALS[growth.profile.goal]} · ${STACKS[growth.profile.primaryStack]}. Follow a path, explore a parallel track, and keep study separate from practical ability.`}
      />
      <RoadmapExplorer
        topics={growth.topics.map((t) => ({
          code: t.code,
          title: t.title,
          domainCode: t.domainCode,
          domainTitle: names.get(t.domainCode)!,
          scope: t.scope,
          subtopics: t.subtopics,
          independent: t.done,
          abilities: t.total,
          inTarget: t.inTarget,
          studies: t.studyCount,
        }))}
        completions={completions}
        primaryStack={growth.profile.primaryStack}
        focusCode={growth.focus?.code ?? null}
      />
    </MainContentContainer>
  );
}
