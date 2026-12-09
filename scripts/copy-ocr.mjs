// Copies the text-recognition engine (tesseract.js) and its French data into public/ocr,
// so that reading a scanned statement works without internet. Run before dev and build.
import fs from 'node:fs';
import path from 'node:path';
const out = 'public/ocr';
fs.mkdirSync(out, { recursive: true });
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz', 'fra.traineddata.gz'],
];
for (const [from, to] of files) {
  const dest = path.join(out, to);
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(from).size) fs.copyFileSync(from, dest);
}
console.log('OCR : fichiers prêts dans', out);
