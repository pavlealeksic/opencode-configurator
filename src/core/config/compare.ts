import { buildDiff, compactDiff } from './diff';
import type { ConfigDiff } from './types';

export interface NamedContent {
  path: string;
  content: string;
}

/** Diff two sets of named files for read-only comparison/preview. */
export function diffFileSets(
  left: NamedContent[],
  right: NamedContent[],
  summary: string,
): Array<{ file: string; diff: ConfigDiff }> {
  const leftMap = new Map(left.map((entry) => [entry.path, entry.content]));
  const rightMap = new Map(right.map((entry) => [entry.path, entry.content]));
  const paths = [...new Set([...leftMap.keys(), ...rightMap.keys()])].sort();
  const previews: Array<{ file: string; diff: ConfigDiff }> = [];

  for (const file of paths) {
    const before = leftMap.get(file) ?? '';
    const after = rightMap.get(file) ?? '';
    if (before === after) continue;
    const result = buildDiff(before, after);
    previews.push({
      file,
      diff: {
        file,
        rows: compactDiff(result.rows),
        added: result.added,
        removed: result.removed,
        risk: 'low',
        token: '',
        newText: after,
        summary,
      },
    });
  }
  return previews;
}
