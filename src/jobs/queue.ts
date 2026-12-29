import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Balance } from '../account/balance.ts';
import { HttpError } from '../http/errors.ts';

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';
/** What the owner of a job may see. */
export type JobView = { id: string; status: JobStatus; result: unknown; error: string | null };

export type Work = {
  kind: string;
  request: object;
  credits: number;
  /** How many open jobs of these kinds a user may have, this one included. */
  limit?: { kinds: string[]; mostOpen: number; refusal: () => HttpError };
};

const VISIBLE = 'id, status, result, error';
const CHECK_MS = 1_500;
/** Leaves out what only the next server needs. */
function toView({ id, status, result, error }: JobView): JobView {
  if (!result || typeof result !== 'object') return { id, status, result, error };
  const { resume: _, ...visible } = result as Record<string, unknown>;
  return { id, status, result: visible, error };
}
const isDone = ({ status }: JobView) => status === 'succeeded' || status === 'failed';

const notEnough = (credits: number) => new HttpError(402, 'insufficient_credits', `You need ${credits} credits for this.`);

/** Where routes hand in work and look up how it is going. */
export class Queue {
  private readonly supabase: SupabaseClient;
  private readonly balance: Balance;

  constructor(supabase: SupabaseClient, balance: Balance) {
    this.supabase = supabase;
    this.balance = balance;
  }

  /** A first look, before work that costs something without a job. Only start decides. */
  async checkCredits(ownerId: string, credits: number): Promise<void> {
    if ((await this.balance(ownerId, credits)) < credits) throw notEnough(credits);
  }

  /** Reserves the credits and saves the job. The same key gives back the first job for free. */
  async start(ownerId: string, { kind, request, credits, limit }: Work, key: string = randomUUID()): Promise<JobView> {
    // Only fills up the balance of an admin. The database decides whether there are enough credits.
    await this.balance(ownerId, credits).catch(() => {});
    const { data, error } = await this.supabase.rpc(limit ? 'start_limited_job' : 'start_job', {
      p_owner_id: ownerId,
      p_kind: kind,
      p_idempotency_key: key,
      p_request: request,
      p_credits: credits,
      ...(limit && { p_limited_kinds: limit.kinds, p_most_open: limit.mostOpen }),
    });
    if (error?.message.includes('Insufficient credits')) {
      throw notEnough(credits);
    }
    if (limit && error?.message.includes('Too many open jobs')) throw limit.refusal();
    if (error) throw error;
    return toView(data as JobView);
  }

  async find(ownerId: string, id: string): Promise<JobView> {
    const { data, error } = await this.supabase.from('jobs').select(VISIBLE).eq('id', id).eq('owner_id', ownerId).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, 'job_not_found', 'We cannot find this job.');
    return toView(data as JobView);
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
