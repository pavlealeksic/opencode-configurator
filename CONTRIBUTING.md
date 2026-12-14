# Contributing

Full guide: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

## Quick start

```bash
npm install
npm run verify        # typecheck + tests + build
node dist/index.js    # run the TUI
```

## Rules that will block a PR

1. No configuration write outside `core/config`.
2. No OpenCode call outside `core/opencode`.
3. No unverified API claims; add evidence to `docs/COMPATIBILITY.md`.
4. No secrets in code, fixtures, logs or snapshots.
5. Every behavior change has a test and a docs update.
6. TypeScript strict; no `any` without justification.

## Adding a module

- `src/modules/<name>.tsx` with a screen
- wire it in `src/app/nav.tsx` and `src/app/app.tsx`
- add its status to `docs/IMPLEMENTATION.md`
- add tests for read, write and destructive paths

## Commits and PRs

Imperative, scoped commit messages (`feat(agents): …`, `fix(config): …`). No AI attribution
trailers or generated footers in commits, PRs or tags.

## Security

Report vulnerabilities privately; see [SECURITY.md](SECURITY.md).
