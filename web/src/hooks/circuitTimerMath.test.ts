import { describe, it, expect } from 'vitest';
import {
  totalDurationSec,
  remainingAfterPhaseSec,
  tickCircuit,
  clampCircuitRounds,
  clampCircuitSeconds,
  type CircuitConfig,
} from './circuitTimerMath';

const config: CircuitConfig = { rounds: 3, workSec: 10, restSec: 5 };

describe('clampCircuitRounds', () => {
  it('passes through a value within range unchanged', () => {
    expect(clampCircuitRounds(5)).toBe(5);
  });

  it('clamps a value below the minimum up to the minimum', () => {
    expect(clampCircuitRounds(0)).toBe(1);
  });

  it('clamps a value above the maximum down to the maximum', () => {
    expect(clampCircuitRounds(25)).toBe(20);
  });
});

describe('clampCircuitSeconds', () => {
  it('passes through a value within range unchanged, with no step-rounding', () => {
    expect(clampCircuitSeconds(20)).toBe(20);
  });

  it('clamps a value below the minimum up to the minimum', () => {
    expect(clampCircuitSeconds(5)).toBe(15);
  });

  it('clamps a value above the maximum down to the maximum', () => {
    expect(clampCircuitSeconds(5000)).toBe(3600);
  });
});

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
