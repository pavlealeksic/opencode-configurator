import { Box, Text } from 'ink';
import React from 'react';
import { previewChange } from '../app/actions';
import { cliFile, displayPath, docFor, fileContainingCommand, sectionName, userFile } from '../app/edits';
import type { Environment } from '../app/environment';
import {
  commandEntries,
  isPlainObject,
  permissionsOf,
} from '../core/config/selectors';
import type { ConfigFile } from '../core/config/types';
import { Browser } from '../ui/browser';
import { Field, KeyHints, Panel, SectionTitle } from '../ui/components';
import type { ScreenProps } from '../ui/types';
import { useInput } from 'ink';

function rawCommand(env: Environment, filePath: string, name: string): Record<string, unknown> {
  const value = docFor(env, filePath)?.value;
  if (!isPlainObject(value)) return {};
  const commands = isPlainObject(value.commands) ? value.commands : isPlainObject(value.command) ? value.command : undefined;
  const entry = commands && isPlainObject(commands) ? commands[name] : undefined;
  return isPlainObject(entry) ? { ...entry } : {};
}

function clean(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined || entry === null || entry === '') continue;
    out[key] = entry;
  }
  return out;
}

export function CommandsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const commands = commandEntries(env.effective);

  const create = (): void => {
    const file = userFile(env);
    const section = sectionName(env, file, 'commands', 'command');
    ui.form({
      title: 'Create command',
      fields: [
        { name: 'name', label: 'Name', required: true, placeholder: 'review' },
        { name: 'description', label: 'Description' },
        { name: 'template', label: 'Template', required: true, placeholder: 'Review the staged changes' },
        { name: 'agent', label: 'Agent', placeholder: 'build (blank = default)' },
        { name: 'model', label: 'Model', placeholder: 'provider/model (blank = default)' },
      ],
      onSubmit: (values) => {
        const value = clean({ template: values.template, description: values.description, agent: values.agent, model: values.model });
        void previewChange(services, ui, { file: file.path, path: [section, values.name], value, op: 'set', reason: 'Create command' }, `Create command ${values.name}`);
      },
    });
  };

  const edit = (entry: { name: string; config: Record<string, unknown> } | undefined): void => {
    if (!entry) return;
    const file = fileContainingCommand(env, entry.name) ?? userFile(env);
    const section = sectionName(env, file, 'commands', 'command');
    const existing = rawCommand(env, file.path, entry.name);
    ui.form({
      title: `Edit command · ${entry.name}`,
      fields: [
        { name: 'description', label: 'Description', value: typeof existing.description === 'string' ? existing.description : '' },
        { name: 'template', label: 'Template', value: typeof existing.template === 'string' ? existing.template : String(entry.config.template ?? ''), required: true },
        { name: 'agent', label: 'Agent', value: typeof existing.agent === 'string' ? existing.agent : '' },
        { name: 'model', label: 'Model', value: typeof existing.model === 'string' ? existing.model : '' },
      ],
      onSubmit: (values) => {
        const next = { ...existing };
        for (const key of ['description', 'template', 'agent', 'model'] as const) {
          if (values[key]) next[key] = values[key];
          else delete next[key];
        }
        void previewChange(services, ui, { file: file.path, path: [section, entry.name], value: next, op: 'set', reason: 'Edit command' }, `Edit command ${entry.name}`);
      },
    });
  };

  const remove = (entry: { name: string } | undefined): void => {
    if (!entry) return;
    const file = fileContainingCommand(env, entry.name) ?? userFile(env);
    const section = sectionName(env, file, 'commands', 'command');
    ui.confirm({
      title: 'Delete command',
      danger: true,
      message: `Delete command "${entry.name}"?`,
      confirmLabel: 'delete',
      onConfirm: () => {
        void previewChange(services, ui, { file: file.path, path: [section, entry.name], op: 'delete', reason: 'Delete command' }, `Delete command ${entry.name}`);
      },
    });
  };

  const duplicate = (entry: { name: string; config: Record<string, unknown> } | undefined): void => {
    if (!entry) return;
    const file = fileContainingCommand(env, entry.name) ?? userFile(env);
    const section = sectionName(env, file, 'commands', 'command');
    const existing = rawCommand(env, file.path, entry.name);
    ui.form({
      title: `Duplicate ${entry.name}`,
      fields: [{ name: 'name', label: 'New name', required: true, placeholder: `${entry.name}-2` }],
      onSubmit: (values) => {
        if (commands.some((command) => command.name === values.name)) return 'That command already exists.';
        void previewChange(services, ui, { file: file.path, path: [section, values.name], value: existing, op: 'set', reason: 'Duplicate command' }, `Duplicate command ${values.name}`);
      },
    });
  };

  const preview = (entry: { name: string; config: Record<string, unknown> } | undefined): void => {
    if (!entry) return;
    ui.message({
      title: `Command · ${entry.name}`,
      lines: [
        `Template: ${String(entry.config.template ?? '—')}`,
        `Agent: ${String(entry.config.agent ?? 'default')}`,
        `Model: ${String(entry.config.model ?? 'default')}`,
        `Subagent: ${entry.config.subagent === true || entry.config.subtask === true ? 'yes' : 'no'}`,
      ],
    });
  };

  return (
    <Browser
      title="Commands"
      items={commands}
      itemId={(entry) => entry.name}
      itemLabel={(entry) => `/${entry.name}`}
      itemRight={(entry) => (typeof entry.config.description === 'string' ? entry.config.description : '')}
      renderDetail={(entry) => (
        <Box flexDirection="column">
          <Field label="Name" value={`/${entry.name}`} theme={theme} />
          <Field label="Agent" value={String(entry.config.agent ?? 'default')} theme={theme} />
          <Field label="Model" value={String(entry.config.model ?? 'default')} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Template</Text>
            <Text wrap="wrap">{String(entry.config.template ?? '—')}</Text>
          </Box>
          <Text color={theme.dim} wrap="truncate">
            File: {displayPath(fileContainingCommand(env, entry.name)?.path ?? 'not configured')}
          </Text>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'create', run: create },
        { key: 'e', label: 'edit', run: edit },
        { key: 'u', label: 'duplicate', run: duplicate },
        { key: 't', label: 'preview', run: preview },
        { key: 'd', label: 'delete', run: remove },
      ]}
      emptyTitle="No custom commands"
      emptyHint="Press a to create one."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

