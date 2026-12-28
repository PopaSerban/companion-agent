// Started by LocalSubjectFinder for one picture: the picture comes in on stdin, the mask goes out on stdout.
import { buffer } from 'node:stream/consumers';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { MODEL } from './model.ts';
import { SIDE, toInput, toMask } from './pixels.ts';
import { BROKEN_PICTURE } from './subjectFinder.ts';

const ERRORS_ONLY = 3;
/** Only logged when the process fails or takes too long, to see what it was busy with. */
const step = (name: string) => console.error(`${Math.round(performance.now())} ms: ${name}`);

step('read the picture');

const { values, width, height } = await toInput(await buffer(process.stdin)).catch((error: unknown) => {
  console.error(error);
  process.exit(BROKEN_PICTURE);
});
step('load the model');
const session = await InferenceSession.create(MODEL.path, { logSeverityLevel: ERRORS_ONLY });
const [input, output] = [session.inputNames[0]!, session.outputNames[0]!];
step('find the subject');
const answer = await session.run({ [input]: new Tensor('float32', values, [1, 3, SIDE, SIDE]) }, [output]);
step('write the mask');
process.stdout.write(await toMask(answer[output]!.data as Float32Array, width, height));
