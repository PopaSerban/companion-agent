import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from 'pino';
import { HttpError } from '../http/errors.ts';
import type { Job, JobStore } from './jobStore.ts';

export type Outcome = { result: object; creditsUsed: number };
/** Does the work of one kind of job. The signal fires when another server has taken the job over. */
export type Handler = (job: Job, signal: AbortSignal, report: Report) => Promise<Outcome>;
/** Saves how far the job is, for its owner and for a server that takes it over. Never fails. */
export type Report = (progress: object) => void;

type Options = { concurrency: number; leaseSeconds: number; idleMs: number };
const HOUR_MS = 60 * 60 * 1000;
const KEEP_FINISHED_MS = 30 * 24 * HOUR_MS;
const DEFAULTS: Options = { concurrency: 4, leaseSeconds: 120, idleMs: 3_000 };

/**
 * Takes jobs from the database and runs them, a few at a time.
 *
 * A job that throws fails at once and gives its credits back. A job whose server dies is not
 * lost: nobody renews its lease, so another server takes it over.
 */
export class Worker {
  private readonly store: JobStore;
  private readonly handlers: Record<string, Handler>;
  private readonly logger: Logger;
  private readonly options: Options;
  private readonly stopping = new AbortController();
  private loops: Promise<void>[] = [];

  constructor(store: JobStore, handlers: Record<string, Handler>, logger: Logger, options: Partial<Options> = {}) {
    this.store = store;
    this.handlers = handlers;
    this.logger = logger;
    this.options = { ...DEFAULTS, ...options };
  }

  start(): void {
    this.loops = [this.takeJobs(), this.cleanUp()];
  }

  /** Takes no new jobs and waits for the running ones. */
  async stop(): Promise<void> {
    this.stopping.abort();
    await Promise.all(this.loops);
  }

  /** Only one loop asks for jobs, so an idle server hardly bothers the database. */
  private async takeJobs() {
    const { signal } = this.stopping;
    const running = new Set<Promise<void>>();
    while (!signal.aborted) {
      if (running.size >= this.options.concurrency) {
        await Promise.race(running);
        continue;
      }
      const job = await this.claim();
      if (!job) {
        await sleep(this.options.idleMs, undefined, { signal }).catch(() => {});
        continue;
      }
      const work: Promise<void> = this.run(job).finally(() => running.delete(work));
      running.add(work);
    }
    await Promise.all(running);
  }

  /** Keeps the database small. */
  private async cleanUp() {
    const { signal } = this.stopping;
    while (!signal.aborted) {
      await this.store
        .deleteFinishedBefore(new Date(Date.now() - KEEP_FINISHED_MS))
        .catch((error: unknown) => this.logger.warn({ err: error }, 'could not delete old jobs'));
      await sleep(HOUR_MS, undefined, { signal }).catch(() => {});
    }
  }

  private async claim(): Promise<Job | null> {
    try {
      return await this.store.claim(Object.keys(this.handlers), this.options.leaseSeconds);
    } catch (error) {
      this.logger.error({ err: error }, 'could not take a job');
      return null;
    }
  }

  private async run(job: Job) {
    const log = this.logger.child({ job: job.id, kind: job.kind, attempt: job.attempts });
    const lost = new AbortController();
    const renewal = setInterval(() => {
      this.store.renew(job, this.options.leaseSeconds).then(
        (kept) => kept || lost.abort(),
        (error: unknown) => log.warn({ err: error }, 'could not renew the job'),
      );
    }, (this.options.leaseSeconds * 1000) / 3);

    try {
      const { result, creditsUsed } = await this.handlers[job.kind]!(job, lost.signal, this.reporter(job, log));
      const saved = await this.finish(() => this.store.succeed(job, result, creditsUsed));
      if (saved) log.info({ creditsUsed }, 'job done');
      else log.warn('another server took this job over');
    } catch (error) {
      log.error({ err: error }, 'job failed');
      // After a takeover, the other server decides how the job ends.
      if (lost.signal.aborted) return;
      const message = error instanceof HttpError ? error.message : 'Something went wrong on our side. Your credits are back.';
      await this.finish(() => this.store.fail(job, message)).catch((cause: unknown) => log.error({ err: cause }, 'could not end the job'));
    } finally {
      clearInterval(renewal);
    }
  }

  /** Saves one report at a time. While it is busy, only the newest one waits. */
  private reporter(job: Job, log: Logger): Report {
    let newest: object | null = null;
    let busy = false;
    return (progress) => {
      newest = progress;
      if (busy) return;
      busy = true;
      void (async () => {
        while (newest) {
          const next = newest;
          newest = null;
          await this.store.saveProgress(job, next).catch((error: unknown) => log.warn({ err: error }, 'could not save the progress'));
        }
        busy = false;
      })();
    };
  }

  /** Tries more than once, because a finished job that is not saved would run, and cost, again. */
  private async finish(save: () => Promise<boolean>): Promise<boolean> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await save();
      } catch (error) {
        if (attempt === 3) throw error;
        await sleep(this.options.idleMs * attempt);
      }
    }
  }
}
