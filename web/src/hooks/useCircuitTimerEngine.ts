import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  CIRCUIT_SEC_STEP,
  type CircuitConfig,
  type CircuitPhase,
  clampCircuitRounds,
  clampCircuitSeconds,
  remainingAfterPhaseSec,
  tickCircuit,
  totalDurationSec,
} from './circuitTimerMath';

const PRESETS_KEY = 'replo:circuit-timer-presets';
const DEFAULT_PRESETS: CircuitConfig[] = [
  { rounds: 8, workSec: 20, restSec: 10 },
  { rounds: 5, workSec: 180, restSec: 60 },
];
const DEFAULT_CONFIG: CircuitConfig = { rounds: 8, workSec: 45, restSec: 15 };
const TICK_MS = 200;

const clamp = (value: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, value));

function isValidPresetArray(value: unknown): value is CircuitConfig[] {
  return (
    Array.isArray(value) &&
    value.length === DEFAULT_PRESETS.length &&
    value.every(
      (p) =>
        p &&
        typeof p === 'object' &&
        typeof (p as CircuitConfig).rounds === 'number' &&
        typeof (p as CircuitConfig).workSec === 'number' &&
        typeof (p as CircuitConfig).restSec === 'number' &&
        Number.isFinite((p as CircuitConfig).rounds) &&
        Number.isFinite((p as CircuitConfig).workSec) &&
        Number.isFinite((p as CircuitConfig).restSec),
    )
  );
}

/** Load the user's saved circuit presets, falling back to defaults if absent or malformed. */
function loadPresets(): CircuitConfig[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidPresetArray(parsed)) {
        return parsed.map((p) => ({
          rounds: clampCircuitRounds(Math.round(p.rounds)),
          workSec: clampCircuitSeconds(Math.round(p.workSec)),
          restSec: clampCircuitSeconds(Math.round(p.restSec)),
        }));
      }
    }
  } catch {
    /* fall through to defaults */
  }
  return DEFAULT_PRESETS.map((p) => ({ ...p }));
}

export interface CircuitTimerEngine {
  phase: CircuitPhase;
  round: number; // 1-indexed; meaningful once phase !== 'setup'
  rounds: number;
  workSec: number;
  restSec: number;
  isRunning: boolean;
  isLocked: boolean; // true whenever phase !== 'setup' (drives tab-disable)
  displayMs: number; // current-phase remaining ms (work/rest); total duration ms at complete
  progress: number; // 0..1 fraction of the *current phase* elapsed; 1 at complete
  overallRemainingMs: number; // ms left in the whole circuit; 0 at complete
  overallProgress: number; // 0..1 fraction of the *whole circuit* elapsed
  totalDurationMs: number; // configured total, for the setup preview and complete hero
  presets: CircuitConfig[]; // length 2
  selectedPresetIndex: number; // -1 if current config matches no preset
  setRounds: (n: number) => void;
  setWorkSec: (n: number) => void;
  setRestSec: (n: number) => void;
  adjustRounds: (deltaSteps: number) => void;
  adjustWorkSec: (deltaSteps: number) => void;
  adjustRestSec: (deltaSteps: number) => void;
  selectPreset: (index: number) => void;
  adjustPreset: (
    index: number,
    field: 'rounds' | 'workSec' | 'restSec',
    deltaSteps: number,
  ) => void;
  start: () => void; // setup -> work round 1; or resumes from a paused work/rest phase
  pause: () => void;
  again: () => void; // complete -> work round 1, same config, running
  reset: () => void; // any phase -> setup, isRunning false, config retained
}

/**
 * Circuit-timer state machine backing the "Circuits" rest-timer mode: a
 * multi-round work/rest sequence (setup -> work -> rest -> work -> ... ->
 * complete), driven by a clock anchor (the end instant of the current phase)
 * rather than an incremented counter, so it stays accurate through throttled
 * tabs and machine sleep. Mirrors useRestTimerEngine's anchor/tick pattern;
 * phase-advance arithmetic itself lives in the pure circuitTimerMath module.
 * Presets persist to localStorage.
 */
