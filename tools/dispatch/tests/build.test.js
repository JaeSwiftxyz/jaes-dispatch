// @vitest-environment node
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../../../vite.config.js';
const TOOLS = [{ id: 'dispatch', name: "Jae's Dispatch", href: '/tools/dispatch/', live: true }];

const root = fileURLToPath(new URL('../../', import.meta.url));
const entry = path.join(root, 'tools/dispatch/index.html').replace('/tools/tools/', '/tools/');

describe('Dispatch build entry', () => {
  it('is a Vite multi-page entry at the public tools route', () => {
    expect(config.build.rollupOptions.input.dispatch).toBe(entry);
    expect(fs.existsSync(entry)).toBe(true);
    const html = fs.readFileSync(entry, 'utf8');
    expect(html).toContain('src="./app.js"');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain("Jae's Dispatch");
    expect(html).toContain('type="file"');
    expect(html).toContain('id="send"');
    expect(html).toContain('id="delivered"');
    expect(html).toContain('class="engine-hero"');
    expect(html).toContain('class="operations"');
    expect(html).toContain('class="delivered"');
    expect(html).toContain('class="notes"');
    expect(html).toContain('DROP FILES AT THE ROOFTOP');
    expect(html).toContain('files delivered by drainpipe');
    expect(html).toContain('<title>Jae\'s Dispatch — files delivered by drainpipe</title>');
    expect(TOOLS.find(tool => tool.id === 'dispatch')).toMatchObject({
      name: "Jae's Dispatch",
      href: '/tools/dispatch/',
      live: true,
    });
  });
});
