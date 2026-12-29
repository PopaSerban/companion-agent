import type { SupabaseClient } from '@supabase/supabase-js';

/** The parts of a row in the jobs table that the work needs. The result holds what an earlier server saved. */
export type Job = { id: string; owner_id: string; kind: string; request: unknown; credits_reserved: number; attempts: number; result?: unknown };

/** Where the jobs live. Tests replace it. */
export interface JobStore {
  /** Takes the oldest waiting job, which stays ours for the length of the lease. */
  claim(kinds: string[], leaseSeconds: number): Promise<Job | null>;
  /** Keeps a job for longer. Returns false when it is no longer ours. */
  renew(job: Job, leaseSeconds: number): Promise<boolean>;
  /** Saves how far a running job is. Changes nothing when it is no longer ours. */
  saveProgress(job: Job, progress: object): Promise<void>;
  /** Both ways to end a job return false when it is no longer ours, and then change nothing. */
  succeed(job: Job, result: object, creditsUsed: number): Promise<boolean>;
  /** Also gives all credits back. */
  fail(job: Job, message: string): Promise<boolean>;
  /** Deletes the jobs that ended long ago. What they cost stays in the credit history. */
  deleteFinishedBefore(date: Date): Promise<void>;
}

/** Uses the same Supabase key as the rest of the server, so the queue needs no database password. */
export class SupabaseJobStore implements JobStore {
  private readonly supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
  }

  async claim(kinds: string[], leaseSeconds: number): Promise<Job | null> {
    const jobs = await this.call<Job[]>('claim_job', { p_kinds: kinds, p_lease_seconds: leaseSeconds });
    return jobs[0] ?? null;
  }

  renew(job: Job, leaseSeconds: number): Promise<boolean> {
    return this.call('renew_job', { p_job_id: job.id, p_attempt: job.attempts, p_lease_seconds: leaseSeconds });
  }

  async saveProgress(job: Job, progress: object): Promise<void> {
    const { error } = await this.supabase
      .from('jobs')
      .update({ result: progress })
      .match({ id: job.id, attempts: job.attempts, status: 'running' });
    if (error) throw error;
  }

  succeed(job: Job, result: object, creditsUsed: number): Promise<boolean> {
    return this.end(job, { p_succeeded: true, p_credits_used: creditsUsed, p_result: result, p_error: null });
  }

  fail(job: Job, message: string): Promise<boolean> {
    return this.end(job, { p_succeeded: false, p_credits_used: 0, p_result: null, p_error: message });
  }

  async deleteFinishedBefore(date: Date): Promise<void> {
    const { error } = await this.supabase.from('jobs').delete().lt('finished_at', date.toISOString());
    if (error) throw error;
  }

  private end(job: Job, outcome: object): Promise<boolean> {
    return this.call('end_job', { p_job_id: job.id, p_attempt: job.attempts, ...outcome });
  }

  private async call<T>(name: string, args: object): Promise<T> {
    const { data, error } = await this.supabase.rpc(name, args);
    if (error) throw error;
    return data as T;
  }
}
