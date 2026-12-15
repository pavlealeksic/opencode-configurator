export type FieldParse<T> = { ok: true; value: T } | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Parse `KEY=value, KEY2=value2` (commas or newlines). */
export function parseKeyValueList(text: string): FieldParse<Record<string, string>> {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: {} };
  const out: Record<string, string> = {};
  for (const chunk of trimmed.split(/[\n,]/)) {
    const entry = chunk.trim();
    if (!entry) continue;
    const equals = entry.indexOf('=');
    if (equals <= 0) return { ok: false, error: `Expected KEY=value, got "${entry}".` };
    const key = entry.slice(0, equals).trim();
    if (!key) return { ok: false, error: `Missing key in "${entry}".` };
    out[key] = entry.slice(equals + 1).trim();
  }
  return { ok: true, value: out };
}

/** Parse a JSON object whose values must all be strings (headers/environment maps). */
export function parseStringMap(text: string): FieldParse<Record<string, string>> {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: {} };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    return { ok: false, error: `Invalid JSON: ${String(error)}` };
  }
  if (!isPlainObject(parsed)) return { ok: false, error: 'Expected a JSON object.' };
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'string') return { ok: false, error: `Value for "${key}" must be a string.` };
    out[key] = value;
  }
  return { ok: true, value: out };
}

/** Parse a generic JSON object (used for provider settings/options). */
export function parseJsonObject(text: string): FieldParse<Record<string, unknown>> {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: {} };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    return { ok: false, error: `Invalid JSON: ${String(error)}` };
  }
  if (!isPlainObject(parsed)) return { ok: false, error: 'Expected a JSON object.' };
  return { ok: true, value: parsed };
}

/** Parse an optional positive integer (timeouts). */
export function parseOptionalPositiveInt(text: string, label: string): FieldParse<number | undefined> {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: undefined };
  const number = Number(trimmed);
  if (!Number.isFinite(number) || !Number.isInteger(number) || number <= 0) {
    return { ok: false, error: `${label} must be a positive whole number.` };
  }
  return { ok: true, value: number };
}
