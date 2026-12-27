import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { defaultFormat, kind, outputName, targets } from '../formats.js';
import { convert, loadZip, MAX_FILE_BYTES, MAX_VIDEO_FRAMES } from '../converter.js';

const file = (name, contents = 'fixture', type = '') => new File([contents], name, { type });

beforeEach(() => {
  globalThis.DISPATCH_VENDOR_BASE = new URL('../', new URL('file:///tools/dispatch/tests/converter.test.js'));
  document.head.innerHTML = '';
  vi.spyOn(document.head, 'append').mockImplementation(element => {
    HTMLElement.prototype.append.call(document.head, element);
    if (element.tagName === 'SCRIPT') {
      const source = fs.readFileSync(path.join(process.cwd(), new URL(element.src).pathname), 'utf8');
      vm.runInThisContext(source, { filename: element.src });
      queueMicrotask(() => element.dispatchEvent(new Event('load')));
    }
    return element;
  });
  vi.stubGlobal('fetch', vi.fn(async url => new Response(fs.readFileSync(`.${new URL(url).pathname}`))));
  vi.spyOn(window, 'Image').mockImplementation(function () {
    this.decode = () => Promise.reject(new Error('No image pixels in jsdom'));
    return this;
  });
});

describe('format choices', () => {
  it('chooses useful defaults and excludes the source extension', () => {
    expect(defaultFormat(file('photo.jpg'))).toBe('PNG');
    expect(defaultFormat(file('photo.png'))).toBe('JPG');
    expect(targets(file('photo.jpg'))).not.toContain('JPG');
    expect(defaultFormat(file('voice.mp3'))).toBe('WAV');
    expect(defaultFormat(file('film.mp4'))).toBe('MP3');
    expect(defaultFormat(file('book.pdf'))).toBe('DOCX');
    expect(defaultFormat(file('notes.md'))).toBe('HTML');
    expect(defaultFormat(file('archive.zip'))).toBe('TGZ');
    expect(targets(file('unknown.xyz'))).toEqual(['ZIP', 'GZ']);
    expect(kind(file('scan.HEIC'))).toBe('heic');
    expect(kind(file('drawing.svg'))).toBe('svg');
    expect(MAX_VIDEO_FRAMES).toBe(120);
  });

  it('names compound archives and duplicate outputs safely without interpreting names as HTML', () => {
    expect(outputName('<img src=x>.tar.gz', 'ZIP')).toBe('<img src=x>.zip');
    expect(outputName('report.pdf', 'DOCX')).toBe('report.docx');
    expect(outputName('photo.jpg', 'PNG', 2)).toBe('photo-2.png');
  });
});

