/**
 * Light / dark theme preference.
 *
 * With no stored choice the app follows the system setting (prefers-color-scheme).
 * Picking a theme stores it and sets data-theme on <html>, which styles.css reads.
 */

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "aquatrack.theme";

/**
 * Runs in <head> before the page paints, so a stored choice never flashes the
 * other theme first. Kept tiny and dependency-free on purpose.
 */
export const THEME_INIT_SCRIPT = `(function(){var d=document.documentElement;d.classList.add("motion-ready");try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t)}catch(e){}})();`;
// It also marks the page "motion-ready": scroll-reveal content is only hidden
// (waiting to animate in) once we know JavaScript is running to reveal it.

export function storedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

/** The theme currently on screen: the stored choice, or else the system's. */
export function activeTheme(): Theme {
  return (
    storedTheme() ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
  );
}

/** Fired on window whenever the theme changes, so every toggle on the page stays in sync. */
export const THEME_CHANGE_EVENT = "aquatrack:themechange";

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  // The new theme travels with the event, so listeners never read a stale stored value.
  window.dispatchEvent(new CustomEvent<Theme>(THEME_CHANGE_EVENT, { detail: theme }));
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* Private mode or blocked storage: the theme still applies for this visit. */
  }
}
