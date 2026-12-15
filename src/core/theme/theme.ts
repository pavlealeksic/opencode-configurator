import { promises as fs } from 'node:fs';
import { THEME_TOKENS, type ThemeOverrides, type ThemeToken } from '../settings/store';
import { expandHome } from '../paths';

const COLOR = /^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|[a-zA-Z]+)$/;

export function isThemeColor(value: string): boolean {
  return COLOR.test(value.trim());
}

export function validateThemeOverrides(value: unknown): { ok: true; value: ThemeOverrides } | { ok: false; error: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: 'Theme must be a JSON object.' };
  const out: ThemeOverrides = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!(THEME_TOKENS as readonly string[]).includes(key)) {
      return { ok: false, error: `Unknown theme token "${key}". Allowed: ${THEME_TOKENS.join(', ')}.` };
    }
    if (typeof entry !== 'string' || !isThemeColor(entry)) {
      return { ok: false, error: `Color for "${key}" must be a color name or #rrggbb.` };
    }
    out[key as ThemeToken] = entry.trim();
  }
  return { ok: true, value: out };
}

export async function readThemeOverrides(filePath: string): Promise<ThemeOverrides> {
  const raw = await fs.readFile(expandHome(filePath), 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON: ${String(error)}`);
  }
  const result = validateThemeOverrides(parsed);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
