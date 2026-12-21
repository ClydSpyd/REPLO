import { formatClock, formatMinSec } from '../../../utils/duration-format';
import type { CircuitTimerEngine } from '../../../hooks/useCircuitTimerEngine';
import CircuitProgressBar from './CircuitProgressBar';

export default function CircuitCompleteScreen({
  engine,
}: {
  engine: CircuitTimerEngine;
}) {
  const { rounds, displayMs, totalDurationMs } = engine;

  return (
    <div className="mt-6">
      {/* Complete badge + round indicator */}
      <div className="flex items-center justify-between">
        <span className="anton rounded-full bg-[var(--accent-primary)] px-4 py-1.5 text-sm font-extrabold uppercase tracking-wide text-[var(--text-contrast)]">
          Complete
        </span>
        <span className="space-mono text-xs uppercase tracking-wide text-[var(--contrast-three)]">
          Round {rounds} / {rounds}
        </span>
      </div>

      {/* Total elapsed hero */}
      <div className="anotation my-8 text-center text-7xl! font-bold tracking-normal! text-[var(--text-strong)]! tabular-nums lg:text-8xl!">
        {formatClock(displayMs, 'floor')}
      </div>

      {/* Full progress bar */}
      <CircuitProgressBar
        rounds={rounds}
        currentRound={rounds}
        currentRoundProgress={1}
        phase="complete"
      />

      {/* Summary line */}
      <p className="space-mono mt-4 text-center text-xs uppercase tracking-wide text-[var(--contrast-three)]">
        {`${rounds} Rounds In ${formatMinSec(totalDurationMs / 1000)}`}
      </p>
    </div>
  );
}
