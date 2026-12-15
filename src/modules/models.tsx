import { Box, Text } from 'ink';
import React, { useEffect } from 'react';
import { previewChange } from '../app/actions';
import { docFor, fileContainingAgent, fileContainingProvider, sectionName, userFile } from '../app/edits';
import type { Environment } from '../app/environment';
import { defaultModel, isPlainObject } from '../core/config/selectors';
import type { ConfigFile } from '../core/config/types';
import { Browser } from '../ui/browser';
import { Field } from '../ui/components';
import type { ScreenProps } from '../ui/types';

function customModelLocation(env: Environment, model: string): { file: ConfigFile; path: string[] } | undefined {
  const [providerId, ...rest] = model.split('/');
  const modelId = rest.join('/');
  if (!providerId || !modelId) return undefined;
  for (const file of env.discovery.files) {
    const value = docFor(env, file.path)?.value;
    if (!isPlainObject(value)) continue;
    const section = isPlainObject(value.providers) ? 'providers' : isPlainObject(value.provider) ? 'provider' : undefined;
    if (!section) continue;
    const providers = value[section];
    if (!isPlainObject(providers)) continue;
    const provider = providers[providerId];
    if (!isPlainObject(provider)) continue;
    const models = provider.models;
    if (isPlainObject(models) && isPlainObject(models[modelId])) {
      return { file, path: [section, providerId, 'models', modelId] };
    }
  }
  return undefined;
}

export function ModelsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height, intent, clearIntent } = props;
  const currentDefault = defaultModel(env.effective);

  const assignedAgents = (model: string) => env.agents.filter((agent) => agent.model === model);

  const setDefault = (model: string | undefined): void => {
    if (!model) return;
    const file = userFile(env);
    void previewChange(services, ui, { file: file.path, path: ['model'], value: model, op: 'set', reason: 'Set default model' }, `Set default model ${model}`);
  };

  const assign = (model: string | undefined): void => {
    if (!model) return;
    const agents = env.agents.filter((agent) => agent.mode !== 'subagent');
    ui.form({
      title: `Assign ${model}`,
      fields: [
        { name: 'agent', label: 'Agent', kind: 'select', options: agents.map((agent) => agent.id), required: true },
        { name: 'model', label: 'Model', value: model, required: true },
      ],
      onSubmit: (values) => {
        const file = fileContainingAgent(env, values.agent ?? '') ?? userFile(env);
        const section = sectionName(env, file, 'agents', 'agent');
        void previewChange(services, ui, { file: file.path, path: [section, values.agent, 'model'], value: values.model, op: 'set', reason: 'Assign model to agent' }, `Assign model to ${values.agent}`);
      },
    });
  };

  const addModel = (): void => {
    const providers = env.providers.filter((provider) => provider.configured);
    if (providers.length === 0) {
      ui.toast('No configured provider to attach a model to.', 'warning');
      return;
    }
    ui.form({
      title: 'Add custom model',
      note: 'Creates an empty model entry under the provider. Add parameters in the raw editor.',
      fields: [
        { name: 'provider', label: 'Provider', kind: 'select', options: providers.map((provider) => provider.id), required: true },
        { name: 'model', label: 'Model ID', required: true, placeholder: 'vendor/model-name' },
      ],
      onSubmit: (values) => {
        const file = fileContainingProvider(env, values.provider ?? '') ?? userFile(env);
        const section = sectionName(env, file, 'providers', 'provider');
        void previewChange(services, ui, { file: file.path, path: [section, values.provider, 'models', values.model], value: {}, op: 'set', reason: 'Add model' }, `Add model ${values.model}`);
      },
    });
  };

  const remove = (model: string | undefined): void => {
    if (!model) return;
    const location = customModelLocation(env, model);
    if (!location) {
      ui.toast('This model is provided by OpenCode, not declared in your config.', 'warning');
      return;
    }
    ui.confirm({
      title: 'Remove model entry',
      danger: true,
      message: `Remove the custom model entry "${model}" from ${location.file.path}?`,
      confirmLabel: 'remove',
      onConfirm: () => {
        void previewChange(services, ui, { file: location.file.path, path: location.path, op: 'delete', reason: 'Remove model' }, `Remove model ${model}`);
      },
    });
  };

  const showProviders = (model: string | undefined): void => {
    if (!model) return;
    const [providerId] = model.split('/');
    const provider = env.providers.find((entry) => entry.id === providerId);
    ui.message({
      title: model,
      lines: [
        `Provider: ${providerId}`,
        `Provider configured: ${provider?.configured ? 'yes' : 'no'}`,
        `Default model: ${currentDefault === model ? 'yes' : 'no'}`,
        `Assigned agents: ${assignedAgents(model).map((agent) => agent.id).join(', ') || 'none'}`,
        `Declared in config: ${customModelLocation(env, model) ? 'yes' : 'no'}`,
        '',
        'Model metadata (context, modalities, pricing) is not fabricated; OpenCode is the source.',
      ],
    });
  };

  useEffect(() => {
    if (intent?.action === 'addModel') {
      clearIntent();
      addModel();
    }
  }, [intent]);

  return (
    <Browser
      title="Models"
      items={env.models}
      itemId={(model) => model}
      itemLabel={(model) => model}
      itemRight={(model) => (model === currentDefault ? '★ default' : assignedAgents(model).length > 0 ? `${assignedAgents(model).length} agent(s)` : '')}
      itemStatus={(model) => (model === currentDefault ? 'ok' : undefined)}
      renderDetail={(model) => (
        <Box flexDirection="column">
          <Field label="Provider" value={model.split('/')[0]} theme={theme} />
          <Field label="Model" value={model} theme={theme} />
          <Field label="Default" value={model === currentDefault ? 'yes' : 'no'} theme={theme} />
          <Field label="Assigned agents" value={assignedAgents(model).map((agent) => agent.id).join(', ') || 'none'} theme={theme} />
          <Field label="Declared" value={customModelLocation(env, model) ? 'in config' : 'provided by OpenCode'} theme={theme} />
          <Box marginTop={1}>
            <Text color={theme.dim} wrap="wrap">
              Capabilities and pricing are only shown when OpenCode reports reliable metadata. They are not inferred.
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'm', label: 'set default', run: setDefault },
        { key: 's', label: 'assign to agent', run: assign },
        { key: 'a', label: 'add custom', run: addModel },
        { key: 'd', label: 'remove custom', run: remove },
        { key: 't', label: 'details', run: showProviders },
      ]}
      emptyTitle="No models reported"
      emptyHint="OpenCode may be unavailable, or no provider is authenticated."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}