export function useCircuitTimerEngine({
  onComplete,
}: { onComplete?: () => void } = {}): CircuitTimerEngine {
  const [presets, setPresets] = useState<CircuitConfig[]>(loadPresets);
  const [rounds, setRoundsState] = useState(DEFAULT_CONFIG.rounds);
  const [workSec, setWorkSecState] = useState(DEFAULT_CONFIG.workSec);
  const [restSec, setRestSecState] = useState(DEFAULT_CONFIG.restSec);

  const [phase, setPhase] = useState<CircuitPhase>('setup');
  const [round, setRound] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Anchor: the end instant of the current phase (work/rest). Null while
  // paused, in setup, or complete.
  const anchorRef = useRef<number | null>(null);
  // Remaining ms in the current phase, frozen on pause; consumed by start()
  // to recompute a fresh anchor on resume (rather than restarting the phase).
  const frozenRemainingMsRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const config: CircuitConfig = useMemo(
    () => ({ rounds, workSec, restSec }),
    [rounds, workSec, restSec],
  );
  const configRef = useRef(config);
  configRef.current = config;

  // Persist preset edits.
  useEffect(() => {
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    } catch {
      /* ignore write failures (private mode, quota) */
    }
  }, [presets]);

  // Tick from the clock while running.
  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      const anchor = anchorRef.current;
      if (anchor === null) return;
      const nowMs = Date.now();
      const next = tickCircuit(
        configRef.current,
        { phase, round, anchorMs: anchor },
        nowMs,
      );
      if (next.phase !== phase || next.round !== round) {
        setPhase(next.phase);
        setRound(next.round);
        if (next.phase === 'complete') {
          anchorRef.current = null;
          setIsRunning(false);
          onCompleteRef.current?.();
        } else {
          anchorRef.current = next.anchorMs;
        }
      }
      setNow(nowMs);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [isRunning, phase, round]);

  const start = useCallback(() => {
    if (isRunning) return;
    const nowMs = Date.now();
    if (phase === 'setup') {
      anchorRef.current = nowMs + configRef.current.workSec * 1000;
      setPhase('work');
      setRound(1);
    } else if (phase === 'work' || phase === 'rest') {
      // Resume: recompute the anchor from the frozen remaining time rather
      // than restarting the phase.
      anchorRef.current = nowMs + frozenRemainingMsRef.current;
    } else {
      // complete: use again() to restart the circuit.
      return;
    }
    setNow(nowMs);
    setIsRunning(true);
  }, [isRunning, phase]);

  const pause = useCallback(() => {
    if (!isRunning) return;
    const anchor = anchorRef.current;
    const nowMs = Date.now();
    if (anchor !== null) {
      frozenRemainingMsRef.current = Math.max(0, anchor - nowMs);
    }
    anchorRef.current = null;
    setIsRunning(false);
    setNow(nowMs);
  }, [isRunning]);

  const again = useCallback(() => {
    if (phase !== 'complete') return;
    const nowMs = Date.now();
    anchorRef.current = nowMs + configRef.current.workSec * 1000;
    frozenRemainingMsRef.current = 0;
    setPhase('work');
    setRound(1);
    setNow(nowMs);
    setIsRunning(true);
  }, [phase]);

  const reset = useCallback(() => {
    anchorRef.current = null;
    frozenRemainingMsRef.current = 0;
    setIsRunning(false);
    setPhase('setup');
    setRound(1);
  }, []);

  // Config-editing actions only ever apply during setup — matching the
  // engine's own isLocked semantics (phase !== 'setup') as defense-in-depth,
  // rather than relying solely on the UI disabling these controls.
  const setRounds = useCallback(
    (n: number) => {
      if (phase !== 'setup') return;
      setRoundsState(clampCircuitRounds(n));
    },
    [phase],
  );

  const setWorkSec = useCallback(
    (n: number) => {
      if (phase !== 'setup') return;
      setWorkSecState(clampCircuitSeconds(n));
    },
    [phase],
  );

  const setRestSec = useCallback(
    (n: number) => {
      if (phase !== 'setup') return;
      setRestSecState(clampCircuitSeconds(n));
    },
    [phase],
  );

  const adjustRounds = useCallback(
    (deltaSteps: number) => {
      if (phase !== 'setup') return;
      setRoundsState((prev) => clampCircuitRounds(prev + deltaSteps));
    },
    [phase],
  );

  const adjustWorkSec = useCallback(
    (deltaSteps: number) => {
      if (phase !== 'setup') return;
      setWorkSecState((prev) =>
        clampCircuitSeconds(prev + deltaSteps * CIRCUIT_SEC_STEP),
      );
    },
    [phase],
  );

  const adjustRestSec = useCallback(
    (deltaSteps: number) => {
      if (phase !== 'setup') return;
      setRestSecState((prev) =>
        clampCircuitSeconds(prev + deltaSteps * CIRCUIT_SEC_STEP),
      );
    },
    [phase],
  );

  const selectPreset = useCallback(
    (index: number) => {
      if (phase !== 'setup') return;
      const preset = presets[index];
      if (!preset) return;
      setRoundsState(preset.rounds);
      setWorkSecState(preset.workSec);
      setRestSecState(preset.restSec);
    },
    [phase, presets],
  );

  const adjustPreset = useCallback(
    (
      index: number,
      field: 'rounds' | 'workSec' | 'restSec',
      deltaSteps: number,
    ) => {
      if (phase !== 'setup') return;
      setPresets((prev) =>
        prev.map((p, i) => {
          if (i !== index) return p;
          if (field === 'rounds') {
            return { ...p, rounds: clampCircuitRounds(p.rounds + deltaSteps) };
          }
          return {
            ...p,
            [field]: clampCircuitSeconds(
              p[field] + deltaSteps * CIRCUIT_SEC_STEP,
            ),
          };
        }),
      );
    },
    [phase],
  );

  const selectedPresetIndex = useMemo(
    () =>
      presets.findIndex(
        (p) =>
          p.rounds === rounds && p.workSec === workSec && p.restSec === restSec,
      ),
    [presets, rounds, workSec, restSec],
  );

  const totalDurationMs = useMemo(
    () => totalDurationSec(config) * 1000,
    [config],
  );

  const { displayMs, progress, overallRemainingMs, overallProgress } =
    useMemo(() => {
      if (phase === 'setup') {
        return {
          displayMs: totalDurationMs,
          progress: 0,
          overallRemainingMs: totalDurationMs,
          overallProgress: 0,
        };
      }
      if (phase === 'complete') {
        return {
          displayMs: totalDurationMs,
          progress: 1,
          overallRemainingMs: 0,
          overallProgress: 1,
        };
      }

      const phaseDurationMs = (phase === 'work' ? workSec : restSec) * 1000;
      const remainingInPhaseMs =
        isRunning && anchorRef.current !== null
          ? Math.max(0, anchorRef.current - now)
          : frozenRemainingMsRef.current;
      const phaseProgress =
        phaseDurationMs > 0
          ? clamp(1 - remainingInPhaseMs / phaseDurationMs, 0, 1)
          : 0;
      const remainingAfterMs =
        remainingAfterPhaseSec(config, phase, round) * 1000;
      const overallRemaining = remainingAfterMs + remainingInPhaseMs;
      const overallProg =
        totalDurationMs > 0
          ? clamp(1 - overallRemaining / totalDurationMs, 0, 1)
          : 0;

      return {
        displayMs: remainingInPhaseMs,
        progress: phaseProgress,
        overallRemainingMs: overallRemaining,
        overallProgress: overallProg,
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase, round, config, workSec, restSec, now, isRunning, totalDurationMs]);

  return {
    phase,
    round,
    rounds,
    workSec,
    restSec,
    isRunning,
    isLocked: phase !== 'setup',
    displayMs,
    progress,
    overallRemainingMs,
    overallProgress,
    totalDurationMs,
    presets,
    selectedPresetIndex,
    setRounds,
    setWorkSec,
    setRestSec,
    adjustRounds,
    adjustWorkSec,
    adjustRestSec,
    selectPreset,
    adjustPreset,
    start,
    pause,
    again,
    reset,
  };
}