interface RuleRow {
  id: string;
  action: string;
  resource: string;
  effect: string;
  index: number;
}

function permissionState(env: Environment): { mode: 'array' | 'object' | 'none'; file: ConfigFile; rules: RuleRow[]; raw: unknown } {
  for (const file of env.discovery.files) {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) continue;
    if (Array.isArray(value.permissions)) {
      const rules = value.permissions
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => isPlainObject(entry))
        .map(({ entry, index }) => {
          const rule = entry as Record<string, unknown>;
          return {
            id: `${index}`,
            action: String(rule.action ?? '*'),
            resource: String(rule.resource ?? '*'),
            effect: String(rule.effect ?? 'ask'),
            index,
          };
        });
      return { mode: 'array', file, rules, raw: value.permissions };
    }
  }
  for (const file of env.discovery.files) {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) continue;
    if (isPlainObject(value.permission)) {
      const rules: RuleRow[] = [];
      for (const [action, target] of Object.entries(value.permission)) {
        if (typeof target === 'string') rules.push({ id: action, action, resource: '*', effect: target, index: rules.length });
        else if (isPlainObject(target)) {
          for (const [resource, effect] of Object.entries(target)) {
            if (typeof effect === 'string') rules.push({ id: `${action}:${resource}`, action, resource, effect, index: rules.length });
          }
        }
      }
      return { mode: 'object', file, rules, raw: value.permission };
    }
  }
  return { mode: 'none', file: userFile(env), rules: [], raw: undefined };
}

