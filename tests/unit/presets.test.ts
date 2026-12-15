import { describe, expect, it } from 'vitest';
import {
  KEYBINDING_PRESETS,
  chordsOf,
  detectConflicts,
  mergePreset,
} from '../../src/core/keybindings/presets';

describe('keybinding presets', () => {
  it('splits comma-separated chords', () => {
    expect(chordsOf('ctrl+d, <leader>q')).toEqual(['ctrl+d', '<leader>q']);
    expect(chordsOf('')).toEqual([]);
  });

  it('detects conflicts across actions', () => {
    const conflicts = detectConflicts({
      'app.exit': 'ctrl+d',
      'session.interrupt': 'ctrl+c, ctrl+d',
      'app.clear': 'ctrl+l',
    });
    expect(conflicts).toEqual([{ chord: 'ctrl+d', actions: ['app.exit', 'session.interrupt'] }]);
  });

  it('merges preset bindings over existing overrides', () => {
    const preset = KEYBINDING_PRESETS.find((entry) => entry.id === 'claude');
    expect(preset).toBeDefined();
    const merged = mergePreset({ 'app.clear': 'ctrl+l', 'custom.action': 'ctrl+x' }, preset!);
    expect(merged['session.interrupt']).toBe('ctrl+c');
    expect(merged['custom.action']).toBe('ctrl+x');
  });

  it('has a restore-defaults entry and no duplicate chords inside a preset', () => {
    expect(KEYBINDING_PRESETS.some((entry) => entry.restoreDefaults)).toBe(true);
    for (const preset of KEYBINDING_PRESETS) {
      const conflicts = detectConflicts(preset.bindings);
      expect(conflicts, preset.name).toEqual([]);
    }
  });
});
