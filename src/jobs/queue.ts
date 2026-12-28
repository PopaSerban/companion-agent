import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from '../http/errors.ts';

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';
/** What the owner of a job may see. */
export type JobView = { id: string; status: JobStatus; result: unknown; error: string | null };

const VISIBLE = 'id, status, result, error';
const CHECK_MS = 1_500;
const isDone = ({ status }: JobView) => status === 'succeeded' || status === 'failed';

const notEnough = (credits: number) => new HttpError(402, 'insufficient_credits', `You need ${credits} credits for this.`);

/** Where routes hand in work and look up how it is going. */
export class Queue {
  private readonly supabase: SupabaseClient;
  private readonly topUp: (userId: string, credits: number) => Promise<unknown>;

  /** topUp may fill up the balance of an admin. It does not decide whether the job may start. */
  constructor(supabase: SupabaseClient, topUp: (userId: string, credits: number) => Promise<unknown>) {
    this.supabase = supabase;
    this.topUp = topUp;
  }

  /** A first look, before work that costs something without a job. Only start decides. */
  async checkCredits(ownerId: string, credits: number): Promise<void> {
    await this.topUp(ownerId, credits).catch((error: unknown) => {
      if ((error as Error).name === 'InsufficientCreditsError') throw notEnough(credits);
    });
  }

  /** Reserves the credits and saves the job. The same key gives back the first job for free. */
  async start(ownerId: string, kind: string, request: object, credits: number, key: string = randomUUID()): Promise<JobView> {
    await this.topUp(ownerId, credits).catch(() => {});
    const { data, error } = await this.supabase.rpc('start_job', {
      p_owner_id: ownerId,
      p_kind: kind,
      p_idempotency_key: key,
      p_request: request,
      p_credits: credits,
    });
    if (error?.message.includes('Insufficient credits')) {
      throw notEnough(credits);
    }
    if (error) throw error;
    const { id, status, result, error: problem } = data as JobView;
    return { id, status, result, error: problem };
  }

  async find(ownerId: string, id: string): Promise<JobView> {
    const { data, error } = await this.supabase.from('jobs').select(VISIBLE).eq('id', id).eq('owner_id', ownerId).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, 'job_not_found', 'We cannot find this job.');
    return data as JobView;
  }

  /** Waits until the job has ended. The job goes on when the signal stops the waiting. */
  async waitFor(ownerId: string, job: JobView, signal: AbortSignal): Promise<JobView> {
    let current = job;
    while (!isDone(current)) {
      await sleep(CHECK_MS, undefined, { signal });
      current = await this.find(ownerId, job.id);
    }
    return current;
  }
}
