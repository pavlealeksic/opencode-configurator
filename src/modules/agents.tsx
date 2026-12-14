import { Box, Text } from 'ink';
import React from 'react';
import { previewChange } from '../app/actions';
import { displayPath, docFor, fileContainingAgent, sectionName, userFile } from '../app/edits';
import { writeExport } from '../app/export';
import type { AgentView, Environment } from '../app/environment';
import { isPlainObject } from '../core/config/selectors';
import { Browser } from '../ui/browser';
import { Field } from '../ui/components';
import type { ScreenProps } from '../ui/types';

function agentRecord(env: Environment, filePath: string, id: string): Record<string, unknown> {
  const value = docFor(env, filePath)?.value;
  if (!isPlainObject(value)) return {};
  const agents = isPlainObject(value.agents) ? value.agents : isPlainObject(value.agent) ? value.agent : undefined;
  const entry = agents && isPlainObject(agents) ? agents[id] : undefined;
  return isPlainObject(entry) ? { ...entry } : {};
}

function instructionKey(section: string): 'system' | 'prompt' {
  return section === 'agent' ? 'prompt' : 'system';
}

function normalizeAgent(value: Record<string, unknown>, section: string): Record<string, unknown> {
  const next = { ...value };
  if (section === 'agents' && next.system === undefined && typeof next.prompt === 'string') {
    next.system = next.prompt;
    delete next.prompt;
  }
  if (section === 'agent' && next.prompt === undefined && typeof next.system === 'string') {
    next.prompt = next.system;
    delete next.system;
  }
  return next;
}

function clean(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined || entry === null || entry === '') continue;
    out[key] = entry;
  }
  return out;
}

