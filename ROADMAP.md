# Roadmap

Detailed phases and exit criteria: [docs/ROADMAP.md](docs/ROADMAP.md).

## Current status (v0.1.0)

| Phase | Status |
|---|---|
| 0 — Research | Done for OpenCode 2.5.1 on macOS |
| 1 — Core configurator | Done |
| 2 — Configuration modules | Substantially done |
| 3 — Workflow customization | Done (wizard, presets, themes, profiles; Smart Interrupt TUI unverified) |
| 4 — Runtime & subagents | Done (live tree, events, interrupt, switch) |
| 5 — Analytics & diagnostics | Partial (usage + repair assistant done; pricing estimates missing) |
| 6 — Public release | Done (public repo, 0.3.0 on npm, 6/6 CI jobs green) |

## Next

1. **Cross-platform verification** — run Linux and Windows CI, terminal key matrix.
2. **UI snapshot tests** — list/detail/form/diff/empty/error states at 40/80/120 columns.
3. **Pricing estimates** — clearly separated from provider/session-reported cost.
4. **Persisted tool history** — keep agent timelines beyond the live session.
5. **Symlink / read-only / lock-file fixtures** — finish the edge-case matrix.
6. **Release follow-ups** — publish 0.3.0 approval, deprecate placeholder, release automation.

Anything not verified stays visibly disabled. The roadmap is ordered by risk retirement, not by
feature appeal.
