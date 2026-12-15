import { describe, expect, it } from 'vitest';
import { buildDiff } from '../../src/core/config/diff';
import { applyEdit, parseText } from '../../src/core/config/parser';
import { appendActivity } from '../../src/core/opencode/activity';
import { buildSessionTree } from '../../src/core/opencode/session-tree';

describe('performance guardrails', () => {
  it('parses, edits and diffs a >1 MB configuration within a generous budget', () => {
    const items: Record<string, { value: number; name: string }> = {};
    for (let index = 0; index < 22000; index += 1) {
      items[`item_${String(index).padStart(6, '0')}`] = { value: index, name: `name_${index}` };
    }
    const text = JSON.stringify({ items }, null, 2);
    expect(text.length).toBeGreaterThan(1_000_000);

    const started = Date.now();
    const parsed = parseText(text);
    expect(parsed.issues).toHaveLength(0);
    const edited = applyEdit(
      text,
      ['items', 'item_011000', 'value'],
      -1,
      'set',
      { insertSpaces: true, tabSize: 2 },
      '\n',
    );
    const diff = buildDiff(text, edited.text);
    const elapsed = Date.now() - started;

    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    expect(elapsed).toBeLessThan(8000);
  });

  it('builds a tree for thousands of sessions quickly', () => {
    const sessions = Array.from({ length: 5000 }, (_, index) => ({
      id: `ses_${index}`,
      ...(index % 10 !== 0 ? { parentID: `ses_${index - (index % 10)}` } : {}),
      created: index,
    }));
    const started = Date.now();
    const rows = buildSessionTree(sessions);
    expect(rows).toHaveLength(5000);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('keeps the activity buffer bounded during an event storm', () => {
    let buffer: ReturnType<typeof appendActivity> = [];
    const started = Date.now();
    for (let index = 0; index < 20000; index += 1) {
      buffer = appendActivity(
        buffer,
        { id: `evt_${index}`, ts: 't', sessionID: 'ses_1', type: 'session.tool.called', label: 'call' },
        200,
      );
    }
    expect(buffer).toHaveLength(200);
    expect(buffer[199]?.id).toBe('evt_19999');
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
