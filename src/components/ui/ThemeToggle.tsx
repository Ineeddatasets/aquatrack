import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { ICON_STROKE } from "@/components/layout/NavIcon";
import { activeTheme, applyTheme, storedTheme, THEME_CHANGE_EVENT, type Theme } from "@/lib/theme";

/** Switches between light and dark mode and remembers the choice. */
export function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
  // Unknown until mounted: the server can't see the visitor's preference.
  const [theme, setTheme] = useState<Theme | null>(null);
  // Counts switches, so the icon animates on a change but not on first render.
  const [switches, setSwitches] = useState(0);

  useEffect(() => {
    setTheme(activeTheme());
    // Stay in sync with other toggles on the page (header and footer).
    const onThemeChange = (event: Event) => {
      setTheme((event as CustomEvent<Theme>).detail);
      setSwitches((n) => n + 1);
    };
    // Until the visitor picks one, keep following the system if it changes.
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (!storedTheme()) setTheme(activeTheme());
    };
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    media.addEventListener("change", onSystemChange);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
      media.removeEventListener("change", onSystemChange);
    };
  }, []);

  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${next} mode`;
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-border-strong bg-card text-[14px] font-semibold text-foreground transition-[background-color,transform] duration-200 hover:bg-muted active:scale-[0.96] ${
        withLabel ? "px-3.5" : "w-9"
      }`}
    >
      <Icon
        key={switches}
        className={`h-4 w-4 ${theme === null ? "opacity-0" : switches > 0 ? "animate-icon-in" : ""}`}
        strokeWidth={ICON_STROKE}
        aria-hidden="true"
      />
      {withLabel ? <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span> : null}
    </button>
  );
}
