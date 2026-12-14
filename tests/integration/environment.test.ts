import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnvironment, type Environment } from '../../src/app/environment';
import { createServices, type Services } from '../../src/app/services';
import { runDiagnostics } from '../../src/core/diagnostics/checks';

let root: string;
let configDir: string;
let services: Services;
let env: Environment;
const saved: Record<string, string | undefined> = {};

const FAKE = `#!/usr/bin/env node
const args = process.argv.slice(2);
const cmd = args.join(' ');
const c = process.env.FAKE_CONFIG;
const out = (value) => process.stdout.write(JSON.stringify(value));
if (cmd === '--version') {
  console.log('opencode v9.9.9');
} else if (cmd === 'debug paths') {
  console.log('config ' + c);
  console.log('data ' + c + '/data');
  console.log('state ' + c + '/state');
} else if (cmd === 'debug config') {
  out([
    { type: 'document', path: c + '/opencode.json', info: {
      model: 'p/m1',
      mcp: { servers: { srv: { type: 'local', command: ['echo', 'hi'], disabled: false } } },
      agents: { review: { model: 'p/m2', description: 'reviewer' } },
      providers: { p: { name: 'Provider P', env: ['P_KEY'] } },
      plugins: ['./plugins/x.ts']
    } },
    { type: 'directory', path: c }
  ]);
} else if (cmd === 'api GET /api/session') {
  out({ data: [
    { id: 'ses_1', title: 'Hello world', agent: 'build', model: { id: 'm1', providerID: 'p' },
      time: { created: 1000, updated: 2000, idle: 2000 }, outcome: 'succeeded' },
    { id: 'ses_2', parentID: 'ses_1', title: 'Child task', agent: 'review', model: { id: 'm2', providerID: 'p' },
      time: { created: 3000, updated: 4000, idle: 4000 }, outcome: 'failed' }
  ] });
} else if (cmd === 'api GET /api/session/active') {
  out({ data: {} });
} else if (cmd.startsWith('api GET /api/session/') && cmd.includes('/message')) {
  out({ data: [] });
} else if (cmd === 'auth list') {
  console.log('Provider P  API key  stored');
  console.log('Other       OAuth    stored');
} else if (cmd === 'debug agents') {
  out([
    { id: 'build', name: 'Build', mode: 'primary' },
    { id: 'review', name: 'Review', mode: 'subagent' }
  ]);
} else if (cmd === 'models') {
  console.log('p/m1');
  console.log('p/m2');
} else if (cmd === 'mcp list') {
  console.log('✓ srv connected');
} else if (cmd === 'plugin list') {
  console.log('ID   VERSION  SOURCE');
  console.log('-    local    ' + c + '/plugins/x.ts');
} else if (cmd === 'session list') {
  console.log('ses_1\\tHello world\\t12/14/2026');
} else if (cmd.startsWith('stats --json')) {
  out({ range: { from: 0, to: 1 }, sessions: 1, prompts: 2, steps: 3,
    tokens: { input: 10, output: 5, reasoning: 1, cache: { read: 2, write: 0 } },
    cost: 0.1, models: [{ model: { id: 'm1', providerID: 'p' }, steps: 3, tokens: { input: 10, output: 5, reasoning: 0, cache: { read: 0, write: 0 } }, cost: 0.1 }],
    activeDays: 1, streak: 1,
    tools: { totals: { calls: 2, succeeded: 2, failed: 0, unfinished: 0 }, mode: 'summary' } });
} else {
  process.stderr.write('unsupported: ' + cmd + '\\n');
  process.exit(1);
}
`;

