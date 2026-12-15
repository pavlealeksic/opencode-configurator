import type { SourceEntry } from '../config/types';
import { run } from './exec';

export interface PermissionRule {
  action: string;
  resource: string;
  effect: string;
}

export interface AgentInfo {
  id: string;
  name: string;
  description?: string;
  mode?: string;
  hidden?: boolean;
  model?: string;
  permissions?: PermissionRule[];
}

export interface McpStatus {
  name: string;
  connected: boolean;
  status: string;
  message?: string;
}

export interface PluginInfo {
  id: string;
  version: string;
  source: string;
  local: boolean;
}

export interface SessionInfo {
  id: string;
  title: string;
  updated?: string;
}

export interface SkillInfo {
  name: string;
  description?: string;
  path: string;
  source: 'user' | 'project';
}

export interface ModelUsage {
  model: string;
  steps: number;
  tokens: { input: number; output: number; reasoning: number; cacheRead: number; cacheWrite: number };
  cost?: number;
}

export interface UsageSummary {
  range?: { from: number; to: number };
  sessions?: number;
  subagents?: number;
  prompts?: number;
  steps?: number;
  tokens: { input: number; output: number; reasoning: number; cacheRead: number; cacheWrite: number };
  cost?: number;
  costSource: 'opencode-reported' | 'unknown';
  tools?: { calls: number; succeeded: number; failed: number; unfinished: number };
  models?: ModelUsage[];
  activeDays?: number;
  streak?: number;
}

export interface AuthEntry {
  name: string;
  method: string;
  status: string;
}

export interface ProbeResult<T> {
  ok: boolean;
  value: T;
  error?: string;
}

export interface ProbeContext {
  executable?: string;
  cwd: string;
  timeoutMs?: number;
}

async function call(ctx: ProbeContext, args: string[], timeoutMs?: number) {
  if (!ctx.executable) return { code: null, stdout: '', stderr: '', timedOut: false, error: 'OpenCode unavailable' };
  return run(ctx.executable, args, { cwd: ctx.cwd, timeoutMs: timeoutMs ?? ctx.timeoutMs ?? 8000 });
}

export async function probeConfigSources(ctx: ProbeContext): Promise<ProbeResult<SourceEntry[]>> {
  const result = await call(ctx, ['debug', 'config'], 6000);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  try {
    const parsed = JSON.parse(result.stdout) as unknown;
    if (!Array.isArray(parsed)) return { ok: false, value: [], error: 'Unexpected config source shape' };
    const sources: SourceEntry[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      if (typeof record.path !== 'string') continue;
      sources.push({
        type: typeof record.type === 'string' ? record.type : 'unknown',
        path: record.path,
        ...(record.info !== undefined ? { info: record.info } : {}),
      });
    }
    return { ok: true, value: sources };
  } catch (error) {
    return { ok: false, value: [], error: String(error) };
  }
}

export async function probeAgents(ctx: ProbeContext): Promise<ProbeResult<AgentInfo[]>> {
  const result = await call(ctx, ['debug', 'agents']);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  try {
    const parsed = JSON.parse(result.stdout) as unknown;
    if (!Array.isArray(parsed)) return { ok: false, value: [], error: 'Unexpected agent shape' };
    const agents: AgentInfo[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      if (typeof record.id !== 'string') continue;
      const permissions = Array.isArray(record.permissions)
        ? (record.permissions as PermissionRule[]).filter((rule) => rule && typeof rule === 'object')
        : undefined;
      agents.push({
        id: record.id,
        name: typeof record.name === 'string' ? record.name : record.id,
        ...(typeof record.description === 'string' ? { description: record.description } : {}),
        ...(typeof record.mode === 'string' ? { mode: record.mode } : {}),
        ...(typeof record.hidden === 'boolean' ? { hidden: record.hidden } : {}),
        ...(typeof record.model === 'string' ? { model: record.model } : {}),
        ...(permissions ? { permissions } : {}),
      });
    }
    return { ok: true, value: agents };
  } catch (error) {
    return { ok: false, value: [], error: String(error) };
  }
}

export async function probeModels(ctx: ProbeContext): Promise<ProbeResult<string[]>> {
  const result = await call(ctx, ['models']);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  const models = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .sort((a, b) => a.localeCompare(b));
  return { ok: true, value: models };
}

export async function probeMcp(ctx: ProbeContext): Promise<ProbeResult<McpStatus[]>> {
  const result = await call(ctx, ['mcp', 'list']);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  const servers: McpStatus[] = [];
  for (const line of result.stdout.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = /^([^\s]+)\s+(\S+)\s+(.*)$/.exec(trimmed);
    if (!match) continue;
    const [, mark = '', name = '', message = ''] = match;
    const connected = /[✓✔]/.test(mark) || /connected/i.test(message);
    servers.push({
      name,
      connected,
      status: message.trim() || (connected ? 'connected' : 'unknown'),
      ...(message.trim() ? { message: message.trim() } : {}),
    });
  }
  return { ok: true, value: servers };
}