export function PermissionsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const state = permissionState(env);
  const entries = state.rules.map((rule) => ({ ...rule, mode: state.mode, file: state.file }));

  const writeArray = (next: unknown[]): void => {
    void previewChange(services, ui, { file: state.file.path, path: ['permissions'], value: next, op: 'set', reason: 'Update permissions', risk: 'high' }, 'Update permission rules');
  };

  const add = (): void => {
    if (state.mode === 'object') {
      ui.toast('Legacy object permissions are read-only here. Migrate to the rules array first.', 'warning');
      return;
    }
    const next = [...(Array.isArray(state.raw) ? state.raw : [])];
    ui.form({
      title: 'Add permission rule',
      note: 'Allowing a previously denied action weakens safety. Review the diff carefully.',
      fields: [
        { name: 'action', label: 'Action (tool)', required: true, placeholder: 'read' },
        { name: 'resource', label: 'Resource', required: true, placeholder: '*' },
        { name: 'effect', label: 'Effect', kind: 'select', options: ['ask', 'allow', 'deny'] },
      ],
      onSubmit: (values) => {
        next.push({ action: values.action, resource: values.resource, effect: values.effect });
        writeArray(next);
      },
    });
  };

  const edit = (rule: RuleRow | undefined): void => {
    if (!rule) return;
    if (state.mode !== 'array') {
      ui.toast('Legacy object permissions are read-only here.', 'warning');
      return;
    }
    ui.form({
      title: `Edit rule · ${rule.action}`,
      note: 'Changing deny → ask → allow weakens restrictions.',
      fields: [{ name: 'effect', label: 'Effect', kind: 'select', options: ['ask', 'allow', 'deny'], value: rule.effect }],
      onSubmit: (values) => {
        const next = [...(Array.isArray(state.raw) ? state.raw : [])];
        const current = next[rule.index];
        if (isPlainObject(current)) next[rule.index] = { ...current, effect: values.effect };
        writeArray(next);
      },
    });
  };

  const remove = (rule: RuleRow | undefined): void => {
    if (!rule) return;
    if (state.mode !== 'array') {
      ui.toast('Legacy object permissions are read-only here.', 'warning');
      return;
    }
    const next = (Array.isArray(state.raw) ? state.raw : []).filter((_, index) => index !== rule.index);
    ui.confirm({
      title: 'Remove permission rule',
      danger: true,
      message: `Remove rule "${rule.action} / ${rule.resource}" (${rule.effect})? Removing a deny may broaden access.`,
      confirmLabel: 'remove',
      onConfirm: () => writeArray(next),
    });
  };

  return (
    <Browser
      title="Permissions"
      items={entries}
      itemId={(rule) => `${rule.action}:${rule.resource}:${rule.index}`}
      itemLabel={(rule) => `${rule.action} → ${rule.resource}`}
      itemRight={(rule) => rule.effect}
      itemStatus={(rule) => (rule.effect === 'deny' ? 'err' : rule.effect === 'allow' ? 'warn' : 'unknown')}
      renderDetail={(rule) => (
        <Box flexDirection="column">
          <Field label="Action" value={rule.action} theme={theme} />
          <Field label="Resource" value={rule.resource} theme={theme} />
          <Field label="Effect" value={rule.effect} theme={theme} />
          <Field label="File" value={displayPath(state.file.path)} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Why it matters</Text>
            <Text wrap="wrap">
              Permission rules decide whether a tool may run. Weakening a rule (deny → ask → allow) is high risk and always requires a
              preview and confirmation.
            </Text>
          </Box>
          {state.mode !== 'array' ? <Text color={theme.warning}>Legacy object rules are shown read-only.</Text> : null}
        </Box>
      )}
      actions={[
        { key: 'a', label: 'add', run: add },
        { key: 'e', label: 'edit', run: edit },
        { key: 'd', label: 'remove', run: remove },
      ]}
      emptyTitle="No permission rules configured"
      emptyHint="Default agent permissions apply. Press a to add a rule."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

function keybindEntries(env: Environment): Array<{ action: string; chord: string }> {
  const keybinds = isPlainObject(env.cli.keybinds) ? env.cli.keybinds : {};
  return Object.entries(keybinds)
    .map(([action, value]) => ({ action, chord: typeof value === 'string' ? value : '' }))
    .sort((a, b) => a.action.localeCompare(b.action));
}

function conflictMap(entries: Array<{ action: string; chord: string }>): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const entry of entries) {
    for (const chord of entry.chord.split(',').map((part) => part.trim()).filter(Boolean)) {
      const actions = map.get(chord) ?? [];
      actions.push(entry.action);
      map.set(chord, actions);
    }
  }
  return map;
}

