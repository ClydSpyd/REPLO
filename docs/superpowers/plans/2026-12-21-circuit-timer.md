# Circuits Timer Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a third "Circuits" mode to the rest-timer modal — a round-based interval timer (work/rest repeated N times) that auto-advances through phases, matching the provided mockup.

**Architecture:** A new pure math module (`circuitTimerMath.ts`) carries the phase-advance logic so it's unit-testable without React. A new `useCircuitTimerEngine` hook wraps that math with React state, an interval, and localStorage-persisted presets — structurally separate from the existing `useRestTimerEngine` (Approach B from the design doc). New presentational components render the four circuit screens (setup/work/rest/complete) inside the existing modal shell. `RestTimerProvider` gains a 3-way `activeMode` and instantiates both engines side by side.

**Tech Stack:** React 19, TypeScript, Tailwind v4 (existing design tokens), Vitest (root-level, `web` has no tests yet — this plan adds its first).

**Spec:** `docs/superpowers/specs/2026-12-21-circuit-timer-design.md`

## Global Constraints

- Reuse the existing modal shell (header, mode tabs, outside-click, Escape, portal) in `RestTimerModal.tsx` — no parallel modal.
- Timing must use an anchor-timestamp clock (end-of-phase instant), not a decrementing tick counter, so it survives throttled tabs/sleep.
- Circuit presets persist to `localStorage` under a new key, following the existing `loadPresets`-style fallback-to-defaults pattern.
- Rounds clamp to 1–20 (step 1); work/rest seconds clamp to 15–3600 (step 15), matching the existing `PRESET_MIN_SEC`/`PRESET_MAX_SEC`/`PRESET_STEP_SEC` bounds in `useRestTimerEngine.ts`.
- Defaults: rounds = 8, work = 45s, rest = 15s. Presets: `{rounds: 8, workSec: 20, restSec: 10}` and `{rounds: 5, workSec: 180, restSec: 60}`.
- No rest phase after the final round's work phase — work on the last round transitions straight to `complete`.
- No toast/notification on work↔rest phase handoffs — only on overall completion (mirroring the existing `onComplete` callback).
- "Again" (from complete) restarts immediately into round 1 work with the same config. "Reset" (from any phase) returns to `setup`, config retained.
- Mode tabs (Timer/Stopwatch/Circuits) must stay disabled for the entire circuit lifecycle — any phase other than `setup` (i.e. `work`, `rest`, or `complete`), running or paused — unlocking only when the circuit is reset back to `setup`.
- Visual styling matches existing tokens/type classes: `--accent-primary`, `--dark-one`, `--dark-two`, `--contrast-one`, `--contrast-three`, `--text-strong`, and the `anton`/`anotation`/`space-mono` classes already used in `RestTimerModal.tsx`.
- No mockup image is checked into the repo; the "Reference mockup" section of the design doc is the source of truth for layout.

## Review Focus

- **Tab throttled/suspended across multiple phase boundaries** (laptop sleeps mid-rest, wakes up 3 rounds later): the circuit must land on the correct phase/round, not skip past `complete` or loop forever. Covered by Task 1's multi-boundary `tickCircuit` test.
- **Single-round config (`rounds: 1`)**: must go straight from `work` to `complete` with no rest ever computed. Covered by Task 1's rounds-1 test.
- **Pause mid-phase, then resume**: remaining time in the current phase must be preserved exactly, not reset to the full phase duration. Covered by Task 2's manual-exercise step (no automated hook test — see Task 2 rationale) and re-verified in Task 8's end-to-end check.
- **Malformed/missing circuit presets in localStorage** (corrupted JSON, wrong shape, or first-ever run): must fall back to the two documented defaults without throwing. Covered by Task 2.
- **Reset while paused mid-circuit**: must immediately unlock the mode tabs and return to `setup` with the rounds/work/rest config retained (not reset to app defaults). Covered by Task 8's end-to-end check.

---

## File Structure

