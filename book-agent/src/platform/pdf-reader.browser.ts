// Loading the worker code here makes the reader run in the current thread, so the app
// does not have to host a second file. Call the library from a Web Worker instead.
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';

export { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
