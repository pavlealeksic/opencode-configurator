import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import * as jsonc from 'jsonc-parser';
import { AppError } from '../errors';
import type { ConfigFile, IndentStyle, LoadedDocument, ParseIssue } from './types';

export function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export function lineStarts(text: string): number[] {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') starts.push(index + 1);
  }
  return starts;
}

export function offsetToLineColumn(offset: number, starts: number[]): { line: number; column: number } {
  let low = 0;
  let high = starts.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const start = starts[mid] ?? 0;
    const next = starts[mid + 1] ?? Number.MAX_SAFE_INTEGER;
    if (offset < start) high = mid - 1;
    else if (offset >= next) low = mid + 1;
    else return { line: mid + 1, column: offset - start + 1 };
  }
  return { line: starts.length, column: 1 };
}

export function detectEol(text: string): '\n' | '\r\n' {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

export function detectIndent(text: string): IndentStyle {
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const match = /^([ \t]+)/.exec(line);
    if (!match) continue;
    const indent = match[1] ?? '';
    if (indent.includes('\t')) return { insertSpaces: false, tabSize: 1 };
    return { insertSpaces: true, tabSize: Math.max(1, indent.length) };
  }
  return { insertSpaces: true, tabSize: 2 };
}

function collectDuplicates(root: jsonc.Node | undefined, starts: number[], base: string[] = []): ParseIssue[] {
  const issues: ParseIssue[] = [];
  if (!root) return issues;

  const visit = (node: jsonc.Node, path: string[]): void => {
    if (node.type === 'object') {
      const seen = new Set<string>();
      for (const property of node.children ?? []) {
        const keyNode = property.children?.[0];
        const valueNode = property.children?.[1];
        if (!keyNode) continue;
        const key = String(keyNode.value);
        if (seen.has(key)) {
          const { line, column } = offsetToLineColumn(keyNode.offset, starts);
          issues.push({
            message: `Duplicate key "${key}" in ${path.length ? path.join('.') : 'root'}`,
            offset: keyNode.offset,
            line,
            column,
            severity: 'warning',
          });
        }
        seen.add(key);
        if (valueNode) visit(valueNode, [...path, key]);
      }
    } else if (node.type === 'array') {
      for (const [index, child] of (node.children ?? []).entries()) visit(child, [...path, String(index)]);
    }
  };

  visit(root, base);
  return issues;
}

export interface ParsedText {
  value: unknown;
  issues: ParseIssue[];
  duplicates: ParseIssue[];
  empty: boolean;
}

export function parseText(text: string): ParsedText {
  const starts = lineStarts(text);
  const errors: jsonc.ParseError[] = [];
  const options: jsonc.ParseOptions = { allowTrailingComma: true, allowEmptyContent: true };
  const value = jsonc.parse(text, errors, options);
  const issues: ParseIssue[] = errors.map((error) => {
    const { line, column } = offsetToLineColumn(error.offset, starts);
    return {
      message: `${jsonc.printParseErrorCode(error.error)} at line ${line}, column ${column}`,
      offset: error.offset,
      line,
      column,
      severity: 'error',
    };
  });
  const tree = jsonc.parseTree(text, errors, options);
  const duplicates = collectDuplicates(tree ?? undefined, starts);
  return { value, issues, duplicates, empty: text.trim().length === 0 };
}

export async function loadDocument(file: ConfigFile): Promise<LoadedDocument> {
  let raw = '';
  if (file.exists) {
    try {
      raw = await fs.readFile(file.path, 'utf8');
    } catch (error) {
      throw new AppError('CONFIG_PERMISSION_ERROR', `Cannot read ${file.path}`, {
        suggestion: 'Check file permissions and try again.',
        details: error,
      });
    }
  }

  const bom = raw.charCodeAt(0) === 0xfeff;
  const text = bom ? raw.slice(1) : raw;
  const parsed = parseText(text);
  const eol = detectEol(text);

  return {
    file,
    raw,
    text,
    value: parsed.value,
    issues: parsed.issues,
    duplicates: parsed.duplicates,
    hash: sha256(raw),
    eol,
    bom,
    indent: detectIndent(text),
    empty: parsed.empty,
  };
}

export interface EditResult {
  text: string;
  changed: boolean;
}