export function KeybindingsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const file = cliFile(env);
  const entries = keybindEntries(env);
  const conflicts = conflictMap(entries);

  const conflictsFor = (action: string): string[] => {
    const entry = entries.find((item) => item.action === action);
    if (!entry) return [];
    const names = new Set<string>();
    for (const chord of entry.chord.split(',').map((part) => part.trim()).filter(Boolean)) {
      for (const other of conflicts.get(chord) ?? []) if (other !== action) names.add(other);
    }
    return [...names];
  };

  const save = (action: string, chord: string): void => {
    if (!file) {
      ui.toast('cli.json was not discovered.', 'error');
      return;
    }
    if (chord) void previewChange(services, ui, { file: file.path, path: ['keybinds', action], value: chord, op: 'set', reason: 'Set keybinding' }, `Bind ${action}`);
    else void previewChange(services, ui, { file: file.path, path: ['keybinds', action], op: 'delete', reason: 'Remove keybinding' }, `Unbind ${action}`);
  };

  const add = (): void => {
    ui.form({
      title: 'Add keybinding',
      note: 'Actions must exist in the installed OpenCode version. Conflicts are reported after saving.',
      fields: [
        { name: 'action', label: 'Action', required: true, placeholder: 'app.exit' },
        { name: 'chord', label: 'Chord', required: true, placeholder: 'ctrl+d' },
      ],
      onSubmit: (values) => save(values.action, values.chord),
    });
  };

  const edit = (entry: { action: string; chord: string } | undefined): void => {
    if (!entry) return;
    ui.form({
      title: `Edit ${entry.action}`,
      fields: [
        { name: 'chord', label: 'Chord', value: entry.chord, required: true },
      ],
      onSubmit: (values) => save(entry.action, values.chord),
    });
  };

  const remove = (entry: { action: string; chord: string } | undefined): void => {
    if (!entry) return;
    ui.confirm({
      title: 'Remove keybinding',
      message: `Remove the binding for ${entry.action}?`,
      confirmLabel: 'remove',
      onConfirm: () => save(entry.action, ''),
    });
  };

  const preset = (): void => {
    ui.message({
      title: 'Keybinding presets',
      lines: [
        'Presets are not applied automatically because action names differ between OpenCode versions.',
        'Only actions present in the installed version can be bound.',
        'Edit individual bindings here, or use the command palette after reviewing the diff.',
      ],
    });
  };

  return (
    <Browser
      title="Keybindings"
      items={entries}
      itemId={(entry) => entry.action}
      itemLabel={(entry) => entry.action}
      itemRight={(entry) => (conflictsFor(entry.action).length > 0 ? `conflict: ${entry.chord}` : entry.chord)}
      itemStatus={(entry) => (conflictsFor(entry.action).length > 0 ? 'err' : 'ok')}
      renderDetail={(entry) => (
        <Box flexDirection="column">
          <Field label="Action" value={entry.action} theme={theme} />
          <Field label="Chord" value={entry.chord} theme={theme} />
          <Field label="Conflicts" value={conflictsFor(entry.action).join(', ') || 'none'} theme={theme} />
          <Field label="File" value={displayPath(file?.path ?? 'not discovered')} theme={theme} />
          <Box marginTop={1}>
            <Text color={theme.dim} wrap="wrap">
              Bindings apply to the OpenCode CLI/TUI. Terminal emulators can intercept some chords before they reach the app.
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'add', run: add },
        { key: 'e', label: 'edit', run: edit },
        { key: 'd', label: 'remove', run: remove },
        { key: 'p', label: 'presets', run: preset },
      ]}
      emptyTitle="No keybinding overrides"
      emptyHint="OpenCode uses its defaults. Press a to override one."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

