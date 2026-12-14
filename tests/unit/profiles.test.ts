import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupStore } from '../../src/core/config/backup';
import { ConfigEngine } from '../../src/core/config/engine';
import { HistoryStore } from '../../src/core/config/history';
import {
  applyProfile,
  createProfile,
  deleteProfile,
  exportProfile,
  importProfile,
  listProfiles,
} from '../../src/core/profiles/profiles';

let root: string;
let profilesDir: string;
let engine: ConfigEngine;
let configFile: string;

const content = `{
  // keep me
  "providers": {
    "p": { "options": { "apiKey": "sk-abcdefghijklmnop" } }
  }
}
`;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-profiles-'));
  profilesDir = path.join(root, 'profiles');
  configFile = path.join(root, 'opencode.jsonc');
  const backups = new BackupStore(path.join(root, 'backups'));
  await backups.init();
  engine = new ConfigEngine({ backups, history: new HistoryStore(path.join(root, 'history.jsonl')) });
  engine.setFiles([
    {
      path: configFile,
      scope: 'user',
      format: 'jsonc',
      exists: false,
      writable: true,
      origin: 'candidate',
      label: 'opencode.jsonc',
    },
  ]);
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('profiles', () => {
  it('creates, lists and deletes profiles', async () => {
    const profile = await createProfile(profilesDir, { name: 'Multi Agent', files: [{ path: configFile, content }] });
    expect(profile.id).toBe('multi-agent');
    expect(await listProfiles(profilesDir)).toHaveLength(1);
    await deleteProfile(profilesDir, profile.id);
    expect(await listProfiles(profilesDir)).toHaveLength(0);
  });

  it('redacts secrets on export while keeping the profile usable locally', async () => {
    const profile = await createProfile(profilesDir, { name: 'Demo', files: [{ path: configFile, content }] });
    const destination = path.join(root, 'export.json');
    const exported = await exportProfile(profilesDir, profile.id, destination);
    const text = await fs.readFile(destination, 'utf8');
    expect(text).not.toContain('sk-abcdefghijklmnop');
    expect(text).toContain('••••');
    expect(exported.redacted).toBe(true);
    expect(profile.redacted).toBe(false);
  });

  it('imports an exported profile', async () => {
    const profile = await createProfile(profilesDir, { name: 'Demo', files: [{ path: configFile, content }] });
    const destination = path.join(root, 'export.json');
    await exportProfile(profilesDir, profile.id, destination);
    const imported = await importProfile(profilesDir, destination);
    expect(imported.redacted).toBe(true);
    expect(await listProfiles(profilesDir)).toHaveLength(2);
  });

  it('applies a profile and writes the file', async () => {
    const profile = await createProfile(profilesDir, { name: 'Apply', files: [{ path: configFile, content }] });
    const result = await applyProfile(engine, profile);
    expect(result.ok).toBe(true);
    expect(await fs.readFile(configFile, 'utf8')).toBe(content);
    const history = await engine.read(configFile);
    expect(history.issues).toHaveLength(0);
  });
});
