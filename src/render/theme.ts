import type { ThemeMode } from '../core/document/types';

export interface RenderTheme {
  mode: ThemeMode;
  canvas: string;
  gridMinor: string;
  gridMajor: string;
  axis: string;
  label: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  blue: string;
  olive: string;
  gold: string;
  pointStroke: string;
  halo: string;
  fontUi: string;
  fontMono: string;
}

const LIGHT: RenderTheme = {
  mode: 'light',
  canvas: '#F6F1E7',
  gridMinor: 'rgba(29, 28, 25, 0.055)',
  gridMajor: 'rgba(29, 28, 25, 0.105)',
  axis: 'rgba(29, 28, 25, 0.52)',
  label: '#6E6A5F',
  text: '#1D1C19',
  muted: '#807A6C',
  accent: '#D24A2B',
  accentSoft: 'rgba(210, 74, 43, 0.14)',
  blue: '#2D5DA8',
  olive: '#6F7F3F',
  gold: '#B8892B',
  pointStroke: '#FBF8F1',
  halo: '#F6F1E7',
  fontUi: '11px "Inter Variable", Inter, system-ui, sans-serif',
  fontMono: '11px "JetBrains Mono Variable", ui-monospace, monospace',
};

const DARK: RenderTheme = {
  mode: 'dark',
  canvas: '#121316',
  gridMinor: 'rgba(242, 237, 226, 0.05)',
  gridMajor: 'rgba(242, 237, 226, 0.1)',
  axis: 'rgba(242, 237, 226, 0.44)',
  label: '#A29B8C',
  text: '#F2EDE2',
  muted: '#8E8779',
  accent: '#F06A45',
  accentSoft: 'rgba(240, 106, 69, 0.16)',
  blue: '#6C95DC',
  olive: '#A3B56D',
  gold: '#D9AB55',
  pointStroke: '#17181C',
  halo: '#121316',
  fontUi: '11px "Inter Variable", Inter, system-ui, sans-serif',
  fontMono: '11px "JetBrains Mono Variable", ui-monospace, monospace',
};

export function renderTheme(mode: ThemeMode): RenderTheme {
  return mode === 'dark' ? DARK : LIGHT;
}

export function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  if (value.length !== 6) return hex;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
