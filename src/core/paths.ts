import os from 'node:os';
import path from 'node:path';

/** Root for configurator-owned state (settings, backups, history, profiles). */
export function configuratorHome(env: NodeJS.ProcessEnv = process.env): string {
  if (env.OPENCODE_CONFIGURATOR_HOME) return path.resolve(env.OPENCODE_CONFIGURATOR_HOME);
  switch (process.platform) {
    case 'darwin':
      return path.join(os.homedir(), 'Library', 'Application Support', 'opencode-configurator');
    case 'win32':
      return path.join(env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'opencode-configurator');
    default:
      return path.join(env.XDG_DATA_HOME ?? path.join(os.homedir(), '.local', 'share'), 'opencode-configurator');
  }
}

export function appPaths(home = configuratorHome()) {
  return {
    home,
    settings: path.join(home, 'settings.json'),
    backups: path.join(home, 'backups'),
    history: path.join(home, 'history.jsonl'),
    profiles: path.join(home, 'profiles'),
    cache: path.join(home, 'cache.json'),
  };
}

export function expandHome(value: string, home = os.homedir()): string {
  if (value === '~') return home;
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(home, value.slice(2));
  return value;
}

/** Compact a path for display without losing meaning. */
export function shortPath(value: string, home = os.homedir()): string {
  if (!value) return value;
  if (value === home) return '~';
  if (value.startsWith(home + path.sep)) return '~' + value.slice(home.length);
  return value;
}