| File | Responsibility |
|---|---|
| `web/src/hooks/circuitTimerMath.ts` (new) | Pure, timestamp-driven phase-advance math. No React. |
| `web/src/hooks/circuitTimerMath.test.ts` (new) | Unit tests for the above. |
| `web/src/hooks/useCircuitTimerEngine.ts` (new) | React hook: state, interval, localStorage presets, wraps the pure math into the `CircuitTimerEngine` interface. |
| `web/src/utils/duration-format.ts` (new) | Shared `formatClock`/`formatMinSec` helpers, extracted from `RestTimerModal.tsx` so circuit screens can reuse them. |
| `web/src/components/ui/circuit/CircuitProgressBar.tsx` (new) | Presentational segmented round-progress bar, shared by setup/work/rest/complete. |
| `web/src/components/ui/circuit/CircuitSetupScreen.tsx` (new) | Rounds/work/rest steppers, circuit-plan preview, two quick presets with inline 3-field editing. |
| `web/src/components/ui/circuit/CircuitRunScreen.tsx` (new) | Shared work/rest layout: phase badge, round indicator, countdown, "next up" line, overall progress. |
| `web/src/components/ui/circuit/CircuitCompleteScreen.tsx` (new) | Complete screen: total elapsed hero, summary line, full progress bar. |
| `web/src/components/ui/circuit/CircuitTimerBody.tsx` (new) | Switches over `engine.phase` to render the three screens above; wires Start/Pause/Again/Reset. |
| `web/src/components/ui/RestTimerModal.tsx` (modify) | Add the "Circuits" tab; render `CircuitTimerBody` when `mode === 'circuits'`; tri-state tab-lock condition; import `formatClock` from the new util instead of defining it locally. |
| `web/src/context/rest-timer.tsx` (modify) | Add 3-way `activeMode` state; instantiate `useCircuitTimerEngine` alongside the existing `useRestTimerEngine`; pass both engines + `activeMode`/`setActiveMode` to the modal. |

---

### Task 1: Circuit phase-advance math

**Files:**
- Create: `web/src/hooks/circuitTimerMath.ts`
- Test: `web/src/hooks/circuitTimerMath.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface CircuitConfig { rounds: number; workSec: number; restSec: number; }
  export type CircuitPhase = 'setup' | 'work' | 'rest' | 'complete';
  export interface CircuitTickState { phase: CircuitPhase; round: number; anchorMs: number; }

  export const CIRCUIT_ROUNDS_MIN = 1;
  export const CIRCUIT_ROUNDS_MAX = 20;
  export const CIRCUIT_SEC_MIN = 15;
  export const CIRCUIT_SEC_MAX = 3600;
  export const CIRCUIT_SEC_STEP = 15;

  export function clampCircuitRounds(n: number): number;
  export function clampCircuitSeconds(n: number): number;
  export function totalDurationSec(config: CircuitConfig): number;
  export function remainingAfterPhaseSec(config: CircuitConfig, phase: CircuitPhase, round: number): number;
  export function tickCircuit(config: CircuitConfig, state: CircuitTickState, nowMs: number): CircuitTickState;
  ```
- `tickCircuit` semantics: while `state.anchorMs <= nowMs` and `state.phase !== 'complete'`, advance once per loop iteration:
  - `work` (not final round) → `rest`, round unchanged, `anchorMs += restSec * 1000`.
  - `work` (final round, `round === config.rounds`) → `complete`, round unchanged, `anchorMs` unchanged, loop stops.
  - `rest` → `work`, `round += 1`, `anchorMs += workSec * 1000`.
  - Returns the state unchanged (same values) if `nowMs < state.anchorMs` or `state.phase === 'complete'` already.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest';
import {
  totalDurationSec,
  remainingAfterPhaseSec,
  tickCircuit,
  type CircuitConfig,
} from './circuitTimerMath';

const config: CircuitConfig = { rounds: 3, workSec: 10, restSec: 5 };

describe('totalDurationSec', () => {
  it('sums work and inter-round rest, with no trailing rest', () => {
    expect(totalDurationSec(config)).toBe(40);
  });
});

describe('remainingAfterPhaseSec', () => {
  it('counts everything strictly after the given phase', () => {
    expect(remainingAfterPhaseSec(config, 'work', 1)).toBe(30);
    expect(remainingAfterPhaseSec(config, 'rest', 1)).toBe(25);
    expect(remainingAfterPhaseSec(config, 'work', 3)).toBe(0);
  });
});

