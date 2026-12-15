# Testing Strategy

**Status:** Proposed
**Requirements:** [PRD §28](./PRD.md#28-testing-strategy)
**Related:** [CONFIGURATION-ENGINE.md §13](./CONFIGURATION-ENGINE.md#13-tests-that-must-exist-for-this-layer) · [COMPATIBILITY.md §6](./COMPATIBILITY.md#6-fixture-matrix-for-existing-installations) · [SECURITY.md §12](./SECURITY.md#12-security-acceptance-tests)

The product's core promise is safety. Testing is therefore not "coverage" — it is the evidence
that invariants hold. Every test maps to a requirement ID so we can prove a claim instead of
asserting it.

---

## 1. Layers

```text
        ┌─────────────────────────────┐
        │ UI / terminal snapshots     │  few, slow, high value
        ├─────────────────────────────┤
        │ Integration (real fixtures) │
        ├─────────────────────────────┤
        │ Compatibility (real OpenCode│  per tested version, CI-optional
        ├─────────────────────────────┤
        │ Unit (pure logic)           │  many, fast
        └─────────────────────────────┘
```

| Layer | Runs on | Purpose |
|---|---|---|
| Unit | every PR | Pure logic: parsing, diff, merge, state machines, validation, usage math |
| Integration | every PR | Engine against real fixture files on a temp dir |
| Compatibility | nightly / tagged | Real OpenCode installs; produces the matrix |
| UI | every PR | Render to virtual terminal; key sequences; snapshots |
| Safety | every PR | Backups, redaction, atomicity, no-clobber |
| Performance | nightly | Budgets from [ARCHITECTURE.md §11](./ARCHITECTURE.md#11-performance-budget) |

**Implemented in v0.3.0:** 81 tests across 18 files — unit (engine, secrets, profiles, backup,
runtime, API, activity, skills, plugin actions, fields, presets, theme, permissions migration,
compare/import, JSON highlight, agents I/O, performance guardrails) and one environment
integration suite with a fake OpenCode executable. UI snapshots and the real-OpenCode
compatibility suite are still planned; see [IMPLEMENTATION.md](./IMPLEMENTATION.md).

---

## 2. Unit tests

| Area | Must cover | IDs |
|---|---|---|
| Parsing | JSON, JSONC, BOM, CRLF, duplicate keys, malformed | CFG-08…15 |
| CST edit | minimal edits, comment survival, unknown keys | INV-4 |
| Precedence | scope merge, provenance, array semantics | CFG-06 |
| Diff | structural + textual, risk classification | CFG-17 |
| Validation | schema + semantic, severity policy | CFG-13, DIAG-01 |
| Backup | content addressing, retention, restore | CFG-28…34 |
| History | append, redaction | CFG-26/27 |
| Profiles | bundle, compare, secret exclusion | PRF-01…04 |
| Keybindings | conflict detection, preset gating | KEY-01…05 |
| Usage | token/cost math, provenance | USE-01…03 |
| Smart Interrupt | state machine with fake clock | INT-01…03 |
| Runtime reducer | dedupe, ordering, gaps, unknown events | SUB-06…08 |

---

## 3. Integration tests (real files)

Run against copies of the fixture matrix ([COMPATIBILITY.md §6](./COMPATIBILITY.md#6-fixture-matrix-for-existing-installations))
in a temp directory. No mocking of the filesystem.

Mandatory cases:

1. Discover scopes and resolve precedence for `multi-scope`.
2. Parse `jsonc-comments` and preserve every comment on no-op save.
3. Edit one key in `unknown-fields`; all unknown keys survive; diff is one line.
4. `malformed` → read-only, no write, precise error.
5. `crlf-bom` round-trips byte-identically on no-op.
6. `read-only` → clean failure, no temp file left behind.
7. Drift: modify file between preview and apply → abort.
8. Backup → corrupt → restore → byte-identical.
9. `large-config` edit within performance budget.
10. Profile switch across `multi-scope` touches only intended files.

---

## 4. Compatibility tests (real OpenCode)

These are the only tests allowed to claim "works with OpenCode X".

- Located in `tests/compatibility/`, one file per PoC from
  [OPENCODE-INTEGRATION.md §7](./OPENCODE-INTEGRATION.md#7-proofs-of-concept-required).
- Each test prints structured evidence and writes a matrix row.
- They skip (not fail) when no installation is present, but the release pipeline runs them on
  every tested version.
- A failure demotes the capability in [COMPATIBILITY.md](./COMPATIBILITY.md) — it does not get
  ignored.

---

## 5. Runtime tests without a runtime

The event pipeline is tested with a **replay harness**:

```ts
const harness = createEventHarness({
  events: fixtures.events.sessionWithSubagents,
  faults: { dropEvery: 0, duplicateEvery: 3, reorder: true, gapAt: 12 },
});
```

Asserts: final state matches expected, duplicates never double-count, gaps set `stale`,
unknown events are counted, reconnect triggers resync.

This is how hierarchy, status and dedupe are tested before a live PoC exists — and how
regressions are caught afterward without needing 100 live agents.

---

## 6. UI tests

- Render into a virtual terminal (`ink-testing-library`, `@xterm/headless`, or the chosen
  framework's equivalent).
- Snapshot at widths `40`, `80`, `120`, `200` and heights `10`, `24`, `50`.
- Drive with key sequences: navigation, search, form submit, preview, cancel, confirm.
- Assert: no clipped critical content at 40×10, focus order, dialogs trap focus, `esc` cancels,
  dirty-form guard, error banner renders.
- Plain mode: `NO_COLOR=1`, `TERM=dumb` produce readable output.

Golden snapshots are reviewed on change; a snapshot diff in a PR must be explainable.

---

## 7. Safety tests (release-blocking)

| Test | Asserts |
|---|---|
| No-clobber | failed apply leaves bytes unchanged |
| Atomic write | simulated crash between temp and rename leaves original |
| Backup-before-write | every successful write has a restorable entry |
| Redaction sweep | secrets absent from logs/history/export/diagnostics |
| Permission weakening | requires confirmation; cannot batch silently |
| Unknown-key preservation | fuzz edits, unknown keys always survive |
| Destructive confirm | delete/remove flows block without confirmation |
| Backup failure | write blocked when backup cannot be created |
| Interrupt failure | process never exits |
| Malformed input | no write path reachable |

---

## 8. Cross-platform matrix

CI runs unit + integration + UI on macOS, Linux and Windows (Node LTS + current).

Platform-specific suites:

| Concern | macOS | Linux | Windows |
|---|---|---|---|
| Atomic rename | ✅ | ✅ | `MoveFileEx` + retry |
| File modes | ✅ | ✅ | ACL |
| Line endings | ✅ | ✅ | ✅ |
| Symlinks | ✅ | ✅ | junction/ACL cases |
| Locked files | — | — | explicit error path |
| Terminal keys | iTerm2/Terminal.app | GNOME/xterm/tmux | Windows Terminal |

A feature is "cross-platform" only when all three columns pass.

---

## 9. Performance tests

Nightly benchmarks compare against [ARCHITECTURE.md §11](./ARCHITECTURE.md#11-performance-budget).
Regressions >20% fail the nightly build. Measurements recorded with platform and Node version.

---

## 10. Traceability

- Test files declare IDs, e.g. `// covers: CFG-17, INV-3`.
- CI produces a traceability report: requirements with no tests are listed.
- Release gate: every `error`-severity requirement has ≥1 passing test; every safety invariant
  has a dedicated test.

---

## 11. Commands

```bash
npm test                 # vitest: unit + integration
npm run typecheck        # tsc --noEmit
npm run build            # tsup production bundle
npm run verify           # typecheck + tests + build (what CI runs)
```

Planned, not wired yet: `test:ui`, `test:safety`, `test:compat`, `test:perf`, `lint`.

---

## 12. Definition of done for a module

A module is done when:

1. Unit tests cover its pure logic.
2. Integration tests cover its read + write paths against fixtures.
3. UI behavior is exercised (currently PTY smoke; snapshot tests planned).
4. Destructive actions are previewed, confirmed and covered by a safety test.
5. Docs updated (`MODULES.md`, `ARCHITECTURE.md`, `IMPLEMENTATION.md` if behavior changed).
6. Typecheck + build clean.
7. Limitations recorded in [COMPATIBILITY.md](./COMPATIBILITY.md).
