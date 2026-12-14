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

export function makeTheme(mode: 'dark' | 'light' | 'plain', noColor = false): Theme {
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
  if (mode === 'light') {
    return {
      accent: 'blue',
      success: 'green',
      warning: 'magenta',
      error: 'red',
      dim: 'gray',
      text: 'black',
      border: 'gray',
      selected: 'blue',
      plain: false,
    };
  }
  return {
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
