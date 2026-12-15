import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readAgentDefinition } from '../../src/core/agents/io';

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-agent-'));
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('readAgentDefinition', () => {
  it('reads a JSONC agent definition', async () => {
    const file = path.join(root, 'agent.jsonc');
    await fs.writeFile(file, '{ /* comment */ "description": "review", "mode": "subagent" }');
    const def = await readAgentDefinition(file);
    expect(def.description).toBe('review');
    expect(def.mode).toBe('subagent');
  });

  it('rejects invalid modes, shapes and non-string fields', async () => {
    const file = path.join(root, 'agent.json');
    await fs.writeFile(file, '{"mode":"weird"}');
    await expect(readAgentDefinition(file)).rejects.toThrow('mode must be');
    await fs.writeFile(file, '[]');
    await expect(readAgentDefinition(file)).rejects.toThrow('must be a JSON object');
    await fs.writeFile(file, '{"description": 5}');
    await expect(readAgentDefinition(file)).rejects.toThrow('must be a string');
  });

  it('reports a missing file', async () => {
    await expect(readAgentDefinition(path.join(root, 'nope.json'))).rejects.toThrow('not found');
  });
});
