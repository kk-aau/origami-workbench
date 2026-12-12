export interface Clock {
  now(): number;
  schedule(delayMs: number, callback: () => void): () => void;
}
export const monotonicClock: Clock = {
  now: () => performance.now(),
  schedule(delay, callback) {
    const timer = setTimeout(callback, delay);
    return () => clearTimeout(timer);
  },
};

export class ResourceScope {
  private readonly controller = new AbortController();
  private readonly cleanups = new Set<() => void>();
  get signal() { return this.controller.signal; }
  constructor(private readonly onError: (error: unknown) => void) {}
  own(cleanup: () => void): () => void {
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.cleanups.delete(release);
      try { cleanup(); } catch (error) { this.onError(error); }
    };
    if (this.signal.aborted) release();
    else this.cleanups.add(release);
    return release;
  }
  dispose() {
    if (this.signal.aborted) return;
    this.controller.abort();
    for (const release of [...this.cleanups].reverse()) release();
  }
}

// One countdown per scheduled action. Epoch guards also cover already queued
// callbacks which cancellation cannot remove from a host's delivery queue.
export class Countdown {
  private cancel?: () => void;
  private started = 0;
  private epoch = 0;
  private done = false;
  constructor(private remaining: number, private clock: Clock, private fire: () => void) {}
  get scheduled(){return !!this.cancel&&!this.done;}
  resume() {
    if (this.done || this.cancel) return;
    this.started = this.clock.now();
    const epoch = ++this.epoch;
    this.cancel = this.clock.schedule(this.remaining, () => {
      if (epoch !== this.epoch || this.done) return;
      this.done = true;
      this.cancel = undefined;
      this.fire();
    });
  }
  pause() {
    this.epoch++;
    if (!this.cancel) return;
    this.remaining = Math.max(0, this.remaining - (this.clock.now() - this.started));
    this.cancel();
    this.cancel = undefined;
  }
  dispose() { this.pause(); this.done = true; }
}
