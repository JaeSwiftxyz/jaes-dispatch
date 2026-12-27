// Run `node tools/dispatch/art/build-art.js` to regenerate the pixel PNGs; no packages required.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { PALETTE } from './palette.js';
import { buildEngineArt } from './engine-art.js';

const output = fileURLToPath(new URL('../assets/', import.meta.url));
fs.mkdirSync(output, { recursive: true });

function canvas(width, height, colour = null) {
  const data = new Uint8Array(width * height * 4);
  if (colour) for (let index = 0; index < width * height; index++) data.set(colour, index * 4);
  return { width, height, data };
}
const rgb = hex => [...hex.match(/\w\w/g).map(value => parseInt(value, 16)), 255];
const C = Object.fromEntries(PALETTE.map((colour, index) => [index, rgb(colour)]));
const rgba = (hex, alpha = 255) => [...hex.match(/\w\w/g).map(value => parseInt(value, 16)), alpha];
function pixel(image, x, y, colour) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  image.data.set(colour, (y * image.width + x) * 4);
}
function rect(image, x, y, width, height, colour) { for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) pixel(image, col, row, colour); }
function line(image, x0, y0, x1, y1, colour, width = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let step = 0; step <= steps; step++) rect(image, Math.round(x0 + (x1 - x0) * step / steps - (width - 1) / 2), Math.round(y0 + (y1 - y0) * step / steps - (width - 1) / 2), width, width, colour);
}
function poly(image, points, colour) {
  const minY = Math.min(...points.map(point => point[1])), maxY = Math.max(...points.map(point => point[1]));
  for (let y = minY; y <= maxY; y++) {
    const intersections = [];
    for (let index = 0; index < points.length; index++) {
      const [x0, y0] = points[index], [x1, y1] = points[(index + 1) % points.length];
      if (y0 === y1 || y < Math.min(y0, y1) || y >= Math.max(y0, y1)) continue;
      intersections.push(x0 + (y - y0) / (y1 - y0) * (x1 - x0));
    }
    intersections.sort((a, b) => a - b);
    for (let index = 0; index < intersections.length; index += 2) for (let x = Math.ceil(intersections[index]); x <= intersections[index + 1]; x++) pixel(image, x, y, colour);
  }
}
function ellipse(image, cx, cy, rx, ry, colour) { for (let y = -ry; y <= ry; y++) { const width = Math.floor(rx * Math.sqrt(Math.max(0, 1 - y * y / (ry * ry)))); rect(image, cx - width, cy + y, width * 2 + 1, 1, colour); } }
function noise(seed) { let state = seed; return () => { state = state * 16807 % 2147483647; return state / 2147483647; }; }
const random = noise(92821);

function png(image) {
  const rows = [];
  for (let y = 0; y < image.height; y++) rows.push(0, ...image.data.subarray(y * image.width * 4, (y + 1) * image.width * 4));
  const crcTable = Array.from({ length: 256 }, (_, value) => { let crc = value; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ crc >>> 1 : crc >>> 1; return crc >>> 0; });
  const crc = data => { let value = 0xffffffff; for (const byte of data) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8); return (value ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const name = Buffer.from(type), body = Buffer.from(data), length = Buffer.alloc(4), checksum = Buffer.alloc(4); length.writeUInt32BE(body.length); checksum.writeUInt32BE(crc(Buffer.concat([name, body]))); return Buffer.concat([length, name, body, checksum]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(image.width, 0); header.writeUInt32BE(image.height, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Uint8Array.from(rows), { level: 9 })), chunk('IEND', [])]);
}

