import { formatClock, formatMinSec } from '../../../utils/duration-format';
import type { CircuitTimerEngine } from '../../../hooks/useCircuitTimerEngine';
import CircuitProgressBar from './CircuitProgressBar';

export default function CircuitRunScreen({
  engine,
}: {
  engine: CircuitTimerEngine;
}) {
  const {
    phase,
    round,
    rounds,
    workSec,
    restSec,
    displayMs,
    progress,
    overallRemainingMs,
  } = engine;

  const isWork = phase === 'work';
  const isFinalRound = round >= rounds;

  const nextLabel = isWork
    ? isFinalRound
      ? 'NEXT · COMPLETE'
      : `NEXT · REST ${formatMinSec(restSec)}`
    : `NEXT · ROUND ${round + 1} · WORK ${formatMinSec(workSec)}`;

  return (
    <div className="mt-6">
      {/* Phase badge + round indicator */}
      <div className="flex items-center justify-between">
        <span
          className={`anton rounded-full px-4 py-1.5 text-sm font-extrabold uppercase tracking-wide ${
            isWork
              ? 'bg-[var(--accent-primary)] text-[var(--text-contrast)]'
              : 'border border-[var(--accent-primary)] text-[var(--accent-primary)]'
          }`}
        >
          {isWork ? 'Work' : 'Rest'}
        </span>
        <span className="space-mono text-xs uppercase tracking-wide text-[var(--contrast-three)]">
          Round {round} / {rounds}
        </span>
      </div>

      {/* Countdown */}
      <div className="anotation my-8 text-center text-7xl! font-bold tracking-normal! text-[var(--text-strong)]! tabular-nums lg:text-8xl!">
        {formatClock(displayMs, 'ceil')}
      </div>

      {/* Single-phase progress bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dark-one)]">
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-200 ease-linear"
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {/* Next-up line */}
      <p className="space-mono mt-4 text-center text-xs uppercase tracking-wide text-[var(--contrast-three)]">
        {nextLabel}
      </p>

      {/* Overall progress */}
      <div className="mt-6 rounded-xl border border-[var(--contrast-one)] bg-[var(--dark-one)] p-4">
        <div className="flex items-center justify-between">
          <span className="space-mono text-xs uppercase tracking-wide text-[var(--contrast-three)]">
            Progress
          </span>
          <span className="space-mono text-xs uppercase tracking-wide text-[var(--contrast-three)] tabular-nums">
            {formatClock(overallRemainingMs, 'ceil')} Left
          </span>
        </div>
        <div className="mt-3">
          <CircuitProgressBar
            rounds={rounds}
            currentRound={round}
            phase={phase}
            progress={progress}
          />
        </div>

        <div className="space-mono mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs uppercase tracking-wide text-[var(--contrast-three)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)]" />
            Work {formatMinSec(workSec)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--contrast-three)]" />
            Rest {formatMinSec(restSec)}
          </span>
          <span>{rounds} Rounds</span>
        </div>
      </div>
    </div>
  );
}
