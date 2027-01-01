/** User progress on the linear path (stored in the database). */
export type PathTopicStatus = "not_started" | "studying" | "mastered";

export const PATH_TOPIC_STATUSES = [
  "not_started",
  "studying",
  "mastered",
] as const satisfies readonly PathTopicStatus[];

export const PATH_STATUS_LABEL: Record<PathTopicStatus, string> = {
  not_started: "Not started",
  studying: "Studying",
  mastered: "Mastered",
};

/** Editorial readiness of the topic mini-course (repo content, not user progress). */
export type ContentStatus = "draft" | "researched";

export type PathSourceType = "doc" | "book" | "article" | "talk";

export type PathSource = {
  title: string;
  /** Author or publisher as shown in the UI. */
  author: string;
  url: string;
  type: PathSourceType;
};

export type PathVideo = {
  title: string;
  channel: string;
  url: string;
  duration?: string;
};

export type PathFollowUp = {
  question: string;
  answerOutline: string;
};

/**
 * One study topic. File order of fields is conventional; the topic page renders:
 * reading → sources → videos → interviewQuestion → followUps → exercise → checklist.
 */
export type PathTopic = {
  id: string;
  moduleId: string;
  title: string;
  /** One-line card blurb on the Path page. */
  summary: string;
  status: ContentStatus;
  /** Long-form Markdown. Prefer short chapters under `##` headings for the TOC. */
  reading: string;
  sources: PathSource[];
  videos: PathVideo[];
  interviewQuestion: {
    question: string;
    /** Portuguese "Dicas pra responder" verbatim when mapped; otherwise English hints. */
    tips: string;
  };
  followUps: PathFollowUp[];
  exercise: string;
  checklist: { id: string; label: string }[];
  /** Interview prep source number (Q1–Q30) when applicable. */
  sourceQuestion?: number;
};

export type PathModule = {
  id: string;
  title: string;
  summary: string;
  /** Optional module-level note shown on the Path page (e.g. AWS literacy disclaimer). */
  note?: string;
  topicIds: string[];
};

export type PathTopicProgress = {
  topicId: string;
  status: PathTopicStatus;
  checkedItems: string[];
  updatedAt: Date;
};
