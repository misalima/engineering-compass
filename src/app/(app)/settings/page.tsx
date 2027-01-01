import type { Metadata } from "next";
import { cookies } from "next/headers";
import { MainContentContainer } from "@/components/layout/main-content-container";
import { ThemeSelect } from "@/components/theme-select";
import { PageHeader, Section } from "@/components/ui/page-header";
import { parseTheme } from "@/lib/theme";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const cookieStore = await cookies();
  const theme = parseTheme(cookieStore.get("theme")?.value);

  return (
    <MainContentContainer>
      <PageHeader
        title="Settings"
        description="Appearance and exports for this private workspace."
      />
      <Section title="Appearance">
        <ThemeSelect initial={theme} />
      </Section>
      <Section title="Export">
        <p className="mb-4 max-w-[60ch] text-sm text-ink-secondary">
          Download the legacy compass data that still lives in the database:
          assessments, study log, milestones, projects, and related history.
          The new linear path starts from zero progress and is exported
          separately below.
        </p>
        <div className="flex flex-wrap gap-3">
          <a
            href="/export/json"
            download
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface-active"
          >
            Export old progress (JSON)
          </a>
          <a
            href="/export/markdown"
            download
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface-active"
          >
            Export old progress (Markdown)
          </a>
          <a
            href="/export/path-json"
            download
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface-active"
          >
            Export path progress (JSON)
          </a>
        </div>
      </Section>
    </MainContentContainer>
  );
}
