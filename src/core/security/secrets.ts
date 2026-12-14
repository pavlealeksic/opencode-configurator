import { parse as parseJsonc } from 'jsonc-parser';

const SECRET_KEY =
  /(^|[.\-_/])(api[-_]?key|apikey|token|secret|password|passwd|credential|credentials|authorization|auth|bearer|private[-_]?key)([.\-_/]|$)/i;

const SECRET_VALUE_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]+:[^/\s@]+@/gi,
  /((?:api[-_]?key|token|secret|password|authorization)["']?\s*[:=]\s*["']?)([^"',\s}]+)/gi,
];

export const REDACTED = '••••';

export function isSecretKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

export function looksLikeSecretValue(value: string): boolean {
  return SECRET_VALUE_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(value);
  });
}

/** Redact a value for logs/history. Preserves shape so diffs stay readable. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 12) return '[depth]';
  if (typeof value === 'string') {
    return looksLikeSecretValue(value) ? REDACTED : value;
  }
  if (Array.isArray(value)) return value.map((entry) => redact(entry, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = isSecretKey(key) ? REDACTED : redact(entry, depth + 1);
    }
    return out;
  }
  return value;
}

/** Mask secrets inside free text (command output, error messages, editor buffers). */
export function redactText(text: string): string {
  let out = text;
  for (const pattern of SECRET_VALUE_PATTERNS) {
    pattern.lastIndex = 0;
    out = out.replace(pattern, (match, prefix?: string) =>
      prefix && match.startsWith(prefix) ? `${prefix}${REDACTED}` : REDACTED,
    );
  }
  return out;
}

/** Does this object tree contain a secret-looking key with a non-empty value? */
export function containsSecret(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((entry) => containsSecret(entry, depth + 1));
  return Object.entries(value as Record<string, unknown>).some(
    ([key, entry]) => (isSecretKey(key) && entry !== undefined && entry !== null && entry !== '') || containsSecret(entry, depth + 1),
  );
}

/** Redact a whole JSON/JSONC document for export. Formatting is normalized on purpose. */
export function redactConfigText(text: string): string {
  const value: unknown = parseJsonc(text, undefined, { allowTrailingComma: true, allowEmptyContent: true });
  if (value === undefined) return redactText(text);
  return JSON.stringify(redact(value), null, 2) + '\n';
}