function skyline(image) {
  rect(image, 0, 0, 480, 560, C[1]);
  for (let y = 0; y < 340; y++) {
    const mix = y / 340, colour = [Math.round(11 + 12 * mix), Math.round(17 + 18 * mix), Math.round(29 + 22 * mix), 255];
    rect(image, 0, y, 480, 1, colour);
  }
  for (let index = 0; index < 56; index++) { const x = random() * 480, y = random() * 110; pixel(image, x, y, rgba('#5f798d', 50 + random() * 80)); }
  for (let layer = 0; layer < 3; layer++) {
    let x = -12;
    while (x < 490) {
      const width = 22 + Math.floor(random() * 35), height = 60 + Math.floor(random() * (160 - layer * 18)), y = 272 - height + layer * 22;
      const base = [[13, 25, 38, 255], [17, 31, 45, 255], [21, 37, 49, 255]][layer];
      rect(image, x, y, width, height, base);
      rect(image, x, y, 1, height, rgba('#344857', 90));
      if (random() > .55) { rect(image, x + 5, y - 4, width - 10, 4, base); line(image, x + width / 2, y - 4, x + width / 2, y - 14, rgba('#344857', 150)); }
      for (let wx = x + 5; wx < x + width - 4; wx += 8) for (let wy = y + 8; wy < 280; wy += 12) {
        if (random() > .52) rect(image, wx, wy, 2, 3, rgba(random() > .8 ? '#c39a64' : '#4a6373', 40 + layer * 30));
      }
      x += width + 4 + Math.floor(random() * 9);
    }
  }
  // Soft city haze is deliberately stepped into broad bands, not a smooth digital gradient.
  rect(image, 0, 266, 480, 4, rgba('#526575', 14)); rect(image, 0, 276, 480, 3, rgba('#526575', 11));
}

function masonry(image) {
  const left = 52, right = 450, top = 132, bottom = 534;
  rect(image, left, top, right - left, bottom - top, C[15]);
  for (let y = top; y < bottom; y += 6) {
    rect(image, left, y, right - left, 1, C[12]);
    const offset = ((y - top) / 6) % 2 ? 0 : 11;
    for (let x = left - offset; x < right; x += 23) {
      const shade = random();
      if (shade > .45) rect(image, x + 1, y + 1, 21, 4, rgba(shade > .85 ? '#36525a' : '#2a454e', 130));
      rect(image, x, y, 1, 6, C[12]);
      if (random() > .86) { pixel(image, x + 3, y + 3, C[17]); pixel(image, x + 4, y + 4, C[13]); }
    }
  }
  // Side returns and heavy concrete courses make the block feel like a structure, not wallpaper.
  poly(image, [[450, 132], [467, 145], [467, 534], [450, 534]], C[13]);
  for (let y = 138; y < 534; y += 12) line(image, 450, y, 466, y + 8, C[12]);
  for (const y of [130, 266, 410, 530]) { rect(image, 48, y, 405, 5, C[14]); rect(image, 48, y, 405, 1, C[18]); rect(image, 48, y + 5, 405, 2, C[10]); }
  // Damp trails below ledges and windows.
  for (let index = 0; index < 54; index++) {
    const x = 57 + random() * 390, y = [140, 274, 418][index % 3], length = 3 + random() * 23;
    rect(image, x, y, 1, length, rgba('#091a20', 45 + random() * 60));
    if (index % 4 === 0) rect(image, x + 1, y, 1, length * .5, rgba('#648086', 20));
  }
}

