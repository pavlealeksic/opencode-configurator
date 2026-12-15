import { Box, Text } from 'ink';
import path from 'node:path';
import React, { useEffect } from 'react';
import { previewChange } from '../app/actions';
import { displayPath, docFor, fileContainingMcp, mcpBase, sectionName, userFile } from '../app/edits';
import type { Environment } from '../app/environment';
import { isPlainObject, mcpIsEnabled, pluginEntries } from '../core/config/selectors';
import { parseKeyValueList, parseOptionalPositiveInt, parseStringMap } from '../core/config/fields';
import { readSkillInstructions } from '../core/skills/discover';
import { importSkill, removeSkill } from '../core/skills/manage';
import { pluginAdd, pluginCheck, pluginRemove, pluginUpdate } from '../core/opencode/plugin-actions';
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
  const { env, services, ui, active, theme, width, height, intent, clearIntent } = props;

  const add = (): void => {
    ui.form({
      title: 'Add MCP server',
      note: 'Local servers run a command; remote servers connect to a URL. Headers and env can be added in the raw editor.',
      fields: [
        { name: 'name', label: 'Name', required: true, placeholder: 'my-server' },
        { name: 'type', label: 'Type', kind: 'select', options: ['local', 'remote'] },
        { name: 'command', label: 'Command', placeholder: 'dart mcp-server' },
        { name: 'url', label: 'URL', placeholder: 'https://example.com/mcp' },
        { name: 'cwd', label: 'Working dir', placeholder: 'local only (optional)' },
        { name: 'env', label: 'Environment', placeholder: 'local: KEY=value, KEY2=value' },
        { name: 'timeout', label: 'Timeout (ms)', placeholder: 'optional, e.g. 5000' },
        { name: 'headers', label: 'Headers JSON', placeholder: 'remote: {"Authorization":"Bearer …"}' },
        { name: 'oauth', label: 'OAuth', kind: 'boolean', value: 'false' },
        { name: 'enabled', label: 'Enabled', kind: 'boolean', value: 'true' },
      ],
      onSubmit: (values) => {
        if (values.type === 'remote' && !values.url) return 'A remote server needs a URL.';
        if (values.type !== 'remote' && splitArgs(values.command ?? '').length === 0) return 'A local server needs a command.';
        const timeout = parseOptionalPositiveInt(values.timeout ?? '', 'Timeout');
        if (!timeout.ok) return timeout.error;
        const envMap = parseKeyValueList(values.env ?? '');
        if (!envMap.ok) return envMap.error;
        const headers = parseStringMap(values.headers ?? '');
        if (!headers.ok) return headers.error;

        const file = userFile(env);
        const base = mcpBase(env, file);
        const enabled = values.enabled !== 'false';
        const value: Record<string, unknown> =
          values.type === 'remote'
            ? {
                type: 'remote',
                url: values.url,
                enabled,
                ...(timeout.value ? { timeout: timeout.value } : {}),
                ...(Object.keys(headers.value).length > 0 ? { headers: headers.value } : {}),
                ...(values.oauth === 'true' ? { oauth: true } : {}),
              }
            : {
                type: 'local',
                command: splitArgs(values.command ?? ''),
                enabled,
                ...(values.cwd ? { cwd: values.cwd } : {}),
                ...(Object.keys(envMap.value).length > 0 ? { environment: envMap.value } : {}),
                ...(timeout.value ? { timeout: timeout.value } : {}),
              };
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
      note: 'Existing environment/header values are never displayed. Leave those fields blank to keep them as-is.',
      fields: [
        { name: 'enabled', label: 'Enabled', kind: 'boolean', value: String(mcpIsEnabled(server.config)) },
        ...(type === 'remote'
          ? [{ name: 'url', label: 'URL', value: typeof raw.url === 'string' ? raw.url : server.config.url ?? '', required: true }]
          : [{ name: 'command', label: 'Command', value: Array.isArray(raw.command) ? raw.command.join(' ') : (server.config.command ?? []).join(' '), required: true }]),
        { name: 'cwd', label: 'Working dir', value: typeof raw.cwd === 'string' ? raw.cwd : '', placeholder: 'local only (blank = clear)' },
        { name: 'env', label: 'Environment', placeholder: 'KEY=value — blank keeps existing' },
        { name: 'timeout', label: 'Timeout (ms)', value: typeof raw.timeout === 'number' ? String(raw.timeout) : '', placeholder: 'blank = clear' },
        { name: 'headers', label: 'Headers JSON', placeholder: 'blank keeps existing remote headers' },
        { name: 'oauth', label: 'OAuth', kind: 'boolean', value: String(Boolean(raw.oauth)) },
      ],
      onSubmit: (values) => {
        const timeout = parseOptionalPositiveInt(values.timeout ?? '', 'Timeout');
        if (!timeout.ok) return timeout.error;
        const next = { ...raw };
        next.enabled = values.enabled !== 'false';
        if (type === 'remote') {
          if (!values.url) return 'A remote server needs a URL.';
          next.url = values.url;
          if (values.headers?.trim()) {
            const headers = parseStringMap(values.headers);
            if (!headers.ok) return headers.error;
            next.headers = headers.value;
          }
          if (values.oauth === 'true') next.oauth = isPlainObject(raw.oauth) ? raw.oauth : true;
          else if ('oauth' in raw) next.oauth = false;
        } else {
          const command = splitArgs(values.command ?? '');
          if (command.length === 0) return 'A local server needs a command.';
          next.command = command;
          if (values.env?.trim()) {
            const envMap = parseKeyValueList(values.env);
            if (!envMap.ok) return envMap.error;
            next.environment = envMap.value;
          }
          if (values.cwd?.trim()) next.cwd = values.cwd.trim();
          else delete next.cwd;
        }
        if (timeout.value) next.timeout = timeout.value;
        else delete next.timeout;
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

  useEffect(() => {
    if (intent?.action === 'add') {
      clearIntent();
      add();
    }
  }, [intent]);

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

  const executable = env.installation.executable;
  const runPluginAction = (title: string, action: () => Promise<{ ok: boolean; output: string }>): void => {
    void (async () => {
      try {
        const result = await action();
        ui.message({ title, lines: result.output.split('\n').slice(-(Math.max(6, height - 8))) });
        await ui.refresh();
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  const install = (): void => {
    if (!executable) {
      ui.toast('OpenCode is unavailable.', 'error');
      return;
    }
    ui.form({
      title: 'Install plugin package',
      note: 'Runs `opencode plugin add <spec>`. Only install packages you trust.',
      fields: [{ name: 'spec', label: 'Package specifier', required: true, placeholder: '@scope/plugin@1.2.3' }],
      onSubmit: (values) => {
        const spec = values.spec ?? '';
        ui.confirm({
          title: 'Install plugin',
          danger: true,
          message: `Run \`opencode plugin add ${spec}\`? This installs third-party code and updates global configuration.`,
          confirmLabel: 'install',
          onConfirm: () => runPluginAction('Plugin install', () => pluginAdd(executable, env.cwd, spec)),
        });
      },
    });
  };

  const updatePlugins = (): void => {
    if (!executable) return;
    ui.form({
      title: 'Update plugins',
      fields: [{ name: 'target', label: 'Target (optional)', placeholder: 'omit to update all' }],
      onSubmit: (values) => {
        const target = values.target?.trim() || undefined;
        ui.confirm({
          title: 'Update plugins',
          message: target ? `Run \`opencode plugin update ${target}\`?` : 'Run `opencode plugin update` for all outdated plugins?',
          confirmLabel: 'update',
          onConfirm: () => runPluginAction('Plugin update', () => pluginUpdate(executable, env.cwd, target)),
        });
      },
    });
  };

  const checkPlugins = (): void => {
    if (!executable) return;
    runPluginAction('Plugin check', () => pluginCheck(executable, env.cwd));
  };

  const removePackage = (plugin: { id: string; source: string; local: boolean } | undefined): void => {
    if (!plugin || !executable) return;
    if (plugin.local) {
      ui.toast('Local plugins are removed by editing the config entry, not by the package command.', 'warning');
      return;
    }
    ui.confirm({
      title: 'Remove plugin package',
      danger: true,
      message: `Run \`opencode plugin remove ${plugin.source}\`? The package files are not deleted.`,
      confirmLabel: 'remove',
      onConfirm: () => runPluginAction('Plugin removal', () => pluginRemove(executable, env.cwd, plugin.source)),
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
        { key: 'i', label: 'install', run: install },
        { key: 'u', label: 'update', run: updatePlugins },
        { key: 'c', label: 'check', run: checkPlugins },
        { key: 'p', label: 'remove pkg', run: (plugin) => removePackage(plugin) },
        { key: 'a', label: 'add entry', run: add },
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
  const { env, services, ui, active, theme, width, height } = props;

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

  const skillsRootFor = (skill: { source: 'user' | 'project' }): string =>
    skill.source === 'project' ? path.join(env.cwd, '.opencode', 'skills') : path.join(env.discovery.configDir, 'skills');

  const importOne = (): void => {
    ui.form({
      title: 'Import skill folder',
      note: 'Copies a folder containing SKILL.md into the skills directory. Existing folders are backed up, not overwritten.',
      fields: [{ name: 'path', label: 'Source folder', required: true, placeholder: '~/skills/my-skill' }],
      onSubmit: (values) => {
        void (async () => {
          try {
            const result = await importSkill(
              values.path ?? '',
              path.join(env.discovery.configDir, 'skills'),
              path.join(services.paths.home, 'skill-backups'),
            );
            ui.toast(`Imported ${result.name}${result.backup ? ' (previous version backed up)' : ''}`, 'success');
            await ui.refresh();
          } catch (error) {
            ui.toast(String(error), 'error');
          }
        })();
      },
    });
  };

  const removeOne = (skill: { name: string; path: string; source: 'user' | 'project' } | undefined): void => {
    if (!skill) return;
    ui.confirm({
      title: 'Remove skill',
      danger: true,
      message: `Move skill "${skill.name}" out of the skills directory? It is backed up under the Configurator data folder, not deleted.`,
      confirmLabel: 'remove',
      onConfirm: async () => {
        const backup = await removeSkill(
          path.dirname(skill.path),
          skillsRootFor(skill),
          path.join(services.paths.home, 'skill-backups'),
        );
        ui.toast(`Moved to ${displayPath(backup)}`, 'success');
        await ui.refresh();
      },
    });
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
              Imports copy into the skills directory; removals move the folder to a backup. Nothing is deleted permanently.
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'import', run: importOne },
        { key: 'd', label: 'remove', run: (skill) => removeOne(skill) },
        { key: 'v', label: 'view', run: (skill) => view(skill) },
      ]}
      emptyTitle="No skills found"
      emptyHint="Add a skill folder with a SKILL.md in the OpenCode skills directory."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}
