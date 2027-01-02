import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "cookies-cors-http-caching",
  moduleId: "react-fullstack",
  title: "Cookies, CORS and HTTP caching",
  summary: "Cookie scope/flags, same-origin/CORS, and Cache-Control/ETag freshness.",
  status: "draft",
  reading: `## What this topic covers

Cookie scope/flags, same-origin/CORS, and Cache-Control/ETag freshness. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do cookies, CORS, and HTTP caching work together in browser-based clients talking to APIs?",
    tips: `- Cookies are sent under scope/flag rules — HttpOnly is not readable by JS.
- CORS is a browser enforcement mechanism with server opt-in.
- Caching can make demos lie; know freshness vs revalidation.
- Separate transport failures from CORS failures from app 4xx/5xx.`,
  },
  followUps: [],
  exercise: `## Exercise

Explain why a credentialed cross-origin fetch fails without CORS. Sketch response headers that would allow your frontend origin safely.`,
  checklist: [
    { id: "c1", label: "Explain cookie scope and security flags" },
    { id: "c2", label: "Describe same-origin policy and CORS preflight" },
    { id: "c3", label: "Use Cache-Control / ETag vocabulary correctly" },
    { id: "c4", label: "Debug a browser-only HTTP failure systematically" },
  ],
};
