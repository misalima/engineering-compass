"use client";

import { useState } from "react";
import { THEMES, type Theme } from "@/lib/theme";

const LABEL: Record<Theme, string> = { system: "Match system", light: "Light", dark: "Dark" };

function applyTheme(theme: Theme) {
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event("theme-change"));
}

export function ThemeSelect({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);

  function change(next: Theme) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <fieldset>
      <legend className="mb-2 block text-[15px] font-semibold text-[var(--ink-2)]">Theme</legend>
      <div className="seg" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={theme === t}
            onClick={() => change(t)}
          >
            {LABEL[t]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
