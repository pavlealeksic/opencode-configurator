import { Box, Text } from 'ink';
import path from 'node:path';
import React, { useState } from 'react';
import { previewChange, previewText } from '../app/actions';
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
import { KEYBINDING_PRESETS, detectConflicts, mergePreset } from '../core/keybindings/presets';
import { THEME_TOKENS } from '../core/settings/store';
import { isThemeColor, readThemeOverrides } from '../core/theme/theme';
import { writeExport } from '../app/export';
import { legacyObjectToRuleset, permissionsText, type PermissionRule } from '../core/permissions/migrate';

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

function permissionTarget(env: Environment, scope: 'user' | 'project'): ConfigFile {
  if (scope === 'user') return userFile(env);
  const projectFiles = env.discovery.files.filter(
    (file) => file.scope === 'project' && /^opencode\.jsonc?$/i.test(path.basename(file.path)),
  );
  const existing = projectFiles.find((file) => file.exists);
  if (existing) return existing;
  const root = path.join(env.cwd, 'opencode.json');
  return projectFiles.find((file) => path.resolve(file.path) === path.resolve(root)) ?? projectFiles[0] ?? userFile(env);
}

function permissionStateFor(
  env: Environment,
  file: ConfigFile,
): { mode: 'array' | 'object' | 'none'; file: ConfigFile; rules: RuleRow[]; raw: unknown } {
  const value = docFor(env, file.path)?.value;
  if (isPlainObject(value)) {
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
    if (isPlainObject(value.permission)) {
      const rules: RuleRow[] = legacyObjectToRuleset(value.permission).map((rule, index) => ({
        id: `${index}`,
        ...rule,
        index,
      }));
      return { mode: 'object', file, rules, raw: value.permission };
    }
  }
  return { mode: 'none', file, rules: [], raw: undefined };
}

