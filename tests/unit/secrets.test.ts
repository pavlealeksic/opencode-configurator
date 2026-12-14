import { describe, expect, it } from 'vitest';
import { redact, redactConfigText, redactText, isSecretKey, looksLikeSecretValue, containsSecret } from '../../src/core/security/secrets';

describe('secret handling', () => {
  it('recognizes secret-bearing keys', () => {
    expect(isSecretKey('apiKey')).toBe(true);
    expect(isSecretKey('x-api-key')).toBe(true);
    expect(isSecretKey('password')).toBe(true);
    expect(isSecretKey('authorization')).toBe(true);
    expect(isSecretKey('model')).toBe(false);
    expect(isSecretKey('author')).toBe(false);
  });

  it('redacts nested values without changing shape', () => {
    const input = {
      model: 'a/b',
      mcp: { servers: { x: { headers: { 'x-api-key': 'secret-value' } } } },
      env: ['TOKEN'],
    };
    const output = redact(input) as typeof input;
    expect(output.model).toBe('a/b');
    expect(output.mcp.servers.x.headers['x-api-key']).toBe('••••');
    expect(output.env).toEqual(['TOKEN']);
  });

  it('redacts token-shaped values in free text', () => {
    const text = 'key sk-abcdefghijklmnop leaked';
    expect(redactText(text)).not.toContain('sk-abcdefghijklmnop');
    expect(redactText(text)).toContain('••••');
  });

  it('detects secret material in a tree', () => {
    expect(containsSecret({ nested: { token: 'abc' } })).toBe(true);
    expect(containsSecret({ model: 'a/b' })).toBe(false);
  });

  it('does not treat env references as secret values', () => {
    expect(looksLikeSecretValue('{env:API_KEY}')).toBe(false);
  });

  it('redacts a whole JSONC document for export', () => {
    const text = `{
  // comment
  "providers": { "p": { "options": { "apiKey": "literal-value", "baseURL": "https://x" } } }
}`;
    const exported = redactConfigText(text);
    expect(exported).not.toContain('literal-value');
    expect(exported).toContain('••••');
    expect(exported).toContain('https://x');
  });
});
