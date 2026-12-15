import { describe, expect, it } from 'vitest';
import { tokenizeJsonLine } from '../../src/ui/json-highlight';

describe('JSON line tokenizer', () => {
  it('highlights keys, strings, numbers, keywords, punctuation and comments', () => {
    const tokens = tokenizeJsonLine('  "model": "a/b", "n": -1.5, "ok": true // hi');
    const kinds = tokens.map((token) => token.kind);
    expect(kinds).toContain('key');
    expect(kinds).toContain('string');
    expect(kinds).toContain('number');
    expect(kinds).toContain('keyword');
    expect(kinds).toContain('comment');
    expect(tokens[tokens.length - 1]).toEqual({ text: '// hi', kind: 'comment' });
    expect(tokens.find((token) => token.kind === 'key')?.text).toBe('"model"');
  });

  it('keeps escaped quotes inside strings', () => {
    const tokens = tokenizeJsonLine('{"s": "a\\"b"}');
    expect(tokens.find((token) => token.kind === 'string')?.text).toBe('"a\\"b"');
  });

  it('handles comment-only lines', () => {
    expect(tokenizeJsonLine('// note')).toEqual([{ text: '// note', kind: 'comment' }]);
  });
});
