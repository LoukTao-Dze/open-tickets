// PWA icon generator (no external image deps).
// Draws the favicon's ticket mark on the app's dark background at standard PWA sizes.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT_DIR = new URL('../public/icons/', import.meta.url);
const SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const BG = [0x10, 0x14, 0x1a]; // matches theme_color / background_color in the manifest

function crc32(buf) {
  let c;
  const table =
    crc32.table ??
    (crc32.table = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        c = n;
        for (let k = 0; k < 8; k++) {
          c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        t[n] = c >>> 0;
      }
      return t;
    })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

// Ticket mark from public/favicon.svg (64x64 viewBox), rasterised with 4x4 supersampling.
const SAMPLES = 4;
const MARK_BLUE = [0x58, 0xa6, 0xff];
const MARK_INK = [0x10, 0x14, 0x1a];
// The ticket spans 60 of 64 units; 60% of the icon keeps it inside the maskable safe zone.
const MARK_SHARE = 0.6;
const TICKET_WIDTH = 60;
const DOT_YS = [17, 26.1, 35.2, 44.3];

function roundedRectDistance(x, y, left, top, width, height, radius) {
  const dx = Math.abs(x - (left + width / 2)) - (width / 2 - radius);
  const dy = Math.abs(y - (top + height / 2)) - (height / 2 - radius);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}

function markColorAt(x, y) {
  const inTicket =
    roundedRectDistance(x, y, 2, 8, 60, 48, 8) <= 0 &&
    Math.hypot(x - 46, y - 8) > 6 &&
    Math.hypot(x - 46, y - 56) > 6;
  if (!inTicket) return BG;
  if (roundedRectDistance(x, y, 9, 19, 24, 8, 4) <= 0) return MARK_INK;
  if (roundedRectDistance(x, y, 9, 35, 15, 8, 4) <= 0) {
    return MARK_BLUE.map((channel, i) => Math.round(channel * 0.4 + MARK_INK[i] * 0.6));
  }
  if (DOT_YS.some((dotY) => Math.hypot(x - 46, y - dotY) <= 2)) return MARK_INK;
  return MARK_BLUE;
}

function pixelAt(px, py, size) {
  const scale = (size * MARK_SHARE) / TICKET_WIDTH;
  const sum = [0, 0, 0];
  for (let sy = 0; sy < SAMPLES; sy++) {
    for (let sx = 0; sx < SAMPLES; sx++) {
      const x = 32 + (px + (sx + 0.5) / SAMPLES - size / 2) / scale;
      const y = 32 + (py + (sy + 0.5) / SAMPLES - size / 2) / scale;
      const color = markColorAt(x, y);
      sum[0] += color[0];
      sum[1] += color[1];
      sum[2] += color[2];
    }
  }
  return sum.map((channel) => Math.round(channel / (SAMPLES * SAMPLES)));
}

function buildPng(size) {
  const rowBytes = size * 4;
  const raw = Buffer.alloc((rowBytes + 1) * size);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (rowBytes + 1);
    raw[rowStart] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixelAt(x, y, size);
      const offset = rowStart + 1 + x * 4;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = 0xff;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  writeFileSync(new URL(`icon-${size}x${size}.png`, OUT_DIR), buildPng(size));
}
console.log(`Generated ${SIZES.length} icons in public/icons/`);
