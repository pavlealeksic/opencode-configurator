export interface Theme {
  accent: string | undefined;
  success: string | undefined;
  warning: string | undefined;
  error: string | undefined;
  dim: string | undefined;
  text: string | undefined;
  border: string | undefined;
  selected: string | undefined;
  plain: boolean;
}

import type { ThemeOverrides } from '../core/settings/store';

export function makeTheme(mode: 'dark' | 'light' | 'plain', noColor = false, overrides?: ThemeOverrides): Theme {
  if (noColor || mode === 'plain') {
    return {
      accent: undefined,
      success: undefined,
      warning: undefined,
      error: undefined,
      dim: undefined,
      text: undefined,
      border: undefined,
      selected: undefined,
      plain: true,
    };
  }
  const base: Theme =
    mode === 'light'
      ? {
          accent: 'blue',
          success: 'green',
          warning: 'magenta',
          error: 'red',
          dim: 'gray',
          text: 'black',
          border: 'gray',
          selected: 'blue',
          plain: false,
        }
      : {
          accent: 'cyan',
          success: 'green',
          warning: 'yellow',
          error: 'red',
          dim: 'gray',
          text: 'white',
          border: 'gray',
          selected: 'cyan',
          plain: false,
        };
  if (!overrides) return base;
  const out: Theme = { ...base };
  for (const key of ['accent', 'success', 'warning', 'error', 'dim', 'text', 'border', 'selected'] as const) {
    const value = overrides[key];
    if (value && value.trim()) out[key] = value.trim();
  }
  return out;
}

export function statusColor(theme: Theme, status?: 'ok' | 'warn' | 'err' | 'unknown'): string | undefined {
  switch (status) {
    case 'ok':
      return theme.success;
    case 'warn':
      return theme.warning;
    case 'err':
      return theme.error;
    default:
      return theme.dim;
  }
}
