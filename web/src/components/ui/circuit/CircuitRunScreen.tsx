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

  // Combined work+rest fraction of the current round, for
  // CircuitProgressBar's currentRoundProgress contract — not engine.progress,
  // which only tracks the current phase and would reset to 0 at the
  // work->rest boundary within the same round.
  const currentRoundProgress = (() => {
    const workMs = workSec * 1000;
    const restMs = restSec * 1000;
    if (isWork) {
      const elapsedInRoundMs = workMs - displayMs;
      const roundTotalMs = isFinalRound ? workMs : workMs + restMs;
      return roundTotalMs > 0
        ? Math.min(1, Math.max(0, elapsedInRoundMs / roundTotalMs))
        : 0;
    }
    const elapsedInRoundMs = workMs + (restMs - displayMs);
    const roundTotalMs = workMs + restMs;
    return roundTotalMs > 0
      ? Math.min(1, Math.max(0, elapsedInRoundMs / roundTotalMs))
      : 0;
  })();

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
            currentRoundProgress={currentRoundProgress}
            phase={phase}
          />
        </div>
      </div>
    </div>
  );
}