function windowFrame(image, x, y, lit, variant) {
  rect(image, x - 4, y - 4, 40, 49, rgba('#07141b', 180));
  rect(image, x - 3, y - 3, 38, 47, C[14]); rect(image, x - 3, y - 3, 38, 1, C[18]);
  rect(image, x, y, 32, 38, lit ? C[32] : C[4]); rect(image, x + 1, y + 1, 30, 36, lit ? C[33] : C[6]);
  if (lit) {
    rect(image, x + 2, y + 2, 28, 34, variant % 3 === 0 ? C[34] : C[33]);
    rect(image, x + 2, y + 29, 28, 7, C[32]);
    if (variant % 4 === 0) { // Bookcase, plant and a warm desk lamp.
      rect(image, x + 3, y + 6, 8, 23, C[31]);
      for (let shelf = 0; shelf < 3; shelf++) { rect(image, x + 3, y + 10 + shelf * 7, 8, 1, C[30]); for (let book = 0; book < 4; book++) rect(image, x + 4 + book * 2, y + 6 + shelf * 7, 1, 4, C[(book + variant) % 2 ? 36 : 40]); }
      rect(image, x + 20, y + 27, 7, 2, C[30]); line(image, x + 23, y + 26, x + 23, y + 17, C[30]); poly(image, [[x + 18, y + 18], [x + 28, y + 18], [x + 26, y + 13], [x + 20, y + 13]], C[35]);
      ellipse(image, x + 17, y + 26, 3, 5, C[20]); rect(image, x + 15, y + 29, 5, 4, C[28]);
    } else if (variant % 4 === 1) { // Half-drawn blinds, with a figure working late.
      for (let blind = 0; blind < 5; blind++) rect(image, x + 2, y + 3 + blind * 4, 28, 2, rgba('#f5d99b', 220));
      ellipse(image, x + 20, y + 20, 3, 4, C[31]); rect(image, x + 16, y + 24, 9, 8, C[30]);
      rect(image, x + 4, y + 29, 23, 3, C[31]); rect(image, x + 7, y + 25, 7, 4, C[4]);
    } else if (variant % 4 === 2) { // Curtains, framed print and tiny shelves.
      poly(image, [[x + 2, y + 2], [x + 8, y + 2], [x + 6, y + 36], [x + 2, y + 36]], C[28]);
      poly(image, [[x + 24, y + 2], [x + 30, y + 2], [x + 30, y + 36], [x + 26, y + 36]], C[28]);
      rect(image, x + 12, y + 9, 9, 12, C[32]); rect(image, x + 13, y + 10, 7, 10, C[39]); rect(image, x + 15, y + 13, 3, 5, C[36]);
      rect(image, x + 10, y + 29, 16, 2, C[30]); rect(image, x + 11, y + 24, 3, 5, C[27]);
    } else { // Kitchen tiles and hanging utensils.
      for (let ty = y + 3; ty < y + 22; ty += 5) for (let tx = x + 3; tx < x + 29; tx += 5) rect(image, tx, ty, 4, 4, C[33]);
      line(image, x + 5, y + 8, x + 26, y + 8, C[30]); for (let utensil = 0; utensil < 4; utensil++) { line(image, x + 8 + utensil * 5, y + 8, x + 8 + utensil * 5, y + 15, C[31]); ellipse(image, x + 8 + utensil * 5, y + 16, 1, 2, C[31]); }
      rect(image, x + 4, y + 27, 25, 5, C[32]);
    }
  } else {
    rect(image, x + 2, y + 2, 28, 34, C[5]);
    poly(image, [[x + 3, y + 3], [x + 12, y + 3], [x + 4, y + 20], [x + 3, y + 20]], C[7]);
    rect(image, x + 3, y + 29, 27, 5, C[4]);
    if (variant % 3 === 0) { line(image, x + 4, y + 4, x + 27, y + 32, C[6]); line(image, x + 25, y + 4, x + 5, y + 32, C[6]); }
  }
  rect(image, x + 15, y, 2, 38, C[13]); rect(image, x, y + 19, 32, 2, C[13]);
  rect(image, x + 16, y + 1, 1, 35, rgba('#829093', 100));
  rect(image, x - 4, y + 38, 40, 4, C[17]); rect(image, x - 5, y + 42, 42, 2, C[12]); rect(image, x - 4, y + 38, 40, 1, lit ? C[34] : C[18]);
  // Rain beads on the sill, not an even noise field.
  if (variant % 2 === 0) { pixel(image, x + 3, y + 37, C[40]); pixel(image, x + 24, y + 38, C[40]); }
}

function fireEscape(image) {
  for (const y of [223, 363]) {
    rect(image, 66, y, 62, 3, C[8]); rect(image, 65, y + 3, 64, 2, C[2]);
    for (let x = 69; x < 127; x += 6) { rect(image, x, y - 18, 1, 18, C[7]); rect(image, x, y - 18, 1, 1, C[10]); }
    rect(image, 66, y - 19, 62, 2, C[7]);
    line(image, 70, y + 5, 90, y + 20, C[6], 2); line(image, 124, y + 5, 104, y + 20, C[6], 2);
  }
  for (let step = 0; step < 20; step++) { line(image, 121 - step * 2, 229 + step * 6, 129 - step * 2, 229 + step * 6, C[7]); }
  line(image, 123, 228, 81, 350, C[7], 2); line(image, 132, 228, 90, 350, C[7], 2);
}

