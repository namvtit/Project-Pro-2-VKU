const fs = require('node:fs');
const path = require('node:path');

if (process.argv.includes('--worker')) {
  const files = ['index.html', ...fs.readdirSync('build/static', { recursive: true })
    .filter((file) => /\.(js|css|woff2?|png|jpe?g|svg|webp|ico)$/.test(file)).map((file) => `static/${file}`)];
  files.push(...['wasm', 'data'].flatMap((folder) =>
    fs.readdirSync(`build/${folder}`).map((file) => `${folder}/${file}`)));
  files.push('models/swin-food101/config.json', 'manifest.json', 'favicon.ico');
  const worker = fs.readFileSync('scripts/edge-sw.js', 'utf8');
  const hash = require('node:crypto').createHash('sha256')
    .update(fs.readFileSync('build/asset-manifest.json')).update(worker).digest('hex').slice(0, 12);
  fs.writeFileSync('build/edge-sw.js',
    `const VERSION = 'chefone-shell-${hash}';\nconst FILES = ${JSON.stringify(files)};\n` +
    worker);
} else {
  const missing = fs.readFileSync('scripts/edge-models.sha256', 'utf8').trim().split('\n')
    .map((line) => line.split('  ')[1]).filter((file) => !fs.existsSync(file));
  if (missing.length && process.env.npm_lifecycle_event === 'prebuild') {
    throw new Error('Edge model files are missing. Run npm run fetch:edge before building.');
  }
  const source = path.resolve('node_modules/onnxruntime-web/dist');
  fs.mkdirSync('public/wasm', { recursive: true });
  for (const name of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
    fs.copyFileSync(path.join(source, name), path.join('public/wasm', name));
  }
}
