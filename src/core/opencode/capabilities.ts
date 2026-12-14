export type Capability =
  | 'installation.detect'
  | 'config.discover'
  | 'config.write'
  | 'config.schema'
  | 'runtime.sessions'
  | 'runtime.events'
  | 'runtime.agent.hierarchy'
  | 'runtime.agent.interrupt'
  | 'runtime.agent.retry'
  | 'runtime.tool.activity'
  | 'runtime.usage'
  | 'auth.status'
  | 'mcp.connectivity'
  | 'plugin.errors'
  | 'input.intercept';

export type Support = 'supported' | 'unsupported' | 'unknown';

export interface CapabilityReport {
  version?: string;
  testedVersion: string;
  tested: boolean;
  capabilities: Record<Capability, Support>;
  notes: string[];
}

export const TESTED_VERSION = '2.5.1';

/**
 * Capability status is evidence-based. Everything below was probed against OpenCode v2.5.1
 * (see docs/COMPATIBILITY.md). Features we did not probe stay `unknown` on purpose.
 */
const V2_5: Record<Capability, Support> = {
  'installation.detect': 'supported',
  'config.discover': 'supported',
  'config.write': 'supported',
  'config.schema': 'supported',
  'runtime.sessions': 'supported',
  'runtime.events': 'unknown',
  'runtime.agent.hierarchy': 'unknown',
  'runtime.agent.interrupt': 'unknown',
  'runtime.agent.retry': 'unknown',
  'runtime.tool.activity': 'unknown',
  'runtime.usage': 'supported',
  'auth.status': 'unknown',
  'mcp.connectivity': 'supported',
  'plugin.errors': 'unknown',
  'input.intercept': 'unknown',
};

export function capabilitiesFor(version?: string): CapabilityReport {
  if (version === TESTED_VERSION) {
    return {
      version,
      testedVersion: TESTED_VERSION,
      tested: true,
      capabilities: { ...V2_5 },
      notes: [
        'Sessions come from `opencode session list` (top-level sessions only).',
        'Agent hierarchy, interrupt and live events are not verified yet.',
      ],
    };
  }

  const unknown = Object.fromEntries(Object.keys(V2_5).map((key) => [key, 'unknown'])) as Record<Capability, Support>;
  return {
    ...(version ? { version } : {}),
    testedVersion: TESTED_VERSION,
    tested: false,
    capabilities: {
      ...unknown,
      // Detection and file-level config editing are version-independent; runtime is not.
      'installation.detect': version ? 'supported' : 'unknown',
      'config.discover': version ? 'supported' : 'unknown',
      'config.write': version ? 'supported' : 'unknown',
      'config.schema': 'unknown',
    },
    notes: [
      version
        ? `OpenCode ${version} has not been tested. Runtime features are disabled until verified.`
        : 'OpenCode was not detected; only manual configuration editing is available.',
    ],
  };
}

export function isSupported(report: CapabilityReport, capability: Capability): boolean {
  return report.capabilities[capability] === 'supported';
}

export function supportLabel(support: Support): string {
  switch (support) {
    case 'supported':
      return 'supported';
    case 'unsupported':
      return 'unsupported';
    default:
      return 'unverified';
  }
}
