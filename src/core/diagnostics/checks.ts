import path from 'node:path';
import type { Environment } from '../../app/environment';
import { defaultModel, permissionsOf } from '../config/selectors';
import type { ConfigChange, LoadedDocument } from '../config/types';

export type Health = 'healthy' | 'warning' | 'error' | 'unknown';
export type Severity = 'error' | 'warning' | 'info';

export type DiagnosticRepair =
  | { kind: 'change'; label: string; change: ConfigChange }
  | { kind: 'raw'; label: string; file: string };

export interface DiagnosticIssue {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  component: string;
  why: string;
  file?: string;
  suggestion?: string;
  autoApplicable: boolean;
  repair?: DiagnosticRepair;
}

function findTopLevelKeyFile(env: Environment, key: string): string | undefined {
  for (const doc of env.documents.values()) {
    const value = doc.value;
    if (value && typeof value === 'object' && !Array.isArray(value) && key in (value as Record<string, unknown>)) {
      return doc.file.path;
    }
  }
  return undefined;
}

export interface DiagnosticReport {
  checkedAt: string;
  health: Health;
  issues: DiagnosticIssue[];
  stats: {
    files: number;
    parsed: number;
    malformed: number;
    providers: number;
    agents: number;
    mcp: number;
    plugins: number;
    skills: number;
  };
}

const ALLOWED_TOP_LEVEL = new Set([
  '$schema',
  'shell',
  'model',
  'small_model',
  'default_agent',
  'update',
  'autoupdate',
  'share',
  'autoshare',
  'enterprise',
  'username',
  'timezone',
  'automations',
  'permissions',
  'permission',
  'policies',
  'agents',
  'agent',
  'mode',
  'snapshots',
  'snapshot',
  'watcher',
  'formatter',
  'lsp',
  'media',
  'tool_output',
  'mcp',
  'compaction',
  'skills',
  'commands',
  'command',
  'instructions',
  'references',
  'reference',
  'websearch',
  'plugins',
  'plugin',
  'worktree',
  'warming',
  'providers',
  'provider',
  'identities',
  'experimental',
  'logLevel',
  'server',
  'disabled_providers',
  'enabled_providers',
  'subagent_depth',
  'layout',
  'tools',
  'attachment',
]);

function walkStrings(value: unknown, visit: (text: string) => void): void {
  if (typeof value === 'string') {
    visit(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) walkStrings(entry, visit);
    return;
  }
  if (value && typeof value === 'object') {
    for (const entry of Object.values(value as Record<string, unknown>)) walkStrings(entry, visit);
  }
}

function envReferences(value: unknown): string[] {
  const names = new Set<string>();
  walkStrings(value, (text) => {
    for (const match of text.matchAll(/\{env:([A-Za-z_][A-Za-z0-9_]*)\}/g)) {
      if (match[1]) names.add(match[1]);
    }
    for (const match of text.matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g)) {
      if (match[1]) names.add(match[1]);
    }
  });
  return [...names];
}

