import { promises as fs } from 'node:fs';
import path from 'node:path';
import { AppError } from '../errors';
import { parseFrontmatter } from './discover';
import { expandHome } from '../paths';

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export interface ImportedSkill {
  name: string;
  target: string;
  backup?: string;
}

/**
 * Copy a skill folder into the skills directory. If the target exists it is moved
 * into `backupRoot` first; a failed copy restores it.
 */
export async function importSkill(sourceDir: string, skillsDir: string, backupRoot: string): Promise<ImportedSkill> {
  const source = path.resolve(expandHome(sourceDir));
  let stat;
  try {
    stat = await fs.stat(source);
  } catch {
    throw new AppError('CONFIG_NOT_FOUND', `Skill folder not found: ${source}`);
  }
  if (!stat.isDirectory()) throw new AppError('CONFIG_VALIDATION_ERROR', 'The skill source must be a folder.');

  const skillFile = path.join(source, 'SKILL.md');
  let text: string;
  try {
    text = await fs.readFile(skillFile, 'utf8');
  } catch {
    throw new AppError('CONFIG_VALIDATION_ERROR', 'The folder does not contain a SKILL.md file.');
  }
  const meta = parseFrontmatter(text);
  const name = (meta.name || path.basename(source)).trim();
  const safe = name.replace(/[^A-Za-z0-9._-]+/g, '-') || 'skill';
  const target = path.join(path.resolve(skillsDir), safe);
  if (path.resolve(source) === path.resolve(target)) throw new AppError('CONFIG_VALIDATION_ERROR', 'Source and destination are the same folder.');

  await fs.mkdir(path.resolve(skillsDir), { recursive: true });
  await fs.mkdir(path.resolve(backupRoot), { recursive: true });

  let backup: string | undefined;
  if (await exists(target)) {
    backup = path.join(path.resolve(backupRoot), `skill-${safe}-${stamp()}`);
    await fs.rename(target, backup);
  }

  try {
    await fs.cp(source, target, { recursive: true, errorOnExist: true, force: false });
  } catch (error) {
    if (backup) await fs.rename(backup, target).catch(() => undefined);
    throw new AppError('CONFIG_WRITE_ERROR', `Could not copy the skill: ${String(error)}`);
  }

  return { name, target, ...(backup ? { backup } : {}) };
}

/** Move a skill folder into the backup area instead of deleting it. */
export async function removeSkill(skillDir: string, skillsDir: string, backupRoot: string): Promise<string> {
  const source = path.resolve(skillDir);
  if (!isInside(source, skillsDir)) {
    throw new AppError('CONFIG_VALIDATION_ERROR', 'Refusing to remove a folder outside the skills directory.');
  }
  if (!(await exists(source))) throw new AppError('CONFIG_NOT_FOUND', 'The skill folder no longer exists.');
  await fs.mkdir(path.resolve(backupRoot), { recursive: true });
  const target = path.join(path.resolve(backupRoot), `removed-${path.basename(source)}-${stamp()}`);
  await fs.rename(source, target);
  return target;
}
