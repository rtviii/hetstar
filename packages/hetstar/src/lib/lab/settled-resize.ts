// A Mol* canvas resize reallocates every render target of its plugin, so following a
// dragged edge with one resize per frame (the main canvas and each replica at once) is what
// made the drags heavy. A single change of size (a panel folding, a window snapping) is
// applied at once; a run of them is applied once more when it stops. In between the canvas
// keeps its last size inside its box, as it does in Mol* during a window resize.

export interface SettledResize {
  /** the box changed size */
  request(): void;
  cancel(): void;
}

export function settledResize(apply: () => void, quietMs = 120): SettledResize {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = -Infinity;
  return {
    request() {
      const now = performance.now();
      const first = now - last > quietMs;
      last = now;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (first) {
        apply();
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        apply();
      }, quietMs);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
