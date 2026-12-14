import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fallbackConfigDir } from '../opencode/installation';
import type { ConfigFile, ConfigScope, SourceEntry } from './types';

export interface DiscoveryResult {
  files: ConfigFile[];
  sources: SourceEntry[];
  configDir: string;
  projectDir: string;
  warnings: string[];
}

const KNOWN_CONFIG_FILES: Array<{ name: string; format: 'json' | 'jsonc'; label: string }> = [
  { name: 'opencode.json', format: 'json', label: 'OpenCode settings' },
  { name: 'opencode.jsonc', format: 'jsonc', label: 'OpenCode settings (JSONC)' },
  { name: 'cli.json', format: 'json', label: 'CLI keybindings / theme' },
  { name: 'tui.json', format: 'json', label: 'TUI plugins' },
];

/** Files that must never be surfaced or edited by the configurator. */
const NEVER_CONFIG = new Set(['service.json', 'package.json', 'package-lock.json', 'bun.lock']);

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function inferFormat(filePath: string): 'json' | 'jsonc' {
  return filePath.toLowerCase().endsWith('.jsonc') ? 'jsonc' : 'json';
}

async function canWrite(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath, fs.constants.W_OK);
    return true;
  } catch {
    try {
      await fs.access(path.dirname(filePath), fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
}

async function describe(
  filePath: string,
  scope: ConfigScope,
  origin: 'document' | 'candidate',
  label: string,
): Promise<ConfigFile> {
  let exists = false;
  try {
    const stat = await fs.stat(filePath);
    exists = stat.isFile();
  } catch {
    exists = false;
  }
  const writable = await canWrite(filePath);
  return {
    path: filePath,
    scope,
    format: inferFormat(filePath),
    exists,
    writable,
    origin,
    label,
  };
}

/**
 * Discover configuration sources.
 *
 * Verified against OpenCode v2.5.1: `opencode debug config` reports document sources and
 * directory roots, and a project `opencode.json` / `.opencode/opencode.json` is included when
 * it is the working directory. `service.json` is deliberately excluded: it holds a secret.
 */
export async function discoverConfig(options: {
  sources: SourceEntry[];
  configDir?: string;
  cwd: string;
}): Promise<DiscoveryResult> {
  const warnings: string[] = [];
  const configDir = path.resolve(options.configDir || fallbackConfigDir());
  const projectDir = path.resolve(options.cwd);
  const files = new Map<string, ConfigFile>();

  const add = async (
    filePath: string,
    scope: ConfigScope,
    origin: 'document' | 'candidate',
    label: string,
  ): Promise<void> => {
    const resolved = path.resolve(filePath);
    if (NEVER_CONFIG.has(path.basename(resolved).toLowerCase())) return;
    if (files.has(resolved)) return;
    files.set(resolved, await describe(resolved, scope, origin, label));
  };

  for (const source of options.sources) {
    if (source.type !== 'document') continue;
    const resolved = path.resolve(source.path);
    if (NEVER_CONFIG.has(path.basename(resolved).toLowerCase())) continue;
    const scope: ConfigScope = isInside(resolved, projectDir) && !isInside(resolved, configDir) ? 'project' : 'user';
    const base = path.basename(resolved);
    await add(resolved, scope, 'document', `${scope === 'project' ? 'Project' : 'User'} · ${base}`);
  }

  for (const known of KNOWN_CONFIG_FILES) {
    await add(path.join(configDir, known.name), 'user', 'candidate', `User · ${known.name} (${known.label})`);
  }

  for (const name of ['opencode.json', 'opencode.jsonc']) {
    await add(path.join(projectDir, name), 'project', 'candidate', `Project · ${name}`);
    await add(path.join(projectDir, '.opencode', name), 'project', 'candidate', `Project · .opencode/${name}`);
  }

  if (files.size === 0) warnings.push('No configuration files were discovered.');

  const ordered = [...files.values()].sort((a, b) => {
    const scopeWeight = (file: ConfigFile): number => (file.scope === 'project' ? 2 : 1);
    if (scopeWeight(a) !== scopeWeight(b)) return scopeWeight(a) - scopeWeight(b);
    if (a.origin !== b.origin) return a.origin === 'document' ? -1 : 1;
    return a.path.localeCompare(b.path);
  });

  return {
    files: ordered,
    sources: options.sources,
    configDir,
    projectDir,
    warnings,
  };
}

/** Primary user-level file to create/edit when a change has no obvious target. */
export function primaryUserFile(files: ConfigFile[]): ConfigFile | undefined {
  const userFiles = files.filter((file) => file.scope === 'user');
  return (
    userFiles.find((file) => file.exists && file.writable && file.path.endsWith('opencode.jsonc')) ??
    userFiles.find((file) => file.exists && file.writable && file.path.endsWith('opencode.json')) ??
    userFiles.find((file) => file.writable && file.path.endsWith('opencode.json')) ??
    userFiles.find((file) => file.writable)
  );
}

export function fileByBasename(files: ConfigFile[], name: string): ConfigFile | undefined {
  return files.find((file) => path.basename(file.path) === name);
}
