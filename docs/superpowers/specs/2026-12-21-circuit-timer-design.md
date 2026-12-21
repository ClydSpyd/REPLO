# Circuits mode for the rest timer

## Intent and why

The rest-timer modal already supports a countdown `Timer` and a count-up
`Stopwatch`, both single-phase. This adds a third mode, `Circuits`: a
round-based interval timer (work/rest repeated N times) for circuit-style
training, matching the provided mockup (setup → work → rest → ... →
complete).

## Goals

- A `Circuits` tab alongside `Timer` and `Stopwatch` in the existing rest-timer
  modal, sharing its chrome (header, outside-click, Escape-to-close, portal).
- Configure rounds, work duration, and rest duration, with two persisted quick
  presets in the shape `rounds × work / rest`.
- Once started, auto-advance through phases without user input: `work` →
  `rest` → `work` → ... → `complete`, with no rest after the final round.
- A running circuit keeps advancing in the background when the modal is
  closed, consistent with Timer/Stopwatch today.
- "Again" on the complete screen restarts immediately into round 1 work with
  the same settings. "Reset" returns to the setup screen.
- No toast/notification on phase handoffs (work→rest, rest→work) — only
  silent auto-advance. (Whether overall-completion keeps today's toast is an
  implementation detail, not a goal — see "Left to the builder".)

## Non-goals

- Audio/vibration cues on phase transitions.
- Editing presets' rounds/work/rest via anything other than inline steppers
  (no modal-within-modal, no freeform text entry for presets).
- Changing Timer/Stopwatch behavior.

## Anti-goals

- Circuits mode drifting out of sync with wall-clock time (the existing
  engine avoids this with an anchor-timestamp clock instead of a decrementing
  counter; Circuits must do the same).
- A circuit silently losing its place (round/phase) if the modal is closed
  and reopened mid-run.

## Constraints

- Must reuse the existing modal shell (`RestTimerModal`'s header, mode tabs,
  outside-click, Escape handling, portal) rather than introducing a parallel
  modal.
- Must follow the project's existing patterns: anchor-timestamp timing,
  localStorage-persisted presets, Tailwind utility classes and existing
  design tokens (`--accent-primary`, `--dark-one`, `--dark-two`,
  `--contrast-one`, `--contrast-three`, `--text-strong`, `anton`/`anotation`/
  `space-mono` type classes) matching the look of Timer/Stopwatch.

## Approaches considered

**A — extend `useRestTimerEngine` in place.** Add `'circuits'` to the mode
union and layer round/phase state onto the same hook and anchor clock. One
engine, one interface. Rejected: the hook already covers two distinct
concerns; circuits adds phase sequencing, round tracking, and a different
preset shape, which would make the single return type noisy for
Timer/Stopwatch consumers and push a lot of `mode === 'circuits'` branching
into what's meant to be a generic countdown engine.

**B — a separate `useCircuitTimerEngine` hook, same modal shell.** The
provider holds both engines and keeps only one "live" per the active mode;
the modal keeps its shared chrome but renders circuit-specific body markup
driven by the circuit engine's own state shape. **Chosen.** The circuits
screens (setup/work/rest/complete) are structurally different enough from
the single-screen Timer/Stopwatch view that a dedicated hook and dedicated
body component keep each concern focused, at the cost of the provider
coordinating which engine is "active" when the mode switches.

**C — fully separate engine and modal.** Rejected outright: the mockup shows
one shared modal with a third tab, not a parallel UI; this would duplicate
chrome that's otherwise identical across modes.

## Decisions made with the human partner

- Architecture: Approach B.
- "Again" (on complete) restarts immediately into round 1 work, same
  settings. "Reset" returns to the setup screen.
- No toast on phase handoffs; only silent auto-advance between work and rest.
- Mode tabs (Timer/Stopwatch/Circuits) stay locked for the entire lifecycle
  of a circuit — any phase other than `'setup'` (i.e. `'work'`, `'rest'`, or
  `'complete'`), running or paused — not just while actively ticking. They
  unlock again only once the circuit is reset back to `'setup'`. This is
  stricter than today's
  Timer/Stopwatch tab-disable (which only locks while `isRunning`), because a
  paused circuit mid-round has far more state worth protecting than a single
  paused duration.

## Reference mockup

