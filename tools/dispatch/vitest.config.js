import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [{
    name: 'dispatch-test-vendor-urls',
    resolveId(source) {
      if (source === '/tools/dispatch/vendor/pdf.min.mjs' || source === '/tools/dispatch/vendor/gifenc.mjs') return `${process.cwd()}${source}`;
      if (source.startsWith('file:///tools/dispatch/')) return `${process.cwd()}${source.slice(7)}`;
      return null;
    },
  }],
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost/tools/dispatch/' } },
    include: ['tools/dispatch/tests/**/*.test.js'],
  },
});
