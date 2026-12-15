# Distribution & Release

**Status:** Proposed
**Requirements:** [PRD §27](./PRD.md#27-packaging-and-distribution)
**Related:** [ROADMAP.md §Phase 6](./ROADMAP.md#phase-6--public-release) · [SECURITY.md](./SECURITY.md) · [COMPATIBILITY.md](./COMPATIBILITY.md)

---

## 1. Package identity

| Field | Value | Status |
|---|---|---|
| npm name | `opencode-configurator` | `0.3.0` published (`latest`, 2026-12-15); placeholder `0.0.0-stage` deprecated |
| Repository | [pavlealeksic/opencode-configurator](https://github.com/pavlealeksic/opencode-configurator) | Public |
| Executable | `opencode-configurator` | **Verify no conflict** |
| License | TBD (MIT or Apache-2.0) | Decision before first commit |

The name is owned and `0.3.0` is published on `latest`. The earlier placeholder remains immutable but is deprecated with the message `Placeholder; use 0.3.0`. Future releases follow the same staged-review flow:

```bash
npm view opencode-configurator        # must 404 before we claim the name
npm search opencode configurator
```

Reserve the name early once the decision is final. Never publish under a name that implies
official affiliation ([PKG-08](./PRD.md#27-packaging-and-distribution)).

---

## 2. package.json shape

```jsonc
{
  "name": "opencode-configurator",
  "version": "0.0.0",
  "description": "Configure, customize and control your OpenCode environment from one terminal UI.",
  "type": "module",
  "bin": { "opencode-configurator": "./dist/index.js" },
  "files": ["dist", "README.md", "LICENSE"],
  "engines": { "node": ">=20" },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "dev": "node --watch dist/index.js",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "test": "vitest run",
    "verify": "npm run typecheck && npm run lint && npm test"
  },
  "publishConfig": { "access": "public" }
}
```

Rules:

- `files` is explicit; never ship source maps containing local paths unless intended.
- No `postinstall` unless unavoidable and documented.
- The bin shim has a shebang and a clear Node version error message.
- Zero or minimal runtime deps; every dep justified.

---

## 3. Installation

```bash
npm install -g opencode-configurator
opencode-configurator
```

Requirements:

- Works with `npx opencode-configurator` without a global install.
- Detects a too-old Node version and prints guidance, not a stack trace.
- First run launches the wizard ([WIZ-01](./PRD.md#62-existing-installation-import)); it never
  writes until Apply.
- Uninstall leaves user config and backups untouched; document where state lives.

---

## 4. CLI surface (minimal)

```text
opencode-configurator                 # launch TUI
opencode-configurator --version
opencode-configurator --help
opencode-configurator --config-dir <path>
opencode-configurator --no-color
opencode-configurator --doctor        # run diagnostics headless
opencode-configurator --backup        # create a backup and exit
```

Flags are additive; unknown flags error with help (never silently ignored).

---

## 5. Versioning

Semantic versioning ([PKG-04](./PRD.md#27-packaging-and-distribution)):

| Change | Bump |
|---|---|
| Bug fix, internal refactor | patch |
| New module or backward-compatible feature | minor |
| Removed/renamed CLI flag, config format change, dropped OpenCode version | major |

Pre-1.0: minor may include breaking changes, documented in the changelog. From 1.0, the table
is strict.

---

## 6. Release artifacts

Every release ships ([PKG-05](./PRD.md#27-packaging-and-distribution)):

- [ ] npm tarball (signed provenance where supported)
- [ ] GitHub release with notes
- [ ] `CHANGELOG.md` entry
- [ ] Updated `COMPATIBILITY.md` (tested versions)
- [ ] Install instructions verified from the published tarball
- [ ] Checksums for any standalone artifacts

Release notes template:

```md
## vX.Y.Z — <date>

### Highlights
- ...

### Compatibility
- Tested OpenCode: ...
- Minimum: ...

### Changes
- feat: ...
- fix: ...

### Breaking
- ...
```

---

## 7. Release pipeline

```text
tag vX.Y.Z
  → CI: typecheck, lint, unit, integration, UI, safety (all OS)
  → build + pack
  → install the packed tarball into a clean temp prefix
  → smoke: --version, --help, --doctor on a fixture
  → publish npm
  → create GitHub release + upload artifacts
  → verify install from registry in a clean container
```

No manual publish without the pipeline. A failed smoke test blocks publication.

---

## 8. Cross-platform verification

Before each release, confirm on:

| OS | Terminal | Check |
|---|---|---|
| macOS | Terminal.app, iTerm2 | launch, keys, colors, plain mode |
| Linux | GNOME Terminal, xterm, tmux | launch, keys, tmux resize |
| Windows | Windows Terminal, cmd (fallback) | launch, keys, atomic write, ACL |

Record results in the release checklist. "Works on macOS" is not a substitute for the other
two.

---

## 9. Repository checklist

Before public release ([PKG-06](./PRD.md#27-packaging-and-distribution)):

- [ ] `README.md` — what, why, install, screenshots/recording, quickstart, links
- [ ] `LICENSE`
- [ ] `CHANGELOG.md`
- [ ] `CONTRIBUTING.md`
- [ ] `SECURITY.md`
- [ ] `CODE_OF_CONDUCT.md`
- [ ] `docs/` (this directory)
- [ ] Issue templates (bug, feature) + PR template
- [ ] CI workflows (test matrix, release)
- [ ] Dependency license audit
- [ ] Trademark/disclaimer review

---

## 10. Naming, trademark and affiliation

- Do **not** use OpenCode or Anthropic logos in a way that implies endorsement.
- The README states: "Independent community project. Not affiliated with or endorsed by the
  OpenCode project."
- "Claude Code-inspired" and "Codex-inspired" presets are behavior descriptions, not product
  claims ([INT-02](./PRD.md#113-presets)).
- Package description avoids "official", "supported by", or "built by" language
  ([PKG-08](./PRD.md#27-packaging-and-distribution)).

---

## 11. Post-release operations

- Security advisories channel enabled before first publish.
- A supported-versions table updated per release.
- Deprecation notices at least one minor ahead of removal.
- Changelog generated from conventional commits, curated by a human.
