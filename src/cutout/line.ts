/**
 * Lets one task run at a time. Unlike with p-limit, whoever gives up leaves the line at once,
 * so nothing keeps their picture in memory.
 */
export class Line {
  private running = false;
  private readonly waiting = new Set<() => void>();

  async run<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
    await this.turn(signal);
    try {
      return await task();
    } finally {
      this.next();
    }
  }

  private turn(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    if (!this.running) {
      this.running = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const start = () => {
        signal.removeEventListener('abort', leave);
        resolve();
      };
      const leave = () => {
        this.waiting.delete(start);
        reject(signal.reason);
      };
      this.waiting.add(start);
      signal.addEventListener('abort', leave, { once: true });
    });
  }

  private next(): void {
    const [start] = this.waiting;
    if (!start) {
      this.running = false;
      return;
    }
    this.waiting.delete(start);
    start();
  }
}