The four screens (setup / work phase / rest phase / complete) this doc
describes were supplied as a single reference image showing, left to right:
a "Circuits - setup" panel with Rounds/Work/Rest steppers, a circuit-plan
segmented bar with total duration, and two quick presets (`8 × 0:20 / 0:10`,
`5 × 3:00 / 1:00`); a "Circuits - work phase" panel mid-run (filled "WORK"
badge, "ROUND 3 / 8", countdown, single-phase progress bar, "NEXT · REST
0:15", and an overall segmented progress bar with a "X:XX LEFT" label);
a "Circuits - rest phase" panel (outline "REST" badge, "NEXT · ROUND 4 ·
WORK 0:45"); and a "Circuits - complete" panel ("COMPLETE" badge, "ROUND 8 /
8", total elapsed as the hero number, "8 ROUNDS IN 7:45", full progress bar,
Again/Reset actions). The builder should treat this description, plus the
Goals/Constraints above, as the target — the underlying image file isn't
checked into the repo, so ask if a pixel-level reference is needed beyond
this description.

## What's left to the builder

- **Engine shape** (`useCircuitTimerEngine`): phase (`'setup' | 'work' |
  'rest' | 'complete'`), current round (1-indexed), rounds/workSec/restSec
  config, displayMs for the active phase, overall elapsed, start/pause/reset,
  config setters (rounds/work/rest with steppers matching existing
  `PRESET_STEP_SEC`-style increments — 1 for rounds, 15s for work/rest),
  preset select/adjust. Use the same anchor-timestamp technique as
  `useRestTimerEngine` (anchor = end-of-current-phase instant) so phase
  transitions are computed from wall-clock time, not a tick counter — this
  also means a phase boundary crossed while the tab was throttled is caught
  on the next tick instead of drifting.
- **Phase transition timing**: on each tick, if `now >= anchor`, advance:
  work → rest (if more rounds remain) → next round's work, or work → complete
  (on the final round, per the "no rest after final round" goal). Carry over
  the remainder, if any, rather than losing time, matching the "accurate
  through throttled tabs" intent — a simple reasonable approach is acceptable
  here since circuit phases are typically tens of seconds, not sub-second
  precision.
- **Whether completion still fires `onComplete`/toast**: the existing
  `onComplete` callback (used for the "Rest complete" toast) is reused by
  `useRestTimerEngine` today; decide whether `useCircuitTimerEngine` accepts
  the same callback for end-of-circuit (consistent with Timer's completion
  behavior) while explicitly not calling it on intermediate phase handoffs,
  per the stated goal.
- **Provider coordination**: `RestTimerProvider` instantiates both engines.
  Switching mode via the tabs still stops/resets whichever engine isn't the
  new active one for Timer/Stopwatch (mirroring today's `setMode` behavior).
  Circuits is a special case per the decision above: the tab row must stay
  disabled for the whole circuit lifecycle (any phase other than `'setup'`
  or `'complete'`), paused or running, and only unlock once the circuit is
  reset back to `'setup'`. `useCircuitTimerEngine` needs to expose a signal
  for this (e.g. `phase !== 'setup'`, or an explicit `isLocked`/`hasProgress`
  flag) that the modal's tab-disable condition reads in addition to the
  existing `isRunning` check used for Timer/Stopwatch.
- **Persisted preset shape**: new localStorage key (e.g.
  `replo:circuit-timer-presets`), storing `{ rounds, workSec, restSec }[]`
  with 2 entries, defaulting to the mockup's `8 × 0:20 / 0:10` and
  `5 × 3:00 / 1:00`, following the same load-with-fallback-to-defaults
  pattern as `loadPresets`.
- **Round bounds**: rounds step by 1, clamped to 1–20 (no stated product
  requirement beyond typical circuit-training counts; revisit if a Tabata-style
  higher cap is needed later).
- **Setup screen**: rounds/work/rest steppers (reuse `StepButton`), a
  "circuit plan" segmented bar + total duration readout, and the two quick
  presets with an "Edit" toggle. Editing a preset here needs 3 adjustable
  values (rounds, work, rest) rather than the single value the existing
  preset editor handles — build a 3-field inline editor for this, styled
  consistently with the existing preset-edit affordance.
- **Work/Rest screens**: phase badge (filled "WORK" / outline "REST"), round
  `X / Y` indicator, large countdown clock (reuse `formatClock`-style
  formatting), single-phase progress bar, a "next up" line (`NEXT · REST
  0:15` or `NEXT · ROUND N · WORK M:SS`), and an overall segmented
  progress bar across all rounds with a "label that reads as e.g. `5:10
  LEFT`, plus Pause/Reset actions (reusing existing Pause/Resume/Reset
  button styles).
- **Complete screen**: "COMPLETE" badge, final round count, total elapsed
  time as the hero, a full progress bar, "N ROUNDS IN M:SS" summary line, and
  Again/Reset actions.
- **Segmented round-progress bar**: a small new presentational component
  shared between setup (plan preview), work/rest (live progress), and
  complete (final state) — exact visual treatment (per-round work+rest
  sub-segments, color states for completed/current/upcoming) is a UI
  judgment call, matching the mockup's look using existing tokens.
- Component/file naming (e.g. `useCircuitTimerEngine.ts`,
  `CircuitTimerBody.tsx` or similar) and exact prop boundaries between the
  modal shell and the circuits body.
- Test coverage for the new engine's phase-advance logic (work→rest→next
  round→...→complete, no trailing rest, pause/resume preserving remaining
  time, preset persistence).