function rooftop(image) {
  rect(image, 49, 120, 406, 13, C[8]); rect(image, 49, 120, 406, 2, C[10]);
  rect(image, 54, 108, 150, 12, C[14]); rect(image, 53, 108, 152, 2, C[17]);
  rect(image, 281, 110, 169, 10, C[14]); rect(image, 281, 110, 169, 2, C[17]);
  // Tar seams and shallow puddles catch the receiver light.
  for (let x = 63; x < 440; x += 42) line(image, x, 112, x + 5, 120, C[10]);
  rect(image, 213, 116, 53, 2, rgba('#608697', 100)); rect(image, 221, 118, 37, 1, rgba('#d7a15b', 90));
  // Air handler, fan grille, rust and service label.
  rect(image, 158, 77, 50, 33, C[11]); rect(image, 160, 79, 46, 29, C[14]); rect(image, 158, 77, 50, 2, C[18]);
  rect(image, 163, 82, 22, 22, C[9]); ellipse(image, 174, 93, 8, 8, C[7]);
  for (let angle = 0; angle < 8; angle++) { const theta = angle / 8 * Math.PI * 2; line(image, 174, 93, 174 + Math.cos(theta) * 7, 93 + Math.sin(theta) * 7, C[10]); }
  ellipse(image, 174, 93, 2, 2, C[11]); rect(image, 190, 83, 11, 4, C[17]); rect(image, 190, 91, 12, 1, C[10]); rect(image, 190, 95, 9, 1, C[10]);
  rect(image, 164, 106, 4, 4, C[9]); rect(image, 196, 106, 4, 4, C[9]);
  line(image, 200, 83, 202, 105, rgba('#a85f4e', 130));
  // Vent stack with cowl.
  rect(image, 238, 83, 13, 28, C[14]); rect(image, 239, 83, 3, 27, C[17]); rect(image, 235, 79, 21, 5, C[8]); rect(image, 236, 78, 19, 2, C[18]); rect(image, 239, 84, 11, 3, C[10]);
  // Aerial, guy wires and junction box.
  line(image, 317, 110, 317, 35, C[10], 2); line(image, 306, 52, 328, 52, C[10]); line(image, 309, 42, 325, 42, C[10]);
  line(image, 317, 48, 294, 110, C[6]); line(image, 317, 48, 339, 110, C[6]); rect(image, 313, 100, 9, 8, C[8]); pixel(image, 318, 102, C[24]);
  line(image, 317, 105, 341, 112, C[11]); line(image, 341, 112, 361, 116, C[11]);
  // Concealed sign, most of its neon dead.
  rect(image, 352, 55, 65, 37, C[9]); rect(image, 354, 57, 61, 33, C[13]);
  // JAE: dark J and A, with the E still buzzing.
  rect(image, 362, 63, 8, 2, C[39]); rect(image, 366, 63, 2, 13, C[39]); rect(image, 362, 74, 6, 2, C[39]); rect(image, 362, 74, 2, 4, C[39]);
  rect(image, 378, 76, 2, 2, C[39]); rect(image, 380, 65, 2, 13, C[39]); rect(image, 382, 63, 2, 2, C[39]); rect(image, 384, 65, 2, 13, C[39]); rect(image, 380, 70, 4, 2, C[39]);
  rect(image, 398, 63, 2, 15, C[24]); rect(image, 398, 63, 9, 2, C[24]); rect(image, 398, 70, 8, 2, C[24]); rect(image, 398, 77, 9, 2, C[24]);
  rect(image, 348, 96, 3, 16, C[9]); rect(image, 416, 96, 3, 16, C[9]);
}

function street(image) {
  rect(image, 0, 534, 480, 26, C[10]); rect(image, 0, 534, 480, 2, C[17]); rect(image, 0, 540, 480, 20, C[12]);
  for (let index = 0; index < 48; index++) { const x = random() * 480, y = 543 + random() * 16; rect(image, x, y, 4 + random() * 17, 1, rgba(index % 5 === 0 ? '#d7a15b' : '#628392', 20 + random() * 50)); }
  rect(image, 211, 536, 24, 20, rgba('#d7a15b', 14)); rect(image, 215, 539, 14, 17, rgba('#d7a15b', 15));
  // Bollard and discarded delivery crate.
  rect(image, 30, 509, 7, 29, C[9]); rect(image, 29, 509, 9, 3, C[17]); rect(image, 31, 514, 5, 4, C[33]);
  rect(image, 365, 511, 36, 25, C[28]); rect(image, 367, 513, 32, 21, C[30]); for (let y = 516; y < 533; y += 5) rect(image, 368, y, 30, 2, C[28]);
  line(image, 368, 513, 397, 534, C[28]);
}

