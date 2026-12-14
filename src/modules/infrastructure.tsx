import { Box, Text } from 'ink';
import React from 'react';
import { previewChange } from '../app/actions';
import { displayPath, docFor, fileContainingMcp, mcpBase, sectionName, userFile } from '../app/edits';
import type { Environment } from '../app/environment';
import { isPlainObject, mcpIsEnabled, pluginEntries } from '../core/config/selectors';
import { readSkillInstructions } from '../core/skills/discover';
import type { ConfigFile } from '../core/config/types';
import { Browser } from '../ui/browser';
import { Field } from '../ui/components';
import type { ScreenProps } from '../ui/types';

function splitArgs(input: string): string[] {
  const out: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const match of input.matchAll(pattern)) out.push(match[1] ?? match[2] ?? match[3] ?? '');
  return out.filter((entry) => entry.length > 0);
}

function rawServer(env: Environment, filePath: string, name: string): Record<string, unknown> {
  const value = docFor(env, filePath)?.value;
  if (!isPlainObject(value)) return {};
  const mcp = value.mcp;
  const servers = isPlainObject(mcp) && isPlainObject(mcp.servers) ? mcp.servers : mcp;
  const entry = isPlainObject(servers) ? servers[name] : undefined;
  return isPlainObject(entry) ? { ...entry } : {};
}

