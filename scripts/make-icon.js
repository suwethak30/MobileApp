/*
 * Generates renderer/assets/logo.png (256x256) without any image libraries.
 * Run with: node scripts/make-icon.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 256;
const OUT = path.join(__dirname, '..', 'renderer', 'assets', 'logo.png');

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function smooth(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

function roundedRectCoverage(x, y, rx) {
  const cx = SIZE / 2, cy = SIZE / 2, half = SIZE / 2 - 4;
  const qx = Math.abs(x - cx) - (half - rx);
  const qy = Math.abs(y - cy) - (half - rx);
  const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rx;
  return 1 - smooth(-0.8, 0.8, dist);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const pixels = Buffer.alloc(SIZE * SIZE * 4);

const c1 = [75, 139, 245];
const c2 = [29, 78, 216];
const white = [255, 255, 255];
const teal = [45, 212, 191];

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const px = x + 0.5, py = y + 0.5;
    const bg = roundedRectCoverage(px, py, 58);
    const grad = clamp((px + py) / (SIZE * 2), 0, 1);
    let rgb = mix(c1, c2, grad);

    // White ring
    const cx = 128, cy = 132;
    const dRing = Math.abs(Math.hypot(px - cx, py - cy) - 70) - 7;
    const ring = 1 - smooth(-0.8, 0.8, dRing);
    rgb = mix(rgb, white, ring * 0.96);

    // Check mark
    const d1 = distToSegment(px, py, 94, 134, 119, 158) - 7.5;
    const d2 = distToSegment(px, py, 119, 158, 165, 107) - 7.5;
    const check = 1 - smooth(-0.8, 0.8, Math.min(d1, d2));
    rgb = mix(rgb, white, check);

    // Teal dot
    const dDot = Math.hypot(px - 196, py - 60) - 22;
    const dot = 1 - smooth(-0.8, 0.8, dDot);
    rgb = mix(rgb, teal, dot);

    const i = (y * SIZE + x) * 4;
    pixels[i] = Math.round(rgb[0]);
    pixels[i + 1] = Math.round(rgb[1]);
    pixels[i + 2] = Math.round(rgb[2]);
    pixels[i + 3] = Math.round(bg * 255);
  }
}

/* --- Minimal PNG encoder --- */
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0;
  pixels.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
]);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png);
console.log('Wrote ' + OUT + ' (' + png.length + ' bytes)');
