# Roadmap

**Status:** Proposed
**Requirements:** [PRD §29–30](./PRD.md#29-development-roadmap)
**Related:** [COMPATIBILITY.md](./COMPATIBILITY.md) · [TESTING.md](./TESTING.md) · [DISTRIBUTION.md](./DISTRIBUTION.md)

The roadmap is ordered by **risk retirement**, not by feature appeal. The riskiest unknowns
(what OpenCode actually exposes) are resolved before any UI is built, because every later
decision depends on them.

---

## Implementation status (v0.1.0)

| Phase | Status |
|---|---|
| 0 — Research | **Done** for OpenCode 2.5.1 on macOS (see [COMPATIBILITY.md](./COMPATIBILITY.md)) |
| 1 — Core configurator | **Done** (discovery, JSONC, preview, backup, restore, history, raw editor) |
| 2 — Configuration modules | **Done** (including advanced provider/MCP forms and permissions migration) |
| 3 — Workflow | **Done** (wizard, keybinding presets, theme editor, profiles; Smart Interrupt TUI unverified) |
| 4 — Runtime | **Done** (sessions, hierarchy, SSE, interrupt, switch, live tool activity) |
| 5 — Analytics | **Partial** (usage filters + repair assistant; no pricing estimates) |
| 6 — Release | **Done** for 0.3.0 (public repo, npm `latest`, CI matrix green; manual terminal matrix remains) |

## Phase overview

| Phase | Theme | Exit gate |
|---|---|---|
| 0 | Research & feasibility | Every capability has an evidence-backed status; PoCs exist |
| 1 | Core configurator | Safe import + edit + backup of a real install |
| 2 | Configuration modules | All config domains editable with previews |
| 3 | Workflow customization | Wizard, profiles, keybindings, themes, Smart Interrupt |
| 4 | Runtime & subagents | Live sessions/hierarchy where supported, honest elsewhere |
| 5 | Analytics & diagnostics | Usage, cost provenance, health, repairs |
| 6 | Public release | Docs, packaging, cross-platform, npm, matrix |

---

## Phase 0 — Technical research & feasibility

**Goal:** replace assumptions with facts.

**Tasks**

1. Inspect installed OpenCode: version, install path, config roots.
2. Read official docs for the exact version; record URLs + dates.
3. Inspect type definitions and, where needed, source.
4. Map configuration schema → typed model → validator.
5. Enumerate integration mechanisms (M1–M8) and pick per capability.
6. Spike TUI candidates against the criteria in
   [ARCHITECTURE.md §9](./ARCHITECTURE.md#9-tui-framework-decision).
7. Build PoCs from [OPENCODE-INTEGRATION.md §7](./OPENCODE-INTEGRATION.md#7-proofs-of-concept-required).
8. Fill [COMPATIBILITY.md](./COMPATIBILITY.md) rows with evidence.
9. Produce the feasibility report (PRD Step 2).

**Deliverables**

- `ARCHITECTURE.md` updated with decisions (TUI, parser, store).
- Capability matrix with real statuses.
- PoC code in `tests/compatibility/`.
- A written list of unsupported/uncertain features and their fallbacks.

**Exit criteria**

- No capability remains `unknown` without an owner and a fallback.
- TUI framework chosen with measurements.
- Config locations/precedence confirmed.
- A real config file can be read, edited (one key) and restored in a PoC.

**Kill/pivot criteria:** if input interception or session events are unavailable on all
inspectable versions, drop Smart Interrupt and the live subagent dashboard from the MVP and
state it publicly.

---

## Phase 1 — Core configurator

**Goal:** a usable, safe configuration manager for existing installs.

**Scope**

- TUI shell, navigation, dashboard ([MODULES §1](./MODULES.md#1-dashboard))
- Config discovery, parse, validate, diff
- Edit pipeline with preview/backup/atomic write/verify
- Raw editor
- Backup & restore
- History
- Global search (basic)
- Settings (core keys)
- Diagnostics (config-only)

**Exit criteria**

- Fixture matrix passes end-to-end on all three OSes.
- A real, complex install can be imported, edited and restored without loss.
- Safety suite green.
- No write path exists outside the engine (lint-enforced).

---

## Phase 2 — Configuration modules

**Scope**

- Providers, Models, Agents, MCP, Plugins (discovery), Skills, Commands, Permissions
- Full command palette + contextual actions
- Config diagnostics expansion (references, env vars, conflicts)

**Exit criteria**

- Every module meets the definition of done in [TESTING.md §12](./TESTING.md#12-definition-of-done-for-a-module).
- Provider/model/agent/MCP CRUD round-trips against fixtures.
- Permissions weakening requires type-to-confirm (tested).
- Local plugins/skills never touched without confirmation (tested).

---

## Phase 3 — Workflow customization

**Scope**

- Keybindings manager + presets
- Theme manager (incl. plain mode)
- Profiles (create/export/restore/switch)
- Configuration wizard with import mode
- Smart Interrupt (if supported)

**Exit criteria**

- Profile switch is atomic across files with rollback.
- Keybinding conflicts detected; presets only map supported actions.
- Wizard performs zero writes until Apply, and Apply is all-or-nothing.
- Smart Interrupt either verified per platform or explicitly marked unsupported.

---

## Phase 4 — Runtime & subagent management

**Scope**

- Session/agent monitoring
- Hierarchy where supported
- Detail views, output tail, activity
- Verified controls (interrupt/retry)
- Activity history

**Exit criteria**

- Live PoC on a tested version shows real sessions and a real subagent tree.
- Replay harness covers disconnect/gap/duplicate/storm.
- Every control is gated by a verified capability; unsupported controls disabled with reasons.
- No status/duration/cost is ever fabricated (tested).

---

## Phase 5 — Analytics & diagnostics

**Scope**

- Usage collection with cost provenance
- Performance metrics
- Full health report + repair assistant
- Advanced diagnostics (event drift, unknown events, integration states)
- Retention/pruning UI

**Exit criteria**

- Cost provenance visible on every record; no estimate shown as a charge.
- Repairs require approval and use the standard apply pipeline.
- Retention honored without orphaning backups.

---

## Phase 6 — Public release

**Scope**

- README with screenshots/recordings
- Packaging: npm, CLI entrypoint, name check
- Cross-platform CI
- Compatibility matrix published per release
- Changelog automation
- Issue templates, security policy, contribution guide
- License

**Exit criteria**

- All [acceptance criteria](./PRD.md#31-acceptance-criteria) checked.
- Fresh install on a clean machine works on all three OSes.
- `npm i -g` + launch verified from the published tarball.
- No credentials in any artifact (final sweep).

---

## MVP (beta) mapping

Beta = Phase 1 + Phase 2 + basic Phase 3 profiles
([PRD §30](./PRD.md#30-mvp-definition)).

Deliberately **not** in beta (and visibly marked):

- Live subagent dashboard
- Usage/cost analytics
- Smart Interrupt (unless Phase 0 proves it cheaply)

---

## Risk register

| Risk | Impact | Mitigation | Phase |
|---|---|---|---|
| Runtime APIs unavailable | Dashboard/Smart Interrupt impossible | Config-only MVP; honest unsupported states | 0 |
| JSONC preservation bugs | Config corruption | CST parser + round-trip fuzz tests | 0–1 |
| Windows atomic rename issues | Corruption | `MoveFileEx` + retry + tests | 1 |
| TUI framework poor input fidelity | Broken keybindings | Spike before commit | 0 |
| Schema drift between versions | Invalid edits | Unknown-key tolerance + per-version matrix | ongoing |
| Scope creep in modules | Missed beta | MVP mapping enforced | 2 |
| Secret leakage | Trust loss | Redaction tests + review gate | all |

---

## Cadence

- One phase at a time; a phase starts only when the previous exit gate is met and documented.
- A module may be demonstrably shippable early, but it may not claim stability until its phase
  gate passes.
- Docs, compatibility rows and tests move with the code, in the same PR.
