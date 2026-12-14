# Runtime Monitoring, Subagents & Usage

**Status:** Verified on OpenCode 2.5.1 for sessions, hierarchy, SSE events, session interrupt, model/agent switch and usage. Tool-call streaming and retry are not built.
**Requirements:** [PRD §10](./PRD.md#10-subagent-dashboard) · [PRD §20](./PRD.md#20-usage-and-analytics)
**Related:** [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md) · [SMART-INTERRUPT.md](./SMART-INTERRUPT.md) · [ARCHITECTURE.md §5](./ARCHITECTURE.md#5-key-flows)

This is the product's differentiator: making multi-agent execution legible. It is also the
area most likely to be partially supported by a given OpenCode version, so the design is built
around **honest partial states** rather than completeness claims.

---

## 1. What we will and will not show

| We show | We do not show |
|---|---|
| Sessions the runtime reports | Sessions inferred from files or logs |
| Agent status the runtime emits | Status guessed from silence |
| Parent/child links the runtime provides | Links inferred from names or timing |
| Token/cost values with provenance | "Approximate" costs presented as billing |
| Tool activity that is exposed | Tool calls reconstructed from output text |

The single rule: **if we cannot observe it, we say we cannot observe it.**

---

## 2. Data model

```ts
interface SessionView {
  id: string;
  startedAt: string;
  endedAt?: string;
  status: SessionStatus;
  agents: AgentView[];
  observedAt: string;        // when we last had truth
  stale: boolean;            // gap or disconnect
  completeness: "complete" | "partial" | "unknown";
}

interface AgentView {
  id: string;
  sessionId: string;
  parentId?: string;         // provided by runtime only
  name: string;
  model?: string;
  status: AgentStatus;
  startedAt: string;
  endedAt?: string;
  lastActivityAt?: string;
  task?: string;
  lastOutput?: string;       // tail, bounded
  error?: { message: string; at: string };
  retries?: number;
  usage?: AgentUsage;
}

type SessionStatus = "active" | "idle" | "ended" | "unknown";
type AgentStatus =
  | "idle" | "running" | "waiting" | "completed" | "failed" | "interrupted" | "unknown";
```

`observedAt`, `stale` and `completeness` are first-class because a dashboard that silently
shows stale data is worse than one that admits it.

---

## 3. Status semantics

Mapped from runtime signals only ([SUB-01/02](./PRD.md#103-status)):

| Status | Requires evidence of |
|---|---|
| `running` | an active execution signal (streaming, tool active, explicit state) |
| `waiting` | explicit wait state (e.g., awaiting user/tool) |
| `idle` | exists but no active execution signal *and* runtime says idle |
| `completed` | explicit completion event |
| `failed` | explicit error/failure event |
| `interrupted` | explicit interruption acknowledgment |
| `unknown` | anything else |

**Silence is not evidence.** No event for N seconds moves an agent to `unknown` (with
`stale`), never to `completed`.

---

## 4. Hierarchy

```text
Session 01H...
├─ build            (running, 12s)
│  ├─ frontend      (running, 8s)   parent: build
│  └─ backend       (waiting, 8s)
└─ review           (completed)
   └─ security      (completed)
```

- Built from `parentId` supplied by the runtime ([SUB-04](./PRD.md#105-controls-only-where-the-runtime-supports-them), [PRD §10.2](./PRD.md#102-hierarchy)).
- Orphans (parent missing) are shown at session root with an `orphan` marker.
- Cycles are detected and broken defensively (render error, never infinite loop).
- If the runtime exposes no parent linkage → flat list with an explicit banner: "hierarchy
  unavailable on this OpenCode version".
- Sorting: running first, then waiting, then by start time; stable.

---

## 5. Screens

### 5.1 Overview

- Session list (active first) → expand to agent tree.
- Header: live/partial/disconnected indicator + `observedAt`.
- Footer: counts by status.
- Empty: "No active sessions" with "Open OpenCode" hint if launch is supported.

### 5.2 Agent detail

Tabs: **Overview** (metadata, model, timing) · **Output** (bounded tail, follow toggle) ·
**Activity** (tool start/end where exposed) · **Errors** · **Usage** · **Actions**.

### 5.3 Activity history

Filter by agent, session, kind, date. Persisted events only (no streams). Bounded retention
([USE-05](./PRD.md#205-storage)).

### 5.4 Live updates

Per [OPENCODE-INTEGRATION.md §6](./OPENCODE-INTEGRATION.md#6-runtime-event-integration):
normalize → dedupe → order → reduce → coalesced render. UI never re-renders per token; output
panes update per frame with a tail cap.

---

## 6. Controls

Only what the runtime verifies ([SUB-03/05](./PRD.md#105-controls-only-where-the-runtime-supports-them)):

| Control | Gate | Behavior |
|---|---|---|
| Interrupt agent | `runtime.agent.interrupt` + scope=agent | Confirm if task is long; optimistic UI with ack |
| Interrupt group | same, scope=session | Confirm; lists agents affected |
| Interrupt all | `input.intercept` or session control | Double-confirm (high risk) |
| Retry task | `runtime.agent.retry` | Only on `failed`; previews the retry |
| Open session | any session source | Navigates/switches if supported |
| Navigate | always (local) | Moves selection; no runtime call |
| Pause / resume / reassign / live model switch | documented API only | Otherwise disabled with reason |

Unsupported controls are **rendered disabled with a reason**, not hidden, so users learn the
boundary ([PRD §10.5](./PRD.md#105-controls-only-where-the-runtime-supports-them)).

### 6.1 Interrupt failure handling

- No exit, no crash, no retry-by-kill ([INT-03](./PRD.md#114-edge-cases)).
- Show "interrupt requested — waiting for acknowledgment", then either confirmed or
  "could not interrupt; agent may still be running".
- Never mark an agent `interrupted` until acknowledged.

---

## 7. Usage and analytics

Data sources, in order of trust:

1. **Provider-reported cost** (authoritative).
2. **Calculated** from reported tokens × known pricing for the exact model/date.
3. **Estimated** from partial data.
4. **Unknown**.

`cost_source` is stored and displayed for every record
([USE-01/02](./PRD.md#203-cost-quality)). The UI never sums mixed-provenance costs into one
"total cost" without labeling the mix.

### 7.1 Record

```ts
interface UsageRecord {
  ts: string;
  sessionId?: string;
  agentId?: string;
  provider?: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  cost?: number;
  costSource: "reported" | "calculated" | "estimated" | "unknown";
  durationMs?: number;
}
```

### 7.2 Views

- Overview: tokens, requests, duration, cost (by provenance) over a range.
- Breakdown: provider / model / agent / session / date.
- Performance: completion rate, failures, interruptions, retries, model distribution.
- All views state their data coverage window; empty coverage ≠ zero usage.

### 7.3 Storage and retention

- SQLite locally ([ARCH-13](./PRD.md#236-persistence)); collection can be disabled
  ([USE-04/05](./PRD.md#205-storage)).
- Retention default 90 days, configurable; pruning is visible in Settings.
- No transmission anywhere ([SEC-06](./PRD.md#25-security-and-privacy)).
- Export is local file only.

### 7.4 Pricing metadata

- Pricing comes from a provider/metadata source when available; never hardcoded ([MOD-11](./PRD.md#84-openrouter-support)).
- Pricing is date-sensitive; records store the pricing snapshot used, or `unknown`.
- Subscription plans are never modeled as cost.

---

## 8. Resilience requirements

From [ARCH-12](./PRD.md#235-runtime-monitoring-services) and
[SUB-06…08](./PRD.md#106-live-updates):

| Condition | Required behavior |
|---|---|
| Disconnect | Banner; state marked stale; reconnect with backoff; resync on reconnect |
| Missed events | Gap detection → snapshot; no replay assumption |
| Duplicate events | Dropped by identity; counted |
| Unknown events | Counted; surfaced in Diagnostics; not rendered as data |
| Process death | Sessions ended if confirmable; else `unknown` + banner |
| Storm (100 agents) | Batched frames, virtualized tree, bounded per-agent buffers |
| Memory pressure | Cap output tails, activity ring buffer, LRU sessions |
| Slow consumer | Drop output chunks, never lifecycle events |
| Malformed payload | Reject event, log redacted, continue |

---

## 9. What "no fake runtime data" means concretely

- No placeholder agents.
- No invented durations (show "—").
- No status derived from time since last event.
- No cost when tokens are unknown.
- No hierarchy without `parentId`.
- No "online" badge without a live subscription.
- No completion inferred from a closed stream.

These are test-enforced in the runtime safety suite ([TESTING.md](./TESTING.md)).

---

## 10. Phase plan

| Phase | Deliverable |
|---|---|
| 4a | Session/agent list from a verified source; status + timing; no controls |
| 4b | Hierarchy when supported; detail tabs; output tail |
| 4c | Verified controls (interrupt/retry) with confirmation |
| 5 | Usage collection, cost provenance, performance views, retention |