export function McpScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;

  const add = (): void => {
    ui.form({
      title: 'Add MCP server',
      note: 'Local servers run a command; remote servers connect to a URL. Headers and env can be added in the raw editor.',
      fields: [
        { name: 'name', label: 'Name', required: true, placeholder: 'my-server' },
        { name: 'type', label: 'Type', kind: 'select', options: ['local', 'remote'] },
        { name: 'command', label: 'Command', placeholder: 'dart mcp-server' },
        { name: 'url', label: 'URL', placeholder: 'https://example.com/mcp' },
        { name: 'enabled', label: 'Enabled', kind: 'boolean', value: 'true' },
      ],
      onSubmit: (values) => {
        const file = userFile(env);
        const base = mcpBase(env, file);
        const enabled = values.enabled !== 'false';
        const value: Record<string, unknown> =
          values.type === 'remote'
            ? { type: 'remote', url: values.url, enabled }
            : { type: 'local', command: splitArgs(values.command ?? ''), enabled };
        if (values.type === 'remote' && !values.url) return 'A remote server needs a URL.';
        if (values.type !== 'remote' && splitArgs(values.command ?? '').length === 0) return 'A local server needs a command.';
        void previewChange(services, ui, { file: file.path, path: [...base, values.name], value, op: 'set', reason: 'Add MCP server' }, `Add MCP ${values.name}`);
      },
    });
  };

  const edit = (name: string | undefined): void => {
    if (!name) return;
    const server = env.mcp.find((entry) => entry.name === name);
    if (!server) return;
    const file = fileContainingMcp(env, name) ?? userFile(env);
    const base = mcpBase(env, file);
    const raw = rawServer(env, file.path, name);
    const type = typeof raw.type === 'string' ? raw.type : server.config.type ?? 'local';
    ui.form({
      title: `Edit MCP · ${name}`,
      fields: [
        { name: 'enabled', label: 'Enabled', kind: 'boolean', value: String(mcpIsEnabled(server.config)) },
        ...(type === 'remote'
          ? [{ name: 'url', label: 'URL', value: typeof raw.url === 'string' ? raw.url : server.config.url ?? '', required: true }]
          : [{ name: 'command', label: 'Command', value: Array.isArray(raw.command) ? raw.command.join(' ') : (server.config.command ?? []).join(' '), required: true }]),
      ],
      onSubmit: (values) => {
        const next = { ...raw };
        next.enabled = values.enabled !== 'false';
        if (type === 'remote') {
          if (!values.url) return 'A remote server needs a URL.';
          next.url = values.url;
        } else {
          const command = splitArgs(values.command ?? '');
          if (command.length === 0) return 'A local server needs a command.';
          next.command = command;
        }
        void previewChange(services, ui, { file: file.path, path: [...base, name], value: next, op: 'set', reason: 'Edit MCP server' }, `Edit MCP ${name}`);
      },
    });
  };

  const remove = (name: string | undefined): void => {
    if (!name) return;
    const file = fileContainingMcp(env, name) ?? userFile(env);
    const base = mcpBase(env, file);
    ui.confirm({
      title: 'Remove MCP server',
      danger: true,
      message: `Remove "${name}"? Agents lose its tools. A backup is created first.`,
      confirmLabel: 'remove',
      onConfirm: () => {
        void previewChange(services, ui, { file: file.path, path: [...base, name], op: 'delete', reason: 'Remove MCP server' }, `Remove MCP ${name}`);
      },
    });
  };

  const toggle = (name: string | undefined): void => {
    if (!name) return;
    const server = env.mcp.find((entry) => entry.name === name);
    if (!server) return;
    const file = fileContainingMcp(env, name) ?? userFile(env);
    const base = mcpBase(env, file);
    const raw = rawServer(env, file.path, name);
    const nextEnabled = !server.enabled;
    const path = [...base, name, 'disabled' in raw && !('enabled' in raw) ? 'disabled' : 'enabled'];
    const value = path[path.length - 1] === 'disabled' ? !nextEnabled : nextEnabled;
    void previewChange(services, ui, { file: file.path, path, value, op: 'set', reason: nextEnabled ? 'Enable MCP server' : 'Disable MCP server' }, `${nextEnabled ? 'Enable' : 'Disable'} MCP ${name}`);
  };

  const test = (name: string | undefined): void => {
    if (!name) return;
    const server = env.mcp.find((entry) => entry.name === name);
    ui.message({
      title: `MCP status · ${name}`,
      lines: [
        server?.statusKnown
          ? `OpenCode reports: ${server.status?.connected ? 'connected' : 'not connected'}`
          : 'OpenCode did not report a status for this server.',
        server?.status?.message ? `Detail: ${server.status.message}` : '',
        '',
        'The Configurator reuses OpenCode\'s own MCP status; it does not launch the server separately.',
      ].filter(Boolean),
    });
  };

  const duplicate = (name: string | undefined): void => {
    if (!name) return;
    const server = env.mcp.find((entry) => entry.name === name);
    if (!server) return;
    const file = fileContainingMcp(env, name) ?? userFile(env);
    const base = mcpBase(env, file);
    const raw = rawServer(env, file.path, name);
    ui.form({
      title: `Duplicate ${name}`,
      fields: [{ name: 'name', label: 'New name', required: true, placeholder: `${name}-2` }],
      onSubmit: (values) => {
        if (env.mcp.some((entry) => entry.name === values.name)) return 'That name already exists.';
        const value = Object.keys(raw).length > 0 ? raw : { ...server.config };
        void previewChange(services, ui, { file: file.path, path: [...base, values.name], value, op: 'set', reason: 'Duplicate MCP server' }, `Duplicate MCP ${values.name}`);
      },
    });
  };

  return (
    <Browser<import('../app/environment').McpView>
      title="MCP servers"
      items={env.mcp}
      itemId={(server) => server.name}
      itemLabel={(server) => server.name}
      itemRight={(server) => `${server.config.type ?? 'unknown'}${server.enabled ? '' : ' · disabled'}`}
      itemStatus={(server) => (!server.enabled ? 'unknown' : server.status?.connected ? 'ok' : server.statusKnown ? 'err' : 'unknown')}
      renderDetail={(server) => (
        <Box flexDirection="column">
          <Field label="Name" value={server.name} theme={theme} />
          <Field label="Type" value={server.config.type} theme={theme} />
          <Field label="Target" value={server.config.url ?? (server.config.command ?? []).join(' ')} theme={theme} />
          <Field label="Enabled" value={server.enabled ? 'yes' : 'no'} theme={theme} />
          <Field label="Status" value={server.statusKnown ? (server.status?.connected ? 'connected' : 'not connected') : 'unverified'} theme={theme} />
          <Field label="File" value={displayPath(server.file ?? 'not configured')} theme={theme} />
          {server.config.headers ? <Field label="Headers" value={`${Object.keys(server.config.headers).length} (values masked)`} theme={theme} /> : null}
          <Box marginTop={1}>
            <Text color={theme.warning} wrap="wrap">
              Credentials in headers or environment are shown as references only; they are never printed.
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'add', run: add },
        { key: 'e', label: 'edit', run: (server) => edit(server?.name) },
        { key: ' ', label: 'toggle', run: (server) => toggle(server?.name) },
        { key: 't', label: 'status', run: (server) => test(server?.name) },
        { key: 'u', label: 'duplicate', run: (server) => duplicate(server?.name) },
        { key: 'd', label: 'remove', run: (server) => remove(server?.name) },
      ]}
      emptyTitle="No MCP servers configured"
      emptyHint="Press a to add a local or remote server."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

function pluginConfig(env: Environment): { file: ConfigFile; section: string; entries: unknown[] } {
  for (const file of env.discovery.files) {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) continue;
    if (Array.isArray(value.plugins)) return { file, section: 'plugins', entries: [...value.plugins] };
    if (Array.isArray(value.plugin)) return { file, section: 'plugin', entries: [...value.plugin] };
  }
  const file = userFile(env);
  return { file, section: 'plugins', entries: pluginEntries(env.effective) };
}

function entrySource(entry: unknown): string {
  if (typeof entry === 'string') return entry;
  if (Array.isArray(entry) && typeof entry[0] === 'string') return entry[0];
  return JSON.stringify(entry);
}

