/**
 * Colour extension acts on hidden texels only. Each material samples nearby
 * opaque pixels from its own panel. Summed colour tables give a smooth
 * continuation under the silhouette without projecting hard horizontal
 * smears, skin into locks of hair, or blue trim onto bare arms.
 */
function extend({ key, id, rank, matte, owner, labels, w, x0, y0, width, height, data, scale }) {
  if (!/^(hair|ear|leg|arm|body|skirt|tail|fringe)/.test(id)) return;
  const hair = /^(hair|ear|fringe)/.test(id);
  const dress = id === 'skirt';
  const leg = /^leg/.test(id);
  const summer = key === 'C' || key === 'D';
  const pitch = width + 1;
  const len = pitch * (height + 1);
  const tables = Array.from({ length: 4 }, () => new Int32Array(len));
  // RGB tests are material guards on samples, never edits to visible pixels.
  function eligible(r, g, b) {
    if (key === 'E') {
      if (hair) return r > g + 26 && b >= g - 5 && g < 124;
      if (leg) return r > g + 12 && g > 155 && b <= g + 4;
      if (id === 'body') return g > 146 && r-g < 60 && b <= g+8;
      if (!dress) return g > 100 && r > g && b <= g+4;
    }
    if (hair) return r >= b - 3 && r > g + 18 && b > g + 4 && g < 154;
    if (leg) return summer ? r > g + 7 && r > b + 2 && g > 130 : r < 148 && g < 135 && b < 130;
    if (dress) {
      if (key === 'D') return b >= r + 10 && g < 133;
      if (key === 'C') return b >= r + 4 && g >= 91;
      return r < 138 && g < 125 && r - g < 26;
    }
    if (r - g > 18 && b - g > 5 && r > b) return false;
    if (summer) return g > 110 && b > 110;
    return true;
  }
  for (let y = 0; y < height; y++) {
    let count = 0,
      red = 0,
      green = 0,
      blue = 0;
    for (let x = 0; x < width; x++) {
      const i = (y + y0) * w + x + x0,
        s = i * 4,
        idx = (y + 1) * pitch + x + 1;
      if (owner[i] === rank && matte[s + 3] === 255 && eligible(matte[s], matte[s + 1], matte[s + 2])) {
        count++;
        red += matte[s];
        green += matte[s + 1];
        blue += matte[s + 2];
      }
      tables[0][idx] = tables[0][idx - pitch] + count;
      tables[1][idx] = tables[1][idx - pitch] + red;
      tables[2][idx] = tables[2][idx - pitch] + green;
      tables[3][idx] = tables[3][idx - pitch] + blue;
    }
  }
  const radii = [3, 6, 10, 15, 21, 30, 44, 70, 120, 230].map((r) => Math.ceil(r * scale));
  const sum = (table, a, b, c, d) => table[d] - table[b] - table[c] + table[a];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y + y0) * w + x + x0;
      if (!labels[i] || owner[i] === rank) continue;
      const addr = 4 * (y * width + x);
      for (let r of radii) {
        const l = Math.max(0, x - r),
          t = Math.max(0, y - r) * pitch,
          right = Math.min(width, x + r + 1),
          btm = Math.min(height, y + r + 1) * pitch;
        const a = t + l,
          b = t + right,
          c = btm + l,
          d = btm + right;
        const count = sum(tables[0], a, b, c, d);
        if (count < 9) continue;
        const darken = hair ? 0.985 - 0.13 * Math.min(1, r / (32 * scale)) : 1;
        for (let k = 0; k < 3; k++) {
          data[addr + k] = Math.round((sum(tables[k + 1], a, b, c, d) * darken) / count);
        }
        data[addr + 3] = 255;
        break;
      }
    }
}
// The long hair behind the shoulders is hidden in the front drawing. Close
// the gap between upper and lower locks underneath the coat. The caller
// restricts bridges to fully opaque pixels covered by a higher ranked panel.
const bridges = {
  E: {hairBackL:[252,358,375,235,375,823,237,752], hairBackR:[375,235,483,358,512,752,375,823]},
  A: {
    hairBackL: [290, 214, 317, 194, 302, 270, 270, 347, 244, 323, 267, 274],
    hairBackR: [405, 198, 426, 213, 463, 275, 492, 345, 465, 352, 423, 280],
  },
  B: {
    hairBackL: [698, 199, 723, 194, 683, 313, 648, 345, 661, 293],
    hairBackR: [811, 195, 835, 217, 883, 309, 872, 331, 838, 268],
  },
  C: {
    hairBackL: [1115, 182, 1137, 201, 1102, 327, 1075, 414, 1039, 400],
    hairBackR: [1212, 185, 1237, 211, 1304, 373, 1281, 398, 1240, 289],
  },
  D: {
    hairBackL: [426, 254, 442, 283, 389, 445, 342, 619, 308, 614, 363, 414],
    hairBackR: [570, 259, 606, 316, 669, 451, 720, 542, 708, 596, 615, 406],
  },
};
module.exports = { extend, bridges };
