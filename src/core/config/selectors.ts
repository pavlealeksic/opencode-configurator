import type { SourceEntry } from './types';

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Deep merge: objects merge, arrays and scalars replace (OpenCode precedence is per-source). */
export function deepMerge(base: unknown, overlay: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(overlay)) return overlay === undefined ? base : overlay;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    out[key] = key in out ? deepMerge(out[key], value) : value;
  }
  return out;
}

/** Merge document sources in discovery order (later sources win). */
export function mergeSources(sources: SourceEntry[]): Record<string, unknown> {
  let merged: unknown = {};
  for (const source of sources) {
    if (source.type !== 'document' || source.info === undefined) continue;
    merged = deepMerge(merged, source.info);
  }
  return isPlainObject(merged) ? merged : {};
}

export function getPath(root: unknown, path: Array<string | number>): unknown {
  let current = root;
  for (const key of path) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current) && typeof key === 'number') current = current[key];
    else if (isPlainObject(current)) current = current[String(key)];
    else return undefined;
  }
  return current;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return isPlainObject(value) ? value : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Modern v2 keys first, legacy keys second. */
export function pick(root: Record<string, unknown>, modern: string, legacy?: string): unknown {
  if (root[modern] !== undefined) return root[modern];
  if (legacy && root[legacy] !== undefined) return root[legacy];
  return undefined;
}

export interface McpServerConfig {
  type?: 'local' | 'remote' | string;
  command?: string[];
  url?: string;
  enabled?: boolean;
  disabled?: boolean;
  headers?: Record<string, string>;
  environment?: Record<string, string>;
  cwd?: string;
  timeout?: number;
  [key: string]: unknown;
}

export interface McpLine {
  name: string;
  config: McpServerConfig;
}

/** Handle both `mcp.servers` (v2) and direct `mcp.<name>` (legacy, normalized by OpenCode). */
export function mcpServers(config: Record<string, unknown>): McpLine[] {
  const mcp = asRecord(config.mcp);
  const servers = isPlainObject(mcp.servers) ? mcp.servers : mcp;
  return Object.entries(servers)
    .filter(([name, value]) => name !== 'timeout' && isPlainObject(value))
    .map(([name, value]) => ({ name, config: value as McpServerConfig }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function mcpIsEnabled(server: McpServerConfig): boolean {
  if (typeof server.disabled === 'boolean') return !server.disabled;
  if (typeof server.enabled === 'boolean') return server.enabled;
  return true;
}

export function agentEntries(config: Record<string, unknown>): Array<{ name: string; config: Record<string, unknown> }> {
  const agents = asRecord(pick(config, 'agents', 'agent'));
  return Object.entries(agents)
    .filter(([, value]) => isPlainObject(value))
    .map(([name, value]) => ({ name, config: value as Record<string, unknown> }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function providerEntries(config: Record<string, unknown>): Array<{ name: string; config: Record<string, unknown> }> {
  const providers = asRecord(pick(config, 'providers', 'provider'));
  return Object.entries(providers)
    .filter(([, value]) => isPlainObject(value))
    .map(([name, value]) => ({ name, config: value as Record<string, unknown> }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function commandEntries(config: Record<string, unknown>): Array<{ name: string; config: Record<string, unknown> }> {
  const commands = asRecord(pick(config, 'commands', 'command'));
  return Object.entries(commands)
    .filter(([, value]) => isPlainObject(value))
    .map(([name, value]) => ({ name, config: value as Record<string, unknown> }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function pluginEntries(config: Record<string, unknown>): string[] {
  return asArray(pick(config, 'plugins', 'plugin')).map((entry) => {
    if (typeof entry === 'string') return entry;
    if (Array.isArray(entry) && typeof entry[0] === 'string') return entry[0];
    return JSON.stringify(entry);
  });
}

export function defaultModel(config: Record<string, unknown>): string | undefined {
  const model = config.model;
  if (typeof model === 'string') return model;
  if (isPlainObject(model)) {
    const provider = model.providerID;
    const id = model.model;
    if (typeof provider === 'string' && typeof id === 'string') return `${provider}/${id}`;
  }
  return undefined;
}

export function permissionsOf(config: Record<string, unknown>): unknown {
  return config.permissions ?? config.permission;
}
