import os from 'node:os';
import { run } from './exec';

export interface InstallationInfo {
  available: boolean;
  executable?: string;
  version?: string;
  source: 'configured' | 'path' | 'none';
  configDir?: string;
  dataDir?: string;
  stateDir?: string;
  paths: Record<string, string>;
  error?: string;
}

const SEMVER = /(\d+\.\d+\.\d+(?:[-+][\w.]+)?)/;

function parsePaths(stdout: string): Record<string, string> {
  const paths: Record<string, string> = {};
  for (const line of stdout.split('\n')) {
    const match = /^\s*([a-z][a-z0-9_-]*)\s+(.+?)\s*$/i.exec(line);
    if (match?.[1] && match[2]) paths[match[1]] = match[2];
  }
  return paths;
}

/**
 * Detect the installed OpenCode. Verified against OpenCode v2.5.1:
 * `opencode --version` and `opencode debug paths`.
 */
export async function detectInstallation(
  configuredPath?: string,
  options: { cwd?: string; timeoutMs?: number } = {},
): Promise<InstallationInfo> {
  const candidates: Array<{ value: string; source: 'configured' | 'path' }> = [];
  if (configuredPath?.trim()) candidates.push({ value: configuredPath.trim(), source: 'configured' });
  if (process.env.OPENCODE_BIN) candidates.push({ value: process.env.OPENCODE_BIN, source: 'configured' });
  candidates.push({ value: 'opencode', source: 'path' });

  let lastError = 'OpenCode was not found on PATH.';
  for (const candidate of candidates) {
    const versionResult = await run(candidate.value, ['--version'], {
      timeoutMs: options.timeoutMs ?? 4000,
      cwd: options.cwd,
    });
    if (versionResult.code !== 0) {
      lastError = versionResult.error ?? versionResult.stderr.trim() ?? lastError;
      continue;
    }
    const version = SEMVER.exec(versionResult.stdout)?.[0];
    if (!version) {
      lastError = 'OpenCode responded but did not report a version.';
      continue;
    }

    const pathsResult = await run(candidate.value, ['debug', 'paths'], {
      timeoutMs: options.timeoutMs ?? 4000,
      cwd: options.cwd,
    });
    const paths = pathsResult.code === 0 ? parsePaths(pathsResult.stdout) : {};

    return {
      available: true,
      executable: candidate.value,
      version,
      source: candidate.source,
      ...(paths.config ? { configDir: paths.config } : {}),
      ...(paths.data ? { dataDir: paths.data } : {}),
      ...(paths.state ? { stateDir: paths.state } : {}),
      paths,
    };
  }

  return {
    available: false,
    source: 'none',
    paths: {},
    error: lastError,
  };
}

export function fallbackConfigDir(): string {
  if (process.env.XDG_CONFIG_HOME) return `${process.env.XDG_CONFIG_HOME}/opencode`;
  if (process.platform === 'win32') {
    return `${process.env.APPDATA ?? `${os.homedir()}\\AppData\\Roaming`}\\opencode`;
  }
  return `${os.homedir()}/.config/opencode`;
}
