export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'logicbench-theme';

export const THEME_META_COLORS: Record<ResolvedTheme, string> = {
  dark: '#111113',
  light: '#F4F2EE',
};

export function parseThemeMode(raw: string | null | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

export function resolveThemeMode(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function readStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    return parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function persistThemeMode(mode: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;

  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLORS[resolved]);
  }
}

export interface SchematicPalette {
  canvasBg: string;
  canvasStroke: string;
  cardBg: string;
  cardStroke: string;
  stageBg: string;
  stageHeaderBg: string;
  stageStroke: string;
  stageDivider: string;
  bodyBg: string;
  bodyStroke: string;
  notchBg: string;
  pinBg: string;
  pinStroke: string;
  gateBg: string;
  gateStroke: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  sigIn: string;
  sigOut: string;
  sigInWire: string;
  sigOutWire: string;
  sigCtlWire: string;
  sigWarn: string;
  sigFloat: string;
}

export function getSchematicPalette(theme: ResolvedTheme): SchematicPalette {
  if (theme === 'light') {
    return {
      canvasBg: '#F9F8F5',
      canvasStroke: '#D8D4CB',
      cardBg: '#FFFFFF',
      cardStroke: '#DDD9D0',
      stageBg: '#F6F4EF',
      stageHeaderBg: '#EAE7E0',
      stageStroke: '#C6C1B7',
      stageDivider: '#D8D4CB',
      bodyBg: '#FFFFFF',
      bodyStroke: '#7A7872',
      notchBg: '#EAE7E0',
      pinBg: '#F0EDE6',
      pinStroke: '#8E8B84',
      gateBg: '#FFFFFF',
      gateStroke: '#161618',
      inkPrimary: '#161618',
      inkSecondary: '#474540',
      inkMuted: '#6D6A63',
      accent: '#E04400',
      sigIn: '#1B5E91',
      sigOut: '#1B7046',
      sigInWire: '#1F6CA6',
      sigOutWire: '#1E7D4E',
      sigCtlWire: '#6B6A66',
      sigWarn: '#B83B2A',
      sigFloat: '#8C8982',
    };
  }

  return {
    canvasBg: '#141417',
    canvasStroke: '#2C2C32',
    cardBg: '#1C1C21',
    cardStroke: '#2E2E36',
    stageBg: '#222228',
    stageHeaderBg: '#2B2B33',
    stageStroke: '#525862',
    stageDivider: '#3E424B',
    bodyBg: '#1F1F24',
    bodyStroke: '#4A4E56',
    notchBg: '#141417',
    pinBg: '#27272E',
    pinStroke: '#5A606A',
    gateBg: '#232329',
    gateStroke: '#F2EFEB',
    inkPrimary: '#F2EFEB',
    inkSecondary: '#C6C4BF',
    inkMuted: '#9AA5B1',
    accent: '#FF4D00',
    sigIn: '#9CD0F5',
    sigOut: '#8CE0AC',
    sigInWire: '#6BB8F0',
    sigOutWire: '#5BD48A',
    sigCtlWire: '#9FA8B2',
    sigWarn: '#F2A09B',
    sigFloat: '#747C82',
  };
}
