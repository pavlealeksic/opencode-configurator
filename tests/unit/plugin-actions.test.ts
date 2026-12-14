import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pluginAdd, pluginCheck, pluginRemove, pluginUpdate } from '../../src/core/opencode/plugin-actions';

const skip = process.platform === 'win32';
let root: string;
let script: string;
let logFile: string;

const FAKE = `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(args) + '\\n');
if (args[0] !== 'plugin') process.exit(1);
console.log('ok sk-abcdefghijklmnop');
`;

beforeAll(async () => {
  if (skip) return;
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-plugin-'));
  script = path.join(root, 'opencode');
  logFile = path.join(root, 'log.jsonl');
  await fs.writeFile(script, FAKE, { mode: 0o755 });
  process.env.FAKE_LOG = logFile;
});

afterAll(async () => {
  if (skip) return;
  delete process.env.FAKE_LOG;
  await fs.rm(root, { recursive: true, force: true });
});

describe.skipIf(skip)('plugin lifecycle commands', () => {
  it('invokes the verified subcommands with argument arrays', async () => {
    const added = await pluginAdd(script, root, '@scope/plugin@1.2.3');
    expect(added.ok).toBe(true);
    expect(added.output).not.toContain('sk-abcdefghijklmnop');
    await pluginRemove(script, root, '@scope/plugin@1.2.3');
    await pluginCheck(script, root);
    await pluginUpdate(script, root, 'pkg');

    const calls = (await fs.readFile(logFile, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    expect(calls[0]).toEqual(['plugin', 'add', '@scope/plugin@1.2.3']);
    expect(calls[1]).toEqual(['plugin', 'remove', '@scope/plugin@1.2.3']);
    expect(calls[2]).toEqual(['plugin', 'check']);
    expect(calls[3]).toEqual(['plugin', 'update', 'pkg']);
  });

  it('rejects flag-like or whitespace package specs', async () => {
    await expect(pluginAdd(script, root, '--force')).rejects.toThrow('Invalid package specifier');
    await expect(pluginAdd(script, root, 'two words')).rejects.toThrow('Invalid package specifier');
  });
});
