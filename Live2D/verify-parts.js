/** Verify the source layer set independently from PSD2Live's runtime export. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { PNG } = require('pngjs');
const { readPsd, initializeCanvas } = require('ag-psd');
process.chdir(__dirname);
initializeCanvas(
  () => {
    throw Error('Expected plain RGBA buffers');
  },
  (width, height) => ({ width, height, data: new Uint8ClampedArray(4 * width * height) }),
);
const digest = (data) => createHash('sha256').update(data).digest('hex');
const names = ['A', 'B', 'C', 'D', 'E'];
const report = {};
for (const id of names) {
  const rig = JSON.parse(fs.readFileSync(id + '/rig.json', 'utf8'));
  assert.equal(rig.id, id);
  const { width, height, layers } = rig;
  const base = fs.readFileSync(id + '/' + rig.source);
  // E uses a native-resolution crop of the approved portrait. Check both
  // the registered matte and the original texels without any resampling.
  const original = PNG.sync.read(base);
  if (id === 'E') {
    assert.deepEqual([width,height], [750,1470]);
    assert.deepEqual(rig.sheetOrigin, [515,10]);
    assert.deepEqual(rig.canvasOrigin, [375,26]);
    assert.equal(rig.sourceTransform, 1);
  }
  const source = rig.sourceTransform
    ? { width, height, data: require('./sheets-e.cjs').project(id, original) }
    : original;
  const bytes = fs.readFileSync(id + '/' + id + '.psd');
  const model = readPsd(bytes, { useImageData: true, skipThumbnail: true });
  const png = PNG.sync.read(fs.readFileSync(id + '/full.png'));
  assert.equal(rig.id, id);
  assert.equal(model.colorMode, 3);
  assert.equal(model.bitsPerChannel, 8);
  assert.equal(model.width, width);
  assert.equal(model.height, height);
  assert.equal(png.width, width);
  assert.equal(png.height, height);
  assert.equal(model.children.length, layers.length);
  const parts = new Map(layers.map((l) => [l.id, l]));
  assert.equal(parts.size, layers.length);
  const composite = new Uint8ClampedArray(4 * width * height);
  const supports = new Uint8Array(width * height);
  for (const [index, l] of layers.entries()) {
    const { x, y, w, h, file, name, pivot, visiblePixels } = l;
    const child = model.children[index];
    const tag = id + '/' + file;
    const data = PNG.sync.read(fs.readFileSync(tag));
    assert.ok(visiblePixels > 0, tag);
    assert.equal(name, child.name, tag);
    assert.equal(child.left, x, tag);
    assert.equal(child.top, y, tag);
    assert.equal(child.right, x + w, tag);
    assert.equal(child.bottom, y + h, tag);
    assert.equal(data.width, w, tag);
    assert.equal(data.height, h, tag);
    assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height, tag);
    assert.ok(pivot.length === 2 && pivot.every(Number.isFinite));
    assert.ok(Buffer.from(child.imageData.data).equals(data.data), tag + ' PSD and PNG pixel data differ');
    const chain = new Set([l.id]);
    for (let p = l.parent; p; p = parts.get(p).parent) {
      assert.ok(parts.has(p) && !chain.has(p), tag + ' missing parent or cycle');
      chain.add(p);
    }
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const p = 4 * (r * w + c),
          i = 4 * ((r + y) * width + c + x);
        const a = data.data[p + 3] / 255;
        if (a === 0) continue;
        supports[i / 4]++;
        const residual = ((1 - a) * composite[i + 3]) / 255;
        for (let k = 0; k < 3; k++)
          composite[i + k] = (a * data.data[p + k] + residual * composite[i + k]) / (a + residual);
        composite[i + 3] = (a + residual) * 255;
      }
  }
  let mismatches = 0,
    overlap = 0,
    pixels = 0,
    unchanged = 0,
    opaque = 0;
  const [dx, dy] = rig.sourceOrigin;
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    const j = 4 * (dx + (i % width) + (dy + Math.floor(i / width)) * source.width);
    let same = true;
    for (let c = 0; c < 4; c++) {
      if (png.data[p + c] !== composite[p + c]) mismatches++;
      if (source.data[j + c] !== composite[p + c]) same = false;
    }
    if (!composite[p + 3]) continue;
    pixels++;
    if (same) unchanged++;
    if (composite[p + 3] === 255) {
      opaque++;
      if (id === 'E') {
        const x = i % width + rig.sheetOrigin[0] - rig.canvasOrigin[0];
        const y = Math.floor(i / width) + rig.sheetOrigin[1] - rig.canvasOrigin[1];
        const q = 4 * (x + y * original.width);
        for (let k = 0; k < 4; k++)
          assert.equal(composite[p+k], original.data[q+k], 'E native portrait registration');
      }
    }
    if (supports[i] >= 2) overlap++;
  }
  assert.equal(mismatches, 0, id + ' layer stack differs from full.png');
  assert.ok(unchanged / opaque > 0.999, id + ' changed opaque source colour');
  assert.ok(overlap > 12000);
  assert.equal(
    pixels,
    layers.reduce((sum, l) => sum + l.visiblePixels, 0),
  );
  assert.ok(parts.get('earL').y < parts.get('earR').y);
  for (const side of ['L', 'R']) {
    const hair = parts.get('hairBack' + side);
    assert.ok(hair.y + hair.h < 0.63 * height, 'Rear hair crosses a shin');
    const eye = parts.get('eye' + side);
    const head = parts.get('head');
    const headImage = PNG.sync.read(fs.readFileSync(id + '/' + head.file));
    for (let r = 0; r < eye.h; r++)
      for (let c = 0; c < eye.w; c++) {
        const off = 4 * ((eye.y + r - head.y) * head.w + eye.x + c - head.x);
        assert.ok(headImage.data[off + 3] === 255, id + ' uncovered blink region');
      }
  }
  for (let r = Math.round(0.126 * height); r < Math.round(0.51 * height); r++)
    for (let x = -10; x <= 10; x++) {
      assert.equal(composite[4 * (r * width + width / 2 + x) + 3], 255, id + ' hole through face or body');
    }
  if (id === 'A' || id === 'B') {
    const baseY = id === 'A' ? 926 : 909;
    const centers = id === 'A' ? [334, 392] : [735, 799];
    for (const center of centers)
      for (let y = baseY; y < baseY + 14; y++)
        for (let x = center - 10; x < center + 10; x++)
          assert.equal(
            composite[4 * ((y - dy) * width + x - dx) + 3],
            255,
            id + ' transparent boot highlight',
          );
  }
  report[id] = {
    name: rig.title,
    width,
    height,
    layers: layers.length,
    pixels,
    opaque,
    unchanged,
    overlap,
    mismatches,
    sourceSha256: digest(base),
    psdSha256: digest(bytes),
  };
  console.log(
    id,
    rig.title,
    layers.length + ' layers',
    pixels + ' visible pixels',
    overlap + ' overlapping pixels',
    mismatches + ' differences',
  );
}
fs.writeFileSync('parts.audit.json', JSON.stringify(report, null, 2) + '\n');
