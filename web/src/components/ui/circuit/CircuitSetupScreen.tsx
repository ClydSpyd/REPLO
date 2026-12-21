import { useState } from 'react';
import { FiEdit2, FiMinus, FiPlus } from 'react-icons/fi';
import { StepButton } from '../RestTimerModal';
import { formatMinSec } from '../../../utils/duration-format';
import type { CircuitTimerEngine } from '../../../hooks/useCircuitTimerEngine';
import CircuitProgressBar from './CircuitProgressBar';

export default function CircuitSetupScreen({
  engine,
}: {
  engine: CircuitTimerEngine;
}) {
  const {
    rounds,
    workSec,
    restSec,
    adjustRounds,
    adjustWorkSec,
    adjustRestSec,
    totalDurationMs,
    presets,
    selectedPresetIndex,
    selectPreset,
    adjustPreset,
  } = engine;

  const [editingPresets, setEditingPresets] = useState(false);

  // Cumulative totals across the whole circuit (no trailing rest after the
  // final round), for the WORK/REST legend — not the per-round workSec/restSec.
  const totalWorkSec = rounds * workSec;
  const totalRestSec = Math.max(0, rounds - 1) * restSec;

  return (
    <div className="mt-6">
      {/* Rounds / work / rest steppers */}
      <div className="flex flex-col gap-3">
        <SetupRow
          title="Rounds"
          description="Number of circuits"
          value={String(rounds)}
          onDecrease={() => adjustRounds(-1)}
          onIncrease={() => adjustRounds(1)}
        />
        <SetupRow
          title="Work"
          description="Length of each circuit"
          value={formatMinSec(workSec)}
          onDecrease={() => adjustWorkSec(-1)}
          onIncrease={() => adjustWorkSec(1)}
        />
        <SetupRow
          title="Rest"
          description="Between circuits"
          value={formatMinSec(restSec)}
          onDecrease={() => adjustRestSec(-1)}
          onIncrease={() => adjustRestSec(1)}
        />
      </div>

      {/* Circuit plan preview */}
      <div className="mt-6 rounded-xl border border-[var(--contrast-one)] bg-[var(--dark-one)] p-4">
        <div className="flex items-center justify-between">
          <span className="space-mono text-xs uppercase tracking-wide text-[var(--contrast-three)]">
            Circuit Plan
          </span>
          <span className="anton text-xl font-extrabold tracking-wide text-[var(--text-strong)]">
            {formatMinSec(totalDurationMs / 1000)}
          </span>
        </div>

        <div className="mt-3">
          <CircuitProgressBar
            rounds={rounds}
            currentRound={1}
            phase="setup"
            progress={0}
          />
        </div>

        <div className="space-mono mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs uppercase tracking-wide text-[var(--contrast-three)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)]" />
            Work {formatMinSec(totalWorkSec)}
          </span>
          <span className="flex items-center gap-1.5 text-[var(--contrast-three)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--contrast-three)]" />
            Rest {formatMinSec(totalRestSec)}
          </span>
          <span>{rounds} Rounds</span>
        </div>
      </div>

      {/* Quick presets */}
      <div className="mt-6 flex items-center gap-3">
        <span className="space-mono whitespace-nowrap text-xs uppercase tracking-wide text-[var(--contrast-three)]">
          Quick Presets
        </span>
        <span className="h-px flex-1 bg-[var(--contrast-one)]" />
        <button
          type="button"
          onClick={() => setEditingPresets((value) => !value)}
          className="space-mono flex items-center gap-1.5 text-xs uppercase tracking-wide text-[var(--accent-primary)] transition-opacity hover:opacity-80"
        >
          <FiEdit2 />
          {editingPresets ? 'Done' : 'Edit'}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        {presets.map((preset, index) =>
          editingPresets ? (
            <div
              key={index}
              className="flex flex-col gap-2 rounded-xl border border-[var(--accent-primary)] bg-[var(--dark-one)] p-2"
            >
              <PresetFieldStepper
                label={`Preset ${index + 1} rounds`}
                value={String(preset.rounds)}
                onDecrease={() => adjustPreset(index, 'rounds', -1)}
                onIncrease={() => adjustPreset(index, 'rounds', 1)}
              />
              <PresetFieldStepper
                label={`Preset ${index + 1} work`}
                value={formatMinSec(preset.workSec)}
                onDecrease={() => adjustPreset(index, 'workSec', -1)}
                onIncrease={() => adjustPreset(index, 'workSec', 1)}
              />
              <PresetFieldStepper
                label={`Preset ${index + 1} rest`}
                value={formatMinSec(preset.restSec)}
                onDecrease={() => adjustPreset(index, 'restSec', -1)}
                onIncrease={() => adjustPreset(index, 'restSec', 1)}
              />
            </div>
          ) : (
            <button
              key={index}
              type="button"
              onClick={() => selectPreset(index)}
              aria-pressed={selectedPresetIndex === index}
              className={`space-mono rounded-xl border px-2 py-4 text-sm tabular-nums transition-colors ${
                selectedPresetIndex === index
                  ? 'border-[var(--accent-primary)] bg-[var(--hint-primary-dark)] text-[var(--accent-primary)]'
                  : 'border-[var(--contrast-one)] bg-[var(--dark-one)] text-[var(--contrast-three)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {`${preset.rounds} × ${formatMinSec(preset.workSec)} / ${formatMinSec(preset.restSec)}`}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

function SetupRow({
  title,
  description,
  value,
  onDecrease,
  onIncrease,
}: {
  title: string;
  description: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[var(--contrast-one)] bg-[var(--dark-one)] p-3">
      <div>
        <p className="anton text-sm font-extrabold uppercase tracking-wide text-[var(--text-strong)]">
          {title}
        </p>
        <p className="space-mono text-xs text-[var(--contrast-three)]">
          {description}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <StepButton label={`Decrease ${title.toLowerCase()}`} onClick={onDecrease}>
          <FiMinus />
        </StepButton>
        <span className="space-mono w-14 text-center text-lg text-[var(--text-strong)] tabular-nums">
          {value}
        </span>
        <StepButton label={`Increase ${title.toLowerCase()}`} onClick={onIncrease}>
          <FiPlus />
        </StepButton>
      </div>
    </div>
  );
}

function PresetFieldStepper({
  label,
  value,
  onDecrease,
  onIncrease,
}: {
  label: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-1">
      <StepButton
        label={`Decrease ${label}`}
        onClick={onDecrease}
        className="h-6 w-6 text-xs"
      >
        <FiMinus />
      </StepButton>
      <span className="space-mono text-xs text-[var(--accent-primary)] tabular-nums">
        {value}
      </span>
      <StepButton
        label={`Increase ${label}`}
        onClick={onIncrease}
        className="h-6 w-6 text-xs"
      >
        <FiPlus />
      </StepButton>
    </div>
  );
}