describe('tickCircuit', () => {
  it('does nothing before the phase expires', () => {
    const state = { phase: 'work' as const, round: 1, anchorMs: 10_000 };
    expect(tickCircuit(config, state, 5_000)).toEqual(state);
  });

  it('advances work to rest within the same round', () => {
    const state = { phase: 'work' as const, round: 1, anchorMs: 10_000 };
    expect(tickCircuit(config, state, 10_000)).toEqual({
      phase: 'rest',
      round: 1,
      anchorMs: 15_000,
    });
  });

  it('advances rest to the next round\'s work', () => {
    const state = { phase: 'rest' as const, round: 1, anchorMs: 15_000 };
    expect(tickCircuit(config, state, 15_000)).toEqual({
      phase: 'work',
      round: 2,
      anchorMs: 25_000,
    });
  });

  it('completes on the final round\'s work with no trailing rest', () => {
    const state = { phase: 'work' as const, round: 3, anchorMs: 40_000 };
    expect(tickCircuit(config, state, 40_000)).toEqual({
      phase: 'complete',
      round: 3,
      anchorMs: 40_000,
    });
  });

  it('skips rest entirely for a single-round circuit', () => {
    const oneRound: CircuitConfig = { rounds: 1, workSec: 10, restSec: 5 };
    const state = { phase: 'work' as const, round: 1, anchorMs: 10_000 };
    expect(tickCircuit(oneRound, state, 10_000)).toEqual({
      phase: 'complete',
      round: 1,
      anchorMs: 10_000,
    });
  });

  it('carries overshoot across several phase boundaries in one jump', () => {
    const state = { phase: 'work' as const, round: 1, anchorMs: 10_000 };
    expect(tickCircuit(config, state, 27_000)).toEqual({
      phase: 'rest',
      round: 2,
      anchorMs: 30_000,
    });
  });

  it('stays complete and does not loop forever once finished', () => {
    const state = { phase: 'complete' as const, round: 3, anchorMs: 40_000 };
    expect(tickCircuit(config, state, 999_999)).toEqual(state);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run web/src/hooks/circuitTimerMath.test.ts`
Expected: FAIL with "Cannot find module './circuitTimerMath'" (or similar — the module doesn't exist yet)

- [ ] **Step 3: Implement `circuitTimerMath.ts`**

Implement the constants, `clampCircuitRounds`/`clampCircuitSeconds` (simple min/max clamps, same shape as the existing `clamp` helper in `useRestTimerEngine.ts`), `totalDurationSec`, `remainingAfterPhaseSec`, and `tickCircuit` per the semantics above. `remainingAfterPhaseSec` is static given config/phase/round (no timestamps) — compute it by summing the known phase durations that occur after the given one, using the same work→rest→work sequencing rules as `tickCircuit`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run web/src/hooks/circuitTimerMath.test.ts`
Expected: PASS (9 tests)

- [ ] **Step 5: Commit**

```bash
git add web/src/hooks/circuitTimerMath.ts web/src/hooks/circuitTimerMath.test.ts
git commit -m "feat: add circuit timer phase-advance math"
```

---

### Task 2: Circuit timer engine hook

**Files:**
- Create: `web/src/hooks/useCircuitTimerEngine.ts`

**Interfaces:**
- Consumes: everything exported from Task 1's `circuitTimerMath.ts`.
- Produces:
  ```ts
  export interface CircuitTimerEngine {
    phase: CircuitPhase;
    round: number;          // 1-indexed; meaningful once phase !== 'setup'
    rounds: number;
    workSec: number;
    restSec: number;
    isRunning: boolean;
    isLocked: boolean;      // true whenever phase !== 'setup' (drives tab-disable)
    displayMs: number;      // current-phase remaining ms (work/rest); total duration ms at complete
    progress: number;       // 0..1 fraction of the *current phase* elapsed; 1 at complete
    overallRemainingMs: number; // ms left in the whole circuit; 0 at complete
    overallProgress: number;    // 0..1 fraction of the *whole circuit* elapsed
    totalDurationMs: number;    // configured total, for the setup preview and complete hero
    presets: CircuitConfig[];   // length 2
    selectedPresetIndex: number; // -1 if current config matches no preset
    setRounds: (n: number) => void;
    setWorkSec: (n: number) => void;
    setRestSec: (n: number) => void;
    adjustRounds: (deltaSteps: number) => void;
    adjustWorkSec: (deltaSteps: number) => void;
    adjustRestSec: (deltaSteps: number) => void;
    selectPreset: (index: number) => void;
    adjustPreset: (index: number, field: 'rounds' | 'workSec' | 'restSec', deltaSteps: number) => void;
    start: () => void;   // setup -> work round 1; or resumes from a paused work/rest phase
    pause: () => void;
    again: () => void;   // complete -> work round 1, same config, running
    reset: () => void;   // any phase -> setup, isRunning false, config retained
  }

  export function useCircuitTimerEngine(opts?: { onComplete?: () => void }): CircuitTimerEngine;
  ```

- [ ] **Step 1: Implement `useCircuitTimerEngine.ts`**

Mirror `useRestTimerEngine.ts`'s structure: a `TICK_MS = 200` interval while running, an `anchorRef` holding the live `CircuitTickState['anchorMs']` (null while paused/setup/complete), and a `displayMs`-equivalent piece of React state holding the frozen remaining-ms-in-current-phase while paused (set on `pause()`, consumed by `start()` to recompute a fresh anchor on resume — same pattern as the existing engine's `pause`/`start`). On each tick: compute `tickCircuit(config, { phase, round, anchorMs }, now)`; if the result's phase differs from the current one, update `phase`/`round`/anchor state; if the new phase is `'complete'`, stop the interval, set `isRunning` false, and call `onComplete?.()`. Compute `displayMs`, `progress`, `overallRemainingMs`, `overallProgress`, `totalDurationMs` each render from `remainingAfterPhaseSec`/`totalDurationSec` plus the live anchor/now, following the same derived-value style as `useRestTimerEngine`'s `progress` field. Persist presets under `localStorage` key `replo:circuit-timer-presets`, with the same try/catch load-with-fallback pattern as `loadPresets` in `useRestTimerEngine.ts`, defaulting to `[{rounds: 8, workSec: 20, restSec: 10}, {rounds: 5, workSec: 180, restSec: 60}]`. Default live config: `rounds: 8, workSec: 45, restSec: 15`. `again()` and `reset()` both clear `anchorRef`/stop the interval; `again()` sets `phase: 'work', round: 1, isRunning: true` with a fresh anchor; `reset()` sets `phase: 'setup', isRunning: false`.

Note: this hook has no automated test. `web` has no React-hook testing utilities installed (no `@testing-library/react`), consistent with the existing, also-untested `useRestTimerEngine.ts`. The risky phase-advance logic is isolated and tested in Task 1's pure module; this hook is verified by type-checking and by manual exercise once wired into the UI (Task 8).

- [ ] **Step 2: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 3: Commit**

```bash
git add web/src/hooks/useCircuitTimerEngine.ts
git commit -m "feat: add useCircuitTimerEngine hook"
```

---

### Task 3: Shared duration-format util

**Files:**
- Create: `web/src/utils/duration-format.ts`
- Modify: `web/src/components/ui/RestTimerModal.tsx` (remove local `formatClock`/`formatPreset`, import from the new util)

**Interfaces:**
- Produces:
  ```ts
  export function formatClock(displayMs: number, roundMode: 'ceil' | 'floor'): string; // "MM:SS"
  export function formatMinSec(seconds: number): string; // "M:SS", minutes unpadded
  ```
- Consumed by: `RestTimerModal.tsx` (existing Timer/Stopwatch UI) and Task 5/6's circuit screens.

- [ ] **Step 1: Create `duration-format.ts`**

Move the existing `formatClock` and `formatPreset` function bodies from `RestTimerModal.tsx` verbatim into this file, renaming `formatPreset` to `formatMinSec` and changing `formatClock`'s second parameter from `RestTimerMode` (`'timer' | 'stopwatch'`) to the `'ceil' | 'floor'` rounding mode it actually switches on, so the util has no dependency on the timer-specific mode type.

- [ ] **Step 2: Update `RestTimerModal.tsx`**

Delete the local `formatClock`/`formatPreset` definitions; import `formatClock`/`formatMinSec` from `../../utils/duration-format`; update call sites (`formatClock(displayMs, mode)` → `formatClock(displayMs, mode === 'stopwatch' ? 'floor' : 'ceil')`; `formatPreset(seconds)` → `formatMinSec(seconds)`).

- [ ] **Step 3: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 4: Manually smoke-check Timer/Stopwatch still render correctly**

Run: `npm run dev:web`, open the rest timer, confirm Timer and Stopwatch modes still show the clock correctly (no regression from the extraction).

- [ ] **Step 5: Commit**

```bash
git add web/src/utils/duration-format.ts web/src/components/ui/RestTimerModal.tsx
git commit -m "refactor: extract shared duration-format util from RestTimerModal"
```

---

### Task 4: Circuit progress bar component

**Files:**
- Create: `web/src/components/ui/circuit/CircuitProgressBar.tsx`

**Interfaces:**
- Consumes: nothing beyond plain props (no engine dependency — pure presentational component).
- Produces:
  ```ts
  export interface CircuitProgressBarProps {
    rounds: number;
    /** 1-indexed round currently in progress, or completed-through if phase is 'rest'/'complete'. */
    currentRound: number;
    /** 0..1 — how far through currentRound's own work+rest the circuit is (for partial segment fill). */
    currentRoundProgress: number;
    phase: CircuitPhase;
  }
  export default function CircuitProgressBar(props: CircuitProgressBarProps): JSX.Element;
  ```

- [ ] **Step 1: Implement `CircuitProgressBar.tsx`**

Render `rounds` segments in a horizontal row (flex/grid, `gap-1`, matching the mockup's thin rounded bars): segments before `currentRound` fully filled (`bg-[var(--accent-primary)]`), the segment at `currentRound` partially filled per `currentRoundProgress` (two stacked divs — a dim background bar and an accent-colored fill bar whose width is `currentRoundProgress * 100%`), and segments after `currentRound` dim/empty (`bg-[var(--dark-one)]` or similar, matching the existing progress-bar track color). When `phase === 'complete'`, render every segment fully filled.

- [ ] **Step 2: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 3: Commit**

```bash
git add web/src/components/ui/circuit/CircuitProgressBar.tsx
git commit -m "feat: add CircuitProgressBar component"
```

---

### Task 5: Circuit setup screen

**Files:**
- Create: `web/src/components/ui/circuit/CircuitSetupScreen.tsx`

**Interfaces:**
- Consumes: `CircuitTimerEngine` (Task 2), `CircuitProgressBar` (Task 4), `formatMinSec` (Task 3), `StepButton` (export it from `RestTimerModal.tsx` if not already exported — check and export if needed, since the circuit screens reuse it rather than duplicating the stepper button).
- Produces: `export default function CircuitSetupScreen({ engine }: { engine: CircuitTimerEngine }): JSX.Element;`

- [ ] **Step 1: Export `StepButton` from `RestTimerModal.tsx`**

Add `export` to the existing `StepButton` function so it can be imported by the new circuit screens instead of being duplicated.

- [ ] **Step 2: Implement `CircuitSetupScreen.tsx`**

Render: a "ROUNDS" row with `StepButton`-based −/+ controls around `engine.rounds` (calling `engine.adjustRounds`), a "WORK" row (`engine.workSec` via `formatMinSec`, `engine.adjustWorkSec`), a "REST" row (`engine.restSec`, `engine.adjustRestSec`) — labelled per the mockup ("Number of circuits", "Length of each circuit", "Between circuits"). Below that, a "CIRCUIT PLAN" section showing `formatMinSec(engine.totalDurationMs / 1000)` as the total and a `CircuitProgressBar` preview (`currentRound={1}`, `currentRoundProgress={0}`, `phase="setup"` treated as all-empty) with a small legend (work color swatch + "WORK m:ss", rest swatch + "REST m:ss", "`N` ROUNDS"). Below that, "QUICK PRESETS" with the two `engine.presets` entries rendered as buttons showing `` `${rounds} × ${formatMinSec(workSec)} / ${formatMinSec(restSec)}` ``, calling `engine.selectPreset(index)`, highlighted when `engine.selectedPresetIndex === index`; an "EDIT" toggle reveals, per preset, three small stepper groups (rounds/work/rest) calling `engine.adjustPreset(index, field, delta)` — mirror the existing preset-edit visual treatment in `RestTimerModal.tsx` (bordered box, `StepButton`s either side of the value) but with three stacked value groups instead of one.

- [ ] **Step 3: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 4: Commit**

```bash
git add web/src/components/ui/RestTimerModal.tsx web/src/components/ui/circuit/CircuitSetupScreen.tsx
git commit -m "feat: add circuit setup screen"
```

---

### Task 6: Circuit work/rest run screen and complete screen

**Files:**
- Create: `web/src/components/ui/circuit/CircuitRunScreen.tsx`
- Create: `web/src/components/ui/circuit/CircuitCompleteScreen.tsx`

**Interfaces:**
- Consumes: `CircuitTimerEngine` (Task 2), `CircuitProgressBar` (Task 4), `formatClock`/`formatMinSec` (Task 3).
- Produces:
  ```ts
  export default function CircuitRunScreen({ engine }: { engine: CircuitTimerEngine }): JSX.Element; // phase 'work' | 'rest'
  export default function CircuitCompleteScreen({ engine }: { engine: CircuitTimerEngine }): JSX.Element; // phase 'complete'
  ```

- [ ] **Step 1: Implement `CircuitRunScreen.tsx`**

Render a phase badge (filled pill reading "WORK" when `engine.phase === 'work'`, outline pill reading "REST" when `'rest'`), "ROUND `engine.round` / `engine.rounds`", the big countdown via `formatClock(engine.displayMs, 'ceil')`, a single-phase progress bar (`width: ${engine.progress * 100}%`, same track/fill classes as the existing Timer progress bar), a "NEXT ·" line (when `phase === 'work'`: `` `NEXT · REST ${formatMinSec(engine.restSec)}` ``, unless it's the final round in which case render "NEXT · COMPLETE" or omit — follow the no-trailing-rest rule; when `phase === 'rest'`: `` `NEXT · ROUND ${engine.round + 1} · WORK ${formatMinSec(engine.workSec)}` ``), a "PROGRESS" row with `` `${formatClock(engine.overallRemainingMs, 'ceil')} LEFT` `` and a `CircuitProgressBar` fed from `engine.round`/`engine.progress`/`engine.phase`.

- [ ] **Step 2: Implement `CircuitCompleteScreen.tsx`**

Render a "COMPLETE" badge, "ROUND `engine.rounds` / `engine.rounds`", the total elapsed hero via `formatClock(engine.displayMs, 'floor')`, a full `CircuitProgressBar` (`phase="complete"`), and a summary line `` `${engine.rounds} ROUNDS IN ${formatMinSec(engine.totalDurationMs / 1000)}` ``.

- [ ] **Step 3: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 4: Commit**

```bash
git add web/src/components/ui/circuit/CircuitRunScreen.tsx web/src/components/ui/circuit/CircuitCompleteScreen.tsx
git commit -m "feat: add circuit run and complete screens"
```

---

### Task 7: Circuit timer body (phase switch + actions)

**Files:**
- Create: `web/src/components/ui/circuit/CircuitTimerBody.tsx`

**Interfaces:**
- Consumes: `CircuitTimerEngine` (Task 2), `CircuitSetupScreen`/`CircuitRunScreen`/`CircuitCompleteScreen` (Tasks 5–6).
- Produces: `export default function CircuitTimerBody({ engine }: { engine: CircuitTimerEngine }): JSX.Element;`

- [ ] **Step 1: Implement `CircuitTimerBody.tsx`**

Switch on `engine.phase`: `'setup'` → `<CircuitSetupScreen engine={engine} />` with a "Start" action button (reusing the existing action-button classes from `RestTimerModal.tsx`) calling `engine.start()`, disabled when `engine.workSec <= 0` (shouldn't happen given clamping, but keep the same `disabled` guard style as the existing `canStart` check); `'work' | 'rest'` → `<CircuitRunScreen engine={engine} />` with Pause/Resume (toggle on `engine.isRunning`, calling `engine.pause`/`engine.start`) and Reset (`engine.reset`) actions; `'complete'` → `<CircuitCompleteScreen engine={engine} />` with Again (`engine.again`) and Reset (`engine.reset`) actions.

- [ ] **Step 2: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 3: Commit**

```bash
git add web/src/components/ui/circuit/CircuitTimerBody.tsx
git commit -m "feat: add CircuitTimerBody phase switch"
```

---

### Task 8: Wire Circuits into the modal and provider

**Files:**
- Modify: `web/src/components/ui/RestTimerModal.tsx`
- Modify: `web/src/context/rest-timer.tsx`

**Interfaces:**
- Consumes: `useCircuitTimerEngine`/`CircuitTimerEngine` (Task 2), `CircuitTimerBody` (Task 7).
- Produces: a working "Circuits" tab in the running app. (Nothing downstream depends on this task — it's the integration point.)

- [ ] **Step 1: Update `rest-timer.tsx`**

Replace the single `isOpen` + `engine` shape with: `activeMode` state (`'timer' | 'stopwatch' | 'circuits'`, default `'timer'`), the existing `timerEngine = useRestTimerEngine(...)` call unchanged, a new `circuitEngine = useCircuitTimerEngine({ onComplete: () => info('Circuit complete', 'Nice work.') })`, and a `setActiveMode` function that: sets `activeMode`, and — only when the target is `'timer'` or `'stopwatch'` — also calls `timerEngine.setMode(target)` (keeping `useRestTimerEngine.ts` itself untouched). Pass `activeMode`, `setActiveMode`, `timerEngine`, `circuitEngine` down as props to `RestTimerModal` in place of the old single `engine` prop.

- [ ] **Step 2: Update `RestTimerModal.tsx`**

Accept the new props (`activeMode`, `setActiveMode`, `timerEngine`, `circuitEngine`) in place of `engine`. Add a third `ModeTab` ("CIRCUITS", using an icon such as `LuRepeat`/`FaSync` from the already-installed `react-icons` set). Compute the tab-disable condition as: `timerEngine.isRunning || circuitEngine.isLocked` (so the whole tab row locks during a run in any mode, and specifically stays locked for the entire circuit lifecycle per `isLocked`). Render `CircuitTimerBody` when `activeMode === 'circuits'`; otherwise keep the existing Timer/Stopwatch body (duration editor, progress bar, presets, Pause/Start + Reset actions) driven by `timerEngine`, gated on `activeMode !== 'circuits'`.

- [ ] **Step 3: Type-check**

Run: `npm run build -w @replo/web`
Expected: compiles with no new type errors

- [ ] **Step 4: Manual end-to-end check**

Run: `npm run dev:web`, open the rest timer modal, select the Circuits tab, and verify:
  - Setup screen shows defaults (8 rounds, 0:45 work, 0:15 rest) and the two presets; adjusting a value and tapping Start moves to the work phase with mode tabs now disabled.
  - Letting a short test config (lower the values first) run through confirms work→rest→work auto-advance with no toast on handoffs, and reaching the final round skips the trailing rest and lands on the complete screen.
  - Pausing mid-phase and resuming preserves the remaining time (Review Focus item).
  - Hitting Reset mid-circuit returns to setup with the tabs immediately unlocked and the configured rounds/work/rest retained (Review Focus item).
  - "Again" from the complete screen restarts at round 1 work immediately.
  - Closing the modal mid-circuit and reopening it shows the circuit still running/paused where it was left.

- [ ] **Step 5: Commit**

```bash
git add web/src/components/ui/RestTimerModal.tsx web/src/context/rest-timer.tsx
git commit -m "feat: wire Circuits mode into the rest timer modal"
```

---

## Self-Review Notes

- **Spec coverage:** setup screen (Task 5), work/rest/complete screens (Task 6), auto-advance + no-trailing-rest + no-toast-on-handoff (Tasks 1–2), presets (Task 2/5), Again/Reset semantics (Tasks 2/7), tab-lock-for-entire-lifecycle (Task 8), anchor-timestamp timing (Task 1) — all covered.
- **Type consistency:** `CircuitTimerEngine` fields/method names are defined once in Task 2 and referenced identically by name in Tasks 5–8; `CircuitPhase`/`CircuitConfig` flow from Task 1 through every later task unchanged.
- **Proportion:** task bodies carry signatures, exact constants, and test code rather than full component implementations; prose steps describe behavior the signature doesn't already fix (e.g. exact badge/label text, which fields feed which UI row) without writing the JSX itself.