beforeAll(async () => {
  if (process.platform === 'win32') return;
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-env-'));
  configDir = path.join(root, 'config');
  await fs.mkdir(path.join(configDir, 'plugins'), { recursive: true });
  await fs.writeFile(
    path.join(configDir, 'opencode.json'),
    JSON.stringify(
      {
        model: 'p/m1',
        agents: { review: { model: 'p/m2' } },
        mcp: { srv: { type: 'local', command: ['echo', 'hi'], enabled: true } },
      },
      null,
      2,
    ) + '\n',
  );
  await fs.writeFile(path.join(configDir, 'cli.json'), JSON.stringify({ theme: 'dark', keybinds: { 'app.exit': 'ctrl+d' } }));
  await fs.writeFile(path.join(configDir, 'service.json'), JSON.stringify({ password: 'super-secret-value' }));
  await fs.writeFile(path.join(configDir, 'plugins', 'x.ts'), 'export default {};\n');

  const script = path.join(root, 'opencode');
  await fs.writeFile(script, FAKE, { mode: 0o755 });

  for (const name of ['OPENCODE_BIN', 'OPENCODE_CONFIGURATOR_HOME', 'FAKE_CONFIG']) saved[name] = process.env[name];
  process.env.OPENCODE_BIN = script;
  process.env.OPENCODE_CONFIGURATOR_HOME = path.join(root, 'app');
  process.env.FAKE_CONFIG = configDir;

  services = await createServices({ opencodePath: script });
  env = await loadEnvironment(services, { cwd: root });
}, 20000);

afterAll(async () => {
  if (process.platform === 'win32') return;
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await fs.rm(root, { recursive: true, force: true });
});

describe('environment integration (fake OpenCode)', () => {
  it.skipIf(process.platform === 'win32')('detects the installation and version', () => {
    expect(env.installation.available).toBe(true);
    expect(env.installation.version).toBe('9.9.9');
    expect(env.capabilities.tested).toBe(false);
  });

  it.skipIf(process.platform === 'win32')('discovers config files but never service.json', () => {
    const names = env.discovery.files.map((file) => path.basename(file.path));
    expect(names).toContain('opencode.json');
    expect(names).toContain('cli.json');
    expect(names).not.toContain('service.json');
    expect(env.documents.has(path.join(configDir, 'service.json'))).toBe(false);
  });

  it.skipIf(process.platform === 'win32')('merges normalized effective config', () => {
    expect(env.effective.model).toBe('p/m1');
    expect(env.providers.find((provider) => provider.id === 'p')?.models).toEqual(['p/m1', 'p/m2']);
    expect(env.mcp).toHaveLength(1);
    expect(env.mcp[0]?.name).toBe('srv');
    expect(env.mcp[0]?.status?.connected).toBe(true);
  });

  it.skipIf(process.platform === 'win32')('merges built-in and configured agents', () => {
    expect(env.agents.map((agent) => agent.id).sort()).toEqual(['build', 'review']);
    expect(env.agents.find((agent) => agent.id === 'review')?.custom).toBe(true);
    expect(env.agents.find((agent) => agent.id === 'review')?.model).toBe('p/m2');
  });

  it.skipIf(process.platform === 'win32')('reads plugins, sessions and usage with provenance', () => {
    expect(env.plugins).toHaveLength(1);
    expect(env.sessions.map((session) => session.id)).toEqual(['ses_1', 'ses_2']);
    expect(env.sessions[0]?.status).toBe('completed');
    expect(env.sessions[1]?.status).toBe('failed');
    expect(env.sessions[1]?.parentID).toBe('ses_1');
    expect(env.api).toBeDefined();
    expect(env.auth.map((entry) => entry.name)).toContain('Provider P');
    expect(env.providers.find((provider) => provider.id === 'p')?.auth?.method).toBe('API key');
    expect(env.usage?.costSource).toBe('opencode-reported');
    expect(env.usage?.tokens.input).toBe(10);
    expect(env.usage?.models?.[0]?.model).toBe('p/m1');
  });

  it.skipIf(process.platform === 'win32')('reports warnings for an untested version but no errors', () => {
    const report = runDiagnostics(env);
    expect(report.health).toBe('warning');
    expect(report.issues.some((issue) => issue.id === 'version-untested')).toBe(true);
    expect(report.issues.some((issue) => issue.severity === 'error')).toBe(false);
  });
});
