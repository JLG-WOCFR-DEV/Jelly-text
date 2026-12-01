/** Shared by live playback and exports without importing the benchmark runner. */
export function checkAbort(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Operation cancelled", "AbortError");
}
