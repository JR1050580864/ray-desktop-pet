/**
 * Regression check against the original approved cutouts. Requires only
 * local files. The baseline captures the layout and nine immutable PNGs
 * (neutral, face, mouth, two eye whites, two irises and two eyelash layers).
 */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const scan = require('./check-seams');
const baseline = require('./seams.baseline.json');
const neutral = require('./parts.audit.json');
process.chdir(__dirname);
const audit = {};
for (const id of Object.keys(baseline)) {
  const rig = JSON.parse(fs.readFileSync(id + '/rig.json', 'utf8'));
  const previous = baseline[id];
  const signature = rig.layers.map(({ id, name, parent, pivot }) => [id, name, parent, pivot]);
  const facial = [
    'full.png',
    ...rig.layers.filter((l) => /^(eye|iris|lash|head|mouth)/.test(l.id)).map((l) => l.file),
  ];
  const bytes = [Buffer.from(JSON.stringify(signature)), ...facial.map((p) => fs.readFileSync(id + '/' + p))];
  const stable = createHash('sha256').update(Buffer.concat(bytes)).digest('hex');
  assert.equal(stable, previous.stable, id + ' changed neutral, face, or layer contract');
  const scans = scan(__dirname, id);
  const gapSamples = Object.fromEntries(Object.entries(scans).map(([r, v]) => [r, v.total]));
  assert.ok(
    Object.values(gapSamples).every((count) => count === 0),
    id + ' interior seam exposed',
  );
  assert.ok(neutral[id].overlap > previous.overlap, id + ' lost concealed padding');
  audit[id] = {
    canvas: [rig.width, rig.height],
    directions: 8,
    cuts: Object.keys(scans[4].gapByCut),
    displacementScale: rig.width / 500,
    overlapBefore: previous.overlap,
    overlapAfter: neutral[id].overlap,
    gapSamplesBefore: previous.gapSamples,
    gapSamplesAfter: gapSamples,
    stable,
  };
  console.log(
    id +
      ' stable layers, no exposed pixels across ' +
      Object.keys(gapSamples).length * 8 * audit[id].cuts.length +
      ' interior seam probes',
  );
}
// No historical scans exist for E. Test its cuts directly without
// treating a newly generated image as a pre-existing baseline.
{
  const id = 'E';
  const scans = scan(__dirname, id);
  const cuts = Object.keys(scans[4].gapByCut);
  for (const [radius, result] of Object.entries(scans)) {
    assert.equal(result.total, 0, id + ' interior gap under ' + radius + ' px translation');
  }
  audit[id] = {
    canvas: [neutral[id].width, neutral[id].height], cuts, directions: 8,
    displacementScale: neutral[id].width / 500,
    overlap: neutral[id].overlap,
    gapSamples: Object.fromEntries(Object.entries(scans).map(([r, v]) => [r, v.total])),
  };
  console.log(id, 'no exposed pixels across', cuts.length * 8 * Object.keys(scans).length, 'interior seam probes');
}
fs.writeFileSync('seams.audit.json', JSON.stringify(audit, null, 2) + '\n');
