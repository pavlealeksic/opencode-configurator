import type { ConfigDiff } from '../core/config/types';

export type MessageKind = 'info' | 'success' | 'error' | 'warning';

export type SelectOption = string;

export interface FormField {
  name: string;
  label: string;
  value?: string;
  placeholder?: string;
  help?: string;
  required?: boolean;
  kind?: 'text' | 'select' | 'boolean' | 'password' | 'multiline';
  options?: SelectOption[];
}

export interface FormOptions {
  title: string;
  fields: FormField[];
  submitLabel?: string;
  note?: string;
  onSubmit: (values: Record<string, string>) => Promise<string | void> | string | void;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  danger?: boolean;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
}

export interface DiffDialogOptions {
  title: string;
  file: string;
  diff: ConfigDiff;
  note?: string;
  apply: () => Promise<void>;
}

export interface PaletteAction {
  label: string;
  hint?: string;
  run: () => void;
}

export interface SearchResult {
  label: string;
  section: string;
  detail?: string;
}

export interface MessageOptions {
  title: string;
  lines: string[];
}

export interface ProfileDiffOptions {
  title: string;
  previews: Array<{ file: string; diff: ConfigDiff }>;
  note?: string;
  apply: () => Promise<void>;
}

export interface RawEditorOptions {
  file: string;
  text: string;
  onSubmit: (text: string) => void;
}

export type Overlay =
  | { kind: 'form'; options: FormOptions }
  | { kind: 'confirm'; options: ConfirmOptions }
  | { kind: 'diff'; options: DiffDialogOptions }
  | { kind: 'help' }
  | { kind: 'palette'; actions: PaletteAction[] }
  | { kind: 'search'; results: SearchResult[] }
  | { kind: 'message'; options: MessageOptions }
  | { kind: 'profile-diff'; options: ProfileDiffOptions }
  | { kind: 'raw'; options: RawEditorOptions };

export interface UiApi {
  form(options: FormOptions): void;
  confirm(options: ConfirmOptions): void;
  diff(options: DiffDialogOptions): void;
  message(options: MessageOptions): void;
  profileDiff(options: ProfileDiffOptions): void;
  palette(actions: PaletteAction[]): void;
  search(results: SearchResult[]): void;
  toast(message: string, kind?: MessageKind): void;
  close(): void;
  refresh(): Promise<void>;
  navigate(section: string): void;
}

export interface LiveState {
  status: 'off' | 'connecting' | 'connected' | 'reconnecting' | 'stopped';
  events: number;
  lastEventAt?: string;
  lastType?: string;
}

export interface ScreenProps {
  env: import('../app/environment').Environment;
  services: import('../app/services').Services;
  ui: UiApi;
  active: boolean;
  width: number;
  height: number;
  theme: import('./theme').Theme;
  live: LiveState;
}
