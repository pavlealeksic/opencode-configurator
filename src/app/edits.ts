import path from 'node:path';
import type { Environment } from './environment';
import { primaryUserFile } from '../core/config/discovery';
import { isPlainObject } from '../core/config/selectors';
import type { ConfigFile, LoadedDocument } from '../core/config/types';

export function docFor(env: Environment, filePath: string): LoadedDocument | undefined {
  return env.documents.get(filePath);
}

export function userFile(env: Environment): ConfigFile {
  return primaryUserFile(env.discovery.files) ?? env.discovery.files[0]!;
}

export function cliFile(env: Environment): ConfigFile | undefined {
  return env.discovery.files.find((file) => path.basename(file.path) === 'cli.json');
}

export function sectionName(env: Environment, file: ConfigFile, modern: string, legacy?: string): string {
  const value = docFor(env, file.path)?.value;
  if (isPlainObject(value)) {
    if (isPlainObject(value[modern])) return modern;
    if (legacy && isPlainObject(value[legacy])) return legacy;
  }
  return modern;
}

/** Path prefix for MCP servers: `mcp.servers` (v2) or `mcp` (legacy direct map). */
export function mcpBase(env: Environment, file: ConfigFile): string[] {
  const value = docFor(env, file.path)?.value;
  if (!isPlainObject(value)) return ['mcp', 'servers'];
  const mcp = value.mcp;
  if (mcp === undefined) return ['mcp', 'servers'];
  if (isPlainObject(mcp) && isPlainObject(mcp.servers)) return ['mcp', 'servers'];
  return ['mcp'];
}

export function fileContainingMcp(env: Environment, name: string): ConfigFile | undefined {
  for (const file of env.discovery.files) {
    const doc = docFor(env, file.path);
    if (!doc) continue;
    const value = doc.value;
    if (!isPlainObject(value)) continue;
    const mcp = value.mcp;
    const servers = isPlainObject(mcp) && isPlainObject(mcp.servers) ? mcp.servers : mcp;
    if (isPlainObject(servers) && isPlainObject(servers[name])) return file;
  }
  return undefined;
}

export function fileContainingAgent(env: Environment, name: string): ConfigFile | undefined {
  return env.discovery.files.find((file) => {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) return false;
    const agents = isPlainObject(value.agents) ? value.agents : isPlainObject(value.agent) ? value.agent : undefined;
    return Boolean(agents && isPlainObject(agents) && isPlainObject(agents[name]));
  });
}

export function fileContainingProvider(env: Environment, name: string): ConfigFile | undefined {
  return env.discovery.files.find((file) => {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) return false;
    const providers = isPlainObject(value.providers) ? value.providers : isPlainObject(value.provider) ? value.provider : undefined;
    return Boolean(providers && isPlainObject(providers) && isPlainObject(providers[name]));
  });
}

export function fileContainingCommand(env: Environment, name: string): ConfigFile | undefined {
  return env.discovery.files.find((file) => {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) return false;
    const commands = isPlainObject(value.commands) ? value.commands : isPlainObject(value.command) ? value.command : undefined;
    return Boolean(commands && isPlainObject(commands) && isPlainObject(commands[name]));
  });
}

export function displayPath(filePath: string, home = process.env.HOME ?? ''): string {
  if (home && filePath.startsWith(home)) return `~${filePath.slice(home.length)}`;
  return filePath;
}
