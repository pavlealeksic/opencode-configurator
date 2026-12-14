import { describe, expect, it } from 'vitest';
import { toSessionView, type SessionView } from '../../src/app/environment';
import type { RuntimeMessage, RuntimeSession } from '../../src/core/opencode/api';
import { assistantText } from '../../src/core/opencode/api';
import { isSessionMutation } from '../../src/core/opencode/event-stream';
import { buildSessionTree } from '../../src/core/opencode/session-tree';

function session(overrides: Partial<RuntimeSession> = {}): RuntimeSession {
  return {
    id: 'ses_1',
    title: 'Test',
    agent: 'build',
    model: { id: 'm1', providerID: 'p' },
    time: { created: 1000, updated: 5000, idle: 5000 },
    ...overrides,
  };
}

describe('toSessionView', () => {
  it('maps API statuses without inventing a running state', () => {
    expect(toSessionView(session(), { ses_1: { type: 'running' } }, 6000).status).toBe('running');
    expect(toSessionView(session(), { ses_1: { type: 'retry' } }, 6000).status).toBe('retry');
    expect(toSessionView(session({ outcome: 'succeeded' }), {}, 6000).status).toBe('completed');
    expect(toSessionView(session({ outcome: 'failed' }), {}, 6000).status).toBe('failed');
    expect(toSessionView(session({ outcome: 'interrupted' }), {}, 6000).status).toBe('interrupted');
    expect(toSessionView(session(), {}, 6000).status).toBe('idle');
  });

  it('maps hierarchy, model, tokens and duration', () => {
    const view = toSessionView(
      session({
        parentID: 'ses_parent',
        cost: 0.5,
        tokens: { input: 10, output: 2, reasoning: 1, cache: { read: 3, write: 0 } },
        location: { directory: '/tmp/project' },
      }),
      {},
      6000,
    );
    expect(view.parentID).toBe('ses_parent');
    expect(view.model).toBe('p/m1');
    expect(view.cost).toBe(0.5);
    expect(view.tokens?.input).toBe(10);
    expect(view.directory).toBe('/tmp/project');
    expect(view.durationMs).toBe(4000);
  });

  it('uses the busy timestamp for a running duration', () => {
    const view = toSessionView(
      session({ time: { created: 1000, updated: 5000, busy: 4000, idle: 3500 } }),
      { ses_1: { type: 'running' } },
      10000,
    );
    expect(view.durationMs).toBe(6000);
  });
});

describe('buildSessionTree', () => {
  const row = (id: string, parentID?: string, created = 0): SessionView => ({
    id,
    ...(parentID ? { parentID } : {}),
    title: id,
    status: 'idle',
    created,
    updated: created,
  });

  it('nests children under their parent', () => {
    const rows = buildSessionTree([row('a', undefined, 1), row('b', 'a', 2), row('c', 'a', 3)]);
    expect(rows.map((entry) => [entry.session.id, entry.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 1],
    ]);
  });

  it('renders orphaned and cyclic sessions instead of dropping them', () => {
    const rows = buildSessionTree([row('x', 'missing'), row('a', 'b'), row('b', 'a')]);
    expect(rows.map((entry) => entry.session.id).sort()).toEqual(['a', 'b', 'x']);
    const depths = Object.fromEntries(rows.map((entry) => [entry.session.id, entry.depth]));
    expect(depths.x).toBe(0);
    expect(depths.a).toBe(0);
    expect(depths.b).toBe(1);
  });
});

describe('assistantText', () => {
  it('extracts assistant text only', () => {
    const messages: RuntimeMessage[] = [
      { id: 'm1', type: 'assistant', content: [{ type: 'reasoning', text: 'thinking' }, { type: 'text', text: 'Hello' }] },
      { id: 'm2', type: 'user', content: [{ type: 'text', text: 'ignored' }] },
    ];
    expect(assistantText(messages)).toBe('Hello');
  });
});

describe('isSessionMutation', () => {
  it('accepts lifecycle events and ignores token-level noise', () => {
    expect(isSessionMutation('session.status')).toBe(true);
    expect(isSessionMutation('session.execution.started')).toBe(true);
    expect(isSessionMutation('server.connected')).toBe(true);
    expect(isSessionMutation('session.tool.progress')).toBe(false);
    expect(isSessionMutation('session.step.first-token')).toBe(false);
    expect(isSessionMutation('message.part.updated')).toBe(false);
  });
});
