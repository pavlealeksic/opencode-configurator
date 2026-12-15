import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadDocument } from '../../src/core/config/parser';
import {
  legacyObjectToRuleset,
  permissionsText,
} from '../../src/core/permissions/migrate';

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-perm-'));
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('permission migration', () => {
  it('flattens legacy string and nested object rules', () => {
    expect(
      legacyObjectToRuleset({
        read: 'allow',
        bash: { 'rm *': 'deny', 'git *': 'ask' },
      }),
    ).toEqual([
      { action: 'read', resource: '*', effect: 'allow' },
      { action: 'bash', resource: 'rm *', effect: 'deny' },
      { action: 'bash', resource: 'git *', effect: 'ask' },
    ]);
    expect(legacyObjectToRuleset(null)).toEqual([]);
  });

  it('writes a ruleset and removes the legacy object atomically', async () => {
    const file = path.join(root, 'opencode.jsonc');
    await fs.writeFile(
      file,
      `{
  "permission": { "read": "allow", "bash": { "rm *": "deny" } },
  // keep comment
  "customUnknown": true
}
`,
    );
    const doc = await loadDocument({
      path: file,
      scope: 'user',
      format: 'jsonc',
      exists: true,
      writable: true,
      origin: 'document',
      label: 'opencode.jsonc',
    });
    const rules = legacyObjectToRuleset(doc.value && (doc.value as Record<string, unknown>).permission);
    const next = permissionsText(doc, rules, true);
    expect(next).toContain('// keep comment');
    expect(next).toContain('"customUnknown"');
    expect(next).not.toContain('"permission"');
    expect(next).toContain('"permissions"');
    const parsed = JSON.parse(next.replace(/\/\/.*$/gm, '')) as Record<string, unknown>;
    expect(parsed.permissions).toEqual(rules);
  });
});
