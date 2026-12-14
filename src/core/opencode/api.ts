import { AppError } from '../errors';
import { run, type RunResult } from './exec';

export interface ModelRef {
  id: string;
  providerID: string;
  variant?: string;
}

export interface RuntimeSession {
  id: string;
  parentID?: string;
  title?: string;
  agent?: string;
  model?: ModelRef;
  cost?: number;
  tokens?: {
    input: number;
    output: number;
    reasoning: number;
    cache: { read: number; write: number };
  };
  outcome?: 'succeeded' | 'failed' | 'interrupted';
  time: { created: number; updated: number; busy?: number; idle?: number; archived?: number };
  location?: { directory?: string };
}

export interface RuntimeMessage {
  id: string;
  type: string;
  agent?: string;
  model?: ModelRef;
  time?: { created?: number; firstToken?: number; streamed?: number; completed?: number };
  content?: Array<Record<string, unknown>>;
}

export interface ActiveSession {
  type: 'running' | string;
}

function parseJson<T>(text: string, context: string): T {
  try {
    return JSON.parse(text) as T;
  } catch (error) {
    throw new AppError('OPENCODE_UNAVAILABLE', `OpenCode returned non-JSON for ${context}`, {
      details: { error: String(error), sample: text.slice(0, 300) },
    });
  }
}

/**
 * Verified against OpenCode 2.5.1's `/openapi.json` and `opencode api`.
 * All calls go through the CLI so authentication is handled by OpenCode itself.
 */
export class OpenCodeApi {
  constructor(
    private readonly executable: string,
    private readonly cwd: string,
    private readonly timeoutMs = 10000,
  ) {}

  private async call(args: string[], timeoutMs?: number): Promise<RunResult> {
    const result = await run(this.executable, ['api', ...args], {
      cwd: this.cwd,
      timeoutMs: timeoutMs ?? this.timeoutMs,
    });
    if (result.code !== 0) {
      throw new AppError('OPENCODE_UNAVAILABLE', `OpenCode API call failed: ${args.join(' ')}`, {
        details: { stderr: result.stderr.slice(0, 500), stdout: result.stdout.slice(0, 300), code: result.code },
      });
    }
    return result;
  }

  private async getJson<T>(path: string, params: Record<string, string> = {}, timeoutMs?: number): Promise<T> {
    const args = ['GET', path];
    for (const [key, value] of Object.entries(params)) args.push('--param', `${key}=${value}`);
    const result = await this.call(args, timeoutMs);
    return parseJson<T>(result.stdout, path);
  }

  private async post(path: string, body?: unknown, params: Record<string, string> = {}): Promise<string> {
    const args = ['POST', path];
    for (const [key, value] of Object.entries(params)) args.push('--param', `${key}=${value}`);
    if (body !== undefined) args.push('--data', JSON.stringify(body));
    return (await this.call(args)).stdout;
  }

  async listSessions(): Promise<RuntimeSession[]> {
    const response = await this.getJson<{ data: RuntimeSession[] }>('/api/session');
    return response.data ?? [];
  }

  async activeSessions(): Promise<Record<string, ActiveSession>> {
    const response = await this.getJson<{ data: Record<string, ActiveSession> }>('/api/session/active');
    return response.data ?? {};
  }

  async listMessages(sessionID: string, limit = 30): Promise<RuntimeMessage[]> {
    const response = await this.getJson<{ data: RuntimeMessage[] }>(
      `/api/session/${sessionID}/message`,
      { limit: String(limit), order: 'desc' },
    );
    return response.data ?? [];
  }

  /** Returns whether an active execution was actually interrupted. */
  async interrupt(sessionID: string, resume = false): Promise<boolean> {
    const output = await this.post(`/api/session/${sessionID}/interrupt`, undefined, { resume: String(resume) });
    if (!output.trim()) return true;
    const parsed = parseJson<{ interrupted?: boolean }>(output, 'session.interrupt');
    return parsed.interrupted ?? true;
  }

  async switchModel(sessionID: string, model: ModelRef): Promise<void> {
    await this.post(`/api/session/${sessionID}/model`, { model });
  }

  async switchAgent(sessionID: string, agent: string): Promise<void> {
    await this.post(`/api/session/${sessionID}/agent`, { agent });
  }

  async listAgents(): Promise<Array<Record<string, unknown>>> {
    const response = await this.getJson<{ data: Array<Record<string, unknown>> }>('/api/agent');
    return response.data ?? [];
  }
}

/** Extract assistant text from a message list, newest first. */
export function assistantText(messages: RuntimeMessage[], limit = 4000): string {
  const chunks: string[] = [];
  for (const message of messages) {
    if (message.type !== 'assistant' || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type === 'text' && typeof part.text === 'string') chunks.push(part.text);
    }
    if (chunks.length > 0) break;
  }
  return chunks.join('\n\n').slice(-limit);
}
