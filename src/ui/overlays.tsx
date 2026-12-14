import { Box, Text, useInput } from 'ink';
import React, { useMemo, useState } from 'react';
import { errorMessage } from '../core/errors';
import { parseText } from '../core/config/parser';
import { KeyHints, Panel } from './components';
import type {
  ConfirmOptions,
  DiffDialogOptions,
  FormField,
  FormOptions,
  MessageOptions,
  Overlay,
  PaletteAction,
  SearchResult,
} from './types';
import type { Theme } from './theme';

function maskValue(field: FormField, value: string): string {
  if (field.kind === 'password' && value) return '•'.repeat(Math.min(value.length, 32));
  return value;
}

export function FormOverlay(props: {
  options: FormOptions;
  theme: Theme;
  width: number;
  height: number;
  onClose: () => void;
}): React.ReactElement {
  const { options, theme, width, height, onClose } = props;
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const field of options.fields) initial[field.name] = field.value ?? (field.kind === 'select' ? field.options?.[0] ?? '' : '');
    return initial;
  });
  const [focus, setFocus] = useState(0);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const field = options.fields[focus];
  const maxWidth = Math.max(40, Math.min(width - 4, 88));

  const submit = async (): Promise<void> => {
    if (busy) return;
    for (const entry of options.fields) {
      if (entry.required && !(values[entry.name] ?? '').trim()) {
        setError(`${entry.label} is required.`);
        return;
      }
    }
    setBusy(true);
    setError(undefined);
    try {
      const result = await options.onSubmit(values);
      if (typeof result === 'string' && result) {
        setError(result);
        setBusy(false);
        return;
      }
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  useInput((input, key) => {
    if (busy) return;
    if (key.escape) {
      onClose();
      return;
    }
    if (key.ctrl && input.toLowerCase() === 's') {
      void submit();
      return;
    }
    if (key.tab || key.downArrow) {
      setFocus((current) => (current + 1) % options.fields.length);
      return;
    }
    if (key.upArrow) {
      setFocus((current) => (current - 1 + options.fields.length) % options.fields.length);
      return;
    }
    if (!field) return;
    if (key.return) {
      if (focus >= options.fields.length - 1) void submit();
      else setFocus((current) => (current + 1) % options.fields.length);
      return;
    }
    if (field.kind === 'select' && (key.leftArrow || key.rightArrow)) {
      const list = field.options ?? [];
      if (list.length === 0) return;
      const current = list.indexOf(values[field.name] ?? '');
      const next = key.leftArrow ? (current <= 0 ? list.length - 1 : current - 1) : (current + 1) % list.length;
      setValues((all) => ({ ...all, [field.name]: list[next] ?? '' }));
      return;
    }
    if (field.kind === 'boolean' && (key.leftArrow || key.rightArrow || input === ' ')) {
      setValues((all) => ({ ...all, [field.name]: all[field.name] === 'true' ? 'false' : 'true' }));
      return;
    }
    if (field.kind === 'multiline' && key.return) {
      setValues((all) => ({ ...all, [field.name]: `${all[field.name] ?? ''}\n` }));
      return;
    }
    if (key.backspace || key.delete) {
      setValues((all) => ({ ...all, [field.name]: (all[field.name] ?? '').slice(0, -1) }));
      return;
    }
    if (input && !key.ctrl && !key.meta) {
      setValues((all) => ({ ...all, [field.name]: `${all[field.name] ?? ''}${input}` }));
    }
  });

  return (
    <Panel title={options.title} theme={theme} width={maxWidth} height={Math.min(height, options.fields.length + 7)} focused>
      <Box flexDirection="column">
        {options.fields.map((entry, index) => {
          const selected = index === focus;
          const raw = values[entry.name] ?? '';
          const display = entry.kind === 'select' ? `< ${raw || entry.options?.[0] || ''} >` : entry.kind === 'boolean' ? `[ ${raw === 'true' ? 'x' : ' '} ] ${raw}` : maskValue(entry, raw);
          return (
            <Box key={entry.name} flexDirection="column">
              <Box flexDirection="row">
                <Box width={2}>
                  <Text color={theme.accent}>{selected ? '▸' : ' '}</Text>
                </Box>
                <Box width={18}>
                  <Text color={selected ? theme.accent : theme.dim} bold={selected} wrap="truncate">
                    {entry.label}
                  </Text>
                </Box>
                <Box flexGrow={1}>
                  <Text inverse={selected} color={selected ? theme.text : theme.dim} wrap="truncate">
                    {display || (entry.placeholder ? ` ${entry.placeholder}` : ' ')}
                  </Text>
                </Box>
              </Box>
              {selected && entry.help ? (
                <Box paddingLeft={20} marginTop={0}>
                  <Text color={theme.dim} wrap="truncate">
                    {entry.help}
                  </Text>
                </Box>
              ) : null}
            </Box>
          );
        })}
        {error ? <Text color={theme.error}>✗ {error}</Text> : null}
        {options.note ? <Text color={theme.dim} wrap="truncate">{options.note}</Text> : null}
        <Text color={theme.dim} wrap="truncate">
          {busy ? 'Working…' : 'tab next · ←/→ change · enter next · ctrl+s submit · esc cancel'}
        </Text>
      </Box>
    </Panel>
  );
}

export function ConfirmOverlay(props: {
  options: ConfirmOptions;
  theme: Theme;
  onClose: () => void;
}): React.ReactElement {
  const { options, theme, onClose } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const confirm = async (): Promise<void> => {
    setBusy(true);
    try {
      await options.onConfirm();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  useInput((input, key) => {
    if (busy) return;
    if (input === 'y' || key.return) {
      void confirm();
      return;
    }
    if (input === 'n' || key.escape || input === 'q') onClose();
  });

  return (
    <Panel title={options.title} theme={theme} width={64} focused>
      <Box flexDirection="column">
        <Text color={options.danger ? theme.error : theme.text} wrap="wrap">
          {options.message}
        </Text>
        {error ? <Text color={theme.error}>✗ {error}</Text> : null}
        <KeyHints
          theme={theme}
          hints={[
            ['y', options.confirmLabel ?? 'confirm'],
            ['n / esc', 'cancel'],
          ]}
        />
      </Box>
    </Panel>
  );
}

export function DiffOverlay(props: {
  options: DiffDialogOptions;
  theme: Theme;
  width: number;
  height: number;
  onClose: () => void;
}): React.ReactElement {
  const { options, theme, width, height, onClose } = props;
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const visible = Math.max(3, height - 10);
  const rows = options.diff.rows;

  const apply = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await options.apply();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  useInput((input, key) => {
    if (busy) return;
    if (input === 'y') {
      if (options.diff.risk === 'high' && !armed) {
        setArmed(true);
        return;
      }
      void apply();
      return;
    }
    if (input === 'n' || key.escape) {
      onClose();
      return;
    }
    if (key.downArrow) setOffset((current) => Math.min(current + 1, Math.max(0, rows.length - visible)));
    if (key.upArrow) setOffset((current) => Math.max(0, current - 1));
    if (key.pageDown) setOffset((current) => Math.min(current + visible, Math.max(0, rows.length - visible)));
    if (key.pageUp) setOffset((current) => Math.max(0, current - visible));
  });

  return (
    <Panel
      title={`Preview · ${options.title}`}
      theme={theme}
      width={Math.max(50, Math.min(width - 4, 120))}
      height={Math.min(height, 30)}
      focused
    >
      <Box flexDirection="column">
        <Text color={theme.dim} wrap="truncate">
          {options.file}
        </Text>
        <Text>
          <Text color={theme.success}>+{options.diff.added}</Text> <Text color={theme.error}>-{options.diff.removed}</Text>{' '}
          <Text color={theme.warning}>risk: {options.diff.risk}</Text> <Text color={theme.dim}>{options.diff.summary}</Text>
        </Text>
        {options.note ? <Text color={theme.warning} wrap="truncate">{options.note}</Text> : null}
        <Box flexDirection="column" height={visible} overflow="hidden">
          {rows.slice(offset, offset + visible).map((row, index) => (
            <Text
              key={`${offset + index}-${row.type}`}
              color={row.type === 'add' ? theme.success : row.type === 'remove' ? theme.error : theme.dim}
              wrap="truncate"
            >
              {row.type === 'add' ? '+' : row.type === 'remove' ? '-' : ' '}
              {row.oldLine ?? row.newLine ?? ''} {row.text}
            </Text>
          ))}
        </Box>
        {options.diff.risk === 'high' && armed ? (
          <Text color={theme.error}>High-risk change: press y again to confirm.</Text>
        ) : null}
        {error ? <Text color={theme.error}>✗ {error}</Text> : null}
        <KeyHints
          theme={theme}
          hints={[
            ['y', busy ? 'applying…' : options.diff.risk === 'high' && !armed ? 'review' : 'apply'],
            ['n / esc', 'cancel'],
            ['↑/↓', 'scroll'],
          ]}
        />
      </Box>
    </Panel>
  );
}

export function HelpOverlay(props: { theme: Theme; onClose: () => void }): React.ReactElement {
  const { theme, onClose } = props;
  useInput((_input, key) => {
    if (key.escape || key.return) onClose();
  });
  return (
    <Panel title="Help" theme={theme} width={72} focused>
      <Box flexDirection="column">
        <Text bold color={theme.accent}>Navigation</Text>
        <Text> ↑/↓ move · enter open · tab switch nav/content · esc back</Text>
        <Text> / search · : command palette · r refresh · ? help</Text>
        <Text bold color={theme.accent}>Screens</Text>
        <Text> a add · e edit · d delete · space enable/disable</Text>
        <Text> t test · b backup · x export · i import</Text>
        <Text bold color={theme.accent}>Safety</Text>
        <Text> Every write shows a diff first. Backups are created automatically.</Text>
        <Text> Ctrl+C twice within 2s exits; a single press is ignored.</Text>
        <Text color={theme.dim}>Press esc to close.</Text>
      </Box>
    </Panel>
  );
}

export function PaletteOverlay(props: {
  actions: PaletteAction[];
  theme: Theme;
  height: number;
  onClose: () => void;
}): React.ReactElement {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const filtered = useMemo(
    () => props.actions.filter((action) => `${action.label} ${action.hint ?? ''}`.toLowerCase().includes(query.toLowerCase())),
    [props.actions, query],
  );
  const visible = Math.max(3, props.height - 8);

  useInput((input, key) => {
    if (key.escape) {
      props.onClose();
      return;
    }
    if (key.downArrow) setIndex((current) => Math.min(current + 1, Math.max(0, filtered.length - 1)));
    if (key.upArrow) setIndex((current) => Math.max(0, current - 1));
    if (key.return) {
      const action = filtered[index];
      props.onClose();
      action?.run();
      return;
    }
    if (key.backspace || key.delete) {
      setQuery((current) => current.slice(0, -1));
      setIndex(0);
      return;
    }
    if (input && !key.ctrl && !key.meta) {
      setQuery((current) => current + input);
      setIndex(0);
    }
  });

  return (
    <Panel title="Command palette" theme={props.theme} width={72} focused>
      <Box flexDirection="column">
        <Text>
          <Text color={props.theme.accent}>: </Text>
          {query}
          <Text color={props.theme.dim}>▏</Text>
        </Text>
        {filtered.slice(0, visible).map((action, position) => (
          <Box key={`${action.label}-${position}`} flexDirection="row" justifyContent="space-between">
            <Text inverse={position === index} color={position === index ? props.theme.selected : props.theme.text}>
              {position === index ? '› ' : '  '}
              {action.label}
            </Text>
            {action.hint ? <Text color={props.theme.dim}>{action.hint}</Text> : null}
          </Box>
        ))}
        {filtered.length === 0 ? <Text color={props.theme.dim}>No matching actions.</Text> : null}
        <Text color={props.theme.dim}>↑/↓ select · enter run · esc close</Text>
      </Box>
    </Panel>
  );
}

export function SearchOverlay(props: {
  results: SearchResult[];
  theme: Theme;
  height: number;
  onPick: (section: string) => void;
  onClose: () => void;
}): React.ReactElement {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return props.results.slice(0, 40);
    return props.results.filter((result) => `${result.label} ${result.section} ${result.detail ?? ''}`.toLowerCase().includes(needle)).slice(0, 40);
  }, [props.results, query]);
  const visible = Math.max(3, props.height - 8);

  useInput((input, key) => {
    if (key.escape) {
      props.onClose();
      return;
    }
    if (key.downArrow) setIndex((current) => Math.min(current + 1, Math.max(0, filtered.length - 1)));
    if (key.upArrow) setIndex((current) => Math.max(0, current - 1));
    if (key.return) {
      const result = filtered[index];
      props.onClose();
      if (result) props.onPick(result.section);
      return;
    }
    if (key.backspace || key.delete) {
      setQuery((current) => current.slice(0, -1));
      setIndex(0);
      return;
    }
    if (input && !key.ctrl && !key.meta) {
      setQuery((current) => current + input);
      setIndex(0);
    }
  });

  return (
    <Panel title="Search" theme={props.theme} width={80} focused>
      <Box flexDirection="column">
        <Text>
          <Text color={props.theme.accent}>/ </Text>
          {query}
          <Text color={props.theme.dim}>▏</Text>
        </Text>
        {filtered.slice(0, visible).map((result, position) => (
          <Box key={`${result.section}-${result.label}-${position}`} flexDirection="row" justifyContent="space-between">
            <Text inverse={position === index} color={position === index ? props.theme.selected : props.theme.text} wrap="truncate">
              {position === index ? '› ' : '  '}
              {result.label}
            </Text>
            <Text color={props.theme.dim}>{result.section}</Text>
          </Box>
        ))}
        {filtered.length === 0 ? <Text color={props.theme.dim}>No matches.</Text> : null}
        <Text color={props.theme.dim}>enter open · esc close</Text>
      </Box>
    </Panel>
  );
}

export function MessageOverlay(props: { options: MessageOptions; theme: Theme; onClose: () => void }): React.ReactElement {
  useInput((_input, key) => {
    if (key.escape || key.return) props.onClose();
  });
  return (
    <Panel title={props.options.title} theme={props.theme} width={84} focused>
      <Box flexDirection="column">
        {props.options.lines.map((line, index) => (
          <Text key={index} wrap="wrap" color={line.startsWith('!') ? props.theme.error : props.theme.text}>
            {line.startsWith('!') ? line.slice(1) : line}
          </Text>
        ))}
        <Text color={props.theme.dim}>enter / esc close</Text>
      </Box>
    </Panel>
  );
}

export function OverlayHost(props: {
  overlay: Overlay;
  theme: Theme;
  width: number;
  height: number;
  onClose: () => void;
  onNavigate: (section: string) => void;
}): React.ReactElement {
  const { overlay, theme, width, height, onClose, onNavigate } = props;
  switch (overlay.kind) {
    case 'form':
      return <FormOverlay options={overlay.options} theme={theme} width={width} height={height} onClose={onClose} />;
    case 'confirm':
      return <ConfirmOverlay options={overlay.options} theme={theme} onClose={onClose} />;
    case 'diff':
      return <DiffOverlay options={overlay.options} theme={theme} width={width} height={height} onClose={onClose} />;
    case 'help':
      return <HelpOverlay theme={theme} onClose={onClose} />;
    case 'palette':
      return <PaletteOverlay actions={overlay.actions} theme={theme} height={height} onClose={onClose} />;
    case 'search':
      return <SearchOverlay results={overlay.results} theme={theme} height={height} onPick={onNavigate} onClose={onClose} />;
    case 'message':
      return <MessageOverlay options={overlay.options} theme={theme} onClose={onClose} />;
    case 'profile-diff':
      return <ProfileDiffOverlay options={overlay.options} theme={theme} width={width} height={height} onClose={onClose} />;
    case 'raw':
      return <RawEditorOverlay options={overlay.options} theme={theme} width={width} height={height} onClose={onClose} />;
    default:
      return <Text>Unknown overlay</Text>;
  }
}

export function RawEditorOverlay(props: {
  options: import('./types').RawEditorOptions;
  theme: Theme;
  width: number;
  height: number;
  onClose: () => void;
}): React.ReactElement {
  const { options, theme, width, height, onClose } = props;
  const [text, setText] = useState(options.text);
  const [cursor, setCursor] = useState(0);
  const [scroll, setScroll] = useState(0);
  const [error, setError] = useState<string | undefined>();
  const visible = Math.max(3, height - 9);

  const before = text.slice(0, cursor);
  const line = before.split('\n').length - 1;
  const lineStart = before.lastIndexOf('\n') + 1;
  const column = cursor - lineStart;
  const lines = text.split('\n');
  const currentLine = lines[line] ?? '';

  React.useEffect(() => {
    if (line < scroll) setScroll(line);
    else if (line >= scroll + visible) setScroll(line - visible + 1);
  }, [line, scroll, visible]);

  const moveVertical = (delta: number): void => {
    const target = line + delta;
    if (target < 0 || target >= lines.length) return;
    let offset = 0;
    for (let index = 0; index < target; index += 1) offset += (lines[index]?.length ?? 0) + 1;
    setCursor(offset + Math.min(column, lines[target]?.length ?? 0));
  };

  useInput((input, key) => {
    if (key.escape) {
      onClose();
      return;
    }
    if (key.ctrl && input.toLowerCase() === 's') {
      if (!text.trim()) {
        setError('An empty configuration is not allowed.');
        return;
      }
      const parsed = parseText(text);
      if (parsed.issues.length > 0) {
        setError(`${parsed.issues[0]?.message ?? 'Invalid JSON'}`);
        return;
      }
      setError(undefined);
      options.onSubmit(text);
      return;
    }
    if (key.leftArrow) {
      setCursor((current) => Math.max(0, current - 1));
      return;
    }
    if (key.rightArrow) {
      setCursor((current) => Math.min(text.length, current + 1));
      return;
    }
    if (key.upArrow) {
      moveVertical(-1);
      return;
    }
    if (key.downArrow) {
      moveVertical(1);
      return;
    }
    if (key.home) {
      setCursor(lineStart);
      return;
    }
    if (key.end) {
      setCursor(lineStart + currentLine.length);
      return;
    }
    if (key.return) {
      setText((current) => `${current.slice(0, cursor)}\n${current.slice(cursor)}`);
      setCursor((current) => current + 1);
      return;
    }
    if (key.tab) {
      setText((current) => `${current.slice(0, cursor)}  ${current.slice(cursor)}`);
      setCursor((current) => current + 2);
      return;
    }
    if (key.backspace) {
      if (cursor === 0) return;
      setText((current) => `${current.slice(0, cursor - 1)}${current.slice(cursor)}`);
      setCursor((current) => current - 1);
      return;
    }
    if (key.delete) {
      setText((current) => `${current.slice(0, cursor)}${current.slice(cursor + 1)}`);
      return;
    }
    if (input && !key.ctrl && !key.meta) {
      setText((current) => `${current.slice(0, cursor)}${input}${current.slice(cursor)}`);
      setCursor((current) => current + input.length);
    }
  });

  return (
    <Panel
      title={`Raw editor · ${options.file.split('/').pop()}`}
      theme={theme}
      width={Math.max(50, Math.min(width - 2, 140))}
      height={height}
      focused
    >
      <Box flexDirection="column">
        <Text color={theme.dim} wrap="truncate">
          {options.file} · line {line + 1}, col {column + 1}
        </Text>
        <Box flexDirection="column" height={visible} overflow="hidden">
          {lines.slice(scroll, scroll + visible).map((content, index) => {
            const number = scroll + index;
            const isCursor = number === line;
            const beforeCursor = isCursor ? content.slice(0, column) : content;
            const atCursor = isCursor ? content[column] ?? ' ' : '';
            const afterCursor = isCursor ? content.slice(column + 1) : '';
            return (
              <Text key={number} wrap="truncate" color={isCursor ? theme.text : theme.dim}>
                <Text color={theme.dim}>{String(number + 1).padStart(4)} </Text>
                {beforeCursor}
                {isCursor ? <Text inverse>{atCursor}</Text> : null}
                {afterCursor}
              </Text>
            );
          })}
        </Box>
        {error ? <Text color={theme.error}>✗ {error}</Text> : null}
        <Text color={theme.dim} wrap="truncate">
          ctrl+s validate & preview · esc cancel · arrows move · enter newline · tab indent
        </Text>
      </Box>
    </Panel>
  );
}

export function ProfileDiffOverlay(props: {
  options: import('./types').ProfileDiffOptions;
  theme: Theme;
  width: number;
  height: number;
  onClose: () => void;
}): React.ReactElement {
  const { options, theme, width, height, onClose } = props;
  const [fileIndex, setFileIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const preview = options.previews[fileIndex];
  const visible = Math.max(3, height - 12);
  const rows = preview?.diff.rows ?? [];
  const changedFiles = options.previews.filter((entry) => entry.diff.added > 0 || entry.diff.removed > 0);

  useInput((input, key) => {
    if (busy) return;
    if (key.escape || input === 'n') {
      onClose();
      return;
    }
    if (key.leftArrow) {
      setFileIndex((current) => Math.max(0, current - 1));
      setOffset(0);
      setArmed(false);
      return;
    }
    if (key.rightArrow) {
      setFileIndex((current) => Math.min(options.previews.length - 1, current + 1));
      setOffset(0);
      setArmed(false);
      return;
    }
    if (key.downArrow) setOffset((current) => Math.min(current + 1, Math.max(0, rows.length - visible)));
    if (key.upArrow) setOffset((current) => Math.max(0, current - 1));
    if (input === 'y') {
      if (!armed) {
        setArmed(true);
        return;
      }
      setBusy(true);
      void (async () => {
        try {
          await options.apply();
          onClose();
        } catch (caught) {
          setError(errorMessage(caught));
          setBusy(false);
        }
      })();
    }
  });

  return (
    <Panel title={options.title} theme={theme} width={Math.max(50, Math.min(width - 2, 130))} height={height} focused>
      <Box flexDirection="column">
        <Text color={theme.dim} wrap="truncate">
          {options.previews.length} file(s) · {changedFiles.length} would change · ←/→ file · ↑/↓ scroll
        </Text>
        <Text color={theme.accent} wrap="truncate">
          {fileIndex + 1}/{options.previews.length} {preview?.file}
        </Text>
        {preview ? (
          <Text>
            <Text color={theme.success}>+{preview.diff.added}</Text> <Text color={theme.error}>-{preview.diff.removed}</Text>{' '}
            <Text color={theme.warning}>risk: {preview.diff.risk}</Text> <Text color={theme.dim}>{preview.diff.summary}</Text>
          </Text>
        ) : null}
        {options.note ? <Text color={theme.warning} wrap="wrap">{options.note}</Text> : null}
        <Box flexDirection="column" height={visible} overflow="hidden">
          {rows.slice(offset, offset + visible).map((row, index) => (
            <Text
              key={`${offset + index}-${row.type}`}
              wrap="truncate"
              color={row.type === 'add' ? theme.success : row.type === 'remove' ? theme.error : theme.dim}
            >
              {row.type === 'add' ? '+' : row.type === 'remove' ? '-' : ' '}
              {row.oldLine ?? row.newLine ?? ''} {row.text}
            </Text>
          ))}
          {rows.length === 0 ? <Text color={theme.dim}>No changes in this file.</Text> : null}
        </Box>
        {armed ? <Text color={theme.error}>This applies every file. Press y again to confirm.</Text> : null}
        {error ? <Text color={theme.error}>✗ {error}</Text> : null}
        <KeyHints
          theme={theme}
          hints={[
            ['y', busy ? 'applying…' : armed ? 'confirm apply all' : 'review'],
            ['n / esc', 'cancel'],
            ['←/→', 'file'],
            ['↑/↓', 'scroll'],
          ]}
        />
      </Box>
    </Panel>
  );
}
