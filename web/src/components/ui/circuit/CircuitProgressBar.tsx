import type { CircuitPhase } from '../../../hooks/circuitTimerMath';

export interface CircuitProgressBarProps {
  rounds: number;
  /** 1-indexed round currently in progress, or completed-through if phase is 'rest'/'complete'. */
  currentRound: number;
  /** 0..1 — how far through currentRound's own work+rest the circuit is (for partial segment fill). */
  currentRoundProgress: number;
  phase: CircuitPhase;
}

export default function CircuitProgressBar({
  rounds,
  currentRound,
  currentRoundProgress,
  phase,
}: CircuitProgressBarProps) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: rounds }, (_, i) => {
        const isComplete = phase === 'complete';
        const isBefore = i < currentRound - 1;
        const isCurrent = i === currentRound - 1;
        const isAfter = i > currentRound - 1;

        // Always fully filled if complete
        if (isComplete) {
          return (
            <div
              key={i}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--dark-one)]"
            >
              <div className="h-full w-full bg-[var(--accent-primary)]" />
            </div>
          );
        }

        // Segments before current round
        if (isBefore) {
          return (
            <div
              key={i}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--dark-one)]"
            >
              <div className="h-full w-full bg-[var(--accent-primary)]" />
            </div>
          );
        }

        // Current segment with partial fill
        if (isCurrent) {
          return (
            <div
              key={i}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--dark-one)]"
            >
              <div
                className="h-full bg-[var(--accent-primary)] transition-[width] duration-200 ease-linear"
                style={{ width: `${currentRoundProgress * 100}%` }}
              />
            </div>
          );
        }

        // Segments after current round (empty/dim)
        if (isAfter) {
          return (
            <div
              key={i}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--dark-one)]"
            />
          );
        }
      })}
    </div>
  );
}
