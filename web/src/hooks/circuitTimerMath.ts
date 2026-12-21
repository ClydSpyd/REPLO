export const CIRCUIT_ROUNDS_MIN = 1;
export const CIRCUIT_ROUNDS_MAX = 20;
export const CIRCUIT_SEC_MIN = 15;
export const CIRCUIT_SEC_MAX = 3600;
export const CIRCUIT_SEC_STEP = 15;

export interface CircuitConfig {
  rounds: number;
  workSec: number;
  restSec: number;
}

export type CircuitPhase = 'setup' | 'work' | 'rest' | 'complete';

export interface CircuitTickState {
  phase: CircuitPhase;
  round: number;
  anchorMs: number;
}

export function clampCircuitRounds(n: number): number {
  return Math.max(CIRCUIT_ROUNDS_MIN, Math.min(CIRCUIT_ROUNDS_MAX, n));
}

export function clampCircuitSeconds(n: number): number {
  const clamped = Math.max(CIRCUIT_SEC_MIN, Math.min(CIRCUIT_SEC_MAX, n));
  // Round to nearest step
  return Math.round(clamped / CIRCUIT_SEC_STEP) * CIRCUIT_SEC_STEP;
}

export function totalDurationSec(config: CircuitConfig): number {
  // rounds * workSec + (rounds - 1) * restSec
  // No trailing rest after the final round
  return config.rounds * config.workSec + (config.rounds - 1) * config.restSec;
}

export function remainingAfterPhaseSec(
  config: CircuitConfig,
  phase: CircuitPhase,
  round: number
): number {
  if (phase === 'complete') {
    return 0;
  }

  let remaining = 0;

  if (phase === 'work') {
    // After work, we have:
    // - If not final round: rest of this round, then work and rest for remaining rounds
    // - If final round: nothing
    if (round < config.rounds) {
      // Rest for current round
      remaining += config.restSec;
      // Then work and rest for remaining rounds
      for (let r = round + 1; r <= config.rounds; r++) {
        remaining += config.workSec;
        if (r < config.rounds) {
          remaining += config.restSec;
        }
      }
    }
  } else if (phase === 'rest') {
    // After rest, we have work and rest for remaining rounds
    for (let r = round + 1; r <= config.rounds; r++) {
      remaining += config.workSec;
      if (r < config.rounds) {
        remaining += config.restSec;
      }
    }
  }

  return remaining;
}

export function tickCircuit(
  config: CircuitConfig,
  state: CircuitTickState,
  nowMs: number
): CircuitTickState {
  let current = { ...state };

  while (current.anchorMs <= nowMs && current.phase !== 'complete') {
    if (current.phase === 'work') {
      if (current.round === config.rounds) {
        // Final round: transition to complete
        current.phase = 'complete';
        // anchorMs unchanged
      } else {
        // Not final round: transition to rest
        current.phase = 'rest';
        current.anchorMs += config.restSec * 1000;
      }
    } else if (current.phase === 'rest') {
      // Transition to next round's work
      current.phase = 'work';
      current.round += 1;
      current.anchorMs += config.workSec * 1000;
    } else {
      // For 'setup' or other phases, don't advance
      break;
    }
  }

  return current;
}
