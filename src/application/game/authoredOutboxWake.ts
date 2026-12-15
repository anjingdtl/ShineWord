/**
 * One foreground-owned wake for the existing durable outbox, not another
 * worker. The pump returns the next eligible epoch-ms (possibly a lease
 * expiry). Pausing this clock never clears a lease or mutates committed turns.
 */
export class AuthoredOutboxWake {
  private active = false;
  private holding = 0;
  private running = false;
  private requested: number | null = null;
  private quietUntil = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly pump: (canContinue: () => boolean) => Promise<number | null>,
    private readonly clock = {
      now: Date.now,
      set: (run: () => void, delay: number) => setTimeout(run, delay),
      clear: (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle),
    },
  ) {}

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (active) this.request();
    else this.disarm();
  }

  /**
   * Foreground interaction owns the serial native SQLite adapter until the
   * result can paint. Releasing schedules work after a short quiet frame
   * window; it never delays the user, settlement, or a confirmed export.
   */
  holdForeground(): () => void {
    this.holding += 1;
    this.disarm();
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      this.holding -= 1;
      this.quietUntil = this.clock.now() + 180;
      this.arm();
    };
  }

  request(): void {
    this.queueAt(this.clock.now());
    this.arm();
  }

  private queueAt(at: number): void {
    if (Number.isFinite(at)) this.requested = this.requested == null ? at : Math.min(this.requested, at);
  }

  private disarm(): void {
    if (this.timer !== undefined) this.clock.clear(this.timer);
    this.timer = undefined;
  }

  private canContinue = (): boolean => this.active && this.holding === 0;

  private arm(): void {
    this.disarm();
    if (!this.canContinue() || this.running || this.requested == null) return;
    const wait = Math.max(this.requested, this.quietUntil) - this.clock.now();
    this.timer = this.clock.set(() => {
      this.timer = undefined;
      if (this.canContinue() && !this.running) void this.run();
    }, Math.max(0, Math.min(wait, 2_147_000_000)));
  }

  private async run(): Promise<void> {
    this.running = true;
    this.requested = null;
    try {
      const next = await this.pump(this.canContinue);
      if (next != null) this.queueAt(Math.max(next, this.clock.now() + 250));
    } catch {
      // Storage unavailable briefly: keep the durable work, and retry only
      // while the app is foregrounded. No raw error/user text enters logs.
      this.queueAt(this.clock.now() + 5_000);
    } finally {
      this.running = false;
      this.arm();
    }
  }
}
