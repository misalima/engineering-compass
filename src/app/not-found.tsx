import type { Metadata } from "next";
import Link from "next/link";
import { PRODUCT } from "@/config/product";

export const metadata: Metadata = { title: "Not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="grid w-full max-w-sm gap-8 rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface)] p-8">
        <Link className="brand" href="/" aria-label={`${PRODUCT.name} — home`}>
          {PRODUCT.name}
        </Link>
        <div className="grid gap-2">
          <h1 className="text-2xl font-bold">Page not found</h1>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            The link may be outdated, or the topic isn’t on the path.
          </p>
        </div>
        <Link href="/" className="btn btn-primary">
          Go to Path
        </Link>
      </div>
    </main>
  );
}
