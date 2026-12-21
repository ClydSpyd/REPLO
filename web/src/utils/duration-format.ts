/** MM:SS from ms — ceil for a countdown (shows the full second until it elapses), floor for a stopwatch. */
export function formatClock(displayMs: number, roundMode: 'ceil' | 'floor'): string {
  const totalSec =
    roundMode === 'floor'
      ? Math.floor(displayMs / 1000)
      : Math.ceil(displayMs / 1000);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

/** Preset label: `M:SS` (e.g. 1:30) — minutes unpadded, matching the mockup. */
export function formatMinSec(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
