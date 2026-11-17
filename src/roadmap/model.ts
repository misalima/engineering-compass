export type RoadmapTopic = {
  code: string;
  title: string;
  domainCode: string;
  domainTitle: string;
  scope: string;
  subtopics: { code: string; title: string }[];
  independent: number;
  abilities: number;
  inTarget: boolean;
  studies: number;
};
export type Completion = { subtopicCode: string; studiedOn: string };
export type RoadmapPreferences = {
  view?: "map" | "list";
  selected?: string;
  tracks?: string[];
  expanded?: string[];
};
