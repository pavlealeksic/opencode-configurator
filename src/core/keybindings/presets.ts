export interface KeybindingPreset {
  id: string;
  name: string;
  description: string;
  bindings: Record<string, string>;
  restoreDefaults?: boolean;
}

/**
 * Behavioral presets only, not official integrations. Action IDs come from the
 * OpenCode 2.5.1 CLI schema (`v2/cli.json`); the UI refuses presets on untested versions.
 */
export const KEYBINDING_PRESETS: KeybindingPreset[] = [
  {
    id: 'claude',
    name: 'Claude Code-inspired',
    description: 'Interrupt on Ctrl+C, clear on Ctrl+L, palette on Ctrl+P.',
    bindings: {
      'app.exit': 'ctrl+d',
      'session.interrupt': 'ctrl+c',
      'app.clear': 'ctrl+l',
      'command.palette.show': 'ctrl+p',
      'session.new': 'ctrl+n',
      'session.list': 'ctrl+o',
    },
  },
  {
    id: 'codex',
    name: 'Codex-inspired',
    description: 'Palette on Ctrl+K, exit on Ctrl+D.',
    bindings: {
      'app.exit': 'ctrl+d',
      'session.interrupt': 'ctrl+c',
      'command.palette.show': 'ctrl+k',
      'session.new': 'ctrl+n',
      'session.list': 'ctrl+o',
      'model.list': 'ctrl+m',
    },
  },
  {
    id: 'vim',
    name: 'Vim-oriented',
    description: 'Ctrl+L clear, Ctrl+P palette, Ctrl+H help.',
    bindings: {
      'app.exit': 'ctrl+d',
      'session.interrupt': 'ctrl+c',
      'app.clear': 'ctrl+l',
      'command.palette.show': 'ctrl+p',
      'help.show': 'ctrl+h',
      'session.list': 'ctrl+o',
    },
  },
  {
    id: 'traditional',
    name: 'Traditional terminal',
    description: 'Interrupt on Ctrl+C, clear on Ctrl+L, help on Ctrl+H.',
    bindings: {
      'app.exit': 'ctrl+d',
      'session.interrupt': 'ctrl+c',
      'app.clear': 'ctrl+l',
      'help.show': 'ctrl+h',
    },
  },
  {
    id: 'default',
    name: 'Restore OpenCode defaults',
    description: 'Remove all keybinding overrides from cli.json.',
    bindings: {},
    restoreDefaults: true,
  },
];

export function chordsOf(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function detectConflicts(bindings: Record<string, unknown>): Array<{ chord: string; actions: string[] }> {
  const map = new Map<string, string[]>();
  for (const [action, value] of Object.entries(bindings)) {
    if (typeof value !== 'string') continue;
    for (const chord of chordsOf(value)) {
      const list = map.get(chord) ?? [];
      list.push(action);
      map.set(chord, list);
    }
  }
  return [...map.entries()]
    .filter(([, actions]) => actions.length > 1)
    .map(([chord, actions]) => ({ chord, actions: actions.sort() }));
}

export function mergePreset(current: Record<string, unknown>, preset: KeybindingPreset): Record<string, unknown> {
  return { ...current, ...preset.bindings };
}
