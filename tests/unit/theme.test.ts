import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  isThemeColor,
  readThemeOverrides,
  validateThemeOverrides,
} from '../../src/core/theme/theme';
import { makeTheme } from '../../src/ui/theme';

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-theme-'));
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('theme overrides', () => {
  it('validates color names and hex values', () => {
    expect(isThemeColor('cyan')).toBe(true);
    expect(isThemeColor('#00ffff')).toBe(true);
    expect(isThemeColor('#abc')).toBe(true);
    expect(isThemeColor('not a color')).toBe(false);
  });

  it('accepts known tokens and rejects unknown ones', () => {
    expect(validateThemeOverrides({ accent: 'cyan', error: '#ff0000' })).toEqual({
      ok: true,
      value: { accent: 'cyan', error: '#ff0000' },
    });
    expect(validateThemeOverrides({ nope: 'red' }).ok).toBe(false);
    expect(validateThemeOverrides({ accent: 5 }).ok).toBe(false);
    expect(validateThemeOverrides([]).ok).toBe(false);
  });

  it('reads a theme JSON file', async () => {
    const file = path.join(root, 'theme.json');
    await fs.writeFile(file, JSON.stringify({ accent: '#112233' }));
    expect(await readThemeOverrides(file)).toEqual({ accent: '#112233' });
    await fs.writeFile(file, '{"bad":"token"}');
    await expect(readThemeOverrides(file)).rejects.toThrow('Unknown theme token');
  });

  it('applies overrides only outside plain mode', () => {
    expect(makeTheme('dark', false, { accent: '#123456' }).accent).toBe('#123456');
    expect(makeTheme('plain', false, { accent: '#123456' }).accent).toBeUndefined();
    expect(makeTheme('dark', true, { accent: '#123456' }).accent).toBeUndefined();
  });
});
