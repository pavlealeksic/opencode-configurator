import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { importSkill, removeSkill } from '../../src/core/skills/manage';

let root: string;
let skillsDir: string;
let backupRoot: string;
let source: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-skills-'));
  skillsDir = path.join(root, 'skills');
  backupRoot = path.join(root, 'backups');
  source = path.join(root, 'source', 'my-skill');
  await fs.mkdir(source, { recursive: true });
  await fs.writeFile(
    path.join(source, 'SKILL.md'),
    '---\nname: My Skill\ndescription: test\n---\n\nInstructions.\n',
  );
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('skill management', () => {
  it('imports a skill folder and keeps SKILL.md', async () => {
    const result = await importSkill(source, skillsDir, backupRoot);
    expect(result.name).toBe('My Skill');
    expect(result.target).toBe(path.join(skillsDir, 'My-Skill'));
    expect(await fs.readFile(path.join(result.target, 'SKILL.md'), 'utf8')).toContain('Instructions.');
    expect(result.backup).toBeUndefined();
  });

  it('backs up an existing skill instead of overwriting it', async () => {
    const first = await importSkill(source, skillsDir, backupRoot);
    await fs.writeFile(path.join(source, 'SKILL.md'), '---\nname: My Skill\n---\n\nUpdated.\n');
    const second = await importSkill(source, skillsDir, backupRoot);
    expect(second.backup).toBeDefined();
    expect(await fs.readFile(path.join(second.target, 'SKILL.md'), 'utf8')).toContain('Updated.');
    expect(await fs.readFile(path.join(second.backup!, 'SKILL.md'), 'utf8')).toContain('Instructions.');
    expect(first.target).toBe(second.target);
  });

  it('moves a removed skill to backup instead of deleting it', async () => {
    const imported = await importSkill(source, skillsDir, backupRoot);
    const backup = await removeSkill(imported.target, skillsDir, backupRoot);
    await expect(fs.access(imported.target)).rejects.toBeTruthy();
    expect(await fs.readFile(path.join(backup, 'SKILL.md'), 'utf8')).toContain('Instructions.');
  });

  it('refuses to remove a folder outside the skills directory', async () => {
    await expect(removeSkill(source, skillsDir, backupRoot)).rejects.toMatchObject({
      code: 'CONFIG_VALIDATION_ERROR',
    });
  });

  it('rejects a source without SKILL.md', async () => {
    const empty = path.join(root, 'empty');
    await fs.mkdir(empty);
    await expect(importSkill(empty, skillsDir, backupRoot)).rejects.toMatchObject({
      code: 'CONFIG_VALIDATION_ERROR',
    });
  });
});
