# Contributing

**Status:** Proposed
**Related:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [TESTING.md](./TESTING.md) · [SECURITY.md](./SECURITY.md) · [ROADMAP.md](./ROADMAP.md)

---

## 1. Before you start

- Read [docs/README.md](./README.md) (status labels matter).
- Read [ARCHITECTURE.md §2.1](./ARCHITECTURE.md#21-dependency-rules-enforced). The dependency
  rules are enforced in CI; PRs that violate them fail.
- If your change touches OpenCode APIs, read
  [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md). Unverified API claims are rejected.

---

## 2. Setup

```bash
git clone <repo>
cd opencode-configurator
npm install
npm run verify        # typecheck + lint + tests
npm run dev           # run the TUI against your real config (read-only first)
```

Requirements: Node ≥ 20, npm ≥ 10. No global tooling required.

---

## 3. Repository layout

```text
src/
  app/          # store, router, palette, global search
  ui/           # screens, components, layouts, navigation, keymap
  modules/      # one folder per feature, self-contained
  core/         # config, opencode, events, persistence, security, validation
  services/     # cross-module orchestration
  types/
tests/
  unit/ integration/ ui/ safety/ compatibility/ fixtures/
docs/
```

Rules:

- A module's public surface is its `index.ts`. Nothing imports module internals.
- `core/config` is the only writer. `core/opencode` is the only runtime caller.
- Tests live next to the unit (`*.test.ts`) or in `tests/` for cross-cutting suites.

---

## 4. Adding a module

Checklist (a PR adding a module must satisfy all):

- [ ] `src/modules/<name>/index.ts` exporting a `ModuleDefinition`
- [ ] Screen with list/detail + empty state + error state
- [ ] Commands registered (palette + contextual)
- [ ] All writes go through `ConfigEngine.preview/apply`
- [ ] Capability gates for runtime-dependent actions
- [ ] Section added to [MODULES.md](./MODULES.md)
- [ ] Contract added to [ARCHITECTURE.md §3](./ARCHITECTURE.md#3-module-catalog) if new
- [ ] Unit + integration + UI tests
- [ ] Safety tests for destructive actions
- [ ] Compatibility rows if it depends on OpenCode
- [ ] Screenshot/snapshot reviewed for 40×10 and 120×50

---

## 5. Code standards

- TypeScript **strict**; no `any` without an inline justification comment.
- No `throw` across module boundaries — return `Result<T, AppError>`.
- No silent catches. Every catch either handles, or re-wraps with context.
- No direct `fs` in modules/UI; use core services.
- Prefer explicit types at public boundaries; infer internally.
- No premature abstraction: three similar lines beat a bad generic.
- No new dependency without a justification in the PR (size, license, maintenance).
- Public functions get a one-line doc comment explaining *why*, not *what*.

---

## 6. Documentation standards

- Behavior change ⇒ docs updated in the same PR.
- A claim must be falsifiable: cite a version, a test, or mark `Unverified`.
- Never describe a feature as working until a test proves it.
- Requirement IDs (`CFG-17`, `INV-3`, …) are stable; reference them in code comments for
  non-obvious invariants.

---

## 7. Commits and PRs

**Commit messages:** imperative, scoped.

```text
feat(agents): add create wizard
fix(config): preserve trailing newline on write
docs(compat): record OpenCode 1.x sessions capability
test(engine): cover drift abort
```

**No AI attribution.** Do not add `Co-Authored-By` trailers for assistants, "Generated with…"
footers, or session links to commits, PR descriptions or tags.

**PR description must include:**

1. What changed and why.
2. Requirements touched (IDs).
3. How it was verified (commands, fixtures, manual steps).
4. Screenshots/terminal capture for UI changes.
5. New/changed compatibility rows.
6. Risks and rollback.

**Review gates:**

- CI green on all three OSes.
- Traceability: new behavior has a test.
- Safety: no new write path outside the engine.
- Secrets: no values in code, fixtures, logs or snapshots.

---

## 8. Testing expectations

- New pure logic ⇒ unit tests.
- New read/write path ⇒ integration test against a fixture.
- New screen ⇒ UI test at small and large sizes.
- New destructive action ⇒ safety test.
- Runtime logic ⇒ replay-harness test; live test only in `tests/compatibility/`.

See [TESTING.md](./TESTING.md).

---

## 9. Security

- Never commit real credentials, tokens or personal config.
- Fixtures use obvious fakes (`sk-test-…`, `example-token`).
- Report vulnerabilities privately ([SECURITY.md §11](./SECURITY.md#11-reporting-a-vulnerability)).
- Changes to redaction, backup or permissions logic require a second reviewer.

---

## 10. Design review

For changes that affect safety or user trust (engine, backups, permissions, exports,
interrupt), open a short design PR against `docs/` before implementation. It is cheaper to
argue about a paragraph than a thousand lines.

---

## 11. Release participation

- Do not tag or publish manually; use the pipeline
  ([DISTRIBUTION.md §7](./DISTRIBUTION.md#7-release-pipeline)).
- A release requires an updated `COMPATIBILITY.md` and changelog.
