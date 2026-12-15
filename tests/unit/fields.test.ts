import { describe, expect, it } from 'vitest';
import {
  parseJsonObject,
  parseKeyValueList,
  parseOptionalPositiveInt,
  parseStringMap,
} from '../../src/core/config/fields';

describe('form field parsers', () => {
  it('parses KEY=value lists with commas and newlines', () => {
    expect(parseKeyValueList('A=1, B=x=y')).toEqual({ ok: true, value: { A: '1', B: 'x=y' } });
    expect(parseKeyValueList('A=1\nB=2')).toEqual({ ok: true, value: { A: '1', B: '2' } });
    expect(parseKeyValueList('   ')).toEqual({ ok: true, value: {} });
  });

  it('rejects malformed key=value entries', () => {
    const bad = parseKeyValueList('NOPE');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain('KEY=value');
  });

  it('parses string-only JSON maps for headers', () => {
    expect(parseStringMap('{"Authorization":"Bearer x"}')).toEqual({
      ok: true,
      value: { Authorization: 'Bearer x' },
    });
    expect(parseStringMap('{"n": 1}').ok).toBe(false);
    expect(parseStringMap('[]').ok).toBe(false);
    expect(parseStringMap('{bad').ok).toBe(false);
  });

  it('parses generic JSON objects', () => {
    expect(parseJsonObject('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
    expect(parseJsonObject('{"a":[]}')).toEqual({ ok: true, value: { a: [] } });
    expect(parseJsonObject('[1]').ok).toBe(false);
  });

  it('parses optional positive integers', () => {
    expect(parseOptionalPositiveInt('5000', 'Timeout')).toEqual({ ok: true, value: 5000 });
    expect(parseOptionalPositiveInt('', 'Timeout')).toEqual({ ok: true, value: undefined });
    expect(parseOptionalPositiveInt('0', 'Timeout').ok).toBe(false);
    expect(parseOptionalPositiveInt('-3', 'Timeout').ok).toBe(false);
    expect(parseOptionalPositiveInt('1.5', 'Timeout').ok).toBe(false);
  });
});