/**
 * Apply a single targeted JSONC edit. Comments, unknown keys and formatting outside the
 * edited node are preserved by jsonc-parser's minimal-edit implementation.
 */
function findProperty(
  root: jsonc.Node,
  path: Array<string | number>,
): { property: jsonc.Node; parent: jsonc.Node; index: number } | undefined {
  let node: jsonc.Node = root;
  for (let depth = 0; depth < path.length; depth += 1) {
    const key = path[depth];
    if (typeof key !== 'string' || node.type !== 'object') return undefined;
    const children = node.children ?? [];
    const index = children.findIndex((property) => property.children?.[0]?.value === key);
    if (index < 0) return undefined;
    const property = children[index];
    if (!property) return undefined;
    if (depth === path.length - 1) return { property, parent: node, index };
    const value = property.children?.[1];
    if (!value) return undefined;
    node = value;
  }
  return undefined;
}

export function applyEdit(
  text: string,
  path: Array<string | number>,
  value: unknown,
  op: 'set' | 'delete',
  style: IndentStyle,
  eol: '\n' | '\r\n',
): EditResult {
  const formattingOptions: jsonc.FormattingOptions = {
    insertSpaces: style.insertSpaces,
    tabSize: style.tabSize,
    eol,
  };

  if (text.trim().length === 0) {
    if (op === 'delete') return { text, changed: false };
    const created = buildFromPath(path, value, style, eol);
    return { text: created, changed: true };
  }

  const errors: jsonc.ParseError[] = [];
  const tree = jsonc.parseTree(text, errors, { allowTrailingComma: true });
  if (errors.length || !tree) {
    throw new AppError('CONFIG_PARSE_ERROR', 'Cannot edit a file that does not parse', {
      suggestion: 'Fix the syntax first with the raw editor.',
    });
  }

  if (tree.type !== 'object') {
    throw new AppError('CONFIG_VALIDATION_ERROR', 'The configuration root must be a JSON object', {
      suggestion: 'Restore a valid configuration from a backup.',
    });
  }

  if (op === 'delete') {
    const found = findProperty(tree, path);
    if (found) {
      // jsonc-parser's modify() drops comments surrounding a deleted property. Remove only
      // the property range plus one separator comma so unrelated comments survive.
      const edits: Array<{ offset: number; length: number; content: string }> = [];
      const start = found.property.offset;
      const end = found.property.offset + found.property.length;
      edits.push({ offset: start, length: end - start, content: '' });
      const siblings = found.parent.children ?? [];
      if (found.index < siblings.length - 1) {
        let probe = end;
        while (probe < text.length && /\s/.test(text[probe] ?? '')) probe += 1;
        if (text[probe] === ',') edits.push({ offset: probe, length: 1, content: '' });
      } else if (found.index > 0) {
        let probe = start - 1;
        while (probe >= 0 && /\s/.test(text[probe] ?? '')) probe -= 1;
        if (text[probe] === ',') edits.push({ offset: probe, length: 1, content: '' });
      }
      const updated = jsonc.applyEdits(text, edits);
      return { text: updated, changed: updated !== text };
    }
    const existing = jsonc.findNodeAtLocation(tree, path);
    if (!existing) return { text, changed: false };
  }

  const edits = jsonc.modify(text, path, op === 'delete' ? undefined : value, { formattingOptions });
  const updated = jsonc.applyEdits(text, edits);
  return { text: updated, changed: updated !== text };
}

export function buildFromPath(
  path: Array<string | number>,
  value: unknown,
  style: IndentStyle,
  eol: '\n' | '\r\n',
): string {
  let container: unknown = value;
  for (let index = path.length - 1; index >= 0; index -= 1) {
    const key = path[index];
    if (typeof key === 'number') {
      const array: unknown[] = [];
      array[key] = container;
      container = array;
    } else {
      container = { [key as string]: container };
    }
  }
  const indent = style.insertSpaces ? ' '.repeat(style.tabSize) : '\t';
  return JSON.stringify(container, null, indent).replace(/\n/g, eol) + eol;
}

export function valueAt(text: string, path: Array<string | number>): unknown {
  const errors: jsonc.ParseError[] = [];
  const tree = jsonc.parseTree(text, errors, { allowTrailingComma: true });
  if (!tree) return undefined;
  const node = jsonc.findNodeAtLocation(tree, path);
  return node ? jsonc.getNodeValue(node) : undefined;
}
