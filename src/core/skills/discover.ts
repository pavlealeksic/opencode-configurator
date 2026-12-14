import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { SkillInfo } from '../opencode/probes';

interface Frontmatter {
  name?: string;
  description?: string;
}

export function parseFrontmatter(text: string): Frontmatter {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return {};
  const out: Frontmatter = {};
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    const pair = /^([A-Za-z_-]+)\s*:\s*(.*)$/.exec(line);
    if (!pair?.[1] || pair[2] === undefined) continue;
    const value = pair[2].trim().replace(/^['"]|['"]$/g, '');
    if (pair[1] === 'name') out.name = value;
    if (pair[1] === 'description') out.description = value;
  }
  return out;
}

export async function discoverSkills(
  roots: Array<{ path: string; source: 'user' | 'project' }>,
): Promise<SkillInfo[]> {
  const skills: SkillInfo[] = [];
  for (const root of roots) {
    let entries: string[];
    try {
      entries = await fs.readdir(root.path);
    } catch {
      continue;
    }
    for (const entry of entries.sort()) {
      const skillFile = path.join(root.path, entry, 'SKILL.md');
      let text: string;
      try {
        text = await fs.readFile(skillFile, 'utf8');
      } catch {
        continue;
      }
      const meta = parseFrontmatter(text);
      skills.push({
        name: meta.name || entry,
        ...(meta.description ? { description: meta.description } : {}),
        path: skillFile,
        source: root.source,
      });
    }
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

/** Read a skill's instructions for an in-app preview (read-only, bounded). */
export async function readSkillInstructions(filePath: string, maxLines = 80): Promise<{ text: string; truncated: boolean }> {
  const text = await fs.readFile(filePath, 'utf8');
  const lines = text.split(/\r?\n/);
  const truncated = lines.length > maxLines;
  return { text: lines.slice(0, maxLines).join('\n'), truncated };
}
