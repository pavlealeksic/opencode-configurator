# Smart Interrupt

**Status:** Unverified — depends on Q-05 and the `input.intercept` capability.
**Requirements:** [PRD §11](./PRD.md#11-smart-interrupt)
**Related:** [RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md) · [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md)

Smart Interrupt makes Ctrl+C predictable: it interrupts work when work is happening, and it
guards against accidental exit when nothing is happening. It is a standalone module, but its
behavior depends entirely on what input/runtime events OpenCode actually exposes.

> **If OpenCode cannot deliver the required event or control signal, Smart Interrupt is
> `unsupported` and the UI says so.** It is never simulated by sending signals to a process we
> do not own.

---

## 1. Behavior

### 1.1 While a task is running

```text
Ctrl+C
  → interrupt the active task
  → application stays open
  → prompt/input state preserved per config
  → agent(s) transition to interrupted once acknowledged
```

### 1.2 While idle

Two configurable models:

**Confirm mode**
```text
Ctrl+C → "Exit OpenCode Configurator? [y/N]" → y exits, anything else cancels
```

**Double-press mode**
```text
Ctrl+C → arm a window (default 2s) + subtle hint "press again to exit"
Ctrl+C within window → exit
window expires → disarm silently
```

### 1.3 Mixed / multiple agents

| Situation | Default |
|---|---|
| One agent running | interrupt it |
| Several running | interrupt the focused agent; offer "interrupt all" in the hint |
| Agent waiting on tool | treat as running (interrupt allowed) |
| Streaming output | interrupt the producing agent |
| No agent, but a prompt is partially typed | first Ctrl+C does **not** clear input; it arms exit (preserving text) |

---

## 2. State machine

The module is a small explicit state machine so behavior is testable without a terminal.

```text
                 ┌──────────────┐
   idle event ──►│    IDLE      │
                 └──────┬───────┘
        Ctrl+C          │
        ┌───────────────┴────────────────┐
        ▼                                ▼
 ┌─────────────┐                  ┌─────────────┐
 │ EXIT_ARMED  │  timeout         │ INTERRUPTING│
 │ (hint shown)│◄───────┐         │ (task live) │
 └──────┬──────┘        │         └──────┬──────┘
        │ Ctrl+C        │                │ ack
        ▼               │                ▼
 ┌─────────────┐        │         ┌─────────────┐
 │   EXITING   │        │         │  INTERRUPTED│
 └─────────────┘        │         └──────┬──────┘
                        │                │ back to idle
                        └────────────────┘
```

Transitions:

| From | Event | To | Effect |
|---|---|---|---|
| IDLE | Ctrl+C, task active | INTERRUPTING | send interrupt |
| IDLE | Ctrl+C, no task, confirm mode | EXIT_ARMED | show confirm dialog |
| IDLE | Ctrl+C, no task, double mode | EXIT_ARMED | show hint, start timer |
| EXIT_ARMED | Ctrl+C within window | EXITING | graceful exit |
| EXIT_ARMED | timeout / other key | IDLE | hint cleared |
| INTERRUPTING | ack | INTERRUPTED | status update |
| INTERRUPTING | failure | IDLE | show "could not interrupt" |
| INTERRUPTED | next prompt | IDLE | ready |

The machine is pure and unit-tested with a fake clock. The runtime adapter only supplies
`taskActive`, `sendInterrupt()` and `ack` observations.

---

## 3. Configuration

| Key | Type | Default | Notes |
|---|---|---|---|
| `enabled` | bool | true | requires capability; otherwise forced off |
| `runningBehavior` | `interrupt-focused` \| `interrupt-all` \| `ask` | `interrupt-focused` | |
| `idleBehavior` | `confirm` \| `double-press` | `confirm` | |
| `doublePressMs` | int | 2000 | 300–10000 |
| `confirmation` | `dialog` \| `inline-hint` | `dialog` | |
| `exitChord` | chord | `ctrl+c` | must not collide with interrupt |
| `interruptChord` | chord | `ctrl+c` | |
| `perAgentInterrupt` | bool | false | only if capability supports it |
| `interruptAllChord` | chord | `ctrl+shift+c` (if reportable) | |
| `preserveInput` | bool | true | never clear typed text implicitly |
| `customChords` | map | `{}` | validated against conflicts |

Validation: chords must be expressible on all target terminals; the editor warns when a chosen
chord is commonly intercepted by the terminal emulator.

---

## 4. Presets

Behavioral bundles only ([INT-02](./PRD.md#113-presets)):

| Preset | Running | Idle | Double window |
|---|---|---|---|
| Claude Code-inspired | interrupt focused | double-press | 2 s |
| Codex-inspired | interrupt focused | confirm dialog | — |
| Traditional terminal | interrupt focused | immediate exit | — |
| Single interrupt | interrupt or exit | immediate exit | — |
| Custom | user-defined | user-defined | user-defined |

Presets carry **no affiliation claim**; the UI labels them "inspired by".

---

## 5. Edge cases

| Case | Required behavior |
|---|---|
| Ctrl+C while tool running | interrupt if supported; otherwise show "tool in progress — cannot interrupt" |
| Ctrl+C while agent waiting | treat as active (interrupt) |
| Ctrl+C with multiple agents | focused agent by default; hint offers all |
| Ctrl+C during streaming | interrupt producer; do not corrupt the view |
| Rapid repeated presses | debounce; a third press in EXIT_ARMED never double-exits |
| Focus lost / regained | armed state expires with the window; never exit on refocus |
| Unsupported runtime state | no-op + explanatory notice |
| Interrupt request fails | stay open, report failure, reset to IDLE ([INT-03](./PRD.md#114-edge-cases)) |
| Ctrl+C in a modal/form | cancels the modal (local), not the app, unless form is dirty → confirm |
| Ctrl+C in raw editor with unsaved changes | confirm discard, never exit |
| App shutdown requested externally (SIGTERM) | graceful save/backup, independent of Smart Interrupt |

---

## 6. What we cannot do (and will say so)

| Desired | Why not | Instead |
|---|---|---|
| Interrupt a single agent | runtime only supports session-level | offer session interrupt with warning |
| Pause / resume | no documented API | hide, or disable with reason |
| Guarantee interrupt delivery | fire-and-forget API | "requested" → await ack → "unconfirmed" |
| Detect "task running" | no state signal | rely on event-derived status; otherwise Smart Interrupt disabled |

---

## 7. Integration boundary

Smart Interrupt does **not**:

- Send OS signals to processes it did not start.
- Kill child processes.
- Read the terminal's raw input outside the supported input path.
- Patch OpenCode internals.

It consumes:
- `capability: input.intercept`
- `capability: runtime.agent.interrupt` (or session-scoped equivalent)
- task activity from the event model ([RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md))

---

## 8. Tests

| Test | Asserts |
|---|---|
| idle + confirm | no exit until confirm |
| idle + double-press | exit only within window |
| idle + expired window | second press later arms again, no exit |
| running + ctrl+c | interrupt sent, app alive |
| running + failed interrupt | notice shown, state reset |
| multiple agents | focused interrupted only |
| dirty form | confirm before discard |
| unsupported capability | module disabled + explanation |
| conflict with keybinding | validation error surfaced |
| 100 rapid presses | no double-exit, no crash |

All run against the state machine with a fake runtime, plus one end-to-end test per supported
platform in Phase 4.
