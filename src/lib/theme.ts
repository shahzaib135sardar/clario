import { useCallback, useEffect, useState } from 'react'

// Light, dark, or follow the phone/computer ("system"). The choice is kept in
// this browser only. The page gets data-theme="light|dark" on <html>, and the
// colour variables in styles.css switch on it.

export type ThemeChoice = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'clario:theme'
const THEME_COLORS: Record<ResolvedTheme, string> = { light: '#171816', dark: '#141513' }

export function parseThemeChoice(value: unknown): ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): ResolvedTheme {
  if (choice === 'system') return systemPrefersDark ? 'dark' : 'light'
  return choice
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export function readThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

export function applyTheme(choice: ThemeChoice): ResolvedTheme {
  const resolved = resolveTheme(choice, systemPrefersDark())
  document.documentElement.dataset.theme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved])
  return resolved
}

/** Call once before the first render so the page never flashes the wrong theme. */
export function initTheme(): void {
  applyTheme(readThemeChoice())
}

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice)
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolveTheme(readThemeChoice(), systemPrefersDark()))

  useEffect(() => {
    setResolved(applyTheme(choice))
    if (choice !== 'system') return
    let query: MediaQueryList
    try {
      query = window.matchMedia('(prefers-color-scheme: dark)')
    } catch {
      return
    }
    const onChange = () => setResolved(applyTheme('system'))
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [choice])

  // Keep several open components (top bar, settings, chart) in step.
  useEffect(() => {
    const onThemeChanged = (event: Event) => setChoice((event as CustomEvent<ThemeChoice>).detail)
    window.addEventListener('clario:theme', onThemeChanged)
    return () => window.removeEventListener('clario:theme', onThemeChanged)
  }, [])

  const update = useCallback((next: ThemeChoice) => {
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      // Blocked storage: the choice lasts for this visit only.
    }
    setChoice(next)
    window.dispatchEvent(new CustomEvent<ThemeChoice>('clario:theme', { detail: next }))
  }, [])

  return { choice, resolved, setChoice: update }
}