export function PermissionsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const [scope, setScope] = useState<'user' | 'project'>('user');
  const file = permissionTarget(env, scope);
  const state = permissionStateFor(env, file);
  const entries = state.rules.map((rule) => ({ ...rule, mode: state.mode, scope }));

  const currentRules = (): PermissionRule[] => state.rules.map(({ action, resource, effect }) => ({ action, resource, effect }));

  const writeRules = (next: PermissionRule[], label: string): void => {
    if (state.mode === 'object') {
      const doc = docFor(env, state.file.path);
      if (!doc) {
        ui.toast('The configuration file is not loaded; refresh and try again.', 'warning');
        return;
      }
      const nextText = permissionsText(doc, next, true);
      void previewText(
        services,
        ui,
        state.file.path,
        nextText,
        label,
        'Converts the legacy permission object to the v2 permissions ruleset in one atomic edit. Weakening rules is high risk.',
      );
      return;
    }
    void previewChange(
      services,
      ui,
      { file: state.file.path, path: ['permissions'], value: next, op: 'set', reason: label, risk: 'high' },
      `${label} · ${scope}`,
    );
  };

  const migrate = (): void => {
    if (state.mode !== 'object') {
      ui.toast('There is no legacy permission object in the selected scope.', 'warning');
      return;
    }
    writeRules(currentRules(), 'Migrate legacy permissions');
  };

  const add = (): void => {
    ui.form({
      title: `Add permission rule · ${scope}`,
      note:
        state.mode === 'object'
          ? 'The legacy object will be converted to the v2 ruleset. Weakening rules requires confirmation.'
          : 'Allowing a previously denied action weakens safety. Review the diff carefully.',
      fields: [
        { name: 'action', label: 'Action (tool)', required: true, placeholder: 'read' },
        { name: 'resource', label: 'Resource', required: true, placeholder: '*' },
        { name: 'effect', label: 'Effect', kind: 'select', options: ['ask', 'allow', 'deny'] },
      ],
      onSubmit: (values) => {
        const next = currentRules();
        next.push({ action: values.action ?? '', resource: values.resource ?? '', effect: values.effect ?? 'ask' });
        writeRules(next, 'Add permission rule');
      },
    });
  };

  const edit = (rule: RuleRow | undefined): void => {
    if (!rule) return;
    ui.form({
      title: `Edit rule · ${rule.action}`,
      note: 'Changing deny → ask → allow weakens restrictions.',
      fields: [{ name: 'effect', label: 'Effect', kind: 'select', options: ['ask', 'allow', 'deny'], value: rule.effect }],
      onSubmit: (values) => {
        const next = currentRules();
        const target = next[rule.index];
        if (target) target.effect = values.effect ?? target.effect;
        writeRules(next, 'Edit permission rule');
      },
    });
  };

  const remove = (rule: RuleRow | undefined): void => {
    if (!rule) return;
    const next = currentRules().filter((_, index) => index !== rule.index);
    ui.confirm({
      title: 'Remove permission rule',
      danger: true,
      message: `Remove rule "${rule.action} / ${rule.resource}" (${rule.effect})? Removing a deny may broaden access.`,
      confirmLabel: 'remove',
      onConfirm: () => writeRules(next, 'Remove permission rule'),
    });
  };

  const changeScope = (): void => {
    ui.form({
      title: 'Permission scope',
      note: state.mode === 'object' ? 'Legacy object rules will be converted when you edit or migrate.' : undefined,
      fields: [{ name: 'scope', label: 'Scope', kind: 'select', options: ['user', 'project'], value: scope }],
      onSubmit: (values) => {
        setScope(values.scope === 'project' ? 'project' : 'user');
      },
    });
  };

  return (
    <Browser
      title={`Permissions · ${scope}`}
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
          <Field label="Scope" value={scope} theme={theme} />
          <Field label="File" value={displayPath(state.file.path)} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Why it matters</Text>
            <Text wrap="wrap">
              Permission rules decide whether a tool may run. Weakening a rule (deny → ask → allow) is high risk and always requires a
              preview and confirmation.
            </Text>
          </Box>
          {state.mode === 'object' ? (
            <Text color={theme.warning}>Legacy object permissions detected. Adding, editing, removing or migrating will convert them atomically.</Text>
          ) : null}
          {state.mode === 'none' ? <Text color={theme.dim}>No permission rules in this scope yet.</Text> : null}
        </Box>
      )}
      actions={[
        { key: 'a', label: 'add', run: add },
        { key: 'e', label: 'edit', run: edit },
        { key: 'd', label: 'remove', run: remove },
        { key: 't', label: 'scope', run: changeScope },
        { key: 'm', label: 'migrate', run: migrate },
      ]}
      emptyTitle="No permission rules in this scope"
      emptyHint="Press a to add a rule or t to switch between user and project scope."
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
    if (!file) {
      ui.toast('cli.json was not discovered.', 'error');
      return;
    }
    if (!env.capabilities.tested) {
      ui.toast('Keybinding presets are only verified for OpenCode 2.5.1.','warning');
      return;
    }
    const rawKeybinds = isPlainObject(env.cli.keybinds) ? env.cli.keybinds : {};
    ui.form({
      title: 'Apply keybinding preset',
      note: 'Presets only map actions verified in the installed OpenCode schema. Conflicts are checked before preview.',
      fields: [
        {
          name: 'preset',
          label: 'Preset',
          kind: 'select',
          options: KEYBINDING_PRESETS.map((entry) => entry.name),
          value: KEYBINDING_PRESETS[0]?.name,
        },
      ],
      onSubmit: (values) => {
        const chosen = KEYBINDING_PRESETS.find((entry) => entry.name === values.preset);
        if (!chosen) return 'Choose a preset.';
        if (chosen.restoreDefaults) {
          ui.confirm({
            title: 'Restore defaults',
            danger: true,
            message: 'Remove all keybinding overrides from cli.json? A backup is created first.',
            confirmLabel: 'restore',
            onConfirm: () => {
              void previewChange(services, ui, { file: file.path, path: ['keybinds'], op: 'delete', reason: 'Restore default keybindings' }, 'Restore default keybindings');
            },
          });
          return;
        }
        const merged = mergePreset(rawKeybinds, chosen);
        const conflicts = detectConflicts(merged);
        const apply = (): void => {
          void previewChange(
            services,
            ui,
            { file: file.path, path: ['keybinds'], value: merged, op: 'set', reason: `Apply ${chosen.name} keybindings` },
            `Apply ${chosen.name}`,
          );
        };
        if (conflicts.length > 0) {
          ui.confirm({
            title: 'Keybinding preset conflicts',
            danger: true,
            message: conflicts
              .slice(0, 5)
              .map((entry) => `${entry.chord}: ${entry.actions.join(', ')}`)
              .join('\n'),
            confirmLabel: 'continue to preview',
            onConfirm: apply,
          });
        } else {
          apply();
        }
      },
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
  const custom: Record<string, string> = { ...(services.settings.customTheme ?? {}) };

  const saveCustom = (next: Record<string, string>): void => {
    if (Object.keys(next).length === 0) delete services.settings.customTheme;
    else services.settings.customTheme = next as import('../core/settings/store').ThemeOverrides;
    void services
      .saveSettings(services.settings)
      .then(() => ui.refresh())
      .catch((error: unknown) => ui.toast(String(error), 'error'));
  };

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
      message: 'Remove the OpenCode theme override and use defaults?',
      confirmLabel: 'reset',
      onConfirm: () => {
        void previewChange(services, ui, { file: file.path, path: ['theme'], op: 'delete', reason: 'Reset theme' }, 'Reset theme');
      },
    });
  };

  const customize = (): void => {
    ui.form({
      title: 'Customize Configurator UI color',
      note: 'These colors apply to this application only. NO_COLOR / TERM=dumb still force plain output.',
      fields: [
        { name: 'token', label: 'Token', kind: 'select', options: [...THEME_TOKENS], value: THEME_TOKENS[0] },
        { name: 'value', label: 'Color', placeholder: 'e.g. cyan or #00ffff (blank resets)', help: 'Leave blank to remove this override.' },
      ],
      onSubmit: (values) => {
        const token = values.token ?? '';
        const value = (values.value ?? '').trim();
        if (value && !isThemeColor(value)) return 'Use a color name or #rrggbb.';
        const next = { ...custom };
        if (value) next[token] = value;
        else delete next[token];
        saveCustom(next);
      },
    });
  };

  const resetCustom = (): void => {
    ui.confirm({
      title: 'Reset Configurator colors',
      message: 'Remove all custom Configurator color overrides?',
      confirmLabel: 'reset',
      onConfirm: () => saveCustom({}),
    });
  };

  const importTheme = (): void => {
    ui.form({
      title: 'Import Configurator theme',
      note: 'Imports a JSON object with token → color pairs.',
      fields: [{ name: 'path', label: 'Theme file', required: true, placeholder: '~/theme.json' }],
      onSubmit: (values) => {
        void (async () => {
          try {
            const imported = await readThemeOverrides(values.path ?? '');
            saveCustom({ ...imported });
            ui.toast('Theme imported', 'success');
          } catch (error) {
            ui.toast(String(error), 'error');
          }
        })();
      },
    });
  };

  const exportTheme = (): void => {
    void (async () => {
      try {
        const target = await writeExport(services, 'theme-export.json', JSON.stringify(custom, null, 2) + '\n');
        ui.toast(`Exported to ${displayPath(target)}`, 'success');
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  useInput(
    (input) => {
      if (input === 'e') setName();
      if (input === 'm') setMode();
      if (input === 'x') clear();
      if (input === 'c') customize();
      if (input === 'z') resetCustom();
      if (input === 'i') importTheme();
      if (input === 'o') exportTheme();
    },
    { isActive: active },
  );

  return (
    <Panel title="Theme" theme={theme} width={Math.min(width, 100)} height={height} focused={active}>
      <Box flexDirection="column">
        <Text bold color={theme.accent}>OpenCode theme</Text>
        <Field label="Theme name" value={name || 'default'} theme={theme} />
        <Field label="Mode" value={mode || 'default'} theme={theme} />
        <Field label="Raw value" value={item.raw} theme={theme} />
        <Field label="File" value={displayPath(file?.path ?? 'not discovered')} theme={theme} />

        <Box marginTop={1} flexDirection="column">
          <Text bold color={theme.accent}>Configurator UI colors</Text>
          <Field label="UI mode" value={services.settings.theme} theme={theme} />
          <Field
            label="Overrides"
            value={Object.keys(custom).length > 0 ? Object.entries(custom).map(([key, value]) => `${key}=${value}`).join(' ') : 'none (built-in palette)'}
            theme={theme}
          />
          <Text>
            <Text color={theme.accent}>accent</Text> <Text color={theme.success}>success</Text>{' '}
            <Text color={theme.warning}>warning</Text> <Text color={theme.error}>error</Text>{' '}
            <Text color={theme.dim}>dim</Text> <Text color={theme.text}>text</Text>
          </Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Text color={theme.dim} wrap="wrap">
            OpenCode theme edits go through preview + backup. Configurator colors are stored in local settings. NO_COLOR and TERM=dumb
            force plain mode.
          </Text>
        </Box>
        <Box marginTop={1}>
          <KeyHints
            theme={theme}
            hints={[
              ['e', 'OpenCode name'],
              ['m', 'OpenCode mode'],
              ['x', 'reset OpenCode'],
              ['c', 'custom UI color'],
              ['z', 'reset UI colors'],
              ['i', 'import'],
              ['o', 'export'],
            ]}
          />
        </Box>
      </Box>
    </Panel>
  );
}
