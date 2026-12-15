import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readBackupArchive } from '../../src/core/config/backup-archive';
import { diffFileSets } from '../../src/core/config/compare';

let root: string;
let configDir: string;
let projectDir: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-compare-'));
  configDir = path.join(root, 'config');
  projectDir = path.join(root, 'project');
  await fs.mkdir(configDir, { recursive: true });
  await fs.mkdir(path.join(projectDir, '.opencode'), { recursive: true });
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('diffFileSets', () => {
  it('returns a diff for changed files and skips equal ones', () => {
    const previews = diffFileSets(
      [
        { path: 'a.json', content: 'one\n' },
        { path: 'same.json', content: 'same\n' },
      ],
      [
        { path: 'a.json', content: 'two\n' },
        { path: 'same.json', content: 'same\n' },
        { path: 'new.json', content: 'new\n' },
      ],
      'left → right',
    );
    expect(previews.map((preview) => preview.file)).toEqual(['a.json', 'new.json']);
    expect(previews[0]?.diff.added).toBe(1);
    expect(previews[0]?.diff.removed).toBe(1);
    expect(previews[1]?.diff.added).toBe(1);
  });

  it('returns empty when contents are identical', () => {
    expect(diffFileSets([{ path: 'a', content: 'x' }], [{ path: 'a', content: 'x' }], 's')).toEqual([]);
  });
});

describe('readBackupArchive', () => {
  const options = {
    allowedRoots: [] as string[],
    allowedNames: ['opencode.json', 'opencode.jsonc', 'cli.json', 'tui.json'],
  };

  it('reads allowed config paths and redaction metadata', async () => {
    const file = path.join(root, 'archive.json');
    await fs.writeFile(
      file,
      JSON.stringify({
        entry: { label: 'export', redacted: true },
        contents: [
          { path: path.join(configDir, 'opencode.json'), content: '{}' },
          { path: path.join(projectDir, '.opencode', 'opencode.json'), content: '{}' },
        ],
      }),
    );
    const archive = await readBackupArchive(file, { ...options, allowedRoots: [configDir, projectDir] });
    expect(archive.label).toBe('export');
    expect(archive.redacted).toBe(true);
    expect(archive.contents).toHaveLength(2);
  });

  it('rejects paths outside allowed roots and non-config names', async () => {
    const file = path.join(root, 'archive.json');
    await fs.writeFile(file, JSON.stringify({ contents: [{ path: '/etc/passwd', content: 'x' }] }));
    await expect(readBackupArchive(file, { ...options, allowedRoots: [configDir, projectDir] })).rejects.toThrow('not allowed');

    await fs.writeFile(file, JSON.stringify({ contents: [{ path: path.join(configDir, 'service.json'), content: 'x' }] }));
    await expect(readBackupArchive(file, { ...options, allowedRoots: [configDir, projectDir] })).rejects.toThrow('not allowed');
  });

  it('rejects malformed archives', async () => {
    const file = path.join(root, 'archive.json');
    await fs.writeFile(file, 'not json');
    await expect(readBackupArchive(file, { ...options, allowedRoots: [configDir] })).rejects.toThrow('not valid JSON');

    await fs.writeFile(file, JSON.stringify({ entry: {} }));
    await expect(readBackupArchive(file, { ...options, allowedRoots: [configDir] })).rejects.toThrow('no contents');
  });
});
