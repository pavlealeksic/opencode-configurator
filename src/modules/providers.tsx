import { Box, Text } from 'ink';
import React from 'react';
import { previewChange } from '../app/actions';
import { displayPath, docFor, fileContainingProvider, sectionName, userFile } from '../app/edits';
import type { Environment } from '../app/environment';
import { isPlainObject } from '../core/config/selectors';
import type { ProviderView } from '../app/environment';
import { Browser } from '../ui/browser';
import { Field } from '../ui/components';
import type { ScreenProps } from '../ui/types';

function rawProvider(env: Environment, filePath: string, id: string): Record<string, unknown> {
  const value = docFor(env, filePath)?.value;
  if (!isPlainObject(value)) return {};
  const providers = isPlainObject(value.providers) ? value.providers : isPlainObject(value.provider) ? value.provider : undefined;
  const entry = providers && isPlainObject(providers) ? providers[id] : undefined;
  return isPlainObject(entry) ? { ...entry } : {};
}

export function ProvidersScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;

  const add = (): void => {
    ui.form({
      title: 'Add provider',
      note: 'Advanced provider settings can be edited in the raw config editor.',
      fields: [
        { name: 'id', label: 'Provider ID', required: true, placeholder: 'openrouter', help: 'Must match the provider identifier used by model ids.' },
        { name: 'name', label: 'Display name', placeholder: 'OpenRouter' },
        { name: 'env', label: 'API key env var', placeholder: 'OPENROUTER_API_KEY', help: 'Stored as an environment reference, never as a value.' },
        { name: 'package', label: 'Provider package', placeholder: '@ai-sdk/openai-compatible', help: 'Optional provider adapter package.' },
      ],
      onSubmit: (values) => {
        if (!/^[^/#\s]+$/.test(values.id ?? '')) return 'Provider IDs cannot contain spaces, "/" or "#".';
        const file = userFile(env);
        const section = sectionName(env, file, 'providers', 'provider');
        const value: Record<string, unknown> = {};
        if (values.name) value.name = values.name;
        if (values.env) value.env = [values.env];
        if (values.package) value[section === 'provider' ? 'npm' : 'package'] = values.package;
        void previewChange(services, ui, { file: file.path, path: [section, values.id], value, op: 'set', reason: 'Add provider' }, `Add provider ${values.id}`);
      },
    });
  };

  const edit = (provider: ProviderView | undefined): void => {
    if (!provider) return;
    const file = fileContainingProvider(env, provider.id) ?? userFile(env);
    const section = sectionName(env, file, 'providers', 'provider');
    const existing = rawProvider(env, file.path, provider.id);
    ui.form({
      title: `Edit provider · ${provider.id}`,
      fields: [
        { name: 'name', label: 'Display name', value: typeof existing.name === 'string' ? existing.name : provider.name ?? '' },
        { name: 'env', label: 'API key env var', value: Array.isArray(existing.env) && typeof existing.env[0] === 'string' ? existing.env[0] : provider.env[0] ?? '' },
        {
          name: 'package',
          label: 'Provider package',
          value: typeof existing.package === 'string' ? existing.package : typeof existing.npm === 'string' ? existing.npm : '',
        },
      ],
      onSubmit: (values) => {
        const next = { ...existing };
        if (values.name) next.name = values.name;
        else delete next.name;
        if (values.env) next.env = [values.env];
        else delete next.env;
        if (values.package) next[section === 'provider' ? 'npm' : 'package'] = values.package;
        else {
          delete next.package;
          delete next.npm;
        }
        void previewChange(services, ui, { file: file.path, path: [section, provider.id], value: next, op: 'set', reason: 'Edit provider' }, `Edit provider ${provider.id}`);
      },
    });
  };

  const remove = (provider: ProviderView | undefined): void => {
    if (!provider) return;
    const file = fileContainingProvider(env, provider.id) ?? userFile(env);
    const section = sectionName(env, file, 'providers', 'provider');
    ui.confirm({
      title: 'Remove provider',
      danger: true,
      message: `Remove "${provider.id}"? Models and agents that reference it will stop resolving. A backup is created first.`,
      confirmLabel: 'remove',
      onConfirm: () => {
        void previewChange(services, ui, { file: file.path, path: [section, provider.id], op: 'delete', reason: 'Remove provider' }, `Remove provider ${provider.id}`);
      },
    });
  };

  const setDefault = (provider: ProviderView | undefined): void => {
    if (!provider) return;
    const models = provider.models.length > 0 ? provider.models : env.models;
    ui.form({
      title: `Default model · ${provider.id}`,
      fields: [{ name: 'model', label: 'Model', kind: 'select', options: models, required: true }],
      onSubmit: (values) => {
        const file = userFile(env);
        void previewChange(services, ui, { file: file.path, path: ['model'], value: values.model, op: 'set', reason: 'Set default model' }, 'Set default model');
      },
    });
  };

  const test = (provider: ProviderView | undefined): void => {
    if (!provider) return;
    ui.message({
      title: `Provider status · ${provider.id}`,
      lines: [
        'Provider connectivity testing is not verified for this OpenCode version.',
        'The Configurator does not perform a model request just to test a provider.',
        '',
        `Declared in config: ${provider.configured ? 'yes' : 'no'}`,
        `Auth: ${provider.auth ? `${provider.auth.method} (${provider.auth.status})` : 'not reported by opencode auth list'}`,
        `Environment references: ${provider.env.join(', ') || 'none'}`,
        `Known models: ${provider.models.length}`,
        '',
        'Use the raw editor to adjust endpoints or use OpenCode directly to verify authentication.',
      ],
    });
  };

  return (
    <Browser
      title="Providers"
      items={env.providers}
      itemId={(provider) => provider.id}
      itemLabel={(provider) => `${provider.id}${provider.name ? ` · ${provider.name}` : ''}`}
      itemRight={(provider) => `${provider.models.length} models${provider.isDefault ? '  ★' : ''}`}
      itemStatus={(provider) => (provider.configured ? 'ok' : 'unknown')}
      renderDetail={(provider) => (
        <Box flexDirection="column">
          <Field label="ID" value={provider.id} theme={theme} />
          <Field label="Name" value={provider.name} theme={theme} />
          <Field label="In config" value={provider.configured ? 'yes' : 'no (models only)'} theme={theme} />
          <Field label="Default" value={provider.isDefault ? 'yes' : 'no'} theme={theme} />
          <Field label="Env refs" value={provider.env.join(', ') || 'none'} theme={theme} />
          <Field label="Auth" value={provider.auth ? `${provider.auth.method} · ${provider.auth.status}` : 'not reported'} theme={theme} />
          <Field label="Models" value={String(provider.models.length)} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Model ids</Text>
            {provider.models.slice(0, Math.max(2, height - 14)).map((model) => (
              <Text key={model} color={theme.text} wrap="truncate">
                {model}
              </Text>
            ))}
            {provider.models.length === 0 ? <Text color={theme.warning}>No models reported for this provider.</Text> : null}
          </Box>
          <Text color={theme.dim} wrap="truncate">
            Source: {displayPath(fileContainingProvider(env, provider.id)?.path ?? 'not configured')}
          </Text>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'add', run: add },
        { key: 'e', label: 'edit', run: edit },
        { key: 'm', label: 'default model', run: setDefault },
        { key: 'd', label: 'remove', run: remove },
        { key: 't', label: 'status', run: test },
      ]}
      emptyTitle="No providers found"
      emptyHint="Press a to add one, or configure providers in OpenCode."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}
