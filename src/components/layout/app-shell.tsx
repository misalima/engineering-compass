import type { ReactNode } from "react";
import Link from "next/link";
import { TabBar, TopNav } from "@/components/layout/app-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { PRODUCT } from "@/config/product";

export function AppShell({ children }: { children: ReactNode; standardVersion?: string }) {
  return (
    <div className="app-shell min-h-screen">
      <a
        className="fixed -top-16 left-4 z-[100] rounded-[var(--radius-sm)] bg-accent px-3.5 py-2.5 font-bold text-accent-ink focus:top-4"
        href="#main-content"
      >
        Skip to content
      </a>
      <header className="topbar">
        <Link className="brand" href="/" aria-label={`${PRODUCT.name} — home`}>
          {PRODUCT.name}
        </Link>
        <TopNav />
        <ThemeToggle />
      </header>
      <main id="main-content" className="min-w-0">
        {children}
      </main>
      <TabBar />
    </div>
  );
}
