import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';

export type StreamStatus = 'off' | 'connecting' | 'connected' | 'reconnecting' | 'stopped';

export interface RuntimeEvent {
  id?: string;
  type: string;
  created?: number;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface EventStreamOptions {
  executable: string;
  cwd: string;
  onEvent: (event: RuntimeEvent) => void;
  onStatus: (status: StreamStatus) => void;
  /** Restart delay base in ms. */
  backoffMs?: number;
}

/**
 * Subscribes to OpenCode's verified SSE endpoint (`GET /api/event`) through
 * `opencode api`, so authentication stays inside OpenCode. Reconnects with
 * exponential backoff and never throws into the UI.
 */
export class EventStream {
  private child: ChildProcessByStdio<null, Readable, Readable> | null = null;
  private stopped = false;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: EventStreamOptions) {}

  start(): void {
    if (this.child) return;
    this.stopped = false;
    this.attempt = 0;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.child?.kill();
    this.child = null;
  }

  private connect(): void {
    if (this.stopped) return;
    this.options.onStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');

    const child = spawn(this.options.executable, ['api', 'GET', '/api/event'], {
      cwd: this.options.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.child = child;
    let buffer = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      buffer += chunk;
      let index = buffer.indexOf('\n');
      while (index >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        this.handleLine(line);
        index = buffer.indexOf('\n');
      }
    });

    child.stderr.on('data', () => undefined);
    child.on('error', () => undefined);
    child.on('close', () => {
      this.child = null;
      if (this.stopped) return;
      this.options.onStatus('reconnecting');
      const delay = Math.min(30000, (this.options.backoffMs ?? 1000) * 2 ** this.attempt);
      this.attempt = Math.min(this.attempt + 1, 5);
      this.timer = setTimeout(() => this.connect(), delay);
    });
  }

  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const payload = trimmed.slice(5).trim();
    if (!payload) return;
    try {
      const event = JSON.parse(payload) as RuntimeEvent;
      if (typeof event.type !== 'string') return;
      this.attempt = 0;
      this.options.onStatus('connected');
      this.options.onEvent(event);
    } catch {
      // Ignore malformed frames; the stream remains usable.
    }
  }
}

/** Events that should trigger a session snapshot refresh. */
export function isSessionMutation(type: string): boolean {
  return /^(session\.(created|deleted|renamed|moved|archived|unarchived|execution\.|status|idle|agent\.|model\.|forked|permissions|usage\.updated)|server\.connected)/.test(
    type,
  );
}
