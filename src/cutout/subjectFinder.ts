import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buffer, text } from 'node:stream/consumers';
import { HttpError } from '../http/errors.ts';
import { MODEL } from './model.ts';

/** Finds what a picture is about. Tests replace it. */
export interface SubjectFinder {
  /** A gray PNG as large as the picture: white is the subject, black the background. */
  findMask(picture: Buffer, signal: AbortSignal): Promise<Buffer>;
}

const LONGEST_MS = 90_000;
/** The exit code of the model's process for a picture that it cannot read. */
export const BROKEN_PICTURE = 3;
const PROGRAM = join(import.meta.dirname, 'modelProcess.ts');

/**
 * Runs the model on this computer. No picture leaves it.
 *
 * Each picture gets a process of its own. The model stops everything else in its process for
 * seconds and needs several GB of memory, which only the end of the process gives back.
 */
export class LocalSubjectFinder implements SubjectFinder {
  private readonly program: string;
  private readonly model: string;
  private readonly longestMs: number;

  constructor(program = PROGRAM, model = MODEL.path, longestMs = LONGEST_MS) {
    this.program = program;
    this.model = model;
    this.longestMs = longestMs;
  }

  async findMask(picture: Buffer, signal: AbortSignal): Promise<Buffer> {
    if (!existsSync(this.model)) {
      throw new HttpError(503, 'background_removal_off', 'Background removal is not set up on this server yet.');
    }
    const timeUp = AbortSignal.timeout(this.longestMs);
    // The empty environment keeps our keys out of the other process.
    const child = spawn(process.execPath, [this.program], {
      env: {}, signal: AbortSignal.any([signal, timeUp]), killSignal: 'SIGKILL',
    });
    // Otherwise a restarted server could run a second model next to this one.
    const kill = () => void child.kill('SIGKILL');
    process.once('exit', kill);
    // Stopping a process also gives an "error". The "close" that follows says how it ended.
    let failure: Error | undefined;
    child.on('error', (error) => { failure = error; });
    // A process that dies early closes its input, which is not the reason either.
    child.stdin.on('error', () => {}).end(picture);
    try {
      const ended = new Promise<string>((resolve) => child.once('close', (code, killedBy) => resolve(String(killedBy ?? code))));
      const [mask, problem, end] = await Promise.all([buffer(child.stdout), text(child.stderr), ended]);
      signal.throwIfAborted();
      if (end === '0') return mask;
      if (end === String(BROKEN_PICTURE)) throw new HttpError(400, 'broken_picture', 'This picture is damaged and cannot be read.');
      const reason = timeUp.aborted ? `no answer after ${this.longestMs} ms` : `${failure?.message ?? ''} ${problem.slice(-2000)}`;
      throw new HttpError(503, 'background_removal_failed', 'This picture could not be processed right now. Please try again.', {
        cause: new Error(`The model's process ended with ${end}: ${reason}`),
      });
    } finally {
      process.off('exit', kill);
    }
  }
}