function modelReferences(doc: LoadedDocument): string[] {
  const value = doc.value;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const refs: string[] = [];
  const config = value as Record<string, unknown>;
  const top = defaultModel(config);
  if (top) refs.push(top);
  const agents = config.agents ?? config.agent;
  if (agents && typeof agents === 'object' && !Array.isArray(agents)) {
    for (const entry of Object.values(agents as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const model = (entry as Record<string, unknown>).model;
      if (typeof model === 'string') refs.push(model);
      else if (model && typeof model === 'object') {
        const ref = model as Record<string, unknown>;
        if (typeof ref.providerID === 'string' && typeof ref.model === 'string') {
          refs.push(`${ref.providerID}/${ref.model}`);
        }
      }
    }
  }
  return refs;
}

export function runDiagnostics(env: Environment): DiagnosticReport {
  const issues: DiagnosticIssue[] = [];
  const push = (issue: DiagnosticIssue): void => {
    issues.push(issue);
  };

  if (!env.installation.available) {
    push({
      id: 'installation',
      severity: 'error',
      title: 'OpenCode was not detected',
      detail: env.installation.error ?? 'The executable could not be found.',
      component: 'OpenCode installation',
      why: 'Configuration can be edited, but runtime information and validation against installed models are unavailable.',
      suggestion: 'Set the OpenCode executable path in Settings, or install OpenCode.',
      autoApplicable: false,
    });
  } else if (!env.capabilities.tested) {
    push({
      id: 'version-untested',
      severity: 'warning',
      title: `OpenCode ${env.installation.version ?? 'unknown'} is untested`,
      detail: `This release was verified against OpenCode ${env.capabilities.testedVersion}.`,
      component: 'Compatibility',
      why: 'Runtime features are disabled until this version is verified.',
      suggestion: 'Treat runtime data as unavailable and verify configuration changes carefully.',
      autoApplicable: false,
    });
  }

  for (const error of env.probeErrors) {
    push({
      id: `probe-${error.name}`,
      severity: 'warning',
      title: `Could not read ${error.name}`,
      detail: error.message,
      component: error.name,
      why: 'This panel may be incomplete or stale.',
      suggestion: 'Run OpenCode directly to confirm the command still works.',
      autoApplicable: false,
    });
  }

  let malformed = 0;
  for (const doc of env.documents.values()) {
    for (const issue of doc.issues) {
      malformed += 1;
      push({
        id: `parse-${doc.file.path}-${issue.line}-${issue.column}`,
        severity: 'error',
        title: `Invalid JSON in ${path.basename(doc.file.path)}`,
        detail: issue.message,
        component: 'Configuration file',
        why: 'OpenCode may ignore this file or fail to start with the intended settings.',
        file: doc.file.path,
        suggestion: `Fix line ${issue.line}, column ${issue.column} in the raw editor, or restore a backup.`,
        autoApplicable: false,
        repair: { kind: 'raw', label: `Open ${path.basename(doc.file.path)} in raw editor`, file: doc.file.path },
      });
    }
    for (const duplicate of doc.duplicates) {
      push({
        id: `duplicate-${doc.file.path}-${duplicate.line}`,
        severity: 'warning',
        title: `Duplicate key in ${path.basename(doc.file.path)}`,
        detail: duplicate.message,
        component: 'Configuration file',
        why: 'The last duplicate silently wins, which is easy to misread.',
        file: doc.file.path,
        suggestion: 'Remove the duplicate key.',
        autoApplicable: false,
      });
    }
  }

  if (env.effective && typeof env.effective === 'object') {
    for (const key of Object.keys(env.effective)) {
      if (!ALLOWED_TOP_LEVEL.has(key)) {
        push({
          id: `unknown-${key}`,
          severity: 'warning',
          title: `Unknown setting "${key}"`,
          detail: 'This key is not in the schema verified for this release.',
          component: 'Configuration',
          why: 'It may be from a newer OpenCode version, or a typo that does nothing.',
          suggestion: 'Confirm the key against the OpenCode documentation for your version.',
          autoApplicable: false,
        });
      }
    }

    const referenced = new Set(envReferences(env.effective));
    for (const doc of env.documents.values()) {
      for (const name of envReferences(doc.value)) referenced.add(name);
    }
    const missingEnv = [...referenced].filter((name) => !process.env[name]);
    for (const name of missingEnv) {
      push({
        id: `env-${name}`,
        severity: 'warning',
        title: `Environment variable ${name} is not set`,
        detail: 'A configuration value references it, but it is empty in this session.',
        component: 'Environment',
        why: 'The provider or MCP server may fail to authenticate.',
        suggestion: `Export ${name} before launching OpenCode.`,
        autoApplicable: false,
      });
    }

    if (env.models.length > 0) {
      const known = new Set(env.models);
      const refs = new Set<string>();
      for (const doc of env.documents.values()) {
        for (const ref of modelReferences(doc)) refs.add(ref);
      }
      for (const ref of refs) {
        if (known.has(ref)) continue;
        push({
          id: `model-${ref}`,
          severity: 'warning',
          title: `Model "${ref}" is not in the installed model list`,
          detail: 'It may be a custom or unavailable model.',
          component: 'Models',
          why: 'Sessions using this model may fail to start.',
          suggestion: 'Assign an available model, or confirm the provider supplies it.',
          autoApplicable: false,
        });
      }
    }
  }

  for (const server of env.mcp) {
    if (!server.statusKnown) {
      push({
        id: `mcp-unknown-${server.name}`,
        severity: 'info',
        title: `MCP server "${server.name}" connection is unverified`,
        detail: 'OpenCode did not report a status for this server.',
        component: 'MCP',
        why: 'Tools from this server may be unavailable.',
        suggestion: 'Run `opencode mcp list` to check it.',
        autoApplicable: false,
      });
    } else if (!server.status?.connected) {
      push({
        id: `mcp-down-${server.name}`,
        severity: 'warning',
        title: `MCP server "${server.name}" is not connected`,
        detail: server.status?.message ?? 'OpenCode reported a connection failure.',
        component: 'MCP',
        why: 'Any agent that depends on its tools will not have them.',
        suggestion: 'Check the command, URL and credentials for this server.',
        autoApplicable: false,
        ...(server.file ? { repair: { kind: 'raw', label: `Open ${path.basename(server.file)}`, file: server.file } satisfies DiagnosticRepair } : {}),
      });
    }
  }

  for (const plugin of env.plugins) {
    if (!plugin.local) continue;
    const sourcePath = plugin.source.startsWith('/') ? plugin.source : path.resolve(env.cwd, plugin.source);
    const known = env.documents.has(sourcePath) || plugin.source.includes('tui-plugins') || plugin.source.includes('plugins');
    if (!known) {
      push({
        id: `plugin-${plugin.id}`,
        severity: 'info',
        title: `Local plugin "${plugin.id}" is referenced`,
        detail: plugin.source,
        component: 'Plugins',
        why: 'A missing local plugin can prevent it from loading.',
        suggestion: 'Confirm the plugin path still exists.',
        autoApplicable: false,
      });
    }
  }

  const permissions = permissionsOf(env.effective);
  if (permissions === undefined) {
    push({
      id: 'permissions-default',
      severity: 'info',
      title: 'Using default permissions',
      detail: 'No permission rules are configured at the top level.',
      component: 'Permissions',
      why: 'Agent-level defaults still apply.',
      suggestion: 'Review the effective rules in the Permissions screen.',
      autoApplicable: false,
    });
  }

  const hasError = issues.some((issue) => issue.severity === 'error');
  const hasWarning = issues.some((issue) => issue.severity === 'warning');
  const health: Health = !env.installation.available
    ? 'unknown'
    : hasError
      ? 'error'
      : hasWarning
        ? 'warning'
        : 'healthy';

  return {
    checkedAt: new Date().toISOString(),
    health,
    issues,
    stats: {
      files: env.discovery.files.length,
      parsed: env.documents.size,
      malformed,
      providers: env.providers.length,
      agents: env.agents.length,
      mcp: env.mcp.length,
      plugins: env.plugins.length,
      skills: env.skills.length,
    },
  };
}
