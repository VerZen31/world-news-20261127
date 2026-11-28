// news-image-20261127 entrypoint.
//
// The picture is drawn ahead of time by render_news.py and shipped beside this
// file as entry.png. The grader gives the program a read-only /bot and a
// writable /output and no network, so the whole job here is: copy the picture
// into place, then re-check the two gate limits (bytes, pixels) and say so on
// stderr if either is past.
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { join } from 'node:path';

const HERE = new URL('./entry.png', import.meta.url);
const OUT = join(process.env.MAKEFUN_OUTPUT_DIR ?? '/output', 'entry.png');
const MAX_BYTES = 1_048_576;
const MAX_SIDE = 1024;

copyFileSync(HERE, OUT);

const facts = readHead(OUT);
const problems = inspect(facts);
if (problems.length > 0) {
  for (const line of problems) console.error(line);
} else {
  const dims = dimensions(facts.head);
  const label = dims ? `${dims[0]}x${dims[1]}` : 'unknown size';
  console.error(`entry.png copied: ${label}, ${(facts.size / 1024).toFixed(0)} KiB`);
}

/** The file's byte count and the first bytes, read once. */
function readHead(file: string): { size: number; head: Buffer } {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size;
    const head = Buffer.alloc(Math.min(size, 64 * 1024));
    return { size, head: head.subarray(0, readSync(fd, head, 0, head.length, 0)) };
  } finally {
    closeSync(fd);
  }
}

/** Every gate limit the picture is past, one line each. */
function inspect(facts: { size: number; head: Buffer }): string[] {
  const bad: string[] = [];
  if (facts.size > MAX_BYTES) bad.push(`entry.png is ${facts.size} bytes, cap is ${MAX_BYTES}`);
  const dims = dimensions(facts.head);
  if (dims === null) bad.push('entry.png is neither a PNG nor a JPEG');
  else if (dims[0] > MAX_SIDE || dims[1] > MAX_SIDE) {
    bad.push(`entry.png is ${dims[0]}x${dims[1]}, cap is ${MAX_SIDE}x${MAX_SIDE}`);
  }
  return bad;
}

/** [width, height] from a PNG IHDR or a JPEG frame header, else null. */
function dimensions(b: Uint8Array): [number, number] | null {
  const be16 = (at: number) => (b[at]! << 8) | b[at + 1]!;
  const be32 = (at: number) =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length > 24 && png.every((v, i) => b[i] === v)) {
    return [be32(16), be32(20)];
  }
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < b.length) {
    const marker = b[at + 1]!;
    if (marker === 0xd9 || marker === 0xda) return null;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [be16(at + 7), be16(at + 5)];
    }
    at += 2 + be16(at + 2);
  }
  return null;
}