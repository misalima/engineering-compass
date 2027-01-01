import type { NextConfig } from "next";

const retired = [
  "/roadmap",
  "/study-log",
  "/milestones",
  "/domains",
  "/domains/:code",
  "/competencies/:code",
  "/levels/:level",
  "/experiences",
  "/experiences/:code",
  "/experiences/integrated-application",
  "/depth-gates",
  "/depth-gates/:code",
  "/depth-criteria/:code",
  "/projects",
  "/projects/:id",
  "/history",
];

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // Keep PGlite off the bundler so its WASM/fs paths work for local DEV_USE_PGLITE.
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite/template"],
  // Local verification may hit 127.0.0.1 while the server prints localhost.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // In-memory browser route cache; successful mutations invalidate owner views.
  experimental: { staleTimes: { dynamic: 60, static: 180 } },
  async redirects() {
    return retired.map((source) => ({
      source,
      destination: "/",
      permanent: false,
    }));
  },
};

export default nextConfig;
