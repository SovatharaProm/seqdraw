export interface FrameClock {
  schedule(run: () => void): number;
  cancel(handle: number): void;
}

export interface FrameBatch<T> {
  push(value: T): void;
  cancel(): void;
}

const rafClock: FrameClock = {
  schedule: (run) => requestAnimationFrame(run),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export function frameBatch<T>(apply: (value: T) => void, clock: FrameClock = rafClock): FrameBatch<T> {
  let handle: number | null = null;
  let pending: { value: T } | null = null;

  const run = () => {
    handle = null;
    const next = pending;
    pending = null;
    if (next) apply(next.value);
  };

  return {
    push(value) {
      pending = { value };
      if (handle === null) handle = clock.schedule(run);
    },
    cancel() {
      if (handle !== null) clock.cancel(handle);
      handle = null;
      pending = null;
    },
  };
}
