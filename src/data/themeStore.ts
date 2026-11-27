import { createEffect, createSignal, onCleanup, onMount } from 'solid-js';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'ghostdash_v1_theme';

function loadSavedTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyResolvedTheme(pref: ThemePreference): ResolvedTheme {
  const resolved: ResolvedTheme = pref === 'system' ? getSystemTheme() : pref;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }
  return resolved;
}

// Apply immediately on module load so initial render uses saved preference
applyResolvedTheme(loadSavedTheme());

export function createThemeController() {
  const [theme, setTheme] = createSignal<ThemePreference>(loadSavedTheme());

  createEffect(() => {
    const pref = theme();
    try {
      localStorage.setItem(THEME_STORAGE_KEY, pref);
    } catch {
      // ignore storage errors
    }
    applyResolvedTheme(pref);
  });

  onMount(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = () => {
      if (theme() === 'system') {
        applyResolvedTheme('system');
      }
    };
    media.addEventListener('change', handleSystemChange);
    onCleanup(() => media.removeEventListener('change', handleSystemChange));
  });

  return { theme, setTheme };
}
