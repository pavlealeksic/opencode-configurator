# Roadmap

Detailed phases and exit criteria: [docs/ROADMAP.md](docs/ROADMAP.md).

## Current status (v0.1.0)

| Phase | Status |
|---|---|
| 0 — Research | Done for OpenCode 2.5.1 on macOS |
| 1 — Core configurator | Done |
| 2 — Configuration modules | Substantially done |
| 3 — Workflow customization | Partial (wizard, themes depth) |
| 4 — Runtime & subagents | Done (live tree, events, interrupt, switch) |
| 5 — Analytics & diagnostics | Partial (usage done; repair assistant missing) |
| 6 — Public release | Not started |

## Next

1. **Cross-platform verification** — Linux and Windows CI, terminal key matrix.
2. **Runtime verification** — prove OpenCode's event/server API; then enable hierarchy, live
   status and interrupt controls.
3. **Hardening** — symlink, read-only and large-file tests; UI snapshot tests.
4. **Provider depth** — schema-driven endpoint/auth editing.
5. **Skill management** — import/remove with directory backup and explicit confirmation.
6. **Release** — npm name check, CI matrix, release automation, published compatibility matrix.

Anything not verified stays visibly disabled. The roadmap is ordered by risk retirement, not by
feature appeal.
