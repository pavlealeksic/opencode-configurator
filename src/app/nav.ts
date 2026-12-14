export interface Section {
  id: string;
  label: string;
  short: string;
}

export const SECTIONS: Section[] = [
  { id: 'dashboard', label: 'Dashboard', short: 'Dash' },
  { id: 'providers', label: 'Providers', short: 'Prov' },
  { id: 'models', label: 'Models', short: 'Model' },
  { id: 'agents', label: 'Agents', short: 'Agent' },
  { id: 'subagents', label: 'Subagents', short: 'Sub' },
  { id: 'mcp', label: 'MCP Servers', short: 'MCP' },
  { id: 'plugins', label: 'Plugins', short: 'Plug' },
  { id: 'skills', label: 'Skills', short: 'Skill' },
  { id: 'commands', label: 'Commands', short: 'Cmd' },
  { id: 'permissions', label: 'Permissions', short: 'Perm' },
  { id: 'keybindings', label: 'Keybindings', short: 'Keys' },
  { id: 'themes', label: 'Themes', short: 'Theme' },
  { id: 'smart-interrupt', label: 'Smart Interrupt', short: 'Ctrl' },
  { id: 'profiles', label: 'Profiles', short: 'Prof' },
  { id: 'backups', label: 'Backups & History', short: 'Back' },
  { id: 'usage', label: 'Usage', short: 'Usage' },
  { id: 'diagnostics', label: 'Diagnostics', short: 'Diag' },
  { id: 'settings', label: 'Settings', short: 'Set' },
];

export function sectionLabel(id: string): string {
  return SECTIONS.find((section) => section.id === id)?.label ?? id;
}