export function PluginsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const local = pluginConfig(env);

  const add = (): void => {
    ui.form({
      title: 'Add plugin',
      note: 'The source is written to the plugins array. Package installation is left to OpenCode.',
      fields: [{ name: 'source', label: 'Plugin source', required: true, placeholder: './plugins/my-plugin.ts' }],
      onSubmit: (values) => {
        const next = [...local.entries, values.source];
        void previewChange(services, ui, { file: local.file.path, path: [local.section], value: next, op: 'set', reason: 'Add plugin' }, `Add plugin ${values.source}`);
      },
    });
  };

  const remove = (plugin: { id: string; source: string } | undefined): void => {
    if (!plugin) return;
    const index = local.entries.findIndex((entry) => entrySource(entry) === plugin.source || entrySource(entry) === plugin.id);
    if (index < 0) {
      ui.toast('This plugin is not declared in the configuration array.', 'warning');
      return;
    }
    const next = local.entries.filter((_, position) => position !== index);
    ui.confirm({
      title: 'Remove plugin entry',
      danger: true,
      message: `Remove "${plugin.source}" from ${displayPath(local.file.path)}? The plugin files are not deleted.`,
      confirmLabel: 'remove',
      onConfirm: () => {
        void previewChange(services, ui, { file: local.file.path, path: [local.section], value: next, op: 'set', reason: 'Remove plugin' }, `Remove plugin ${plugin.id}`);
      },
    });
  };

  const explain = (plugin: { id: string; source: string; version: string; local: boolean } | undefined): void => {
    if (!plugin) return;
    ui.message({
      title: `Plugin · ${plugin.id}`,
      lines: [
        `Source: ${plugin.source}`,
        `Version: ${plugin.version || 'unknown'}`,
        `Local: ${plugin.local ? 'yes' : 'no'}`,
        '',
        'Compatibility with the installed OpenCode version is not claimed without evidence.',
        'Enable/disable semantics are not exposed by a verified API; edit the plugins array directly.',
        'Package installation and updates are left to `opencode plugin add/update`.',
      ],
    });
  };

  return (
    <Browser<import('../core/opencode/probes').PluginInfo>
      title="Plugins"
      items={env.plugins}
      itemId={(plugin) => `${plugin.id}-${plugin.source}`}
      itemLabel={(plugin) => plugin.id}
      itemRight={(plugin) => (plugin.local ? 'local' : plugin.version || 'package')}
      itemStatus={(plugin) => (plugin.local ? 'warn' : 'ok')}
      renderDetail={(plugin) => (
        <Box flexDirection="column">
          <Field label="ID" value={plugin.id} theme={theme} />
          <Field label="Version" value={plugin.version || 'unknown'} theme={theme} />
          <Field label="Source" value={plugin.source} theme={theme} />
          <Field label="Type" value={plugin.local ? 'local file' : 'package'} theme={theme} />
          <Box marginTop={1}>
            <Text color={theme.dim} wrap="wrap">
              Local plugins are preserved and never cleaned up automatically.
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'add source', run: add },
        { key: 'd', label: 'remove entry', run: (plugin) => remove(plugin) },
        { key: 't', label: 'details', run: (plugin) => explain(plugin) },
      ]}
      emptyTitle="No plugins detected"
      emptyHint="OpenCode reported no plugins, or it is unavailable."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

export function SkillsScreen(props: ScreenProps): React.ReactElement {
  const { env, ui, active, theme, width, height } = props;

  const view = (skill: { name: string; path: string; description?: string } | undefined): void => {
    if (!skill) return;
    void (async () => {
      try {
        const { text, truncated } = await readSkillInstructions(skill.path);
        ui.message({
          title: `Skill · ${skill.name}`,
          lines: [...text.split('\n').slice(0, Math.max(5, height - 8)), ...(truncated ? ['', '… truncated preview'] : [])],
        });
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  return (
    <Browser<import('../core/opencode/probes').SkillInfo>
      title="Skills"
      items={env.skills}
      itemId={(skill) => skill.path}
      itemLabel={(skill) => skill.name}
      itemRight={(skill) => skill.source}
      itemStatus={() => 'ok'}
      renderDetail={(skill) => (
        <Box flexDirection="column">
          <Field label="Name" value={skill.name} theme={theme} />
          <Field label="Source" value={skill.source} theme={theme} />
          <Field label="Path" value={displayPath(skill.path)} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Description</Text>
            <Text wrap="wrap">{skill.description ?? '—'}</Text>
          </Box>
          <Box marginTop={1}>
            <Text color={theme.dim} wrap="wrap">
              Skills are read-only here. The Configurator never deletes or overwrites a user-created skill.
            </Text>
          </Box>
        </Box>
      )}
      actions={[{ key: 'v', label: 'view', run: (skill) => view(skill) }]}
      emptyTitle="No skills found"
      emptyHint="Add a skill folder with a SKILL.md in the OpenCode skills directory."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}
