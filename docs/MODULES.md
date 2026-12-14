# Module Specifications

**Status:** Proposed
**Requirements:** [PRD §6–22](./PRD.md#6-configuration-wizard) — this file is the per-module companion
**Related:** [ARCHITECTURE.md §3](./ARCHITECTURE.md#3-module-catalog) · [CONFIGURATION-ENGINE.md](./CONFIGURATION-ENGINE.md)

One section per module. Each module follows the same contract (§0), so a reader can jump to any
section and find the same shape.

Runtime-heavy modules (Subagents, Smart Interrupt, Usage) are specified in
[RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md) and [SMART-INTERRUPT.md](./SMART-INTERRUPT.md);
their summaries here point there.

---

## 0. Module contract

Every module provides:

```ts
interface ModuleDefinition {
  id: string;
  nav: { label: string; order: number; icon?: string };
  screen: ScreenComponent;
  commands: Command[];              // palette + contextual
  capabilities?: Capability[];      // gates visibility
  emptyState: EmptyStateSpec;       // never a blank screen
  docs: string;                     // link back to this file
}
```

Rules:

- The module reads through `ConfigEngine.effective()` and writes through
  `ConfigEngine.preview/apply` only.
- Every list is searchable and keyboard-navigable ([UX-04/05](./PRD.md#43-interface-requirements)).
- Every destructive action confirms and names the exact file affected.
- Every empty state explains what to do next.
- Every form validates before preview; preview always precedes apply.
- Every module appears in global search and the command palette.

### Shared UI patterns

| Pattern | Behavior |
|---|---|
| List + detail | Left list, right detail; `tab` moves focus; `enter` opens. |
| Form | Field-level help; inline validation; `ctrl+s` → preview (not save). |
| Preview | Diff + summary + risk; `enter` applies, `esc` cancels. |
| Delete | Shows dependents ("3 agents use this model"); requires confirm. |
| Unsupported | Disabled action + reason + link to Diagnostics. |

---

## 1. Dashboard

**Purpose:** one-screen health and inventory of the environment.

**Shows** ([PRD §4.4](./PRD.md#44-dashboard)): OpenCode version, active config files, default
provider/model, counts (providers, agents, MCP, plugins, skills), active sessions/agents when
runtime permits, health status, recent changes, backup status.

**Behavior:**

- Every value is derived; unknown values render `Unknown` with a "why" tooltip.
- Cards link to their module (`enter` navigates).
- Health badge color follows Diagnostics severity, not a guess.
- Recent changes read from `ConfigHistory`.
- If OpenCode is missing, shows detection guidance instead of empty counts.

**Empty state:** "OpenCode not detected — [Set executable path] · [Run diagnostics]".

**Phase:** 1.

---

## 2. Providers

**Purpose:** manage model providers and their authentication references
([PRD §7](./PRD.md#7-provider-manager)).

**Data per provider:** name, auth status, models count, default model, scope, connection state
(where testable), config errors.

**Actions:** add / edit / remove / enable / disable (where supported) · configure endpoint ·
configure auth as a **reference** (`env:VAR` preferred) · configure model list · test
connectivity · view errors.

**Validation:**

- Provider id uniqueness.
- Endpoint URL shape.
- Auth reference resolvable (warn if env var unset — do not error, it may be set at runtime).
- Model ids non-empty.

**Safety:**

- Removing a provider shows dependent agents/models and requires type-to-confirm.
- Credentials are never displayed; edit shows `env:OPENAI_API_KEY` or `••••`.
- Connectivity test never performs a generation call ([PROV-09](./PRD.md#74-diagnostics)).
- Never read or copy OpenCode's auth store values ([PROV-08](./PRD.md#73-authentication)).

**Empty state:** "No providers configured — [Add provider] [Import from existing config]".

**Phase:** 2.

---

## 3. Models

**Purpose:** catalog, alias and assign models ([PRD §8](./PRD.md#8-model-manager)).

**Data:** provider, id, display name, context window, modalities, capabilities, variants,
assignments, status. Fields render only when backed by reliable metadata
([PRD §8.1](./PRD.md#81-overview)).

**Actions:** add / edit / remove · alias · set default · variants · parameters · assign to
agents · fallbacks (where supported) · bulk assign.

**Agent assignment matrix:** rows = agents, columns = current/default model; inline edit →
preview → apply.

**OpenRouter:** dedicated entry path for auth + model identifiers; metadata import where a
supported source exists; pricing shown only when provider-reported; unavailable models warned
([MOD-07…11](./PRD.md#84-openrouter-support)).

**Validation:** referenced provider exists; id matches provider namespace; context/capability
fields only if trustworthy; duplicate alias detection.

**Safety:** removing a model in use lists affected agents and requires confirmation; default
model change is high-risk preview.

**Empty state:** "No models — select a provider first, or add a model manually".

**Phase:** 2.

---

## 4. Agents

**Purpose:** create and manage agents ([PRD §9](./PRD.md#9-agent-manager)).

**Data:** name, description, model, mode, permissions summary, temperature/params, instructions
length, scope, enabled.

**Actions:** create (wizard) / edit / duplicate / delete / export / import / compare / assign
model / edit instructions / permissions.

**Wizard fields** are generated from the verified schema ([AGT-03](./PRD.md#92-creation)):
name → description → instructions → model → mode → tools/permissions → file access → advanced.
Each field carries help text; unsupported fields are hidden, not faked.

**Templates** ([PRD §9.4](./PRD.md#94-templates)): planner, architect, developer, reviewer,
debugger, researcher, docs writer, testing specialist, security reviewer. Templates are
**starting points**; applying one creates a new agent and never overwrites
([AGT-08/09](./PRD.md#94-templates)).

**Compare:** side-by-side diff of two agents (fields + instructions).

**Validation:** unique name; model resolves; instructions non-empty warning if empty;
permission values from schema enum.

**Safety:** delete requires confirmation listing references; import is previewed as a diff;
export excludes secrets.

**Empty state:** "No custom agents — [Create agent] [Start from template]".

**Phase:** 2.

---

## 5. Subagents

See [RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md). Summary: live tree of parent/child
agents, status, duration, output, controls only where the runtime verifies support.

**Phase:** 4.

---

## 6. MCP Servers

**Purpose:** manage Model Context Protocol servers ([PRD §12](./PRD.md#12-mcp-server-manager)).

**Data:** name, type (local/remote), command or endpoint, enabled, connection state (where
available), scope.

**Actions:** add (wizard: local command | remote HTTP) / edit / remove / enable / disable /
test / inspect errors / duplicate / import / export.

**Add wizard fields:** name, transport, command+args+env+cwd (local) or URL+headers (remote),
timeouts and supported options. Fields come from the verified schema.

**Security** ([MCP-03…06](./PRD.md#124-security)):

- Env values masked; secrets as references.
- "Unsafe command" heuristic (e.g., shell wrappers, world-writable paths) → warning with reason.
- Local vs remote clearly labeled with icons.
- Remove requires confirmation.

**Validation:** resolvable command (warn if not found — may be installed elsewhere), URL shape,
duplicate names, unreachable endpoint as warning.

**Empty state:** "No MCP servers — [Add local server] [Add remote server] [Import]".

**Phase:** 2.

---

## 7. Plugins

**Purpose:** manage plugins ([PRD §13](./PRD.md#13-plugin-manager)).

**Data:** name, version, source (npm/local), enabled, config status, compatibility.

**Actions:** install (supported sources) / remove / enable / disable / update / configure /
inspect errors / open docs / discover local plugins.

**Safety:**

- Never claim compatibility without evidence ([PLG-05](./PRD.md#133-compatibility)).
- Local plugins are preserved and never "cleaned up" ([PLG-07](./PRD.md#134-custom-plugins)).
- Install from untrusted source → warning ([SEC-09](./PRD.md#25-security-and-privacy)).
- Removal of a local plugin requires type-to-confirm.

**Empty state:** "No plugins detected — [Browse local plugins] [Install from package]".

**Phase:** 2 (discovery) / later (install-update automation where a supported mechanism exists).

---

## 8. Skills

**Purpose:** manage skills ([PRD §14](./PRD.md#14-skills-manager)).

**Data:** name, description, source, structure validity, missing dependencies, enabled.

**Actions:** view instructions / install / update / remove / enable / disable / import / export /
search / validate.

**Safety:** user-created skills are never deleted without explicit confirmation
([SKL-05](./PRD.md#14-skills-manager)); removal is high-risk; import previews file layout.

**Validation:** required files present, front-matter schema, dependency references.

**Empty state:** "No skills found — [Import a skill] [Open skills folder]".

**Phase:** 2.

---

## 9. Commands

**Purpose:** manage custom commands ([PRD §15](./PRD.md#15-commands-manager)).

**Data:** name, description, arguments, template.

**Actions:** create / edit / delete / duplicate / import / export / preview.

**Editor:** every field explains its purpose ([CMD-05](./PRD.md#15-commands-manager));
preview renders the generated command exactly, including substituted arguments.

**Validation:** name conflicts; required placeholders; template parse.

**Empty state:** "No custom commands — [Create command]".

**Phase:** 2.

---

## 10. Permissions

**Purpose:** visual permission editor ([PRD §16](./PRD.md#16-permissions-manager)).

**Data:** rules by tool/scope with allow/deny/ask where supported.

**Actions:** view / edit / add rule / remove rule / preview / validate / project-specific rules.

**Safety (strict):**

- Weakening a permission (deny→ask, ask→allow, removing a deny) is `high` risk: type-to-confirm
  plus an explicit explanation of the consequence ([PERM-05/06](./PRD.md#16-permissions-manager)).
- Strengthening is `low` risk but still previewed.
- Never batch-apply weakening changes silently.
- Permission changes are logged with their risk level.

**Validation:** tool names exist in schema; values in enum; conflicting rules highlighted.

**Empty state:** "Using default permissions — [Review rules]".

**Phase:** 2.

---

## 11. Keybindings

**Purpose:** visual keybinding editor ([PRD §17](./PRD.md#17-keybindings-manager)).

**Data:** actions, current binding, context, conflicts.

**Actions:** search / assign / remove / detect conflicts / restore defaults / import / export /
presets.

**Presets:** Default OpenCode, Claude Code-inspired, Codex-inspired, Vim-oriented, Traditional
terminal, Custom. Presets only map actions the verified schema supports
([KEY-05](./PRD.md#173-presets)); unsupported actions are omitted, not approximated.

**Contexts** where supported: main, running task, idle, agent dashboard, config editor, dialogs.

**Conflict detection:** same chord + overlapping context → error with both actions shown.

**Safety:** changing `ctrl+c`-related bindings warns if it affects Smart Interrupt
([SMART-INTERRUPT.md](./SMART-INTERRUPT.md)).

**Empty state:** "Using defaults — [Customize] [Import preset]".

**Phase:** 3.

---

## 12. Themes

**Purpose:** theme selection and customization ([PRD §18](./PRD.md#18-theme-manager)).

**Actions:** pick built-in / light/dark / preview / create custom / import / export / reset.

**Customizable tokens** where the framework allows: main/secondary bg, primary/secondary text,
accent, success, warning, error, border, selection, status indicators.

**Safety:** respects `NO_COLOR` and `TERM=dumb` (plain mode); contrast warning when a custom
theme is unreadable; never overrides native OpenCode theme settings without explicit opt-in
([THM-04](./PRD.md#182-customization)).

**Phase:** 3.

---

## 13. Profiles

**Purpose:** named configuration bundles ([PRD §19](./PRD.md#19-configuration-profiles)).

**Data:** name, description, included files/sections, created/modified, secret-free flag.

**Actions:** create / rename / duplicate / delete / export / import / switch / compare.

**Switch pipeline** (normative, [PRD §19.3](./PRD.md#193-switching)):

```text
validate profile → diff vs current → list files changed
→ backup → apply each file via engine → validate → offer rollback
```

**Safety:**

- Secrets are not exported by default ([PRF-03](./PRD.md#193-switching)).
- Unrelated project config is preserved ([PRF-04](./PRD.md#193-switching)).
- Switching is high-risk: type-to-confirm when it touches more than one file.
- A failed switch rolls back all touched files, not just the failing one.

**Templates:** Minimal, Professional, Multi-Agent, Research, Frontend, Backend (starting
points only).

**Empty state:** "No profiles — [Create from current config]".

**Phase:** 3 (basic CRUD in MVP).

---

## 14. Usage

See [RUNTIME-MONITORING.md §7](./RUNTIME-MONITORING.md#7-usage-and-analytics). Summary: token,
cost and performance analytics with explicit cost provenance.

**Phase:** 5 (data plumbing may start in 4).

---

## 15. Diagnostics

**Purpose:** explain what's wrong and how to fix it ([PRD §21](./PRD.md#21-diagnostics-and-configuration-health)).

**Checks:**

| Category | Examples |
|---|---|
| Parse | invalid JSON/JSONC, duplicate keys |
| Schema | unknown keys, wrong types, invalid enums |
| References | model/provider/agent referenced but missing |
| Environment | unset env vars referenced by config |
| Files | missing, unreadable, symlinked, read-only |
| Conflict | conflicting scopes, duplicate entries |
| Integration | version untested, auth unknown, MCP unreachable |
| Runtime | event gaps, unknown events, disconnect counts |

**Health states:** Healthy · Warning · Error · Unknown — derived from issues, never assumed.

**Each issue** carries description, component, why it matters, suggested resolution, and
auto-applicable flag ([DIAG-01](./PRD.md#213-health-report)).

**Repair assistant:** proposals only; applying uses the normal preview→backup→apply pipeline
and requires approval ([DIAG-02](./PRD.md#214-repair-assistant)).

**Empty state:** "No checks run yet — [Run diagnostics]".

**Phase:** 2 (config) / 5 (runtime).

---

## 16. Settings

**Purpose:** configure the Configurator itself ([PRD §22](./PRD.md#22-settings)).

**Keys:** theme, default section, navigation prefs, keybindings, confirmation behavior, backup
location/retention, usage collection, refresh behavior, dashboard layout, log level, advanced
mode, profiles, OpenCode executable path.

**Behavior:**

- Grouped, searchable; every setting has a default and a one-line explanation.
- Changing backup location validates writability and offers to migrate existing backups.
- Disabling backups or usage collection shows the consequence inline.
- "Advanced mode" reveals raw/config-destructive affordances; it does not bypass safety.

**Empty state:** not applicable (always has defaults).

**Phase:** 1 (core) / grows each phase.

---

## 17. Wizard

**Purpose:** first-run and import flows ([PRD §6](./PRD.md#6-configuration-wizard)).

**Steps:** detect → mode → providers → models → agents → integrations → workflow → review →
apply.

**Import mode is mandatory** ([WIZ-01…04](./PRD.md#62-existing-installation-import)): it reads
the existing environment and proposes nothing destructive; the review step is a full diff.

**Behavior:**

- Resumable; leaving mid-way changes nothing (no writes until Apply).
- Every step skippable except review.
- Apply uses the engine per file, with a single rollback boundary covering the whole wizard.
- Detect step reports what it found; if detection fails, allow manual paths.

**Phase:** 3 (though detection + import preview can ship in MVP).

---

## 18. Command palette & global search

Not a nav section but a cross-cutting module.

**Palette actions:** navigate to any section · add model · create agent · add MCP server ·
open subagents · run diagnostics · create backup · switch profile · restore · open raw editor ·
toggle theme.

**Search indexes:** settings, providers, models, agents, MCP servers, plugins, skills, commands,
keybindings, files, issues. Results group by type and navigate on `enter`
([PRD §24.1/24.2](./PRD.md#24-user-experience-requirements)).

**Phase:** 1 (search) / 2 (full palette coverage).