function operativeSheet() {
  const image = canvas(144, 48);
  for (let frame = 0; frame < 3; frame++) {
    const ox = frame * 48, crouch = frame === 0 ? 4 : 0, reach = frame === 1 ? 5 : 0;
    // Boots and bent legs: a low, readable silhouette rather than a stick figure.
    rect(image, ox + 12, 35, 12, 5, C[9]); rect(image, ox + 25, 36, 10, 4, C[9]);
    poly(image, [[ox + 18, 24 + crouch], [ox + 29, 24 + crouch], [ox + 30, 35], [ox + 23, 36], [ox + 20, 29 + crouch], [ox + 14, 35], [ox + 10, 34]], C[13]);
    // Hooded waterproof jacket with seam and shoulder highlight.
    poly(image, [[ox + 15, 13 + crouch], [ox + 26, 12 + crouch], [ox + 32, 23 + crouch], [ox + 28, 29 + crouch], [ox + 16, 27 + crouch], [ox + 11, 21 + crouch]], C[20]);
    line(image, ox + 16, 16 + crouch, ox + 25, 25 + crouch, C[21]); line(image, ox + 17, 27 + crouch, ox + 26, 28 + crouch, C[11]);
    // Hood, face in profile and mask.
    ellipse(image, ox + 20, 10 + crouch, 8, 8, C[19]); ellipse(image, ox + 22, 9 + crouch, 5, 6, C[21]);
    rect(image, ox + 23, 8 + crouch, 5, 5, C[29]); rect(image, ox + 24, 11 + crouch, 6, 3, C[13]); pixel(image, ox + 27, 9 + crouch, C[35]);
    rect(image, ox + 16, 4 + crouch, 7, 2, C[22]);
    // Arms anticipate, then release the capsule into the intake.
    line(image, ox + 25, 17 + crouch, ox + 32 + reach, 22 + crouch, C[20], 4);
    line(image, ox + 19, 18 + crouch, ox + 29 + reach, 25 + crouch, C[21], 3);
    rect(image, ox + 31 + reach, 22 + crouch, 4, 3, C[29]); rect(image, ox + 29 + reach, 25 + crouch, 4, 3, C[29]);
    if (frame === 1) { rect(image, ox + 40, 29, 5, 5, C[24]); rect(image, ox + 41, 30, 3, 2, C[25]); }
    // Small radio and red status diode.
    rect(image, ox + 11, 19 + crouch, 3, 5, C[9]); pixel(image, ox + 12, 20 + crouch, C[45]); line(image, ox + 12, 19 + crouch, ox + 12, 15 + crouch, C[10]);
  }
  return image;
}

function capsuleSheet() {
  const image = canvas(32, 16);
  rect(image, 6, 4, 20, 8, C[11]); rect(image, 8, 3, 16, 10, C[14]); rect(image, 9, 3, 14, 2, C[24]);
  rect(image, 9, 5, 14, 5, C[23]); rect(image, 10, 5, 12, 2, C[25]); rect(image, 9, 10, 14, 1, C[19]);
  rect(image, 5, 4, 3, 8, C[17]); rect(image, 24, 4, 3, 8, C[17]); pixel(image, 6, 5, C[10]); pixel(image, 25, 5, C[10]);
  return image;
}

const block = canvas(480, 560);
skyline(block); masonry(block);
const windows = [[86, 164], [166, 164], [252, 164], [343, 164], [86, 302], [166, 302], [252, 302], [343, 302], [86, 438], [166, 438], [252, 438], [343, 438]];
windows.forEach(([x, y], index) => windowFrame(block, x, y, [0, 3, 7, 8, 9].includes(index), index));
windowFrame(block, 196, 435, true, 0);
fireEscape(block); rooftop(block); street(block);
fs.writeFileSync(path.join(output, 'block.png'), png(block));
fs.writeFileSync(path.join(output, 'operative.png'), png(operativeSheet()));
fs.writeFileSync(path.join(output, 'capsule.png'), png(capsuleSheet()));
const engines = buildEngineArt({ canvas, rect, line, poly, ellipse, pixel, png, C, rgba, noise });
fs.writeFileSync(path.join(output, 'engine.png'), png(engines.desktop));
fs.writeFileSync(path.join(output, 'engine-portrait.png'), png(engines.portrait));
console.log('Generated block.png, engine.png, engine-portrait.png, operative.png and capsule.png with a fixed pixel palette.');
