/* Authoring export for the registered Live2D layer sets. No inference,
 * network access or extra resources required.  See masks.js for the landmarks.
 */
const fs = require('node:fs'),
  path = require('node:path');
const { PNG } = require('pngjs'),
  { writePsdBuffer } = require('ag-psd');
const configs = require('./masks');
process.chdir(__dirname);
const sourceDir = '../莱伊设定';
const checkOnly = process.argv.includes('--check');
const ids = process.argv
  .slice(2)
  .filter((a) => a !== '--check')
  .map((a) => a.toUpperCase());
// The isolated D9 rebuild only copies the original modules.
if (!ids.length || ids.includes('E')) Object.assign(configs, require('./masks-e.cjs').configs);
for (const id of ids) if (!Object.hasOwn(configs, id)) throw Error('Expected A, B, C, D or E');
function publish(filename, data) {
  if (checkOnly) {
    if (!fs.readFileSync(filename).equals(Buffer.from(data))) throw Error('Rebuild differs from ' + filename);
  } else {
    fs.writeFileSync(filename, data);
  }
}
const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
function exportRig(key, cfg) {
  const d = key === 'D',
    scale = d ? 1.5 : cfg.unit || 1;
  const sheet = Boolean(cfg.src);
  const src = cfg.src || (d ? 'D-晴湾逐浪-正面立绘.png' : '00-莱伊选装对照.png');
  const source = PNG.sync.read(fs.readFileSync(path.join(sourceDir, src)));
  if (!sheet && (source.width !== (d ? 1024 : 1536) || source.height !== (d ? 1536 : 1024)))
    throw Error('Source dimensions changed. Review masks.js before rebuilding ' + key);
  const w = 500 * scale,
    h = 980 * scale,
    ox = cfg.center - w / 2,
    oy = sheet ? 0 : -8 * scale,
    n = w * h;
  const matte = Buffer.alloc(4 * n),
    owner = new Uint8Array(n),
    mask = new Uint8Array(n);
  const dirs = [1, -1, w, -w],
    coords = (x, y) => [x - ox, y - oy];
  const px = (x, y) => x - ox + (y - oy) * w;
  // Convert vectors to scanline spans. Integer paths address pixel edges.
  function paint(p, draw) {
    const ys = p.filter((_, i) => i % 2);
    for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const y1 = p[i + 1],
          y2 = p[j + 1];
        if (y1 <= y + 0.5 !== y2 <= y + 0.5) xs.push(p[i] + ((y + 0.5 - y1) * (p[j] - p[i])) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let j = 0; j < xs.length; j += 2)
        for (let x = Math.round(xs[j]); x < Math.round(xs[j + 1]); x++) draw(px(x, y), x, y);
    }
  }
  const queue = new Int32Array(n), seen = new Uint8Array(n);
  const around = [1, -1, w, -w, w - 1, w + 1, -w + 1, -w - 1];
  if (sheet) require('./sheets-e.cjs').project(key, source).copy(matte);
  else extractOriginal();

  function extractOriginal() {
  // The left and right soles have a soft ground shadow baked into the source.
  // Limit the matte at the contact contour, before extracting the character.
  const ground = d ? 1372 : 925;
  cfg.soles.forEach((p) =>
    paint([p[0], ground - 2, ...p, p[p.length - 2], ground - 2], (i) => (mask[i] = 1)),
  );
  const solid = new Uint8Array(n);
  paint(cfg.torso, (i) => (solid[i] = 1));
  paint(
    [
      cfg.center - 32 * scale,
      122 * scale,
      cfg.center + 32 * scale,
      122 * scale,
      cfg.center + 32 * scale,
      202 * scale,
      cfg.center - 32 * scale,
      202 * scale,
    ],
    (i) => (solid[i] = 1),
  );
  const protect = {
    A: [[450, 530, 462, 530, 458, 621, 441, 602]],
    B: [
      [632, 492, 655, 495, 649, 529, 628, 522],
      [881, 498, 900, 493, 907, 519, 887, 529],
    ],
    C: [
      [
        1102, 314, 1127, 260, 1181, 289, 1235, 253, 1252, 293, 1263, 342, 1265, 372, 1288, 399, 1259, 430,
        1241, 411, 1101, 441, 1052, 413, 1076, 386,
      ],
      [1048, 490, 1064, 495, 1050, 524, 1035, 528],
      [1283, 482, 1300, 481, 1316, 522, 1294, 527],
      [1120, 849, 1147, 843, 1159, 911, 1116, 918],
      [1194, 850, 1217, 848, 1225, 908, 1182, 919],
    ],
    D: [
      [
        425, 363, 591, 367, 640, 424, 647, 465, 663, 507, 688, 549, 682, 558, 713, 600, 673, 597, 646, 575,
        667, 716, 596, 749, 367, 738, 363, 697, 377, 598, 302, 604, 343, 546, 361, 499, 368, 457, 386, 422,
      ],
    ],
  };
  // Boot-toe specular highlights are as pale as paper. Keep the
  // reflections opaque, separately from the open loops of the laces.
  if (key === 'A')
    protect[key].push([320, 920, 349, 920, 349, 940, 320, 940], [380, 920, 407, 920, 407, 940, 380, 940]);
  if (key === 'B')
    protect[key].push([721, 903, 748, 903, 748, 925, 721, 925], [787, 903, 812, 903, 812, 925, 787, 925]);
  if (key === 'C' || key === 'D') protect[key].push(cfg.accessory);
  if (key === 'D')
    protect[key].push(
      [403, 374, 413, 339, 433, 329, 442, 379],
      [435, 148, 450, 132, 497, 124, 558, 129, 571, 146, 564, 169, 531, 181, 453, 179],
      [292, 605, 317, 563, 323, 533, 359, 507, 363, 557, 335, 601, 299, 610],
      [642, 548, 680, 556, 719, 602, 693, 610],
    );
  protect[key].forEach((p) => paint(p, (i) => (solid[i] = 1)));
  const dist = new Uint8Array(n);
  // Zone in which small enclosed pale regions are gaps between locks rather
  // than white fabric, skin highlights, hardware or glass reflections.
  const brightGap = (x, y) => {
    const u = Math.abs(x - cfg.center);
    if (key === 'A')
      return (
        y < 130 ||
        (y < 240 && u > 55) ||
        (y < 310 && u > 130) ||
        (y < 550 && u > 139) ||
        (y > 537 && (u < 16 || u > 147 || (u > 63 && u < 79))) ||
        y > 748
      );
    if (key === 'B')
      return (
        y < 130 ||
        (y < 224 && u > 54) ||
        (y < 361 && u > 117) ||
        (y < 499 && u > 134) ||
        (y > 498 && y < 550 && (u > 142 || u < 105)) ||
        y > 542
      );
    if (key === 'C')
      return (
        y < 92 ||
        (y < 233 && u > 61) ||
        (y < 319 && u > 93) ||
        (y < 397 && u > 119) ||
        (y < 474 && u > 132) ||
        (y < 558 && u > 148) ||
        (y > 583 && u < 5)
      );
    return (
      y < 136 ||
      (y < 343 && u > 94) ||
      (y < 409 && u > 125) ||
      (y < 471 && u > 155) ||
      (y < 590 && u > 183) ||
      (y < 660 && u > 220) ||
      (y < 730 && u > 221) ||
      (y < 812 && u > 220) ||
      (y >= 811 && u > 137)
    );
  };
  for (let y = 0; y < cfg.footY; y++)
    for (let x = cfg.min; x < cfg.max; x++) {
      const i = px(x, y),
        j = 4 * (x + y * source.width),
        a = i * 4;
      if (y >= ground && !mask[i]) continue;
      const r = source.data[j],
        g = source.data[j + 1],
        b = source.data[j + 2];
      const delta = Math.max(Math.abs(r - (d ? 254 : 253)), Math.abs(g - 248), Math.abs(b - 243));
      dist[i] = delta;
      if (delta < 22 && !solid[i]) continue;
      matte[a] = r;
      matte[a + 1] = g;
      matte[a + 2] = b;
      matte[a + 3] = 255;
    }
  // Connected background gaps between thin locks of hair are retained;
  // isolated off-white textile highlights surrounded by the subject are opaque.

  for (let j = 0; j < n; j++) {
    if (seen[j]) continue;
    const fg = matte[4 * j + 3] > 0;
    let end = 1,
      start = 0;
    queue[0] = j;
    seen[j] = 1;
    while (start < end) {
      const i = queue[start++];
      for (const step of dirs) {
        const m = i + step;
        if (m >= 0 && m < n && !seen[m] && matte[m * 4 + 3] > 0 === fg) {
          seen[m] = 1;
          queue[end++] = m;
        }
      }
    }
    let keepHole = false;
    if (!fg && end < 5000) {
      let hits = 0,
        sum = 0;
      for (let k = 0; k < end; k++) {
        const i = queue[k],
          x = (i % w) + ox,
          y = Math.floor(i / w) + oy;
        if (brightGap(x, y)) hits++;
        sum += dist[i];
      }
      keepHole =
        (end >= 4 && hits / end > 0.42) || (end > 120 && sum / end <= 10) || (end > 500 && sum / end <= 13);
    }
    if (!fg && end < 5000 && !keepHole) {
      for (let k = 0; k < end; k++) {
        const i = queue[k],
          a = 4 * i;
        const srcIdx = 4 * ((i % w) + ox + (Math.floor(i / w) + oy) * source.width);
        source.data.copy(matte, a, srcIdx, srcIdx + 4);
      }
    }
  }
  // Clean only actual detached islands after preserving interior colours.
  seen.fill(0);
  for (let j = 0; j < n; j++) {
    if (seen[j] || !matte[4 * j + 3]) continue;
    let end = 1,
      start = 0;
    queue[0] = j;
    seen[j] = 1;
    while (start < end) {
      const i = queue[start++];
      for (const step of dirs) {
        const m = i + step;
        if (!seen[m] && matte[m * 4 + 3]) {
          seen[m] = 1;
          queue[end++] = m;
        }
      }
    }
    if (end <= 3)
      for (let k = 0; k < end; k++) {
        const i = queue[k];
        matte.fill(0, 4 * i, 4 * i + 4);
      }
  }
  // Recover fractional coverage on cutout contours using the local dark line
  // as a reference, then unpremultiply against the measured paper colour.
  const bg = [d ? 254 : 253, 248, 243];
  for (let i = 0; i < n; i++) {
    const a = 4 * i;
    if (!matte[a + 3]) continue;
    let boundary = false,
      max = 0;
    for (let off of dirs) {
      if (!matte[(i + off) * 4 + 3]) boundary = true;
      max = Math.max(max, dist[i + off], dist[i + 2 * off]);
    }
    if (!boundary) continue;
    const alpha = Math.max(0.06, Math.min(1, (dist[i] - 10) / Math.max(56, max * 0.9)));
    for (let c = 0; c < 3; c++) matte[a + c] = clamp(bg[c] + (matte[a + c] - bg[c]) / alpha);
    matte[a + 3] = clamp(alpha * 255);
  }
  }
  const layers = [];
  const names = {};

  function part(id, name, parent, pivot, p, overdraw = 4, fn = () => true) {
    const rank = layers.length + 1;
    layers.push({ id, rank, name, parent, pivot: coords(...pivot), overdraw: Math.round(overdraw * scale) });
    names[id] = rank;
    if (p)
      paint(p, (i, x, y) => {
        if (matte[4 * i + 3] && fn(x, y, i)) owner[i] = rank;
      });
  }
  const [ax, ay, bx, by] = cfg.earP,
    [elx, ely, erx, ery] = cfg.eyes;
  const [mx, my] = cfg.mouth,
    center = cfg.center,
    P = cfg.pivots;
  const rect = (l, t, r, b) => [l, t, r, t, r, b, l, b];
  for (const side of ['L', 'R']) {
    const left = side === 'L',
      s = left ? 'right' : 'left';
    part(
      'hairBack' + side,
      'back hair ' + s,
      'head',
      [center + scale * (left ? -36 : 36), ely + 24 * scale],
      rect(left ? cfg.min : center, 0, left ? center : cfg.max, cfg.footY),
      13,
    );
  }
  part('legL', 'legwear_right', null, P.legL, cfg.legs, 11);
  part('legR', 'legwear_left', null, P.legR, cfg.right, 11);
  const lower = sheet ? 909 : d ? 900 : 749;
  for (let y = lower; y < cfg.footY; y++)
    for (let x = cfg.min; x < cfg.max; x++) {
      const i = px(x, y);
      if (matte[4 * i + 3]) owner[i] = x < center ? names.legL : names.legR;
    }
  for (const side of ['L', 'R']) {
    const left = side === 'L',
      s = left ? 'right' : 'left';
    if (P['tail' + side])
      part('tail' + side, 'objects ' + s, 'body', P['tail' + side], left ? cfg.leftTail : cfg.rightTail, 6);
  }
  part('body', 'topwear', null, P.body, cfg.torso, 11);
  part('skirt', 'bottomwear', 'body', P.skirt, cfg.skirt, 8);
  part('armL', 'handwear_right', 'body', P.armL, cfg.armL, 5);
  part('armR', 'handwear_left', 'body', P.armR, cfg.armR, 5);
  part('tie', 'objects 3', sheet ? 'body' : 'skirt', P.tie, cfg.decoration, 0);
  part(
    'earL',
    'ears_right',
    'head',
    [ax, ay],
    sheet ? cfg.earL : [ax - 78 * scale, 0, ax + 15 * scale, 0, ...cfg.earL.slice(6, 10), ax - 76 * scale, ay + 9 * scale],
    5,
  );
  part(
    'earR',
    'ears_left',
    'head',
    [bx, by],
    sheet ? cfg.earR : [
      ...cfg.earR.slice(0, 2),
      bx - 18 * scale,
      by - 30 * scale,
      bx + 100 * scale,
      by - 30 * scale,
      bx + 103 * scale,
      by + 33 * scale,
      ...cfg.earR.slice(-4),
    ],
    5,
  );
  part('head', 'face', 'body', [center, my + 10 * scale], cfg.head, 36);
  part('hairFrontL', 'front hair side right', 'head', P.hairFrontL, cfg.hairL, 4);
  part('hairFrontR', 'front hair side left', 'head', P.hairFrontR, cfg.hairR, 4);
  part('fringe', 'front hair', 'head', [center, ely - 33 * scale], cfg.fringe, 4);
  part('accessory', 'headwear', 'head', [center, ely - 40 * scale], cfg.accessory, 0);
  for (const side of ['L', 'R']) {
    const left = side === 'L',
      s = left ? 'right' : 'left',
      x = left ? elx : erx,
      y = left ? ely : ery;
    const poly = cfg['eye' + side],
      piv = [x, y + scale];
    part('eye' + side, 'eyewhite ' + s, 'head', piv, poly, 0);
    const white = names['eye' + side];
    if (cfg['iris' + side] && cfg['lash' + side]) {
      part('iris' + side, 'irides ' + s, 'eye' + side, piv, cfg['iris' + side], 0,
        (_x, _y, i) => owner[i] === white);
      part('lash' + side, 'eyelash ' + s, 'eye' + side, piv, cfg['lash' + side], 0,
        (_x, _y, i) => owner[i] === white);
      continue;
    }
    part('iris' + side, 'irides ' + s, 'eye' + side, piv, poly, 0, (xx, yy, i) => {
      if (owner[i] !== white) return false;
      const u = (xx + 0.5 - x) / (6.8 * scale),
        v = (yy + 0.5 - y) / ((d ? 7.2 : 6.6) * scale);
      return u * u + v * v <= 1.04;
    });
    part('lash' + side, 'eyelash ' + s, 'eye' + side, piv, poly, 0, (xx, yy, i) => {
      const dx = (xx + 0.5 - x) / scale,
        dy = (yy + 0.5 - y) / scale;
      const lid = dy <= -4 + 0.022 * dx * dx + (left ? 0.018 : -0.018) * dx;
      return lid || (Math.abs(dx) > 7.7 && matte[i * 4 + 1] < 162 && dy <= 4);
    });
  }
  part(
    'mouth',
    'mouth close',
    'head',
    cfg.mouth,
    rect(mx - 6 * scale, my - 2 * scale, mx + 6 * scale, my + 3 * scale),
    0,
  );
  if (sheet) {
    const masks = require('./masks-e.cjs');
    masks.refine(owner, names, matte, w);
    masks.islands(owner, names, w, queue, seen);
  } else refineOriginal();
  function refineOriginal() {
  // Recover ownership of slivers enclosed by garment contours. None of
  // the rear locks should contain a piece of shin, sleeve, skirt or heel.
  // Nearby berry-red pixels act as hair seeds; all other residual pixels vote for
  // the closest garment. This also keeps uncovered skin under the chin
  // attached to the neck when the head turns.
  const free = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!owner[i] || owner[i] > 2) continue;
    const x = (i % w) + ox,
      y = Math.floor(i / w) + oy,
      u = Math.abs(x - center);
    const left = x < center,
      leg = left ? names.legL : names.legR;
    const a = i * 4,
      r = matte[a],
      g = matte[a + 1],
      b = matte[a + 2];
    const berry = r - g > 11 && b - g > 7 && r >= b && g < 190;
    let set = null;
    if (y < 125 * scale && u < 66 * scale) set = names.head;
    else if (y < 191 * scale && u < 35 * scale) set = names.head;
    else if (y >= 187 * scale && y < 214 * scale && u < 25 * scale) set = names.body;
    else if (y > 189 * scale && y < 378 * scale && u < 36 * scale) set = names.body;
    else if (key === 'A' && y > 377 && u < 82) set = y < 478 ? names.skirt : leg;
    else if (key === 'A' && y > 502 && x >= 280 && x < 318) set = names.legL;
    else if (key === 'A' && y > 553) set = u < 75 ? leg : left ? names.tailL : names.tailR;
    else if (key === 'B' && y > 395 && u < 74) set = y < 521 ? names.skirt : leg;
    else if (key === 'B' && y > 564) set = y < 610 && u > 67 ? (left ? names.tailL : names.tailR) : leg;
    else if (key === 'C' && y > 518 && u < 111) set = y > 618 && u < 69 ? leg : names.skirt;
    else if (key === 'C' && y > 556) set = names.skirt;
    else if (key === 'D' && y > 584 && u < 90) set = y < 699 ? names.skirt : leg;
    else if (!berry) free[i] = 1;
    if (set) owner[i] = set;
  }
  let qstart = 0,
    qend = 0;
  for (let i = 0; i < n; i++) {
    if (!owner[i] || free[i]) continue;
    if (dirs.some((step) => free[i + step])) queue[qend++] = i;
  }
  while (qstart < qend) {
    const i = queue[qstart++];
    for (const step of dirs) {
      const j = i + step;
      if (!free[j]) continue;
      owner[j] = owner[i];
      free[j] = 0;
      queue[qend++] = j;
    }
  }
  // Small fringe components should follow their enclosing layer. Preserve
  // detached accessories intentionally and consolidate only residual seams.

  seen.fill(0);
  for (let j = 0; j < n; j++) {
    const rank = owner[j];
    if (seen[j] || !rank || rank >= names.tie) continue;
    let count = 1,
      cur = 0;
    queue[0] = j;
    seen[j] = 1;
    const votes = new Uint32Array(layers.length + 1);
    while (cur < count) {
      const pos = queue[cur++];
      for (const step of around) {
        const m = pos + step;
        if (owner[m] === rank) {
          if (!seen[m]) {
            seen[m] = 1;
            queue[count++] = m;
          }
        } else if (owner[m]) votes[owner[m]]++;
      }
    }
    if (count < (rank <= 2 ? 110 : 42) * scale) {
      let pick = 0;
      for (let r = 1; r < votes.length; r++) if (votes[r] > votes[pick]) pick = r;
      if (pick) for (let k = 0; k < count; k++) owner[queue[k]] = pick;
    }
  }
  // Snap narrow, bright material slivers around cuffs and garments to the
  // matching panel. Hair is strongly berry-coloured on these drawings.
  for (let y = 153 * scale; y < cfg.footY; y += 1) {
    const py = Math.floor(y);
    for (let x = cfg.min; x < cfg.max; x++) {
      const i = px(x, py),
        rank = owner[i];
      if (!rank) continue;
      const u = Math.abs(x - center),
        a = i * 4,
        r = matte[a],
        g = matte[a + 1],
        b = matte[a + 2];
      const left = x < center,
        arm = left ? names.armL : names.armR;
      if (key === 'A' && py > 433 && py < 552 && u > 73 && rank === names.legR) owner[i] = arm;
      if (
        key === 'B' &&
        py > 505 &&
        py < 565 &&
        u > 66 &&
        u < 82 &&
        [names.legL, names.legR].includes(rank) &&
        r > g + 20
      )
        owner[i] = left ? 1 : 2;
      if (key === 'D' && py > 662 && py < 805 && [names.legL, names.legR].includes(rank)) {
        if ((left && x < 393) || (!left && x > 621)) owner[i] = arm;
        else if (g > r + 2 || b > r + 5) owner[i] = names.skirt;
      }
      if (rank > 2 || py < 225 * scale) continue;
      const cold = r < g + 13 || r < b || g > 192;
      if (!cold) continue;
      if (key === 'A' && u < 146 && py < 545) owner[i] = arm;
      if (key === 'B' && u < 146 && py < 552) owner[i] = u > 52 ? arm : names.skirt;
      if (key === 'C' && u < 152 && py < 552) owner[i] = arm;
      if (key === 'D' && u < 221 && py < 813) owner[i] = arm;
    }
  }
  require('./refine-panels')({ key, w, h, ox, oy, center, matte, owner, names, paint, scale });
  }
  const eyeRanks = layers.filter((p) => /^(eye|iris|lash)/.test(p.id)).map((p) => p.rank);
  const faceRanks = new Set([...eyeRanks, names.mouth]);
  // Dilate concealed lower layers ONLY below opaque parts, retaining the
  // original source colours at every visible pixel of the composite.
  const children = [],
    out = [];
  if (!checkOnly) fs.mkdirSync(key + '/parts', { recursive: true });
  const png = (file, width, height, data) =>
    publish(key + '/' + file, PNG.sync.write({ width, height, data }, { colorType: 6 }));
  png('full.png', w, h, matte);
  for (const part of layers) {
    const { id, rank, parent, pivot, name } = part;
    // Chebyshev supports protect axial and diagonal movement equally.
    // Arms and torso underneath the braid need a wider extension.
    const widths = {
      hairBackL: 24,
      hairBackR: 24,
      legL: 18,
      legR: 18,
      tailL: 16,
      tailR: 16,
      body: 22,
      skirt: 20,
      armL: 20,
      armR: 18,
      earL: 17,
      earR: 17,
      hairFrontL: 14,
      hairFrontR: 14,
      fringe: 12,
    };
    const overdraw = widths[id] ? Math.round(widths[id] * scale) : part.overdraw;
    const neighbours = widths[id] ? around : dirs;
    const labels = new Int32Array(n);
    let start = 0,
      end = 0;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      count = 0;
    for (let i = 0; i < n; i++) {
      if (owner[i] !== rank) continue;
      labels[i] = i;
      count++;
      if (overdraw > 0 && neighbours.some((step) => owner[i + step] > rank)) queue[end++] = i;
    }
    for (let r = 0; r < overdraw; r++) {
      let prev = end;
      while (start < prev) {
        const i = queue[start++];
        for (let step of neighbours) {
          const j = i + step;
          if (labels[j] || owner[j] <= rank || matte[j * 4 + 3] !== 255) continue;
          if (sheet && id.startsWith('hairBack') && Math.floor(j / w) > 911) continue;
          if (sheet && id.startsWith('arm') && Math.floor(j / w) < 346) continue;
          if (sheet && id === 'body') {
            const row = Math.floor(j / w), radius = Math.abs(j % w - center);
            if ((row < 331 && radius > 28) || (row < 348 && radius > 43)) continue;
          }
          if (sheet && id === 'skirt' && Math.abs(j % w - center) > 134) continue;
          if (id === 'head' && Math.floor(j / w) + oy > my + 14 * scale) continue;
          labels[j] = labels[i];
          queue[end++] = j;
        }
      }
    }
    const { extend, bridges } = require('./extend-fabric');
    if (bridges[key]?.[id])
      paint(bridges[key][id], (i) => {
        if (owner[i] > rank && matte[i * 4 + 3] === 255 && !labels[i]) labels[i] = -2;
      });
    // Underpaint for mobile features, using nearby skin from the same face.
    if (id === 'head') {
      for (let i = 0; i < n; i++) {
        if (!faceRanks.has(owner[i])) continue;
        const ey = owner[i] === names.mouth ? my : i % w < w / 2 ? ely : ery;
        const dx = (i % w) + ox;
        const py = owner[i] === names.mouth ? ey + 4 * scale : ey + Math.round(9 * scale);
        let ref = px(dx, py);
        if (matte[ref * 4 + 1] < 196) ref = px(Math.round((dx + center) / 2), Math.round(py));
        labels[i] = ref;
      }
    }
    if (/^eye/.test(id)) {
      const iris = names['iris' + id.slice(-1)],
        lash = names['lash' + id.slice(-1)];
      for (let i = 0; i < n; i++) if (owner[i] === iris || owner[i] === lash) labels[i] = -1;
    }
    if (count === 0) throw Error('Empty layer ' + id);
    for (let i = 0; i < n; i++)
      if (labels[i]) {
        const x = i % w,
          y = Math.floor(i / w);
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x + 1);
        y1 = Math.max(y1, y + 1);
      }
    const width = x1 - x0,
      height = y1 - y0,
      data = Buffer.alloc(4 * width * height);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * w + x,
          ref = labels[i],
          addr = 4 * ((y - y0) * width + x - x0);
        if (ref === 0) continue;
        if (ref === -2) {
          data.set([107, 50, 72, 255], addr);
          continue;
        }
        if (ref === -1) {
          data.set([253, 245, 248, 255], addr);
          continue;
        }
        const a = ref * 4;
        // Behind the silhouette of a sleeve the continuation should sample
        // the hair pigment, never its bright edge against a white garment.
        if (
          rank <= 2 &&
          ref !== i &&
          (matte[a + 1] > 170 || matte[a] - matte[a + 1] < 17 || matte[a] < matte[a + 2])
        ) {
          let pick = 0;
          for (let r = 1; r <= 15 && !pick; r++) {
            for (const off of around) {
              const k = ref + off * r;
              if (
                owner[k] !== rank ||
                matte[k * 4 + 1] > 160 ||
                matte[k * 4] - matte[k * 4 + 1] < 18 ||
                matte[k * 4] < matte[k * 4 + 2]
              )
                continue;
              pick = k;
              break;
            }
          }
          if (pick) {
            data.set(matte.subarray(4 * pick, 4 * pick + 3), addr);
            data[addr + 3] = 255;
            continue;
          }
        }
        data[addr] = matte[a];
        data[addr + 1] = matte[a + 1];
        data[addr + 2] = matte[a + 2];
        data[addr + 3] = ref === i ? matte[a + 3] : 255;
      }
    if (overdraw) extend({ key, id, rank, matte, owner, labels, w, x0, y0, width, height, data, scale });
    // Diffuse only concealed pixels. The fixed boundary is the actual
    // painted contour on that layer, preserving every visible texel.
    const hidden = [];
    if (overdraw > 0) {
      for (let y = y0 + 1; y < y1 - 1; y++)
        for (let x = x0 + 1; x < x1 - 1; x++) {
          const i = y * w + x,
            j = (y - y0) * width + x - x0;
          if (labels[i] && labels[i] !== i && !faceRanks.has(owner[i])) hidden.push(4 * j);
        }
      const steps = [4, -4, 4 * width, -4 * width];
      for (let pass = 0; pass < (id === 'head' ? 44 : 18); pass++) {
        for (let k = 0; k < hidden.length; k++) {
          const j = hidden[pass % 2 ? k : hidden.length - 1 - k];
          let r = 0,
            g = 0,
            b = 0,
            n = 0;
          for (let step of steps) {
            const v = j + step;
            if (data[v + 3] !== 255) continue;
            r += data[v];
            g += data[v + 1];
            b += data[v + 2];
            n++;
          }
          if (n > 0) {
            data[j] = Math.round(r / n);
            data[j + 1] = Math.round(g / n);
            data[j + 2] = Math.round(b / n);
          }
        }
      }
    }
    const file = 'parts/' + id + '.png';
    png(file, width, height, data);
    children.push({
      name,
      left: x0,
      top: y0,
      imageData: { width, height, data: new Uint8ClampedArray(data) },
    });
    // Tessellate the shoulder-to-tank transition and waistband at the same
    // finer pitch. Step is expressed in solver units, not source pixels.
    const detail = sheet && /^(arm[LR]|body|skirt)$/.test(id) ? { step: 7 } : {};
    out.push({ id, name, file, x: x0, y: y0, w: width, h: height, pivot, parent, visiblePixels: count, ...detail });
  }
  const psd = {
    width: w,
    height: h,
    imageData: { width: w, height: h, data: new Uint8ClampedArray(matte) },
    children,
  };
  publish(key + '/' + key + '.psd', writePsdBuffer(psd, { noBackground: true }));
  const rig = {
    version: 1,
    id: key,
    title: cfg.name,
    width: w,
    height: h,
    source: '../../莱伊设定/' + src,
    sourceOrigin: [ox, oy],
    ...(sheet && {sourceTransform: require('./sheets-e.cjs').sheets[key].scale,
      sheetOrigin: require('./sheets-e.cjs').sheets[key].origin, canvasOrigin: [center,require('./sheets-e.cjs').sheets[key].top]}),
    footY: cfg.footY - oy,
    eyeLine: (ely + ery) * 0.5 - oy,
    layers: out,
  };
  publish(key + '/rig.json', JSON.stringify(rig, null, 2) + '\n');
  console.log(checkOnly ? 'Verified' : 'Wrote', key, out.length, 'layers', w, h);
}
for (const id of ids.length ? ids : Object.keys(configs)) exportRig(id, configs[id]);
