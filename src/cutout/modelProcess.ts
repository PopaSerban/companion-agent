// Started by LocalSubjectFinder for one picture: the picture comes in on stdin, the mask goes out on stdout.
import { buffer } from 'node:stream/consumers';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { MODEL } from './model.ts';
import { SIDE, toInput, toMask } from './pixels.ts';

const ERRORS_ONLY = 3;

const { values, width, height } = await toInput(await buffer(process.stdin));
const session = await InferenceSession.create(MODEL.path, { logSeverityLevel: ERRORS_ONLY });
const [input, output] = [session.inputNames[0]!, session.outputNames[0]!];
const answer = await session.run({ [input]: new Tensor('float32', values, [1, 3, SIDE, SIDE]) }, [output]);
process.stdout.write(await toMask(answer[output]!.data as Float32Array, width, height));