export function ThemesScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const file = cliFile(env);
  const raw = env.cli.theme;
  const name = typeof raw === 'string' ? raw : isPlainObject(raw) && typeof raw.name === 'string' ? raw.name : '';
  const mode = isPlainObject(raw) && typeof raw.mode === 'string' ? raw.mode : '';
  const item = { id: 'theme', name, mode, raw: raw === undefined ? 'not set' : JSON.stringify(raw) };

  const setName = (): void => {
    if (!file) return;
    ui.form({
      title: 'Set OpenCode theme',
      note: 'Theme names come from OpenCode. No catalog is hardcoded here.',
      fields: [{ name: 'name', label: 'Theme name', value: name, placeholder: 'e.g. tokyonight' }],
      onSubmit: (values) => {
        if (!values.name) {
          void previewChange(services, ui, { file: file.path, path: ['theme'], op: 'delete', reason: 'Clear theme' }, 'Clear theme');
          return;
        }
        const value = mode ? { name: values.name, mode } : values.name;
        void previewChange(services, ui, { file: file.path, path: ['theme'], value, op: 'set', reason: 'Set theme' }, 'Set theme');
      },
    });
  };

  const setMode = (): void => {
    if (!file) return;
    ui.form({
      title: 'Set color mode',
      fields: [{ name: 'mode', label: 'Mode', kind: 'select', options: ['system', 'dark', 'light'], value: mode || 'system' }],
      onSubmit: (values) => {
        const value = { ...(name ? { name } : {}), mode: values.mode };
        void previewChange(services, ui, { file: file.path, path: ['theme'], value, op: 'set', reason: 'Set theme mode' }, 'Set theme mode');
      },
    });
  };

  const clear = (): void => {
    if (!file) return;
    ui.confirm({
      title: 'Reset theme',
      message: 'Remove the theme override and use OpenCode defaults?',
      confirmLabel: 'reset',
      onConfirm: () => {
        void previewChange(services, ui, { file: file.path, path: ['theme'], op: 'delete', reason: 'Reset theme' }, 'Reset theme');
      },
    });
  };

  useInput(
    (input, key) => {
      if (input === 'e') setName();
      if (input === 'm') setMode();
      if (input === 'x') clear();
    },
    { isActive: active },
  );

  return (
    <Panel title="OpenCode theme" theme={theme} width={Math.min(width, 90)} height={height} focused={active}>
      <Box flexDirection="column">
        <Field label="Theme name" value={name || 'default'} theme={theme} />
        <Field label="Mode" value={mode || 'default'} theme={theme} />
        <Field label="Raw value" value={item.raw} theme={theme} />
        <Field label="File" value={displayPath(file?.path ?? 'not discovered')} theme={theme} />
        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>Notes</SectionTitle>
          <Text color={theme.dim} wrap="wrap">
            The Configurator's own colors follow Settings → theme and respect NO_COLOR / TERM=dumb. This screen edits OpenCode's native
            theme setting only.
          </Text>
        </Box>
        <Box marginTop={1}>
          <KeyHints theme={theme} hints={[['e', 'set name'], ['m', 'set mode'], ['x', 'reset']]} />
        </Box>
      </Box>
    </Panel>
  );
}
