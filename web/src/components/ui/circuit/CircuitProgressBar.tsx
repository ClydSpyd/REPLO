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
 *
 * Every segment for every round — including future ones — renders from the
 * very first paint as a low-opacity (pending) track; only each segment's
 * own fill grows as it becomes active/done, so the total segment count
 * never changes once a circuit starts. Work segments fill in the accent
 * color; rest segments fill in a neutral grey, so phase is distinguishable
 * by color, not just position.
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
            <CircuitProgressSegment
              className="flex-[2]"
              fraction={workFraction}
              fillClassName="bg-[var(--accent-primary)]"
            />
            {!isFinalRound && (
              <CircuitProgressSegment
                className="flex-1"
                fraction={restFraction}
                fillClassName="bg-[var(--contrast-three)]"
              />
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
  fillClassName,
}: {
  fraction: number;
  className: string;
  fillClassName: string;
}) {
  return (
    <div
      className={`h-2.5 overflow-hidden rounded-full bg-[var(--contrast-one)]/55 ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-200 ease-linear ${fillClassName}`}
        style={{ width: `${fraction * 100}%` }}
      />
    </div>
  );
}
