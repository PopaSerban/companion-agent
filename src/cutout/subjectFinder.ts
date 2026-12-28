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

  constructor(program = PROGRAM, model = MODEL.path) {
    this.program = program;
    this.model = model;
  }

  async findMask(picture: Buffer, signal: AbortSignal): Promise<Buffer> {
    if (!existsSync(this.model)) {
      throw new HttpError(503, 'background_removal_off', 'Background removal is not set up on this server yet.');
    }
    // The empty environment keeps our keys out of the other process.
    const child = spawn(process.execPath, [this.program], {
      env: {}, signal: AbortSignal.any([signal, AbortSignal.timeout(LONGEST_MS)]), killSignal: 'SIGKILL',
    });
    const ended = new Promise<number | null>((resolve, reject) => child.once('error', reject).once('close', resolve));
    // A process that dies early closes its input. Its exit code says more than that error.
    child.stdin.on('error', () => {}).end(picture);
    const [mask, problem, code] = await Promise.all([buffer(child.stdout), text(child.stderr), ended]);
    if (code !== 0) throw new Error(`The background removal model stopped (${code}): ${problem.slice(-2000)}`);
    return mask;
  }
}
