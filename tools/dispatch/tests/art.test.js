import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_LAYOUTS, PALETTE } from '../art/palette.js';

const directory = path.resolve('tools/dispatch/assets');

describe('Dispatch pixel assets', () => {
  it('uses one low-resolution palette and exported PNG sprites', () => {
    expect(ART_LAYOUTS.desktop.width).toBe(720);
    expect(ART_LAYOUTS.desktop.height).toBe(560);
    expect(ART_LAYOUTS.portrait.height).toBeGreaterThan(ART_LAYOUTS.desktop.height);
    expect(PALETTE.length).toBeLessThanOrEqual(72);
    for (const [name, width, height] of [['block.png', 720, 560], ['operative.png', 144, 48], ['capsule.png', 32, 16]]) {
      const data = fs.readFileSync(path.join(directory, name));
      expect([...data.subarray(1, 4)].map(byte => String.fromCharCode(byte)).join('')).toBe('PNG');
      expect(data.readUInt32BE(16)).toBe(width);
      expect(data.readUInt32BE(20)).toBe(height);
    }
  });
});
