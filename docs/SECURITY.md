# Security & Privacy

**Status:** Specification
**Requirements:** [PRD §25](./PRD.md#25-security-and-privacy) · [SEC-01…13](./PRD.md#25-security-and-privacy)
**Related:** [CONFIGURATION-ENGINE.md §7](./CONFIGURATION-ENGINE.md#7-secrets-and-references) · [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md)

A tool that edits configuration and reads runtime state is a high-value target. This document
defines the trust boundaries, what we store, what we refuse to store, and how we prove it.

---

## 1. Threat model

| Asset | Threat | Mitigation |
|---|---|---|
| Provider API keys | Leak via logs, history, backups, exports, crash dumps | Never store values; references only; redaction at write time |
| Config files | Corruption / silent overwrite | Single writer, preview token, backup, atomic write, verify |
| Backups | Readable by other local users | `0600` / restrictive ACL; local-only; redacted export |
| Local state DB | Contains usage/history metadata | Local-only; no secrets; opt-out |
| User's machine | Arbitrary command execution | No shell execution without explicit user action |
| Third-party plugins/skills | Malicious code / supply chain | Warn, validate source, never auto-install |
| Telemetry | Data exfiltration | None by default; no network without explicit action |

**Out of scope:** protecting a machine already compromised by a local attacker with the user's
own privileges; defending against a malicious OpenCode installation itself (we surface, we do
not sandbox).

---

## 2. Secret handling

### 2.1 Preferred representation

```ts
type SecretRef =
  | { kind: "env"; name: string }          // written as ${NAME}
  | { kind: "opencode-auth"; id: string } // never read by us
  | { kind: "inline"; value: string };    // last resort, warned
```

Rules:

- UI, history, diffs, logs and exports render `env:NAME` or `••••`, never the value.
- `inline` is only allowed when the verified provider config requires it; it triggers a warning
  and marks the file secret-bearing.
- The Configurator **never** reads OpenCode's auth store to copy a credential
  ([PROV-08](./PRD.md#73-authentication)). It may read *presence* if a documented, safe method
  exists; otherwise provider auth status is `unknown`.

### 2.2 Detection heuristics

When scanning text for redaction, treat as secret:

- Keys matching `/(api[-_]?key|token|secret|password|passwd|credential|auth|bearer)/i`.
- Values matching known shapes: `sk-…`, `ghp_…`, JWTs (`eyJ…`), long base64/hex blobs next to
  secret-like keys.
- URLs containing `user:pass@`.

Detection is defense-in-depth, not a guarantee; it must never be the *only* control.

---

## 3. Storage permissions

| Artifact | POSIX | Windows |
|---|---|---|
| App config dir | `0700` | owner-only ACL |
| Settings file | `0600` | owner-only ACL |
| Backup objects + manifest | `0600` / `0700` dir | owner-only ACL |
| SQLite DB (+ `-wal`, `-shm`) | `0600` | owner-only ACL |
| Log files | `0600` | owner-only ACL |

- Never write app state into a world-writable temp dir.
- Never write secrets into the repo working tree.

---

## 4. Logging

- Log levels: `error | warn | info | debug | trace`.
- **Redaction runs before serialization**, not after. A logger that takes an object must pass it
  through `Secrets.redact` first.
- Default level `info` in release; `debug` opt-in.
- Stack traces are logged, but UI shows an actionable message ([UX-15](./PRD.md#244-error-handling)).
- "Copy diagnostics" produces a redacted bundle; the user sees exactly what will be copied.
- Log rotation with size cap; no unbounded growth.

---

## 5. Backups and exports

- Local by default; location configurable with writability check.
- Export (shareable) redacts secrets and marks `redacted: true`.
- Restoring redacted content warns that secrets must be re-entered.
- Backup retention is enforced without deleting referenced objects.
- Backups are never uploaded.

---

## 6. Exported profiles

- Secrets excluded by default ([PRF-03](./PRD.md#193-switching), [SEC-12](./PRD.md#25-security-and-privacy)).
- Export preview shows exactly which files/sections are included.
- Profile import is previewed as a diff; never auto-applied.
- Environment references are preserved as references, not expanded.

---

## 7. Command execution

- The Configurator may **test** an MCP server by launching its configured command **only** when
  the user clicks "Test" on that server — explicit action per run.
- No background execution of user-defined commands.
- Commands run without a shell when possible (argv array), to avoid injection.
- Working directory and env are shown before running.
- Output is captured with a timeout and a size cap; secrets in output are redacted.
- Warn when a command references a world-writable path or a shell interpreter
  ([MCP-04](./PRD.md#124-security)).

---

## 8. Plugins and skills

- Show the source (npm package, git, local path) before install.
- Untrusted source → explicit warning; install is never silent.
- Validate skill structure before install; list missing dependencies.
- Never modify or delete local, user-authored plugins/skills
  ([PLG-07](./PRD.md#134-custom-plugins), [SKL-05](./PRD.md#14-skills-manager)).
- No automatic updates of third-party code without user action.

---

## 9. Privacy guarantees

| Guarantee | Enforcement |
|---|---|
| No telemetry by default | No analytics SDK; network code audited in review |
| No config upload | Only outbound calls are user-initiated provider/MCP probes |
| No usage transmission | Local SQLite only ([SEC-06](./PRD.md#25-security-and-privacy)) |
| Local-first | App functions fully offline except explicit tests |
| Clear disclosure | Settings shows every category of local data stored |

Any future network feature requires: a separate design doc, explicit opt-in, a visible data
inventory, and a security review. It cannot be added as a side effect.

---

## 10. Supply chain

- Minimal dependency set; each dependency justified in the PR.
- Lockfile committed; CI installs from lockfile.
- No postinstall scripts unless unavoidable and documented.
- Dependency audit in CI (`npm audit` with a suppression list that requires justification).
- Reproducible-ish builds; publish provenance where the registry supports it.

---

## 11. Reporting a vulnerability

Do not open a public issue. Use the repository's private security advisory channel (enabled
before first release). Include version, OS, reproduction, and impact. Target response: 72 hours
to acknowledge, 30 days to a fix or a documented mitigation for high severity.

`SECURITY.md` at the repository root must exist before release
([PKG-06](./PRD.md#27-packaging-and-distribution)).

---

## 12. Security acceptance tests

These are release-blocking ([TESTING.md](./TESTING.md)):

1. A fixture containing fake secrets produces zero secret strings in: logs, history rows,
   backup manifest, exported profile, diagnostics bundle.
2. File permissions on created artifacts match §3 on each OS.
3. Removing backups capability blocks writes with a clear error.
4. Interrupt failure never exits the process.
5. Malformed config never results in a write.
6. "Copy diagnostics" output is inspected by a test for regex-defined secret shapes.
7. No network call occurs during a normal startup/edit/save flow (canary test with a blocked
   network namespace or proxy).
