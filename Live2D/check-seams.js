/**
 * Probe closed interior seams without moving the silhouette in the model file.
 * For a stack split between k-1 and k, display layer k and everything above it
 * translated relative to the lower layers. A hole occurs when neither band
 * covers the pixel. Ignore paths crossing an existing transparent contour.
 */
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
function scan(folder, id, distances = [4, 6, 8, 10, 12, 16]) {
  const read = (name) => fs.readFileSync(path.join(folder, id, name));
  const { width: w, height: h, layers } = JSON.parse(read('rig.json'));
  const n = w * h;
  const bottom = new Uint8Array(n),
    top = new Uint8Array(n);
  for (let li = 0; li < layers.length; li++) {
    const l = layers[li],
      tex = PNG.sync.read(read(l.file)).data;
    for (let y = 0; y < l.h; y++)
      for (let x = 0; x < l.w; x++) {
        if (tex[(y * l.w + x) * 4 + 3] !== 255) continue;
        const i = (l.y + y) * w + l.x + x;
        if (!bottom[i]) bottom[i] = li + 1;
        top[i] = li + 1;
      }
  }
  const cuts = ['legL', 'body', 'skirt', 'armL', 'tie', 'earL', 'head', 'hairFrontL', 'fringe'];
  const ranks = cuts.map((id) => layers.findIndex((l) => l.id === id) + 1);
  const out = {};
  for (const radius of distances) {
    const gapByCut = Object.fromEntries(cuts.map((c) => [c, 0]));
    let total = 0;
    for (const step of [1, -1, w, -w, w - 1, w + 1, -w + 1, -w - 1]) {
      const distance = Math.round(
        ((w / 500) * radius) / (Math.abs(step) === 1 || Math.abs(step) === w ? 1 : Math.SQRT2),
      );
      const off = step * distance;
      for (let i = 0; i < n; i++) {
        const lower = bottom[i],
          upper = top[i - off];
        if (!lower || !upper || upper >= lower) continue;
        let inside = true;
        for (let j = i - step; j !== i - off; j -= step)
          if (!top[j]) {
            inside = false;
            break;
          }
        if (!inside) continue;
        for (let k = 0; k < cuts.length; k++)
          if (ranks[k] <= lower && upper < ranks[k]) {
            gapByCut[cuts[k]]++;
            total++;
          }
      }
    }
    out[radius] = { total, gapByCut };
  }
  return out;
}
if (require.main === module) {
  const root = path.resolve(process.argv[2] || __dirname);
  const results = {};
  for (const id of ['A', 'B', 'C', 'D']) {
    const rec = (results[id] = scan(root, id));
    console.log(id);
    for (const r in rec)
      console.log(
        '  ' + r + 'px',
        rec[r].total,
        Object.entries(rec[r].gapByCut)
          .filter(([_, n]) => n)
          .map(([l, n]) => l + '=' + n)
          .join(','),
      );
  }
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(results, null, 2) + '\n');
}
module.exports = scan;