export function AgentsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;

  const create = (): void => {
    const file = userFile(env);
    const section = sectionName(env, file, 'agents', 'agent');
    ui.form({
      title: 'Create agent',
      fields: [
        { name: 'name', label: 'Name', required: true, placeholder: 'reviewer' },
        { name: 'description', label: 'Description', placeholder: 'Reviews code for correctness' },
        { name: 'mode', label: 'Mode', kind: 'select', options: ['subagent', 'primary', 'all'] },
        { name: 'model', label: 'Model', placeholder: 'provider/model (blank = default)' },
        { name: 'system', label: 'Instructions', placeholder: 'You review code…' },
      ],
      onSubmit: (values) => {
        if (!/^[A-Za-z0-9._-]+$/.test(values.name ?? '')) return 'Use letters, digits, dot, underscore or dash.';
        const value = clean({
          description: values.description,
          mode: values.mode,
          model: values.model,
          [instructionKey(section)]: values.system,
        });
        void previewChange(services, ui, { file: file.path, path: [section, values.name], value, op: 'set', reason: 'Create agent' }, `Create agent ${values.name}`);
      },
    });
  };

  const edit = (agent: AgentView | undefined): void => {
    if (!agent) return;
    const file = fileContainingAgent(env, agent.id) ?? userFile(env);
    const section = sectionName(env, file, 'agents', 'agent');
    const existing = agentRecord(env, file.path, agent.id);
    ui.form({
      title: `Edit agent · ${agent.id}`,
      note: agent.custom ? undefined : 'This built-in agent will be overridden by your configuration.',
      fields: [
        { name: 'description', label: 'Description', value: typeof existing.description === 'string' ? existing.description : agent.description ?? '' },
        { name: 'mode', label: 'Mode', kind: 'select', options: ['subagent', 'primary', 'all'], value: typeof existing.mode === 'string' ? existing.mode : agent.mode ?? 'subagent' },
        { name: 'model', label: 'Model', value: typeof existing.model === 'string' ? existing.model : agent.model ?? '', placeholder: 'provider/model (blank = default)' },
        { name: 'system', label: 'Instructions', value: typeof existing.system === 'string' ? existing.system : typeof existing.prompt === 'string' ? existing.prompt : '' },
      ],
      onSubmit: (values) => {
        const next = { ...existing };
        for (const key of ['description', 'mode', 'model'] as const) {
          const entry = values[key];
          if (entry) next[key] = entry;
          else delete next[key];
        }
        const instructions = instructionKey(section);
        if (values.system) next[instructions] = values.system;
        else delete next[instructions];
        void previewChange(services, ui, { file: file.path, path: [section, agent.id], value: next, op: 'set', reason: 'Edit agent' }, `Edit agent ${agent.id}`);
      },
    });
  };

  const remove = (agent: AgentView | undefined): void => {
    if (!agent) return;
    const file = fileContainingAgent(env, agent.id);
    if (!file) {
      ui.toast('Built-in agents cannot be deleted; edit it to override instead.', 'warning');
      return;
    }
    const section = sectionName(env, file, 'agents', 'agent');
    ui.confirm({
      title: 'Delete agent',
      danger: true,
      message: `Delete agent "${agent.id}" from ${displayPath(file.path)}? A backup is created first.`,
      confirmLabel: 'delete',
      onConfirm: () => {
        void previewChange(services, ui, { file: file.path, path: [section, agent.id], op: 'delete', reason: 'Delete agent' }, `Delete agent ${agent.id}`);
      },
    });
  };

  const duplicate = (agent: AgentView | undefined): void => {
    if (!agent) return;
    ui.form({
      title: `Duplicate ${agent.id}`,
      fields: [{ name: 'name', label: 'New name', required: true, placeholder: `${agent.id}-2` }],
      onSubmit: (values) => {
        const name = values.name ?? '';
        if (!/^[A-Za-z0-9._-]+$/.test(name)) return 'Use letters, digits, dot, underscore or dash.';
        const source = fileContainingAgent(env, agent.id);
        const existing = source ? agentRecord(env, source.path, agent.id) : {};
        const file = userFile(env);
        const section = sectionName(env, file, 'agents', 'agent');
        const value = clean(normalizeAgent({
          ...existing,
          description: existing.description ?? agent.description,
          mode: existing.mode ?? agent.mode,
          model: existing.model ?? agent.model,
        }, section));
        void previewChange(services, ui, { file: file.path, path: [section, name], value, op: 'set', reason: 'Duplicate agent' }, `Duplicate agent ${name}`);
      },
    });
  };

  const assign = (agent: AgentView | undefined): void => {
    if (!agent) return;
    const file = fileContainingAgent(env, agent.id) ?? userFile(env);
    const section = sectionName(env, file, 'agents', 'agent');
    ui.form({
      title: `Model for ${agent.id}`,
      fields: [{ name: 'model', label: 'Model', kind: 'select', options: ['', ...env.models], value: agent.model ?? '' }],
      onSubmit: (values) => {
        if (!values.model) {
          void previewChange(services, ui, { file: file.path, path: [section, agent.id, 'model'], op: 'delete', reason: 'Clear agent model' }, `Clear model for ${agent.id}`);
          return;
        }
        void previewChange(services, ui, { file: file.path, path: [section, agent.id, 'model'], value: values.model, op: 'set', reason: 'Assign agent model' }, `Assign model to ${agent.id}`);
      },
    });
  };

  const exportAgent = (agent: AgentView | undefined): void => {
    if (!agent) return;
    const source = fileContainingAgent(env, agent.id);
    const record = source ? agentRecord(env, source.path, agent.id) : { description: agent.description, mode: agent.mode, model: agent.model };
    void (async () => {
      try {
        const target = await writeExport(services, `agent-${agent.id}.json`, JSON.stringify(record, null, 2) + '\n');
        ui.toast(`Exported to ${displayPath(target)}`, 'success');
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  return (
    <Browser
      title="Agents"
      items={env.agents}
      itemId={(agent) => agent.id}
      itemLabel={(agent) => `${agent.id}${agent.hidden ? ' (hidden)' : ''}`}
      itemRight={(agent) => (agent.custom ? 'custom' : 'built-in')}
      itemStatus={(agent) => (agent.custom ? 'ok' : 'unknown')}
      renderDetail={(agent) => (
        <Box flexDirection="column">
          <Field label="Name" value={agent.name} theme={theme} />
          <Field label="Mode" value={agent.mode} theme={theme} />
          <Field label="Model" value={agent.model ?? 'default'} theme={theme} />
          <Field label="Source" value={agent.custom ? 'configuration' : 'built-in'} theme={theme} />
          <Field label="Permissions" value={agent.permissions ? `${agent.permissions.length} rules` : 'defaults'} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Description</Text>
            <Text wrap="wrap">{agent.description ?? '—'}</Text>
          </Box>
          <Text color={theme.dim} wrap="truncate">
            File: {displayPath(fileContainingAgent(env, agent.id)?.path ?? 'built-in (override to edit)')}
          </Text>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'create', run: create },
        { key: 'e', label: 'edit', run: edit },
        { key: 'm', label: 'model', run: assign },
        { key: 'u', label: 'duplicate', run: duplicate },
        { key: 'd', label: 'delete', run: remove },
        { key: 'x', label: 'export', run: exportAgent },
      ]}
      emptyTitle="No agents found"
      emptyHint="OpenCode may be unavailable. Press a to create one anyway."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}
