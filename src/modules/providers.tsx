import { Box, Text } from 'ink';
import React, { useEffect } from 'react';
import { previewChange } from '../app/actions';
import { displayPath, docFor, fileContainingProvider, sectionName, userFile } from '../app/edits';
import type { Environment } from '../app/environment';
import { isPlainObject } from '../core/config/selectors';
import { parseOptionalPositiveInt, parseStringMap } from '../core/config/fields';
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
  const { env, services, ui, active, theme, width, height, intent, clearIntent } = props;

  const add = (): void => {
    ui.form({
      title: 'Add provider',
      note: 'Provider fields are written in the shape your config file already uses (legacy provider or v2 providers).',
      fields: [
        { name: 'id', label: 'Provider ID', required: true, placeholder: 'openrouter', help: 'Must match the provider identifier used by model ids.' },
        { name: 'name', label: 'Display name', placeholder: 'OpenRouter' },
        { name: 'env', label: 'API key env var', placeholder: 'OPENROUTER_API_KEY', help: 'Stored as an environment reference, never as a value.' },
        { name: 'package', label: 'Provider package', placeholder: '@ai-sdk/openai-compatible', help: 'Optional provider adapter package.' },
        { name: 'baseURL', label: 'Base URL', placeholder: 'https://api.example.com/v1', help: 'Endpoint override; written to options/settings.' },
        { name: 'timeout', label: 'Timeout (ms)', placeholder: 'optional whole number' },
        { name: 'headers', label: 'Headers JSON', placeholder: '{"Authorization":"Bearer {env:KEY}"}' },
      ],
      onSubmit: (values) => {
        if (!/^[^/#\s]+$/.test(values.id ?? '')) return 'Provider IDs cannot contain spaces, "/" or "#".';
        const timeout = parseOptionalPositiveInt(values.timeout ?? '', 'Timeout');
        if (!timeout.ok) return timeout.error;
        const headers = parseStringMap(values.headers ?? '');
        if (!headers.ok) return headers.error;
        const file = userFile(env);
        const section = sectionName(env, file, 'providers', 'provider');
        const value: Record<string, unknown> = {};
        if (values.name) value.name = values.name;
        if (values.env) value.env = [values.env];
        if (values.package) value[section === 'provider' ? 'npm' : 'package'] = values.package;
        const baseURL = values.baseURL?.trim();
        if (section === 'provider') {
          const options: Record<string, unknown> = {};
          if (baseURL) options.baseURL = baseURL;
          if (timeout.value) options.timeout = timeout.value;
          if (Object.keys(headers.value).length > 0) options.headers = headers.value;
          if (Object.keys(options).length > 0) value.options = options;
        } else {
          const settings: Record<string, unknown> = {};
          if (baseURL) settings.baseURL = baseURL;
          if (timeout.value) settings.timeout = timeout.value;
          if (Object.keys(settings).length > 0) value.settings = settings;
          if (Object.keys(headers.value).length > 0) value.headers = headers.value;
        }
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
      note: 'Secret header values are never displayed. Leave headers blank to keep existing headers.',
      fields: [
        { name: 'name', label: 'Display name', value: typeof existing.name === 'string' ? existing.name : provider.name ?? '' },
        { name: 'env', label: 'API key env var', value: Array.isArray(existing.env) && typeof existing.env[0] === 'string' ? existing.env[0] : provider.env[0] ?? '' },
        {
          name: 'package',
          label: 'Provider package',
          value: typeof existing.package === 'string' ? existing.package : typeof existing.npm === 'string' ? existing.npm : '',
        },
        {
          name: 'baseURL',
          label: 'Base URL',
          value:
            section === 'provider'
              ? typeof (existing.options as Record<string, unknown> | undefined)?.baseURL === 'string'
                ? String((existing.options as Record<string, unknown>).baseURL)
                : ''
              : typeof (existing.settings as Record<string, unknown> | undefined)?.baseURL === 'string'
                ? String((existing.settings as Record<string, unknown>).baseURL)
                : '',
        },
        {
          name: 'timeout',
          label: 'Timeout (ms)',
          value: (() => {
            const container = section === 'provider' ? existing.options : existing.settings;
            return container && typeof container === 'object' && typeof (container as Record<string, unknown>).timeout === 'number'
              ? String((container as Record<string, unknown>).timeout)
              : '';
          })(),
        },
        { name: 'headers', label: 'Headers JSON', placeholder: 'blank keeps existing headers' },
      ],
      onSubmit: (values) => {
        const timeout = parseOptionalPositiveInt(values.timeout ?? '', 'Timeout');
        if (!timeout.ok) return timeout.error;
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

        const containerKey = section === 'provider' ? 'options' : 'settings';
        const container: Record<string, unknown> = isPlainObject(next[containerKey]) ? { ...(next[containerKey] as Record<string, unknown>) } : {};
        if (values.baseURL?.trim()) container.baseURL = values.baseURL.trim();
        else delete container.baseURL;
        if (timeout.value) container.timeout = timeout.value;
        else delete container.timeout;

        if (values.headers?.trim()) {
          const headers = parseStringMap(values.headers);
          if (!headers.ok) return headers.error;
          if (section === 'provider') container.headers = headers.value;
          else next.headers = headers.value;
        }

        if (Object.keys(container).length > 0) next[containerKey] = container;
        else delete next[containerKey];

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

  useEffect(() => {
    if (intent?.action === 'add') {
      clearIntent();
      add();
    }
  }, [intent]);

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
