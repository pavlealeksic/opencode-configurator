export type JsonTokenKind = 'key' | 'string' | 'number' | 'keyword' | 'comment' | 'punct' | 'plain';
export interface JsonToken {
  text: string;
  kind: JsonTokenKind;
}

/** Lightweight single-line JSON/JSONC tokenizer for the raw editor. */
export function tokenizeJsonLine(line: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let index = 0;
  let plain = '';
  const flush = (): void => {
    if (plain) {
      tokens.push({ text: plain, kind: 'plain' });
      plain = '';
    }
  };

  while (index < line.length) {
    const ch = line[index] ?? '';

    if (ch === '/' && line[index + 1] === '/') {
      flush();
      tokens.push({ text: line.slice(index), kind: 'comment' });
      break;
    }

    if (ch === '"') {
      flush();
      let end = index + 1;
      let escaped = false;
      while (end < line.length) {
        const current = line[end] ?? '';
        if (escaped) {
          escaped = false;
          end += 1;
          continue;
        }
        if (current === '\\') {
          escaped = true;
          end += 1;
          continue;
        }
        end += 1;
        if (current === '"') break;
      }
      const text = line.slice(index, end);
      let probe = end;
      while (probe < line.length && (line[probe] === ' ' || line[probe] === '\t')) probe += 1;
      tokens.push({ text, kind: line[probe] === ':' ? 'key' : 'string' });
      index = end;
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(line[index + 1] ?? ''))) {
      flush();
      let end = index + 1;
      while (end < line.length && /[0-9.eE+-]/.test(line[end] ?? '')) end += 1;
      tokens.push({ text: line.slice(index, end), kind: 'number' });
      index = end;
      continue;
    }

    if (/[A-Za-z]/.test(ch)) {
      flush();
      let end = index + 1;
      while (end < line.length && /[A-Za-z]/.test(line[end] ?? '')) end += 1;
      const word = line.slice(index, end);
      tokens.push({ text: word, kind: word === 'true' || word === 'false' || word === 'null' ? 'keyword' : 'plain' });
      index = end;
      continue;
    }

    if (/[{}[\],:]/.test(ch)) {
      flush();
      tokens.push({ text: ch, kind: 'punct' });
      index += 1;
      continue;
    }

    plain += ch;
    index += 1;
  }

  flush();
  return tokens;
}
