"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="wrap">
      <section
        role="alert"
        className="grid max-w-2xl gap-6 rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8"
      >
        <div className="grid gap-3">
          <h1 className="text-2xl font-bold">This page didn’t load</h1>
          <p className="text-sm leading-relaxed text-[var(--ink-2)]">
            Nothing you saved was lost. This is usually temporary, often the
            database waking up or a dropped connection. Try again in a moment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={() => retry()}>Try again</Button>
          <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent)]">
            Go to Path
          </Link>
        </div>
        {error.digest ? (
          <p className="text-xs text-[var(--faint)]">
            Reference for the server logs:{" "}
            <code className="font-mono text-[var(--muted)]">{error.digest}</code>
          </p>
        ) : null}
      </section>
    </main>
  );
}
