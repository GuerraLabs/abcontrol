/**
 * Theme registry.
 *
 * Each theme is a set of CSS custom properties declared in globals.css: light
 * on `:root`, dark on `.dark`. The class on <html> picks the one in use, which
 * also drives the `dark:` Tailwind variant.
 */

export type ThemeId = 'light' | 'dark'

/** What the user picks: a theme, or "follow the OS". */
export type ThemePreference = ThemeId | 'system'

export interface ThemeDefinition {
  id: ThemeId
  mode: 'light' | 'dark'
  /** Literal colors for the settings preview: [background, surface, primary]. */
  swatch: [string, string, string]
}

export const THEMES: ThemeDefinition[] = [
  { id: 'light', mode: 'light', swatch: ['#f6f7f9', '#021d49', '#0287fc'] },
  { id: 'dark', mode: 'dark', swatch: ['#010d24', '#021d49', '#0287fc'] },
]

export const THEME_IDS = THEMES.map((t) => t.id)

/** Storage key shared with the pre-hydration script in the root layout. */
export const THEME_STORAGE_KEY = 'torqvoice-theme'

export const DEFAULT_THEME: ThemeId = 'dark'

/**
 * Presets that no longer exist, mapped to the theme that replaces them, so a
 * browser that still stores one keeps its light or dark choice. The script in
 * the root layout and global-error.tsx carry the same list.
 */
export const RETIRED_THEMES: Record<string, ThemeId> = {
  graphite: 'light',
  ocean: 'light',
  forest: 'light',
  midnight: 'dark',
  carbon: 'dark',
}

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return !!value && (THEME_IDS as string[]).includes(value)
}

export function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === 'system' || isThemeId(value)
}

/** A stored value as a preference of today, or null when it names no theme. */
export function readThemePreference(value: string | null): ThemePreference | null {
  if (isThemePreference(value)) return value
  return value && Object.hasOwn(RETIRED_THEMES, value) ? RETIRED_THEMES[value] : null
}

export function getThemeMode(id: ThemeId): 'light' | 'dark' {
  return id
}

/** Swap <html> over to `id`, removing whatever theme was there before. */
export function applyTheme(root: HTMLElement, id: ThemeId) {
  root.classList.remove(...THEME_IDS)
  root.classList.add(id)
}