export async function probePlugins(ctx: ProbeContext): Promise<ProbeResult<PluginInfo[]>> {
  const result = await call(ctx, ['plugin', 'list']);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  const lines = result.stdout.split('\n').filter((line) => line.trim().length > 0);
  const plugins: PluginInfo[] = [];
  for (const line of lines.slice(1)) {
    const parts = line.trim().split(/\s{2,}/);
    if (parts.length < 3) continue;
    const [id = '', version = '', source = ''] = parts;
    plugins.push({ id, version, source, local: !/\b(npm|registry)\b/i.test(source) && !/^@?[\w.-]+@[\d^~]/.test(source) });
  }
  return { ok: true, value: plugins };
}

export async function probeSessions(ctx: ProbeContext): Promise<ProbeResult<SessionInfo[]>> {
  const result = await call(ctx, ['session', 'list']);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  const sessions: SessionInfo[] = [];
  for (const line of result.stdout.split('\n')) {
    if (!line.trim()) continue;
    const [id, title, updated] = line.split('\t');
    if (!id) continue;
    sessions.push({
      id,
      title: (title ?? '').trim() || '(untitled)',
      ...(updated ? { updated: updated.trim() } : {}),
    });
  }
  return { ok: true, value: sessions };
}

export async function probeAuth(ctx: ProbeContext): Promise<ProbeResult<AuthEntry[]>> {
  const result = await call(ctx, ['auth', 'list']);
  if (result.code !== 0) return { ok: false, value: [], error: result.error ?? result.stderr.trim() };
  const entries: AuthEntry[] = [];
  for (const line of result.stdout.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s{2,}/);
    if (parts.length < 2) continue;
    entries.push({
      name: parts[0] ?? '',
      method: parts[1] ?? '',
      status: parts[2] ?? 'stored',
    });
  }
  return { ok: true, value: entries };
}

export async function probeStats(
  ctx: ProbeContext,
  days?: number,
  projectOnly?: boolean,
): Promise<ProbeResult<UsageSummary | null>> {
  const rangeArgs = days && days > 0 ? ['--days', String(days)] : ['--all'];
  const scopeArgs = projectOnly ? ['--project', '.'] : [];
  const result = await call(ctx, ['stats', '--json', ...rangeArgs, ...scopeArgs, '--models', '--cost', '--tools']);
  if (result.code !== 0) return { ok: false, value: null, error: result.error ?? result.stderr.trim() };
  try {
    const parsed = JSON.parse(result.stdout) as Record<string, unknown>;
    const tokens = (parsed.tokens ?? {}) as Record<string, unknown>;
    const cache = (tokens.cache ?? {}) as Record<string, unknown>;
    const tools = (parsed.tools ?? {}) as Record<string, unknown>;
    const totals = (tools.totals ?? {}) as Record<string, unknown>;
    const asNumber = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
    return {
      ok: true,
      value: {
        ...(parsed.range && typeof parsed.range === 'object' ? { range: parsed.range as { from: number; to: number } } : {}),
        ...(typeof parsed.sessions === 'number' ? { sessions: parsed.sessions } : {}),
        ...(typeof parsed.subagents === 'number' ? { subagents: parsed.subagents } : {}),
        ...(typeof parsed.prompts === 'number' ? { prompts: parsed.prompts } : {}),
        ...(typeof parsed.steps === 'number' ? { steps: parsed.steps } : {}),
        tokens: {
          input: asNumber(tokens.input),
          output: asNumber(tokens.output),
          reasoning: asNumber(tokens.reasoning),
          cacheRead: asNumber(cache.read),
          cacheWrite: asNumber(cache.write),
        },
        ...(typeof parsed.cost === 'number' ? { cost: parsed.cost } : {}),
        costSource: typeof parsed.cost === 'number' ? 'opencode-reported' : 'unknown',
        ...(parsed.tools
          ? {
              tools: {
                calls: asNumber(totals.calls),
                succeeded: asNumber(totals.succeeded),
                failed: asNumber(totals.failed),
                unfinished: asNumber(totals.unfinished),
              },
            }
          : {}),
        ...(typeof parsed.activeDays === 'number' ? { activeDays: parsed.activeDays } : {}),
        ...(typeof parsed.streak === 'number' ? { streak: parsed.streak } : {}),
        ...(Array.isArray(parsed.models)
          ? {
              models: (parsed.models as Array<Record<string, unknown>>)
                .map((entry) => {
                  const model = (entry.model ?? {}) as Record<string, unknown>;
                  const providerID = typeof model.providerID === 'string' ? model.providerID : '';
                  const id = typeof model.id === 'string' ? model.id : '';
                  const tokens = (entry.tokens ?? {}) as Record<string, unknown>;
                  const cache = (tokens.cache ?? {}) as Record<string, unknown>;
                  return {
                    model: providerID && id ? `${providerID}/${id}` : id || providerID || 'unknown',
                    steps: asNumber(entry.steps),
                    tokens: {
                      input: asNumber(tokens.input),
                      output: asNumber(tokens.output),
                      reasoning: asNumber(tokens.reasoning),
                      cacheRead: asNumber(cache.read),
                      cacheWrite: asNumber(cache.write),
                    },
                    ...(typeof entry.cost === 'number' ? { cost: entry.cost } : {}),
                  } satisfies ModelUsage;
                })
                .sort((a, b) => b.steps - a.steps),
            }
          : {}),
      },
    };
  } catch (error) {
    return { ok: false, value: null, error: String(error) };
  }
}
