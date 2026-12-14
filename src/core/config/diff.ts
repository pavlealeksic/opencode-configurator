import { diffLines } from 'diff';
import type { DiffRow } from './types';

export interface DiffResult {
  rows: DiffRow[];
  added: number;
  removed: number;
  truncated: boolean;
}

const MAX_ROWS = 4000;

export function buildDiff(oldText: string, newText: string): DiffResult {
  const parts = diffLines(oldText, newText);
  const rows: DiffRow[] = [];
  let oldLine = 1;
  let newLine = 1;
  let added = 0;
  let removed = 0;
  let truncated = false;

  for (const part of parts) {
    const lines = part.value.match(/[^\n]*\n|[^\n]+$/g) ?? [];
    for (const line of lines) {
      const display = line.replace(/\r?\n$/, '');
      if (part.added) {
        added += 1;
        if (rows.length < MAX_ROWS) rows.push({ type: 'add', text: display, newLine });
        else truncated = true;
        newLine += 1;
      } else if (part.removed) {
        removed += 1;
        if (rows.length < MAX_ROWS) rows.push({ type: 'remove', text: display, oldLine });
        else truncated = true;
        oldLine += 1;
      } else {
        if (rows.length < MAX_ROWS) rows.push({ type: 'context', text: display, oldLine, newLine });
        else truncated = true;
        oldLine += 1;
        newLine += 1;
      }
    }
  }

  return { rows, added, removed, truncated };
}

/** Compress a diff to changed lines plus a little context, for compact previews. */
export function compactDiff(rows: DiffRow[], context = 2): DiffRow[] {
  const keep = new Set<number>();
  rows.forEach((row, index) => {
    if (row.type === 'context') return;
    for (let offset = -context; offset <= context; offset += 1) {
      const target = index + offset;
      if (target >= 0 && target < rows.length) keep.add(target);
    }
  });
  return rows.filter((_, index) => keep.has(index));
}