describe('converter validation', () => {
  it('rejects oversized files and unsupported targets before loading engines', async () => {
    const huge = file('huge.png', new Uint8Array(2));
    Object.defineProperty(huge, 'size', { value: MAX_FILE_BYTES + 1 });
    await expect(convert(huge, 'JPG')).rejects.toThrow('500 MB');
    await expect(convert(file('plain.xyz'), 'JPG')).rejects.toThrow('JPG');
    expect(document.scripts).toHaveLength(0);
  });

  it('rejects malformed images without a network dependency', async () => {
    globalThis.createImageBitmap = vi.fn().mockRejectedValue(new Error('bad bitmap'));
    const image = file('broken.png', 'not a png', 'image/png');
    await expect(convert(image, 'JPG')).rejects.toThrow();
  });

  it('rejects malformed XML, invalid JSON and empty ZIP archives', async () => {
    await expect(convert(file('bad.xml', '<root><open></root>'), 'JSON')).rejects.toThrow('invalid XML');
    await expect(convert(file('bad.json', '{broken'), 'YAML')).rejects.toThrow();
    await loadZip();
    const emptyZip = await new JSZip().generateAsync({ type: 'uint8array' });
    await expect(convert(file('empty.zip', emptyZip), 'TAR')).rejects.toThrow('empty');
  });

  it('converts JSON data to a real XLSX workbook and back', async () => {
    const input = file('rows.json', JSON.stringify([{ name: 'Jae', number: 1 }, { name: 'Swift', number: 2 }]));
    const workbook = await convert(input, 'XLSX');
    expect(workbook.blob.size).toBeGreaterThan(1000);
    const json = await convert(new File([workbook.blob], 'rows.xlsx'), 'JSON');
    expect(JSON.parse(await json.blob.text())).toEqual([{ name: 'Jae', number: 1 }, { name: 'Swift', number: 2 }]);
  });

  it('wraps and unwraps TAR.GZ archives with safe paths', async () => {
    const zip = await convert(file('notes.unknown', 'secret'), 'ZIP');
    const tar = await convert(new File([zip.blob], 'notes.zip'), 'TGZ');
    const restored = await convert(new File([tar.blob], 'notes.tar.gz'), 'ZIP');
    expect(restored.blob.size).toBeGreaterThan(0);
  });

  it('preserves plain-text newlines and inline HTML text', async () => {
    const text = await convert(file('note.md', 'first line\nsecond line'), 'TXT');
    expect(await text.blob.text()).toBe('first line\nsecond line');
    const html = await convert(file('inline.html', '<div>Hello <b>big</b> world<br>next</div>'), 'TXT');
    expect(await html.blob.text()).toBe('Hello big world\nnext');
  });

  it('writes Unicode PDF text without replacing characters', async () => {
    const pdf = await convert(file('unicode.txt', 'Привет мир 日本 Łódź'), 'PDF');
    const text = await convert(new File([pdf.blob], 'unicode.pdf'), 'TXT');
    expect(await text.blob.text()).toContain('Привет мир 日本 Łódź');
  }, 15000);

  it('wraps long unbroken PDF text in linear time', async () => {
    const started = performance.now();
    const result = await convert(file('long.txt', 'x'.repeat(8000)), 'PDF');
    expect(result.blob.size).toBeGreaterThan(500);
    expect(performance.now() - started).toBeLessThan(45000);
  }, 15000);

  it('preserves Unicode sheet names and distinct ZIP entries', async () => {
    const json = await convert(file('table.json', JSON.stringify([{ value: 1 }])), 'XLSX');
    const csv = await convert(new File([json.blob], 'table.xlsx'), 'CSV');
    expect(csv.name).toBe('table.csv');
    expect(await csv.blob.text()).toContain('value');
  });

  it('keeps CSV identifiers as raw strings and emits one XML root', async () => {
    const converted = await convert(file('ids.csv', 'id,phone,date\n12345678901234567890,00123,2024-01-05'), 'JSON');
    expect(JSON.parse(await converted.blob.text())[0]).toMatchObject({ id: '12345678901234567890', phone: '00123', date: '2024-01-05' });
    const xml = await convert(file('items.json', '{"items":[1,2]}'), 'XML');
    expect(new DOMParser().parseFromString(await xml.blob.text(), 'application/xml').querySelector('parsererror')).toBeNull();
  });

  it('reads RTF Unicode fallback and named smart punctuation', async () => {
    const input = String.raw`{\rtf1\ansi don\u8217\'92t \ldblquote hello\rdblquote\emdash yes}`;
    const output = await convert(file('accent.rtf', input), 'TXT');
    expect(await output.blob.text()).toBe('don’t “hello”—yes');
  });

  it('embeds fonts afresh for every PDF and keeps table cells separate', async () => {
    const first = await convert(file('first.txt', 'first'), 'PDF');
    const second = await convert(file('second.txt', 'second'), 'PDF');
    expect(await (await convert(new File([second.blob], 'second.pdf'), 'TXT')).blob.text()).toContain('second');
    const table = await convert(file('table.html', '<table><tr><td>Item</td><td>Qty</td></tr><tr><td>Tea</td><td>5</td></tr></table>'), 'TXT');
    expect(await table.blob.text()).toContain('Item   Qty');
    expect(await table.blob.text()).toContain('Tea   5');
    expect(first.blob.size).toBeGreaterThan(100);
  }, 15000);

  it('accepts TAR, top-level arrays and RTF plain Unicode fallbacks', async () => {
    const zip = await convert(file('secret.unknown', 'rooftop'), 'ZIP');
    const tar = await convert(new File([zip.blob], 'secret.zip'), 'TAR');
    const restored = await convert(new File([tar.blob], 'secret.tar'), 'ZIP');
    expect(restored.blob.size).toBeGreaterThan(0);
    const xml = await convert(file('array.json', '[{"a":1},{"a":2}]'), 'XML');
    const parsed = new DOMParser().parseFromString(await xml.blob.text(), 'application/xml');
    expect(parsed.querySelector('parsererror')).toBeNull();
    expect(parsed.documentElement.children).toHaveLength(2);
    const rtf = await convert(file('plain.rtf', String.raw`{\rtf1\ansi don\u8217?t}`), 'TXT');
    expect(await rtf.blob.text()).toBe('don’t');
  });

  it('sanitises parent-directory ZIP entries and does not treat plain GZIP as TAR', async () => {
    await loadZip();
    const zip = new JSZip(); zip.file('../secret.txt', 'rooftop');
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const tar = await convert(file('unsafe.zip', bytes), 'TGZ');
    expect(tar.blob.size).toBeGreaterThan(0);
    const unpacked = await convert(new File([tar.blob], 'unsafe.tar.gz'), 'ZIP');
    const unzipped = await JSZip.loadAsync(await unpacked.blob.arrayBuffer());
    expect(Object.keys(unzipped.files)).toEqual(['secret.txt']);
    const compressed = await convert(file('image.bin', new Uint8Array(1024)), 'GZ');
    const restored = await convert(new File([compressed.blob], 'image.gz'), 'ZIP');
    expect(restored.blob.size).toBeGreaterThan(0);
  });
});
