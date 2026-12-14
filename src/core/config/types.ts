export type ConfigFormat = 'json' | 'jsonc';
export type ConfigScope = 'user' | 'project' | 'local';

export interface ConfigFile {
  path: string;
  scope: ConfigScope;
  format: ConfigFormat;
  exists: boolean;
  writable: boolean;
  /** `document` files were reported by OpenCode itself; `candidate` files are known conventions. */
  origin: 'document' | 'candidate';
  label: string;
}

export interface SourceEntry {
  type: 'document' | 'directory' | string;
  path: string;
  info?: unknown;
}

export interface ParseIssue {
  message: string;
  offset: number;
  line: number;
  column: number;
  severity: 'error' | 'warning';
}

export interface IndentStyle {
  insertSpaces: boolean;
  tabSize: number;
}

export interface LoadedDocument {
  file: ConfigFile;
  /** Raw bytes decoded as UTF-8, including a BOM if present. */
  raw: string;
  /** Text without a BOM, used for parsing and editing. */
  text: string;
  value: unknown;
  issues: ParseIssue[];
  duplicates: ParseIssue[];
  hash: string;
  eol: '\n' | '\r\n';
  bom: boolean;
  indent: IndentStyle;
  empty: boolean;
}

export type ChangeOp = 'set' | 'delete';

export interface ConfigChange {
  file: string;
  path: Array<string | number>;
  value?: unknown;
  op: ChangeOp;
  reason: string;
  risk?: Risk;
}

export type Risk = 'low' | 'medium' | 'high';

export interface DiffRow {
  type: 'add' | 'remove' | 'context';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface ConfigDiff {
  file: string;
  rows: DiffRow[];
  added: number;
  removed: number;
  risk: Risk;
  token: string;
  newText: string;
  summary: string;
}

export interface ApplyOptions {
  token: string;
  createBackup?: boolean;
  dryRun?: boolean;
}

export interface ApplySuccess {
  ok: true;
  file: string;
  backupId: string | null;
  historyId: string;
  added: number;
  removed: number;
}

export interface ApplyFailure {
  ok: false;
  code: string;
  message: string;
  rolledBack: boolean;
  file: string;
  suggestion?: string;
}

export type ApplyResult = ApplySuccess | ApplyFailure;
