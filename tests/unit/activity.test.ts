import { describe, expect, it } from 'vitest';
import { appendActivity, describeActivity } from '../../src/core/opencode/activity';
import type { RuntimeEvent } from '../../src/core/opencode/event-stream';

function event(type: string, data: Record<string, unknown>): RuntimeEvent {
  return { id: 'evt_1', created: 1000, type, data };
}

describe('tool activity', () => {
  it('describes called, success and failed tool events', () => {
    expect(
      describeActivity(event('session.tool.called', { sessionID: 'ses_1', id: 'call_1', input: { command: 'ls -la' } })),
    ).toMatchObject({ sessionID: 'ses_1', callId: 'call_1', label: 'call call_1', detail: 'ls -la' });

    expect(
      describeActivity(event('session.tool.success', { sessionID: 'ses_1', id: 'call_1', metadata: { exit: 0 } })),
    ).toMatchObject({ detail: 'exit 0' });

    expect(
      describeActivity(event('session.tool.failed', { sessionID: 'ses_1', id: 'call_1', error: { message: 'boom' } })),
    ).toMatchObject({ detail: 'boom' });
  });

  it('ignores granular and unrelated events', () => {
    expect(describeActivity(event('session.tool.progress', { sessionID: 'ses_1' }))).toBeUndefined();
    expect(describeActivity(event('session.tool.input.started', { sessionID: 'ses_1' }))).toBeUndefined();
    expect(describeActivity(event('session.status', { sessionID: 'ses_1' }))).toBeUndefined();
  });

  it('caps the activity buffer', () => {
    let buffer = [] as ReturnType<typeof appendActivity>;
    for (let index = 0; index < 500; index += 1) {
      buffer = appendActivity(
        buffer,
        { id: `evt_${index}`, ts: 't', sessionID: 'ses_1', type: 'session.tool.called', label: 'x' },
        50,
      );
    }
    expect(buffer).toHaveLength(50);
    expect(buffer[0]?.id).toBe('evt_450');
    expect(buffer[buffer.length - 1]?.id).toBe('evt_499');
  });
});
