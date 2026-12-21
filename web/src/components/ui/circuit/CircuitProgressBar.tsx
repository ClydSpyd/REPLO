import type { CircuitPhase } from '../../../hooks/circuitTimerMath';

export interface CircuitProgressBarProps {
  rounds: number;
  /** 1-indexed round currently in progress, or completed-through if phase is 'rest'/'complete'. */
  currentRound: number;
  phase: CircuitPhase;
  /** 0..1 — fraction of the *current phase* (work or rest) elapsed; only used for whichever sub-segment is live. */
  progress: number;
}

/**
 * Each round renders as two adjacent sub-segments — a wider work segment
 * followed by a narrower rest segment — so a phase's own fill only ever
 * animates 0->1 once and never resets: completed sub-segments stay fully
 * filled, and only the live phase's sub-segment tracks `progress`. The
 * final round has no rest sub-segment, since no rest phase ever follows it.
 */
export default function CircuitProgressBar({
  rounds,
  currentRound,
  phase,
  progress,
}: CircuitProgressBarProps) {
  const isComplete = phase === 'complete';

  return (
    <div className="flex gap-1">
      {Array.from({ length: rounds }, (_, i) => {
        const roundNumber = i + 1;
        const isFinalRound = roundNumber === rounds;
        const isRoundBefore = roundNumber < currentRound;
        const isRoundCurrent = roundNumber === currentRound;

        let workFraction = 0;
        let restFraction = 0;

        if (isComplete || isRoundBefore) {
          workFraction = 1;
          restFraction = 1;
        } else if (isRoundCurrent) {
          if (phase === 'work') {
            workFraction = progress;
          } else if (phase === 'rest') {
            workFraction = 1;
            restFraction = progress;
          }
        }

        return (
          <div key={i} className="flex flex-1 gap-0.5">
            <CircuitProgressSegment className="flex-[2]" fraction={workFraction} />
            {!isFinalRound && (
              <CircuitProgressSegment className="flex-1" fraction={restFraction} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function CircuitProgressSegment({
  fraction,
  className,
}: {
  fraction: number;
  className: string;
}) {
  return (
    <div
      className={`h-1.5 overflow-hidden rounded-full bg-[var(--dark-one)] ${className}`}
    >
      <div
        className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-200 ease-linear"
        style={{ width: `${fraction * 100}%` }}
      />
    </div>
  );
}
