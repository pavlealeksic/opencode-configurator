import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpenCodeApi } from '../../src/core/opencode/api';

const skip = process.platform === 'win32';

let root: string;
let script: string;
let logFile: string;
let api: OpenCodeApi;
const saved: Record<string, string | undefined> = {};

const FAKE = `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(args) + '\\n');
if (args[0] !== 'api') process.exit(1);
const method = args[1];
const target = args[2];
if (method === 'GET' && target === '/api/session') {
  console.log(JSON.stringify({ data: [{ id: 'ses_1', title: 'Test', time: { created: 1, updated: 2 } }] }));
} else if (method === 'GET' && target === '/api/session/active') {
  console.log(JSON.stringify({ data: { ses_1: { type: 'running' } } }));
} else if (method === 'GET' && target.endsWith('/message')) {
  console.log(JSON.stringify({ data: [{ id: 'msg_1', type: 'assistant', content: [{ type: 'text', text: 'hi' }] }] }));
} else if (method === 'POST' && target.endsWith('/interrupt')) {
  console.log(JSON.stringify({ interrupted: true }));
} else if (method === 'POST' && (target.endsWith('/model') || target.endsWith('/agent'))) {
  process.stdout.write('');
} else {
  process.stderr.write('unsupported');
  process.exit(1);
}
`;

beforeAll(async () => {
  if (skip) return;
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-api-'));
  script = path.join(root, 'opencode');
  logFile = path.join(root, 'log.jsonl');
  await fs.writeFile(script, FAKE, { mode: 0o755 });
  for (const name of ['FAKE_LOG']) saved[name] = process.env[name];
  process.env.FAKE_LOG = logFile;
  api = new OpenCodeApi(script, root, 5000);
});

afterAll(async () => {
  if (skip) return;
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await fs.rm(root, { recursive: true, force: true });
});

describe.skipIf(skip)('OpenCodeApi', () => {
  it('reads sessions and active status', async () => {
    const sessions = await api.listSessions();
    expect(sessions[0]?.id).toBe('ses_1');
    const active = await api.activeSessions();
    expect(active.ses_1?.type).toBe('running');
  });

  it('requests messages with a limit and order', async () => {
    const messages = await api.listMessages('ses_1', 30);
    expect(messages[0]?.content?.[0]?.text).toBe('hi');
    const log = (await fs.readFile(logFile, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    const call = log.find((args: string[]) => args[2]?.endsWith('/message'));
    expect(call).toContain('--param');
    expect(call).toContain('limit=30');
    expect(call).toContain('order=desc');
  });

  it('interrupts and switches model/agent through the verified endpoints', async () => {
    expect(await api.interrupt('ses_1')).toBe(true);
    await api.switchModel('ses_1', { providerID: 'p', id: 'm1', variant: 'default' });
    await api.switchAgent('ses_1', 'review');

    const log = (await fs.readFile(logFile, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    const post = (suffix: string) => log.find((args: string[]) => args[2]?.endsWith(suffix));
    expect(post('/model')).toContain('--data');
    const data = post('/model')![post('/model')!.indexOf('--data') + 1];
    expect(JSON.parse(data)).toEqual({ model: { providerID: 'p', id: 'm1', variant: 'default' } });
    expect(post('/agent')).toContain('--data');
    expect(JSON.parse(post('/agent')![post('/agent')!.indexOf('--data') + 1])).toEqual({ agent: 'review' });
  });
});
