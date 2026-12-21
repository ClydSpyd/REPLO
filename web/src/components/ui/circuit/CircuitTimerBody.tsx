import { FaPause, FaPlay } from 'react-icons/fa';
import type { CircuitTimerEngine } from '../../../hooks/useCircuitTimerEngine';
import CircuitSetupScreen from './CircuitSetupScreen';
import CircuitRunScreen from './CircuitRunScreen';
import CircuitCompleteScreen from './CircuitCompleteScreen';

export default function CircuitTimerBody({
  engine,
}: {
  engine: CircuitTimerEngine;
}) {
  const { phase, isRunning, workSec, start, pause, again, reset } = engine;

  return (
    <div className="flex flex-col h-full">
      {/* Screen content */}
      <div className="flex-1">
        {phase === 'setup' && <CircuitSetupScreen engine={engine} />}
        {(phase === 'work' || phase === 'rest') && (
          <CircuitRunScreen engine={engine} />
        )}
        {phase === 'complete' && <CircuitCompleteScreen engine={engine} />}
      </div>

      {/* Action buttons — reusing RestTimerModal button styling */}
      <div className="mt-6 grid grid-cols-2 gap-3">
        {phase === 'setup' && (
          <button
            type="button"
            onClick={start}
            disabled={workSec <= 0}
            className="anton flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-[var(--text-contrast)] transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FaPlay className="text-sm" />
            Start
          </button>
        )}

        {(phase === 'work' || phase === 'rest') && (
          <>
            <button
              type="button"
              onClick={isRunning ? pause : start}
              className="anton flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-[var(--text-contrast)] transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRunning ? (
                <>
                  <FaPause className="text-sm" />
                  Pause
                </>
              ) : (
                <>
                  <FaPlay className="text-sm" />
                  Resume
                </>
              )}
            </button>
            <button
              type="button"
              onClick={reset}
              className="anton rounded-xl border border-[var(--contrast-one)] bg-[var(--dark-one)] px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-[var(--text-strong)] transition-colors hover:border-[var(--accent-primary)]"
            >
              Reset
            </button>
          </>
        )}

        {phase === 'complete' && (
          <>
            <button
              type="button"
              onClick={again}
              className="anton flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-[var(--text-contrast)] transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FaPlay className="text-sm" />
              Again
            </button>
            <button
              type="button"
              onClick={reset}
              className="anton rounded-xl border border-[var(--contrast-one)] bg-[var(--dark-one)] px-6 py-4 text-lg font-extrabold uppercase tracking-wide text-[var(--text-strong)] transition-colors hover:border-[var(--accent-primary)]"
            >
              Reset
            </button>
          </>
        )}
      </div>
    </div>
  );
}
