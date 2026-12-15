import type { RuntimeEvent } from './event-stream';
import { redactText } from '../security/secrets';

export interface ActivityEntry {
  id: string;
  ts: string;
  sessionID: string;
  type: string;
  callId?: string;
  label: string;
  detail?: string;
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function summarize(value: unknown): string | undefined {
  const rec = record(value);
  if (!rec) return typeof value === 'string' ? redactText(value).slice(0, 120) : undefined;
  const keys = Object.keys(rec);
  if (keys.length === 0) return undefined;
  const command = firstString(rec.command, rec.path, rec.file, rec.query);
  if (command) return redactText(command).slice(0, 140);
  return keys.slice(0, 4).join(', ');
}

/** Turn the verified `session.tool.called|success|failed` events into a bounded timeline row. */
export function describeActivity(event: RuntimeEvent): ActivityEntry | undefined {
  if (!/^session\.tool\.(called|success|failed)$/.test(event.type)) return undefined;
  const data = record(event.data);
  if (!data) return undefined;
  const sessionID = firstString(data.sessionID);
  if (!sessionID) return undefined;
  const callId = firstString(data.id, data.callID);
  const metadata = record(data.metadata);
  const tool = firstString(data.name, data.tool, metadata?.tool, metadata?.name);
  const label = tool ?? (callId ? `call ${callId.slice(-8)}` : event.type.replace('session.tool.', ''));
  const phase = event.type.replace('session.tool.', '');
  const error = record(data.error) ?? data.error;
  const errorText =
    typeof error === 'string'
      ? redactText(error)
      : firstString(record(error)?.message, record(error)?.name) ?? undefined;
  const detail =
    phase === 'failed'
      ? errorText?.slice(0, 160) ?? 'failed'
      : phase === 'success'
        ? summarize(data.content) ?? (metadata?.exit !== undefined ? `exit ${String(metadata.exit)}` : 'completed')
        : summarize(data.input) ?? 'called';
  return {
    id: event.id ?? `${event.type}-${event.created ?? Date.now()}-${callId ?? ''}`,
    ts: new Date(typeof event.created === 'number' ? event.created : Date.now()).toISOString(),
    sessionID,
    type: event.type,
    ...(callId ? { callId } : {}),
    label,
    ...(detail ? { detail } : {}),
  };
}

export function appendActivity(buffer: ActivityEntry[], entry: ActivityEntry, max = 200): ActivityEntry[] {
  const next = [...buffer, entry];
  return next.length > max ? next.slice(next.length - max) : next;
}
