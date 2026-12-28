// Run with "npm run model".
import { downloadModel } from './download.ts';
import { MODEL } from './model.ts';

console.log(`Getting the background removal model (${MODEL.megabytes} MB)…`);
console.log(`${await downloadModel(MODEL)}: ${MODEL.path}`);
