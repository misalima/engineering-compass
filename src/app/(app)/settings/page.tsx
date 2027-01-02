import type { Metadata } from "next";
import { cookies } from "next/headers";
import { signOut } from "@/auth";
import { ThemeSelect } from "@/components/theme-select";
import { parseTheme } from "@/lib/theme";

export const metadata: Metadata = { title: "Settings" };

function SignOut() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <button className="btn btn-secondary" type="submit">
        Sign out
      </button>
    </form>
  );
}

export default async function SettingsPage() {
  const cookieStore = await cookies();
  const theme = parseTheme(cookieStore.get("theme")?.value);

  return (
    <main className="wrap">
      <div className="path-head">
        <div>
          <h1>Settings</h1>
          <p>Appearance and exports for this private workspace.</p>
        </div>
      </div>

      <section className="block" style={{ marginTop: 12 }}>
        <h2>Appearance</h2>
        <ThemeSelect initial={theme} />
      </section>

      <section className="block">
        <h2>Export</h2>
        <p className="sub">
          Download the legacy compass data that still lives in the database, or
          export linear path progress separately.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <a className="btn btn-secondary" href="/export/json" download>
            Export old progress (JSON)
          </a>
          <a className="btn btn-secondary" href="/export/markdown" download>
            Export old progress (Markdown)
          </a>
          <a className="btn btn-secondary" href="/export/path-json" download>
            Export path progress (JSON)
          </a>
        </div>
      </section>

      <section className="block">
        <h2>Account</h2>
        <SignOut />
      </section>
    </main>
  );
}
