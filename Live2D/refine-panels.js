/**
 * Distinguish cloth, locks, and cords where they overlap in the traced panels.
 * All masks address the approved drawing. Ownership changes never change a
 * visible pixel's RGBA value, and the registered layer order is left intact.
 */
function refinePanels({ key, w, h, ox, oy, center, matte, owner, names, paint, scale }) {
  const n = w * h;
  const around = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const point = (x, y) => x - ox + (y - oy) * w;
  const range = (l, t, r, b, cb) => {
    for (let y = t; y < b; y++)
      for (let x = l; x < r; x++) {
        const i = point(x, y),
          a = 4 * i;
        if (owner[i]) cb(i, x, y, matte[a], matte[a + 1], matte[a + 2]);
      }
  };
  const pigment = (r, g, b) => r >= b - 6 && r - g >= 15 && b - g >= 6 && g < 184;
  const berry = (i) => pigment(matte[4 * i], matte[4 * i + 1], matte[4 * i + 2]);
  const edgeOfLock = (i) => berry(i) || (around.some((s) => berry(i + s)) && matte[4 * i + 1] < 145);
  // Remove fibres of the wrong material from the inner and outer seam of
  // either sleeve. Protect its red button pulls and the flowers in the braid.
  range(center - 190 * scale, 216 * scale, center + 190 * scale, 560 * scale, (i, x, y, r, g, b) => {
    const u = Math.abs(x - center),
      left = x < center;
    if (owner[i] !== names.armL && owner[i] !== names.armR) return;
    if (u >= 65 * scale && pigment(r, g, b) && r < 213 && g < 152) {
      const closeToZip = key === 'A' && y > 348 && y < 468 && u < 94;
      if (!closeToZip) owner[i] = left ? names.hairBackL : names.hairBackR;
    }
  });
  if (key === 'C' || key === 'D') {
    const d = key === 'D';
    const blossoms = d
      ? [
          [445, 306, 19],
          [432, 368, 16],
          [423, 433, 19],
        ]
      : [
          [1128, 223, 11],
          [1109, 255, 11],
          [1096, 305, 15],
        ];
    function bloom(x, y) {
      return blossoms.some(([cx, cy, r]) => (cx - x) ** 2 + (cy - y) ** 2 < r * r);
    }
    const braid = d
      ? [
          435, 318, 479, 313, 472, 360, 446, 409, 456, 452, 463, 494, 447, 548, 438, 579, 417, 566, 402, 571,
          388, 564, 404, 535, 410, 514, 409, 468, 404, 418, 413, 370,
        ]
      : [
          1109, 238, 1140, 236, 1133, 267, 1127, 302, 1128, 348, 1114, 371, 1098, 381, 1084, 374, 1082, 353,
          1080, 309, 1096, 275,
        ];
    paint(braid, (i, x, y) => {
      if (!owner[i]) return;
      if (edgeOfLock(i) || bloom(x, y)) owner[i] = names.hairFrontL;
    });
    range(d ? 387 : 1074, d ? 323 : 253, d ? 483 : 1149, d ? 581 : 389, (i, x, y, r, g, b) => {
      if (owner[i] !== names.hairFrontL || edgeOfLock(i) || bloom(x, y)) return;
      if (d) owner[i] = x >= 448 || (x > 432 && y > 519) ? names.body : names.armL;
      else owner[i] = x > 1122 ? names.body : names.armL;
    });
    if (!d) {
      // Follow the scalloped dress lining without gluing the thighs to it.
      range(1113, 572, 1237, 620, (i, x, y, r, g, b) => {
        if (owner[i] === names.skirt && r - b >= 7 && r - g >= 11)
          owner[i] = x < center ? names.legL : names.legR;
      });
      // The camera is worn over the dress, not sewn to the left cuff.
      paint([1110, 420, 1159, 425, 1153, 466, 1143, 471, 1094, 463], (i) => {
        if (owner[i]) owner[i] = names.skirt;
      });
    } else {
      // Separate the cover-up's ruffle from the two legs and the low hair.
      range(373, 671, 643, 867, (i, x, y, r, g, b) => {
        const left = x < center;
        if (y > 700 && Math.abs(x - center) > 82 && pigment(r, g, b) && r < 215)
          owner[i] = left ? names.hairBackL : names.hairBackR;
        if (
          y < 797 &&
          Math.abs(x - center) > 85 &&
          (owner[i] === names.legL || owner[i] === names.legR) &&
          b > r + 1
        )
          owner[i] = left ? names.armL : names.armR;
        if (y > 700 && y < 774 && Math.abs(x - center) < 10 && b > r - 2)
          owner[i] = left ? names.legL : names.legR;
      });
    }
    // Extract the rose-coloured side cord. Keep its outline but return the
    // pale material and the leg behind the dangling ends to their own layers.
    const pink = (i) => {
      const a = 4 * i,
        r = matte[a],
        g = matte[a + 1],
        b = matte[a + 2];
      return r - g > 35 && r - b > 7 && b - g > 12 && r > 105;
    };
    range(d ? 395 : 1083, d ? 590 : 466, d ? 497 : 1135, d ? 823 : 678, (i, x, y, r, g, b) => {
      if (owner[i] !== names.tie) return;
      const keep = pink(i) || (around.some((s) => pink(i + s)) && g < 172);
      if (keep) return;
      if (!d && y > 618) return; // the cord is itself the outside silhouette
      if (d && y > 668 && r > b + 5) owner[i] = names.legL;
      else if (d && y < 610 && r > b + 8) owner[i] = names.body;
      else if (d && x < 411 && y < 627) owner[i] = names.armL;
      else owner[i] = names.skirt;
    });
  }
  // Locks stop behind the cuff and skirt. The warm shaded edge of a hand
  // and the rose ties at the hip are both close to the hair palette.
  if (key === 'C') {
    range(1037, 423, 1300, 559, (i, x, y, r, g, b) => {
      if (owner[i] > 2) return;
      if (x < 1099 && x > 1063 - (y - 423) * 0.31 && (!pigment(r, g, b) || g > 122)) owner[i] = names.armL;
      if (x >= 1260 && x < 1270 + (y - 423) * 0.33 && (!pigment(r, g, b) || g > 122)) owner[i] = names.armR;
    });
  }
  if (key === 'D') {
    range(392, 595, 629, 815, (i, x, y, r, g, b) => {
      if (owner[i] === names.tie) return;
      if (y < 676 && x > 403 && x < 614 && r < b + 7) owner[i] = names.skirt;
      else if (y < 692 && x > 400 && x < 612 && owner[i] <= 2) owner[i] = names.skirt;
      else if (y > 686 && x > 403 && x < 501 && owner[i] <= 2) owner[i] = names.legL;
      else if (y > 686 && x > 529 && x < 608 && owner[i] <= 2) owner[i] = names.legR;
    });
  }
  // Trim the right temple strand by its pigment. Follow the wavy lock
  // beyond the straight portions of the original artist's outline.
  const curl = {
    A: [390, 218, 404, 216, 427, 270, 429, 304, 409, 347, 402, 344, 414, 297, 412, 279],
    B: [790, 211, 802, 211, 807, 265, 795, 263],
    C: [
      1199, 226, 1210, 228, 1233, 288, 1237, 332, 1220, 360, 1201, 357, 1202, 344, 1216, 345, 1222, 317, 1216,
      287,
    ],
    D: [554, 322, 569, 324, 603, 377, 608, 411, 595, 431, 586, 381, 562, 351],
  };
  paint(curl[key], (i) => {
    if (owner[i] && edgeOfLock(i)) owner[i] = names.hairFrontR;
  });
  range(center + 15 * scale, 229 * scale, center + 79 * scale, 368 * scale, (i, x, y) => {
    if (owner[i] === names.hairFrontR && !edgeOfLock(i))
      owner[i] = x - center >= 49 * scale ? names.armR : names.body;
  });
  // Small disconnected islands can belong to a neighbouring silhouette
  // (especially pale antialiasing on isolated strands). Resolve by adjacency.
  const visited = new Uint8Array(n),
    queue = new Int32Array(n);
  const mobile = [
    names.armL,
    names.armR,
    names.body,
    names.skirt,
    names.legL,
    names.legR,
    names.hairFrontR,
    names.hairFrontL,
    names.hairBackL,
    names.hairBackR,
  ];
  for (let i = 0; i < n; i++) {
    const rank = owner[i];
    if (!rank || visited[i] || !mobile.includes(rank)) continue;
    let start = 0,
      end = 1;
    queue[0] = i;
    visited[i] = 1;
    const votes = new Uint32Array(32);
    while (start < end) {
      const j = queue[start++];
      for (const s of around) {
        const k = j + s;
        if (owner[k] !== rank) {
          if (owner[k] && mobile.includes(owner[k])) votes[owner[k]]++;
          continue;
        }
        if (!visited[k]) {
          visited[k] = 1;
          queue[end++] = k;
        }
      }
    }
    const limit =
      (rank <= 2 ? 56 : rank === names.hairFrontL || rank === names.hairFrontR ? 25 : 210) * scale * scale;
    if (end > limit) continue;
    const sourceX = (i % w) + ox,
      sourceY = Math.floor(i / w) + oy;
    if (rank <= 2 && key === 'C' && sourceY > 410 && Math.abs(sourceX - center) < 140) {
      for (let j = 0; j < end; j++) owner[queue[j]] = sourceX < center ? names.armL : names.armR;
      continue;
    }
    let pick = 0;
    for (const candidate of mobile) if (votes[candidate] > votes[pick]) pick = candidate;
    const y = Math.floor(i / w) + oy;
    if (!pick && rank > 2 && y > 175 * scale && y < 558 * scale)
      pick = i % w < w / 2 ? names.hairBackL : names.hairBackR;
    if (pick) for (let j = 0; j < end; j++) owner[queue[j]] = pick;
  }
  // Cord openings are enclosed by the loop. The component vote cannot see
  // the cloth outside it, so explicitly assign its lining to the skirt.
  if (key === 'D') {
    range(393, 593, 618, 816, (i, x, y, r, g, b) => {
      if (y < 692 && owner[i] <= 2 && x > 399 && x < 610) owner[i] = names.skirt;
      if (y > 661 && y < 815 && x >= 414 && x <= 456) {
        if (r > g + 30 && r > b + 5 && b > g + 8 && r > 97) {
          owner[i] = names.tie;
        } else if (owner[i] !== names.tie) {
          owner[i] = y < 673 || (y < 687 && b > r) ? names.skirt : names.legL;
        }
      }
      if (y > 698 && x >= 400 && x < 499 && owner[i] === names.hairBackL)
        owner[i] = x < 411 && y < 790 && b > r - 5 ? names.armL : names.legL;
    });
    // Keep the visible violet cover-up behind both forearms.
    range(301, 415, 726, 805, (i, x, y, r, g, b) => {
      if (owner[i] > 2) return;
      if ((g > 166 || b > r + 6 || r > 228) && x > 318 && x < 703)
        owner[i] = x < center ? names.armL : names.armR;
    });
  }
  if (key === 'C') {
    range(1083, 463, 1133, 616, (i, x, y, r, g, b) => {
      if (owner[i] === names.hairBackL) owner[i] = names.skirt;
      if (r > g + 26 && r > b + 5 && b > g + 7 && r > 85 && y >= 471 && y <= 570) owner[i] = names.tie;
    });
    range(1041, 412, 1307, 557, (i, x, y, r, g, b) => {
      if (owner[i] > 2) return;
      if (g > 165 || b > r + 6 || r > 228) owner[i] = x < center ? names.armL : names.armR;
    });
  }
}
module.exports = refinePanels;
