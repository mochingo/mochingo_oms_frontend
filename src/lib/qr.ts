/**
 * Makes QR codes (ISO/IEC 18004) from text, without a library: byte mode, error correction level M.
 * Everything a link needs and nothing more.
 */

/** By version, 1 to 40: check bytes per block, and number of blocks. */
const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

/** Bytes that fit into a version, data and check bytes together. */
const capacity = (v: number) => {
  let bits = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; bits -= (25 * n - 10) * n - 55; if (v >= 7) bits -= 36; }
  return bits >> 3;
};

const times = (a: number, b: number) => {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; }
  return z;
};
const checkBytes = (data: number[], n: number) => {
  const divisor = Array<number>(n).fill(0);
  divisor[n - 1] = 1;
  for (let i = 0, root = 1; i < n; i++, root = times(root, 2)) for (let j = 0; j < n; j++) divisor[j] = times(divisor[j], root) ^ (divisor[j + 1] ?? 0);
  const rest = Array<number>(n).fill(0);
  for (const b of data) { const f = b ^ rest.shift()!; rest.push(0); divisor.forEach((d, i) => { rest[i] ^= times(d, f); }); }
  return rest;
};

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a pattern is to read: long runs, solid squares, shapes that look like a corner, too much of one colour. */
const penalty = (m: boolean[][]) => {
  const n = m.length;
  let sum = 0;
  let dark = 0;
  for (const get of [(a: number, b: number) => m[a][b], (a: number, b: number) => m[b][a]]) {
    for (let a = 0; a < n; a++) {
      let run = 0;
      let bits = 0;
      for (let b = 0; b < n; b++) {
        run = b && get(a, b) === get(a, b - 1) ? run + 1 : 1;
        if (run === 5) sum += 3; else if (run > 5) sum++;
        bits = ((bits << 1) | Number(get(a, b))) & 0x7ff;
        if (b >= 10 && (bits === 0x5d0 || bits === 0x05d)) sum += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) dark++;
    if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) sum += 3;
  }
  return sum + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
};

/** Rows of dark (true) and light squares, or null when the text is too long for a QR code. */
export const qrMatrix = (text: string): boolean[][] | null => {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1;
  const room = () => capacity(v) - CHECK[v - 1] * BLOCKS[v - 1];
  while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > room() * 8) v++;
  if (v > 40) return null;

  // The text as bits: mode, length, bytes, end mark, padding.
  const bits: number[] = [];
  const add = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  add(4, 4);
  add(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => add(b, 8));
  add(0, Math.min(4, room() * 8 - bits.length));
  add(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room() * 8; pad ^= 0xec ^ 0x11) add(pad, 8);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));

  // Split into blocks with their check bytes, then taken in turns.
  const count = BLOCKS[v - 1];
  const short = Math.floor(capacity(v) / count) - CHECK[v - 1];
  const long = capacity(v) % count;
  let at = 0;
  const blocks = Array.from({ length: count }, (_, i) => { const part = data.slice(at, (at += short + (i >= count - long ? 1 : 0))); return { part, check: checkBytes(part, CHECK[v - 1]) }; });
  const all: number[] = [];
  for (let i = 0; i <= short; i++) blocks.forEach((b) => { if (i < b.part.length) all.push(b.part[i]); });
  for (let i = 0; i < CHECK[v - 1]; i++) blocks.forEach((b) => all.push(b.check[i]));

  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const fixed = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const set = (x: number, y: number, on: boolean) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = on; fixed[y][x] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const square = (cx: number, cy: number, r: number, light: number[]) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) set(cx + x, cy + y, !light.includes(Math.max(Math.abs(x), Math.abs(y)))); };
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]]) square(x, y, 4, [2, 4]);
  if (v > 1) {
    const num = Math.floor(v / 7) + 2;
    const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (num * 2 - 2)) * 2;
    const spots = [6, ...Array.from({ length: num - 1 }, (_, i) => n - 7 - (num - 2 - i) * step)];
    spots.forEach((x, i) => spots.forEach((y, j) => { if (!((i === 0 && j === 0) || (i === 0 && j === num - 1) || (i === num - 1 && j === 0))) square(x, y, 2, [1]); }));
  }
  if (v >= 7) {
    let rest = v;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const info = (v << 12) | rest;
    for (let i = 0; i < 18; i++) { const on = ((info >>> i) & 1) === 1; const a = n - 11 + (i % 3); const b = Math.floor(i / 3); set(a, b, on); set(b, a, on); }
  }
  const format = (mask: number) => {
    let rest = mask; // level M is 00
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const info = ((mask << 10) | rest) ^ 0x5412;
    const on = (i: number) => ((info >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, on(i));
    set(8, 7, on(6)); set(8, 8, on(7)); set(7, 8, on(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, on(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, on(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, on(i));
    set(8, n - 8, true);
  };
  format(0);

  // Up and down in pairs of columns, from the right.
  let bit = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) for (const x of [right, right - 1]) {
      const y = ((right + 1) & 2) === 0 ? n - 1 - i : i;
      if (!fixed[y][x] && bit < all.length * 8) { m[y][x] = ((all[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1; bit++; }
    }
  }
  const flip = (mask: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x]; };
  const scores = MASKS.map((_, i) => { flip(i); format(i); const score = penalty(m); flip(i); return score; });
  const best = scores.indexOf(Math.min(...scores));
  flip(best);
  format(best);
  return m;
};
