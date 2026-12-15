# OpenCode Configurator — Documentation

> **Configure. Customize. Control.**

OpenCode Configurator is a terminal-based control center for [OpenCode](https://opencode.ai):
a single place to discover, edit, validate and monitor an entire OpenCode environment
without hand-editing JSON, remembering schema details, or losing track of what changed.

This directory contains the product specification and the supporting design documents.
It is the source of truth for **what** the product must do; implementation details live in
the linked design documents and are updated as they are verified against a real OpenCode
installation.

---

## Documentation map

| Document | What it answers | Status |
|---|---|---|
| [PRD.md](./PRD.md) | What are we building, for whom, and what does "done" mean? | Specification |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | How is the system structured? Layers, services, boundaries. | Implemented |
| [CONFIGURATION-ENGINE.md](./CONFIGURATION-ENGINE.md) | How do we read, edit, validate, back up and restore config safely? | Implemented |
| [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md) | How do we talk to OpenCode, and how do we prove an API exists? | Partially verified (2.5.1) |
| [MODULES.md](./MODULES.md) | Specification of every configuration-facing module. | Implemented (see IMPLEMENTATION) |
| [RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md) | Sessions, agents, subagents, live activity, resilience. | Verified (2.5.1) |
| [SMART-INTERRUPT.md](./SMART-INTERRUPT.md) | State-aware Ctrl+C behavior and its limits. | **Unverified — Phase 0** |
| [COMPATIBILITY.md](./COMPATIBILITY.md) | Which OpenCode versions and features are supported. | Living — 2.5.1 verified |
| [SECURITY.md](./SECURITY.md) | Secrets, trust boundaries, local-first guarantees. | Implemented |
| [TESTING.md](./TESTING.md) | How we verify behavior, and the safety gates. | Implemented (unit/integration) |
| [ROADMAP.md](./ROADMAP.md) | Phases 0–6, deliverables and exit criteria. | Living |
| [IMPLEMENTATION.md](./IMPLEMENTATION.md) | What actually works today, and what does not. | Living |
| [DISTRIBUTION.md](./DISTRIBUTION.md) | Packaging, naming, release and repository checklist. | 0.1.0 published; 0.3.0 pending |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | How to work in this repo. | Proposed |

---

## Status vocabulary

Every non-trivial claim in these docs carries one of these labels. The labels are not decoration:
they tell a reader (and a future implementer) how much to trust the statement.

| Label | Meaning |
|---|---|
| **Verified** | Confirmed against a specific OpenCode version, with the version, evidence (type definition, source path, command output) recorded in [COMPATIBILITY.md](./COMPATIBILITY.md). |
| **Proposed** | A design decision we intend to build. Not yet proven, but internally consistent. |
| **Unverified** | Depends on an OpenCode capability we have not yet inspected. Must be resolved in Phase 0 before implementation. |
| **Unsupported** | Confirmed unavailable on the target version. The UI must say so explicitly; no fake fallback. |
| **Deprecated** | Previously supported, no longer recommended. Removal date recorded. |

A feature is never described as working until it has been tested. See
[PRD.md §23.3](./PRD.md#233-strict-api-verification-requirement) and
[OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md).

---

## Reading paths

**Product / design review**
`PRD.md` → `ROADMAP.md` → `SECURITY.md`

**Implementing the configuration core**
`ARCHITECTURE.md` → `CONFIGURATION-ENGINE.md` → `TESTING.md`

**Implementing a module**
`MODULES.md` → the module's section → `ARCHITECTURE.md` (service contract) → `TESTING.md`

**Implementing runtime / subagents / Smart Interrupt**
`OPENCODE-INTEGRATION.md` → `RUNTIME-MONITORING.md` → `SMART-INTERRUPT.md`

**Reviewing a release**
`COMPATIBILITY.md` → `TESTING.md` → `ROADMAP.md` (phase exit criteria)

---

## Conventions

- **Requirement IDs.** Requirements use stable IDs (`CFG-06`, `AGT-03`, …). Tests and
  compatibility entries reference them, so traceability survives rewording.
- **Config paths are illustrative until verified.** Throughout these docs, paths such as
  `~/.config/opencode/...` or `.opencode/...` are placeholders. The real set of locations is
  a Phase 0 deliverable recorded in [COMPATIBILITY.md](./COMPATIBILITY.md).
- **No invented APIs.** Any method name, event name, hook signature or config key in these
  docs is either marked **Verified** or explicitly labelled **Unverified**. Until verified it
  is a placeholder for a PoC, not an implementation contract.
- **"Where supported" is a promise, not a hedge.** When the spec says a feature is "where
  supported", the implementation must detect support and render an explicit unsupported state
  rather than approximate the behavior.

---

## Open questions registry

These are the decisions that block or shape implementation. Each is owned by a Phase 0
research task and must be closed (with evidence) before the dependent module starts.

| ID | Question | Status | Resolution |
|---|---|---|---|
| Q-01 | TUI framework | **Closed** | Ink 8 + React 19; see [COMPATIBILITY.md §5](./COMPATIBILITY.md#5-tui-framework-decision) |
| Q-02 | Config locations, scopes, precedence | **Closed for 2.5.1** | `debug config` ordered sources; user + project `opencode.json`/`.opencode`; see [COMPATIBILITY.md §3](./COMPATIBILITY.md#3-configuration-feature-matrix) |
| Q-03 | JSONC-preserving parser | **Closed** | `jsonc-parser` CST edits, verified by comment/unknown-key/BOM/CRLF tests |
| Q-04 | Runtime sessions / agent lifecycle | **Closed** | `/api/session` + `parentID`, `/api/event` SSE, `session.interrupt` verified on 2.5.1 |
| Q-05 | Per-agent interrupt | **Partial** | Session-scoped interrupt verified; per-agent interrupt and TUI input interception are not exposed |
| Q-06 | Authoritative model metadata | **Partial** | Model ids from `opencode models`; per-model usage from `stats --models`; no static catalog |
| Q-07 | Provider auth mechanism | **Open** | Deliberately not inspected; auth store is never read |
| Q-08 | Schema export | **Partial** | `opencode.ai/config.json` + `/v2/cli.json` fetched; targeted validation implemented |
| Q-09 | Package/repo naming | **Partial** | npm `opencode-configurator` owned; repo public at `github.com/pavlealeksic/opencode-configurator`; 0.3.0 release pending publish; placeholder `0.0.0-stage` remains. Trademark check still open |

---

## Maintaining these docs

- A change in behavior requires a matching doc change in the same pull request.
- Verified facts include the OpenCode version and the evidence location; never write
  "it works" without recording how we know.
- New modules get: a section in `MODULES.md`, a service contract in `ARCHITECTURE.md`,
  and test rows in `TESTING.md`.
- Keep claims falsifiable. If a statement cannot be checked, label it `Unverified` and open a
  question in the registry above.
