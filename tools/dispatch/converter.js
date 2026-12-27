import { canAvif, defaultFormat, EXT, isTgz, kind, MIME, outputName, stem, targets } from './formats.js';
import heicUrl from './vendor/heic2any.min.js?url';
import lameUrl from './vendor/lame.min.js?url';
import pdfLibUrl from './vendor/pdf-lib.min.js?url';
import pdfUrl from './vendor/pdf.min.mjs?url';
import pdfWorkerUrl from './vendor/pdf.worker.min.mjs?url';
import zipUrl from './vendor/jszip.min.js?url';
import utifUrl from './vendor/utif.js?url';
import pakoUrl from './vendor/pako.min.js?url';
import mammothUrl from './vendor/mammoth.min.js?url';
import xlsxUrl from './vendor/xlsx.min.js?url';
import gifencUrl from './vendor/gifenc.mjs?url';
import markedUrl from './vendor/marked.min.js?url';
import tracerUrl from './vendor/imagetracer.js?url';
import yamlUrl from './vendor/js-yaml.min.js?url';
import fontkitUrl from './vendor/fontkit.umd.min.js?url';
import regularFontUrl from './vendor/NotoSans-Regular.ttf?url';
import japaneseFontUrl from './vendor/NotoSansCJKjp-Regular.otf?url';
import ffmpegCoreUrl from './vendor/ffmpeg-core.js?url';
import ffmpegWasmUrl from './vendor/ffmpeg-core.wasm?url';

const ASSET_URLS = {
  'heic2any.min.js': heicUrl, 'lame.min.js': lameUrl, 'pdf-lib.min.js': pdfLibUrl,
  'pdf.min.mjs': pdfUrl, 'pdf.worker.min.mjs': pdfWorkerUrl, 'jszip.min.js': zipUrl,
  'utif.js': utifUrl, 'pako.min.js': pakoUrl, 'mammoth.min.js': mammothUrl,
  'xlsx.min.js': xlsxUrl, 'gifenc.mjs': gifencUrl, 'marked.min.js': markedUrl,
  'imagetracer.js': tracerUrl, 'js-yaml.min.js': yamlUrl, 'fontkit.umd.min.js': fontkitUrl,
  'NotoSans-Regular.ttf': regularFontUrl, 'NotoSansCJKjp-Regular.otf': japaneseFontUrl,
  'ffmpeg-core.js': ffmpegCoreUrl, 'ffmpeg-core.wasm': ffmpegWasmUrl,
};

export const MAX_FILE_BYTES = 500 * 1024 * 1024;
export const MAX_VIDEO_FRAMES = 120;
const MAX_PDF_PAGES = 100;
const MAX_ARCHIVE_FILES = 1000;
const MAX_EXPANDED_BYTES = 1024 * 1024 * 1024;
const scripts = new Map();
const modules = new Map();
const vendor = name => globalThis.DISPATCH_VENDOR_BASE ? new URL(`./vendor/${name}`, globalThis.DISPATCH_VENDOR_BASE).href : ASSET_URLS[name];

function script(name) {
  if (!scripts.has(name)) scripts.set(name, new Promise((resolve, reject) => {
    const element = document.createElement('script');
    element.src = new URL(/* @vite-ignore */ vendor(name), import.meta.url).href;
    element.onload = resolve;
    element.onerror = () => { scripts.delete(name); reject(new Error(`Could not load the ${name.replace(/\..*/, '')} engine.`)); };
    document.head.append(element);
  }));
  return scripts.get(name);
}
function module(name) {
  if (!modules.has(name)) modules.set(name, import(/* @vite-ignore */ vendor(name)).catch(error => { modules.delete(name); throw error; }));
  return modules.get(name);
}
export const loadZip = () => script('jszip.min.js');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const canvasOf = (width, height) => { const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas; };
const canvasBlob = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The image encoder returned no file.')), type, quality));
function flatten(canvas, colour = '#fff') {
  const output = canvasOf(canvas.width, canvas.height), context = output.getContext('2d');
  context.fillStyle = colour; context.fillRect(0, 0, output.width, output.height); context.drawImage(canvas, 0, 0); return output;
}
function fit(canvas, maximum) {
  const ratio = Math.min(1, maximum / Math.max(canvas.width, canvas.height));
  if (ratio === 1) return canvas;
  const output = canvasOf(Math.max(1, Math.round(canvas.width * ratio)), Math.max(1, Math.round(canvas.height * ratio)));
  const context = output.getContext('2d'); context.imageSmoothingQuality = 'high'; context.drawImage(canvas, 0, 0, output.width, output.height); return output;
}
async function imageElement(blob) {
  const url = URL.createObjectURL(blob);
  try { const image = new Image(); image.src = url; await image.decode(); return image; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

async function rawPreview(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), found = [];
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] !== 0xff || bytes[i + 1] !== 0xd8 || bytes[i + 2] !== 0xff) continue;
    let pointer = i + 2, width = 0, height = 0, end = -1, baseline = false;
    while (pointer < bytes.length - 4 && bytes[pointer] === 0xff) {
      const marker = bytes[pointer + 1];
      if (marker === 0xd9) { end = pointer + 2; break; }
      if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) { pointer += 2; continue; }
      if (marker === 0xff) { pointer++; continue; }
      const length = bytes[pointer + 2] << 8 | bytes[pointer + 3];
      if (length < 2) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        baseline = [0xc0, 0xc1, 0xc2].includes(marker); height = bytes[pointer + 5] << 8 | bytes[pointer + 6]; width = bytes[pointer + 7] << 8 | bytes[pointer + 8];
      }
      pointer += 2 + length;
      if (marker === 0xda) while (pointer < bytes.length - 1) {
        if (bytes[pointer] === 0xff && bytes[pointer + 1] !== 0 && !(bytes[pointer + 1] >= 0xd0 && bytes[pointer + 1] <= 0xd7)) break;
        pointer++;
      }
    }
    if (baseline && width * height > 0) { found.push({ start: i, end: end > 0 ? end : bytes.length, area: width * height }); if (end > 0) i = end - 1; }
  }
  found.sort((a, b) => b.area - a.area);
  for (const candidate of found) {
    try {
      const bitmap = await createImageBitmap(new Blob([bytes.subarray(candidate.start, candidate.end)], { type: 'image/jpeg' }));
      const canvas = canvasOf(bitmap.width, bitmap.height); canvas.getContext('2d').drawImage(bitmap, 0, 0); return canvas;
    } catch { /* Try the next embedded preview. */ }
  }
  throw new Error('No full-size JPEG preview was found in that RAW file.');
}

async function psdComposite(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x38425053 || view.getUint16(4) !== 1) throw new Error('Only PSD, not PSB, files are supported.');
  const channels = view.getUint16(12), height = view.getUint32(14), width = view.getUint32(18), depth = view.getUint16(22), mode = view.getUint16(24);
  if (![8, 16].includes(depth)) throw new Error('That PSD bit depth is not supported.');
  let pointer = 26; for (let i = 0; i < 3; i++) pointer += 4 + view.getUint32(pointer);
  const compression = view.getUint16(pointer); pointer += 2;
  const bytesPerChannel = depth / 8, rowLength = width * bytesPerChannel, planes = [];
  if (compression === 0) for (let channel = 0; channel < channels; channel++) { planes.push(bytes.subarray(pointer, pointer + rowLength * height)); pointer += rowLength * height; }
  else if (compression === 1) {
    const counts = []; for (let i = 0; i < channels * height; i++) { counts.push(view.getUint16(pointer)); pointer += 2; }
    for (let channel = 0; channel < channels; channel++) {
      const plane = new Uint8Array(rowLength * height);
      for (let y = 0; y < height; y++) {
        const end = pointer + counts[channel * height + y]; let output = y * rowLength;
        while (pointer < end && output < (y + 1) * rowLength) {
          const count = view.getInt8(pointer++);
          if (count >= 0) { plane.set(bytes.subarray(pointer, pointer + count + 1), output); output += count + 1; pointer += count + 1; }
          else if (count !== -128) { plane.fill(bytes[pointer++], output, output + 1 - count); output += 1 - count; }
        }
      }
      planes.push(plane);
    }
  } else throw new Error('That PSD compression is not supported.');
  const pixel = (plane, index) => plane ? plane[index * bytesPerChannel] : 255;
  const image = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    let red, green, blue, alpha = 255;
    if (mode === 1 || mode === 8) { red = green = blue = pixel(planes[0], i); if (channels > 1) alpha = pixel(planes[1], i); }
    else if (mode === 4) {
      const c = 255 - pixel(planes[0], i), m = 255 - pixel(planes[1], i), y = 255 - pixel(planes[2], i), k = 255 - pixel(planes[3], i);
      red = 255 - Math.min(255, c + k); green = 255 - Math.min(255, m + k); blue = 255 - Math.min(255, y + k);
    } else { red = pixel(planes[0], i); green = pixel(planes[1], i); blue = pixel(planes[2], i); if (channels > 3) alpha = pixel(planes[3], i); }
    image.data.set([red, green, blue, alpha], i * 4);
  }
  const canvas = canvasOf(width, height); canvas.getContext('2d').putImageData(image, 0, 0); return canvas;
}

async function decodeImage(file) {
  const type = kind(file);
  if (type === 'raw') return rawPreview(file);
  if (type === 'psd') return psdComposite(file);
  if (type === 'tiff') {
    await script('pako.min.js'); await script('utif.js');
    const buffer = await file.arrayBuffer(), pages = UTIF.decode(buffer), page = pages.find(item => item.width && item.height) || pages[0];
    UTIF.decodeImage(buffer, page, pages);
    if (pages.length > 1) console.info(`Dispatch: converting the first of ${pages.length} TIFF pages.`);
    const rgba = UTIF.toRGBA8(page), canvas = canvasOf(page.width, page.height);
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, page.width * page.height * 4), page.width, page.height), 0, 0);
    return canvas;
  }
  let blob = file;
  if (type === 'heic') { await script('heic2any.min.js'); const output = await heic2any({ blob: file, toType: 'image/png' }); blob = Array.isArray(output) ? output[0] : output; }
  try {
    if (type === 'svg') {
      const image = await imageElement(new Blob([await file.text()], { type: 'image/svg+xml' }));
      const scale = Math.max(1, 2048 / Math.max(image.naturalWidth || 1024, image.naturalHeight || 1024));
      const width = Math.round((image.naturalWidth || 1024) * scale), height = Math.round((image.naturalHeight || 1024) * scale);
      const canvas = canvasOf(width, height); canvas.getContext('2d').drawImage(image, 0, 0, width, height); return canvas;
    }
    let image;
    try { image = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch { image = await imageElement(blob); }
    const canvas = canvasOf(image.width || image.naturalWidth, image.height || image.naturalHeight);
    canvas.getContext('2d').drawImage(image, 0, 0); return canvas;
  } catch { throw new Error('This browser could not decode that image.'); }
}

function bmp(canvas) {
  const source = flatten(canvas), width = source.width, height = source.height, row = width * 3 + 3 & ~3, size = 54 + row * height;
  const pixels = source.getContext('2d').getImageData(0, 0, width, height).data, view = new DataView(new ArrayBuffer(size));
  view.setUint16(0, 0x4d42, true); view.setUint32(2, size, true); view.setUint32(10, 54, true); view.setUint32(14, 40, true);
  view.setInt32(18, width, true); view.setInt32(22, height, true); view.setUint16(26, 1, true); view.setUint16(28, 24, true); view.setUint32(34, row * height, true);
  for (let y = 0; y < height; y++) { let offset = 54 + (height - 1 - y) * row; for (let x = 0; x < width; x++) { const index = (y * width + x) * 4; view.setUint8(offset++, pixels[index + 2]); view.setUint8(offset++, pixels[index + 1]); view.setUint8(offset++, pixels[index]); } }
  return new Blob([view.buffer], { type: MIME.BMP });
}

async function ico(canvas) {
  const sizes = [16, 32, 48, 256], pngs = [];
  for (const size of sizes) {
    const output = canvasOf(size, size), context = output.getContext('2d'), ratio = Math.min(size / canvas.width, size / canvas.height), width = canvas.width * ratio, height = canvas.height * ratio;
    context.imageSmoothingQuality = 'high'; context.drawImage(canvas, (size - width) / 2, (size - height) / 2, width, height);
    pngs.push(new Uint8Array(await (await canvasBlob(output, MIME.PNG)).arrayBuffer()));
  }
  const header = new DataView(new ArrayBuffer(6 + 16 * sizes.length)); header.setUint16(2, 1, true); header.setUint16(4, sizes.length, true);
  let offset = header.byteLength;
  sizes.forEach((size, index) => { const at = 6 + index * 16; header.setUint8(at, size % 256); header.setUint8(at + 1, size % 256); header.setUint16(at + 4, 1, true); header.setUint16(at + 6, 32, true); header.setUint32(at + 8, pngs[index].length, true); header.setUint32(at + 12, offset, true); offset += pngs[index].length; });
  return new Blob([header.buffer, ...pngs], { type: MIME.ICO });
}

async function gif(canvas) {
  const encoder = await module('gifenc.mjs'), source = fit(canvas, 1600), pixels = source.getContext('2d').getImageData(0, 0, source.width, source.height).data;
  const palette = encoder.quantize(pixels, 256, { format: 'rgba4444', oneBitAlpha: true }), indexed = encoder.applyPalette(pixels, palette, 'rgba4444'), output = encoder.GIFEncoder(), transparent = palette.findIndex(colour => colour[3] === 0);
  output.writeFrame(indexed, source.width, source.height, { palette, transparent: transparent >= 0, transparentIndex: Math.max(0, transparent) }); output.finish();
  return new Blob([output.bytes()], { type: MIME.GIF });
}

async function tiff(canvas) {
  await script('pako.min.js'); await script('utif.js');
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return new Blob([UTIF.encodeImage(pixels.buffer, canvas.width, canvas.height)], { type: MIME.TIFF });
}

async function pdfFromCanvas(canvas) {
  await script('pdf-lib.min.js');
  const jpeg = await canvasBlob(flatten(canvas), MIME.JPG, .92), document = await PDFLib.PDFDocument.create(), image = await document.embedJpg(new Uint8Array(await jpeg.arrayBuffer())), scale = Math.min(1, 1600 / canvas.width);
  document.addPage([canvas.width * .75 * scale, canvas.height * .75 * scale]).drawImage(image, { x: 0, y: 0, width: canvas.width * .75 * scale, height: canvas.height * .75 * scale });
  return new Blob([await document.save()], { type: MIME.PDF });
}

async function traceSvg(canvas) {
  await script('imagetracer.js');
  const source = fit(canvas, 720), pixels = source.getContext('2d').getImageData(0, 0, source.width, source.height);
  const svg = ImageTracer.imagedataToSVG(pixels, { numberofcolors: 24, colorquantcycles: 3, ltres: 1, qtres: 1, pathomit: 6, roundcoords: 1, viewbox: true, blurradius: 0 });
  return new Blob([svg.replace('<svg ', `<svg width="${canvas.width}" height="${canvas.height}" `)], { type: MIME.SVG });
}

async function encodeImage(canvas, format) {
  if (format === 'BMP') return bmp(canvas);
  if (format === 'ICO') return ico(canvas);
  if (format === 'GIF') return gif(canvas);
  if (format === 'TIFF') return tiff(canvas);
  if (format === 'PDF') return pdfFromCanvas(canvas);
  if (format === 'SVG') return traceSvg(canvas);
  const blob = await canvasBlob(format === 'JPG' ? flatten(canvas) : canvas, MIME[format], .92);
  if (blob.type !== MIME[format]) throw new Error(`This browser cannot make ${format}. Try PNG or JPG.`);
  return blob;
}

async function bundle(file, format, files, what = 'pages') {
  if (files.length === 1) return { name: files[0].name, blob: files[0].blob };
  await loadZip();
  const zip = new JSZip(), used = new Set();
  files.forEach(item => {
    let name = item.name, index = 1;
    while (used.has(name)) { index++; name = item.name.replace(/(\.[^.]+)?$/, `-${index}$1`); }
    used.add(name); zip.file(name, item.blob);
  });
  return { name: `${stem(file.name)}-${format.toLowerCase()}.zip`, blob: await zip.generateAsync({ type: 'blob' }), count: files.length, what };
}

let pdfjs;
async function getPdfjs() {
  if (!pdfjs) { pdfjs = await module('pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = vendor('pdf.worker.min.mjs'); }
  return pdfjs;
}
async function pdfDocument(file) { const lib = await getPdfjs(); return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
async function pdfToImages(file, format) {
  const document = await pdfDocument(file), files = [];
  if (document.numPages > MAX_PDF_PAGES) throw new Error(`PDFs are limited to ${MAX_PDF_PAGES} pages per dispatch.`);
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber), viewport = page.getViewport({ scale: 2 }), canvas = canvasOf(Math.round(viewport.width), Math.round(viewport.height)), context = canvas.getContext('2d');
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); await page.render({ canvasContext: context, viewport }).promise;
    files.push({ name: `${stem(file.name)}-page-${pageNumber}.${format.toLowerCase()}`, blob: await encodeImage(canvas, format) });
  }
  return bundle(file, format, files);
}
async function pdfToText(file) {
  const document = await pdfDocument(file), output = [];
  if (document.numPages > MAX_PDF_PAGES) throw new Error(`PDFs are limited to ${MAX_PDF_PAGES} pages per dispatch.`);
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const content = await (await document.getPage(pageNumber)).getTextContent(); let text = '';
    for (const item of content.items) { text += item.str; if (item.hasEOL) text += '\n'; } output.push(text.trim());
  }
  if (!output.some(Boolean)) throw new Error('That PDF has no text layer. Convert it to JPG or PNG instead.');
  return new Blob([output.join('\n\n')], { type: MIME.TXT });
}

function htmlToBlocks(html) {
  const document = new DOMParser().parseFromString(html, 'text/html'), blocks = [];
  const blockTags = /^(address|article|aside|details|div|dl|dt|dd|fieldset|figure|figcaption|footer|form|header|main|nav|ol|section|table|thead|tbody|tfoot|ul)$/;
  const inlineText = node => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.tagName === 'BR') return '\n';
    if (['SCRIPT', 'STYLE'].includes(node.tagName)) return '';
    return [...node.childNodes].map(inlineText).join('');
  };
  const walk = (nodes, block = null) => {
    const close = () => { if (block?.s.trim()) blocks.push(block); };
    for (const child of nodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (!block) block = { t: 'p', s: '' };
        block.s += child.textContent; continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toLowerCase();
      if (['script', 'style'].includes(tag)) continue;
      if (/^h[1-6]$/.test(tag)) { close(); blocks.push({ t: `h${tag[1]}`, s: inlineText(child) }); block = null; }
      else if (['p', 'pre', 'blockquote'].includes(tag)) { close(); blocks.push({ t: tag, s: inlineText(child) }); block = null; }
      else if (tag === 'li') { close(); blocks.push({ t: 'li', s: inlineText(child) }); block = null; }
      else if (tag === 'tr') { close(); blocks.push({ t: 'p', s: [...child.children].map(cell => inlineText(cell).trim()).join('   ') }); block = null; }
      else if (tag === 'hr') { close(); blocks.push({ t: 'hr' }); block = null; }
      else if (child.hasAttribute('data-page')) { close(); blocks.push({ t: 'page' }); block = null; }
      else if (tag === 'br') { if (!block) block = { t: 'p', s: '' }; block.s += '\n'; }
      else if (blockTags.test(tag)) { close(); block = null; walk(child.childNodes, block); }
      else { if (!block) block = { t: 'p', s: '' }; block.s += inlineText(child); }
    }
    close();
  };
  walk(document.body.childNodes);
  if (!blocks.length && document.body.textContent.trim()) blocks.push({ t: 'p', s: document.body.textContent });
  return blocks;
}
const blocksToText = blocks => blocks.map(block => block.t === 'hr' ? '---' : block.t === 'li' ? `• ${block.s.trim()}` : block.s.trim()).filter(Boolean).join('\n\n');
const blocksToMd = blocks => blocks.map(block => block.t === 'hr' ? '---' : block.t[0] === 'h' ? `${'#'.repeat(+block.t[1])} ${block.s.trim()}` : block.t === 'li' ? `- ${block.s.trim()}` : block.t === 'pre' ? `\`\`\`\n${block.s.trim()}\n\`\`\`` : block.s.trim()).filter(Boolean).join('\n\n');
const pageHtml = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:16px/1.55 Georgia,serif;max-width:46em;margin:3em auto;padding:0 1em;color:#222}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}img{max-width:100%}</style></head><body>${body}</body></html>`;

const fontBytes = new Map();
async function fontBytesFor(name) {
  if (!fontBytes.has(name)) fontBytes.set(name, (async () => {
    const response = await fetch(vendor(name));
    if (!response.ok) throw new Error(`Could not load the PDF font (${response.status}).`);
    return response.arrayBuffer();
  })().catch(error => { fontBytes.delete(name); throw error; }));
  return fontBytes.get(name);
}
const JAPANESE = /[\u3000-\u303f\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;
async function unicodePdfFonts(document, blocks) {
  await script('fontkit.umd.min.js'); document.registerFontkit(fontkit);
  const regular = await fontBytesFor('NotoSans-Regular.ttf');
  const text = blocks.map(block => block.s || '').join('\n');
  const japanese = JAPANESE.test(text) ? await fontBytesFor('NotoSansCJKjp-Regular.otf') : null;
  return {
    regular: await document.embedFont(regular, { subset: false }),
    japanese: japanese ? await document.embedFont(japanese, { subset: false }) : null,
  };
}
async function blocksToPdf(blocks) {
  await script('pdf-lib.min.js');
  const { PDFDocument, rgb } = PDFLib, document = await PDFDocument.create(), fonts = await unicodePdfFonts(document, blocks);
  const width = 595, height = 842, margin = 56; let page = document.addPage([width, height]), y = height - margin;
  const widths = new Map();
  const glyphWidth = (character, size) => {
    const font = JAPANESE.test(character) ? fonts.japanese : fonts.regular, key = `${font.name}/${size}/${character}`;
    if (!widths.has(key)) {
      try { widths.set(key, font.widthOfTextAtSize(character, size)); }
      catch (error) { throw new Error(`PDF font cannot display “${character}”. Try DOCX or HTML instead.`, { cause: error }); }
    }
    return widths.get(key);
  };
  const textWidth = (text, size) => [...text].reduce((total, character) => total + glyphWidth(character, size), 0);
  const newLine = () => { if (y - 16 < margin) { page = document.addPage([width, height]); y = height - margin; } };
  const characterSet = font => {
    try { return new Set(font.getCharacterSet()); } catch { return null; }
  };
  const regularCharacters = characterSet(fonts.regular), japaneseCharacters = fonts.japanese ? characterSet(fonts.japanese) : null;
  const drawMixed = (text, size, indent = margin) => {
    let run = '', font = null, x = indent;
    const flush = () => {
      if (!run) return;
      newLine(); page.drawText(run, { x, y: y - size, size, font, color: rgb(.1, .1, .12) });
      x += textWidth(run, size); run = '';
    };
    for (const character of text) {
      const japanese = JAPANESE.test(character), next = japanese ? fonts.japanese : fonts.regular, supported = japanese ? japaneseCharacters : regularCharacters;
      if (supported && character.codePointAt(0) >= 32 && !supported.has(character.codePointAt(0))) throw new Error(`PDF font cannot display “${character}”. Try DOCX or HTML instead.`);
      if (!next) throw new Error(`PDF font cannot display “${character}”. Try DOCX or HTML instead.`);
      if (font && font !== next) flush();
      font = next; run += character;
    }
    flush(); y -= size * 1.4;
  };
  const wrap = (text, size, indent = margin) => {
    const available = width - indent - margin;
    for (const paragraph of String(text).split('\n')) {
      let line = '', lineWidth = 0;
      for (const character of paragraph) {
        const glyph = glyphWidth(character, size);
        if (line && lineWidth + glyph > available) {
          const space = line.lastIndexOf(' ');
          if (space > 0) {
            drawMixed(line.slice(0, space), size, indent);
            const remainder = line.slice(space + 1);
            line = remainder + character; lineWidth = textWidth(remainder, size) + glyph;
          } else { drawMixed(line, size, indent); line = character; lineWidth = glyph; }
        } else { line += character; lineWidth += glyph; }
      }
      drawMixed(line, size, indent);
    }
  };
  for (const block of blocks) {
    if (block.t === 'page') { page = document.addPage([width, height]); y = height - margin; continue; }
    if (block.t === 'hr') { drawMixed('* * *', 12); continue; }
    const heading = block.t[0] === 'h' && block.t !== 'hr';
    wrap(block.s || '', heading ? 18 : block.t === 'pre' ? 9 : 11, block.t === 'li' ? margin + 16 : margin);
  }
  return new Blob([await document.save()], { type: MIME.PDF });
}

async function blocksToDocx(blocks) {
  await loadZip();
  const zip = new JSZip(), run = (text, options = {}) => `<w:r><w:rPr>${options.bold ? '<w:b/>' : ''}${options.mono ? '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>' : ''}${options.size ? `<w:sz w:val="${options.size}"/>` : ''}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`, paragraph = (inner, indent = false) => `<w:p><w:pPr>${indent ? '<w:ind w:left="360"/>' : ''}<w:spacing w:after="160"/></w:pPr>${inner}</w:p>`;
  const body = blocks.map(block => {
    if (block.t === 'page') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (block.t === 'hr') return paragraph(run('* * *'));
    const text = (block.s || '').trim(); if (!text) return '';
    if (block.t[0] === 'h') return paragraph(run(text, { bold: true, size: [0, 40, 32, 28, 26, 24, 22][+block.t[1]] }));
    if (block.t === 'li') return paragraph(run(`• ${text}`, {}), true);
    return text.split('\n').map(line => paragraph(run(line, { mono: block.t === 'pre', size: block.t === 'pre' ? 19 : undefined }))).join('');
  }).join('');
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/package/2006/relationships" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: MIME.DOCX });
}

async function pdfToDocx(file) {
  const document = await pdfDocument(file), blocks = [];
  if (document.numPages > MAX_PDF_PAGES) throw new Error(`PDFs are limited to ${MAX_PDF_PAGES} pages per dispatch.`);
  for (let number = 1; number <= document.numPages; number++) {
    const content = await (await document.getPage(number)).getTextContent(); let text = '', previousY = null;
    for (const item of content.items) {
      const y = item.transform?.[5]; if (previousY !== null && y !== null && Math.abs(y - previousY) > (item.height || 10) * 1.8) text += '\n\n';
      text += item.str; if (item.hasEOL) text += '\n'; if (y !== null) previousY = y;
    }
    if (number > 1) blocks.push({ t: 'page' });
    text.split(/\n{2,}/).forEach(paragraph => { const value = paragraph.replace(/\s+/g, ' ').trim(); if (value) blocks.push({ t: 'p', s: value }); });
  }
  if (!blocks.some(block => block.s)) throw new Error('That PDF has no text layer. Convert it to JPG or PNG instead.');
  return blocksToDocx(blocks);
}

const xml = source => new DOMParser().parseFromString(source, 'application/xml');
async function zipOf(file) { await loadZip(); return JSZip.loadAsync(await file.arrayBuffer(), { createFolders: false }); }
function checkXml(document) { if (document.querySelector('parsererror')) throw new Error('That document contains invalid XML.'); return document; }
async function odtHtml(file) {
  const zip = await zipOf(file), entry = zip.file('content.xml'); if (!entry) throw new Error('That ODT has no content.xml.');
  const document = checkXml(xml(await entry.async('string'))), output = [];
  const walk = node => {
    for (const child of node.children) {
      const tag = child.localName;
      if (tag === 'h') output.push(`<h${Math.min(6, +(child.getAttribute('text:outline-level') || 1))}>${esc(child.textContent)}</h${Math.min(6, +(child.getAttribute('text:outline-level') || 1))}>`);
      else if (tag === 'p') output.push(`<p>${esc(child.textContent)}</p>`);
      else if (tag === 'list-item') output.push(`<li>${esc(child.textContent)}</li>`);
      else if (tag === 'table-row') output.push(`<table><tr>${[...child.children].map(cell => `<td>${esc(cell.textContent)}</td>`).join('')}</tr></table>`);
      else walk(child);
    }
  };
  walk(document.documentElement); return output.join('\n');
}
function rtfText(source) {
  const decoder = new TextDecoder('windows-1252'); let output = '', index = 0, depth = 0, skip = false, unicodeSkip = 1; const skipAt = [];
  while (index < source.length) {
    const char = source[index];
    if (char === '{') { depth++; index++; if (source.startsWith('\\*', index) || /^\\(fonttbl|colortbl|stylesheet|info|pict|themedata|colorschememapping|latentstyles|datastore|xmlnstbl|listtable|listoverridetable|rsidtbl|generator|header|footer)/.test(source.slice(index, index + 22))) { if (!skip) { skip = true; skipAt.push(depth); } } continue; }
    if (char === '}') { if (skip && skipAt.at(-1) === depth) { skipAt.pop(); skip = skipAt.length > 0; } depth--; index++; continue; }
    if (char === '\\') {
      const match = /^\\([a-z]+)(-?\d+)? ?|^\\'([0-9a-f]{2})|^\\([^a-z])/i.exec(source.slice(index, index + 40)); if (!match) { index++; continue; }
      index += match[0].length; if (skip) continue;
      if (match[3]) output += decoder.decode(new Uint8Array([parseInt(match[3], 16)]));
      else if (match[4]) output += match[4] === '~' ? ' ' : ['\n', '\r'].includes(match[4]) ? '\n' : '{}\\'.includes(match[4]) ? match[4] : '';
      else {
        const word = match[1];
        if (['par', 'line', 'sect'].includes(word)) output += '\n';
        else if (word === 'tab') output += '\t';
        else if (word === 'u') {
          output += String.fromCharCode((+match[2] + 65536) % 65536);
          for (let count = 0; count < unicodeSkip; count++) {
            const fallback = /^\\'[0-9a-f]{2}|^\\[a-z]+-?\d* ?|^\\[^a-z]/i.exec(source.slice(index, index + 12));
            index += fallback ? fallback[0].length : 1;
          }
        } else if (word === 'uc') unicodeSkip = +match[2];
        else if (word === 'emdash') output += '—';
        else if (word === 'endash') output += '–';
        else if (word === 'lquote') output += '‘';
        else if (word === 'rquote') output += '’';
        else if (word === 'ldblquote') output += '“';
        else if (word === 'rdblquote') output += '”';
        else if (word === 'bullet') output += '•';
      }
      continue;
    }
    if (!['\r', '\n'].includes(char) && !skip) output += char; index++;
  }
  return output.replace(/\n{3,}/g, '\n\n').trim();
}
async function epubHtml(file) {
  const zip = await zipOf(file), containerEntry = zip.file('META-INF/container.xml'); if (!containerEntry) throw new Error('That EPUB has no container.xml.');
  const container = checkXml(xml(await containerEntry.async('string'))), rootfile = container.querySelector('rootfile')?.getAttribute('full-path'); if (!rootfile) throw new Error('That EPUB has no package document.');
  const directory = rootfile.replace(/[^/]*$/, ''), packageEntry = zip.file(rootfile); if (!packageEntry) throw new Error('That EPUB package document is missing.');
  const packageDocument = checkXml(xml(await packageEntry.async('string'))), manifest = {};
  packageDocument.querySelectorAll('manifest > item').forEach(item => { manifest[item.getAttribute('id')] = item.getAttribute('href'); });
  const parts = [];
  for (const reference of packageDocument.querySelectorAll('spine > itemref')) {
    const href = manifest[reference.getAttribute('idref')]; if (!href) continue;
    const path = decodeURIComponent(directory + href.replace(/#.*/, '')), entry = zip.file(path); if (!entry) continue;
    const document = new DOMParser().parseFromString(await entry.async('string'), 'text/html'); if (document.body) parts.push(document.body.innerHTML);
  }
  return parts.join('\n<div data-page></div>\n');
}
async function pptxHtml(file) {
  const zip = await zipOf(file), names = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]), output = [];
  for (const [index, name] of names.entries()) {
    const document = checkXml(xml(await zip.file(name).async('string'))), paragraphs = [...document.getElementsByTagNameNS('*', 'p')].map(paragraph => [...paragraph.getElementsByTagNameNS('*', 't')].map(text => text.textContent).join('')).filter(text => text.trim());
    if (index) output.push('<div data-page></div>'); output.push(`<h2>Slide ${index + 1}${paragraphs[0] ? `: ${esc(paragraphs[0])}` : ''}</h2>`); paragraphs.slice(1).forEach(text => output.push(`<li>${esc(text)}</li>`));
  }
  return output.join('\n');
}

async function convertDocument(file, format) {
  const ext = EXT(file.name), type = kind(file); let html, text, markdown;
  if (ext === 'docx') { await script('mammoth.min.js'); html = (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value; }
  else if (ext === 'odt') html = await odtHtml(file);
  else if (ext === 'rtf') { text = rtfText(await file.text()); html = text.split(/\n{2,}|\n/).filter(Boolean).map(paragraph => `<p>${esc(paragraph)}</p>`).join(''); }
  else if (type === 'ebook') html = await epubHtml(file);
  else if (type === 'slides') html = await pptxHtml(file);
  else {
    const raw = await file.text();
    if (ext === 'html' || ext === 'htm') html = raw;
    else if (['md', 'markdown'].includes(ext)) { await script('marked.min.js'); html = marked.parse(raw); markdown = raw; }
    else { html = raw.split(/\n{2,}/).map(paragraph => `<p>${esc(paragraph).replace(/\n/g, '<br>')}</p>`).join(''); text = raw; markdown = raw; }
  }
  const blocks = htmlToBlocks(html);
  if (format === 'HTML') return new Blob([pageHtml(stem(file.name), html)], { type: MIME.HTML });
  if (format === 'TXT') return new Blob([text ?? blocksToText(blocks)], { type: MIME.TXT });
  if (format === 'MD') return new Blob([markdown ?? blocksToMd(blocks)], { type: MIME.MD });
  if (format === 'DOCX') return blocksToDocx(blocks);
  return blocksToPdf(blocks);
}

async function convertSheet(file, format) {
  await script('xlsx.min.js');
  const ext = EXT(file.name); let workbook;
  if (ext === 'json') {
    let data = JSON.parse(await file.text());
    if (!Array.isArray(data)) {
      const arrays = Object.entries(data).filter(([, value]) => Array.isArray(value));
      if (arrays.length === 1 && Object.keys(data).length === 1) data = arrays[0][1];
      else if (arrays.length === 1 && Object.keys(data).every(key => Array.isArray(data[key]) || typeof data[key] !== 'object' || data[key] === null)) data = arrays[0][1];
      else if (!arrays.length) data = [data];
      else throw new Error('JSON has several arrays. Use a top-level array or one named array for spreadsheet conversion.');
    }
    const rows = data.map(row => row && typeof row === 'object' && !Array.isArray(row) ? Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value && typeof value === 'object' ? JSON.stringify(value) : value])) : { value: row });
    const sheet = Array.isArray(data[0]) ? XLSX.utils.aoa_to_sheet(data) : XLSX.utils.json_to_sheet(rows); workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, sheet, 'Sheet1');
  } else if (['csv', 'tsv'].includes(ext)) {
    workbook = XLSX.read(await file.text(), { type: 'string', FS: ext === 'tsv' ? '\t' : undefined, raw: true });
    if (['XLSX', 'ODS'].includes(format)) {
      for (const sheet of Object.values(workbook.Sheets)) for (const cell of Object.values(sheet)) {
        if (cell.t !== 's' || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(cell.v)) continue;
        const numeric = Number(cell.v);
        if (Number.isFinite(numeric) && String(numeric) === cell.v.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')) { cell.t = 'n'; cell.v = numeric; }
      }
    }
  }
  else workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  const names = workbook.SheetNames;
  if (['XLSX', 'ODS'].includes(format)) return { name: outputName(file.name, format), blob: new Blob([XLSX.write(workbook, { bookType: format.toLowerCase(), type: 'array' })], { type: MIME[format] }) };
  if (format === 'JSON') {
    const output = {}; names.forEach(name => { output[name] = XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: null }); });
    return { name: outputName(file.name, format), blob: new Blob([JSON.stringify(names.length === 1 ? output[names[0]] : output, null, 2)], { type: MIME.JSON }) };
  }
  if (format === 'HTML') return { name: outputName(file.name, format), blob: new Blob([pageHtml(stem(file.name), names.map(name => `${names.length > 1 ? `<h2>${esc(name)}</h2>` : ''}${XLSX.utils.sheet_to_html(workbook.Sheets[name], { header: '', footer: '' })}`).join(''))], { type: MIME.HTML }) };
  const files = names.map(name => ({ name: names.length === 1 ? outputName(file.name, format) : `${stem(file.name)}-${name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}.${format.toLowerCase()}`, blob: new Blob([XLSX.utils.sheet_to_csv(workbook.Sheets[name], { FS: format === 'TSV' ? '\t' : ',' })], { type: MIME[format] }) }));
  return bundle(file, format, files, 'sheets');
}

function xmlToObject(element) {
  const output = {}; for (const attribute of element.attributes || []) output[`@${attribute.name}`] = attribute.value;
  const children = [...element.children];
  if (!children.length) { const text = element.textContent.trim(); return Object.keys(output).length && text ? { ...output, '#text': text } : Object.keys(output).length ? output : text; }
  for (const child of children) { const value = xmlToObject(child); if (child.tagName in output) { if (!Array.isArray(output[child.tagName])) output[child.tagName] = [output[child.tagName]]; output[child.tagName].push(value); } else output[child.tagName] = value; }
  return output;
}
function objectToXml(value, tag = 'root', pad = '') {
  const name = String(tag).replace(/[^\w.-]/g, '_').replace(/^(\d)/, '_$1') || 'item';
  if (Array.isArray(value)) {
    if (tag === 'root') return `${pad}<root>\n${value.map(item => objectToXml(item, 'item', `${pad}  `)).join('\n')}\n${pad}</root>`;
    return value.map(item => objectToXml(item, tag, pad)).join('\n');
  }
  if (value && typeof value === 'object') {
    const attributes = Object.keys(value).filter(key => key[0] === '@').map(key => ` ${key.slice(1)}="${esc(value[key])}"`).join(''), children = Object.keys(value).filter(key => !['@', '#'].includes(key[0]));
    return `${pad}<${name}${attributes}>${value['#text'] !== undefined ? esc(value['#text']) : ''}${children.length ? `\n${children.map(key => objectToXml(value[key], key, `${pad}  `)).join('\n')}\n${pad}` : ''}</${name}>`;
  }
  return `${pad}<${name}>${value === null ? '' : esc(value)}</${name}>`;
}
async function convertData(file, format) {
  const ext = EXT(file.name), source = await file.text(); let object;
  if (ext === 'json') object = JSON.parse(source);
  else if (['yaml', 'yml'].includes(ext)) { await script('js-yaml.min.js'); object = jsyaml.load(source); }
  else { const document = checkXml(xml(source)); object = { [document.documentElement.tagName]: xmlToObject(document.documentElement) }; }
  if (format === 'JSON') return new Blob([JSON.stringify(object, null, 2)], { type: MIME.JSON });
  if (format === 'YAML') { await script('js-yaml.min.js'); return new Blob([jsyaml.dump(object, { lineWidth: 120 })], { type: MIME.YAML }); }
  const root = object && typeof object === 'object' && !Array.isArray(object) && Object.keys(object).length === 1 && !Array.isArray(Object.values(object)[0]) ? Object.keys(object)[0] : null;
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${objectToXml(root ? object[root] : object, root || 'root')}\n`], { type: MIME.XML });
}

function convertSubtitles(source, format) {
  const cues = source.replace(/\r/g, '').replace(/^\uFEFF?WEBVTT[^\n]*\n/, '').split(/\n{2,}/).map(block => {
    const lines = block.trim().split('\n'), index = lines.findIndex(line => line.includes('-->')); if (index < 0) return null;
    const [start, end] = lines[index].split('-->').map(value => value.trim().split(/\s/)[0]); return { start, end, text: lines.slice(index + 1).join('\n') };
  }).filter(Boolean);
  const timestamp = (value, separator) => { const parts = value.replace(',', '.').split(':'); while (parts.length < 3) parts.unshift('00'); const [seconds, milliseconds = '000'] = parts[2].split('.'); return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:${seconds.padStart(2, '0')}${separator}${milliseconds.padEnd(3, '0').slice(0, 3)}`; };
  if (format === 'TXT') return new Blob([cues.map(cue => cue.text.replace(/<[^>]+>/g, '')).join('\n')], { type: MIME.TXT });
  if (format === 'VTT') return new Blob([`WEBVTT\n\n${cues.map(cue => `${timestamp(cue.start, '.')} --> ${timestamp(cue.end, '.')}\n${cue.text}`).join('\n\n')}\n`], { type: MIME.VTT });
  return new Blob([`${cues.map((cue, index) => `${index + 1}\n${timestamp(cue.start, ',')} --> ${timestamp(cue.end, ',')}\n${cue.text}`).join('\n\n')}\n`], { type: MIME.SRT });
}

async function convertFont(file) {
  await script('pako.min.js');
  const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), signature = view.getUint32(0);
  if (signature === 0x774f4646) {
    const flavour = view.getUint32(4), count = view.getUint16(12), tables = [];
    for (let index = 0; index < count; index++) { const at = 44 + index * 20, offset = view.getUint32(at + 4), compressedLength = view.getUint32(at + 8), originalLength = view.getUint32(at + 12); let data = bytes.subarray(offset, offset + compressedLength); if (compressedLength < originalLength) data = pako.inflate(data); tables.push({ tag: view.getUint32(at), sum: view.getUint32(at + 16), data }); }
    let size = 12 + 16 * count; tables.forEach(table => { size += table.data.length + 3 & ~3; });
    const output = new Uint8Array(size), target = new DataView(output.buffer), searchRange = (1 << Math.floor(Math.log2(count))) * 16;
    target.setUint32(0, flavour); target.setUint16(4, count); target.setUint16(6, searchRange); target.setUint16(8, Math.floor(Math.log2(count))); target.setUint16(10, count * 16 - searchRange);
    let offset = 12 + 16 * count;
    tables.forEach((table, index) => { const at = 12 + index * 16; target.setUint32(at, table.tag); target.setUint32(at + 4, table.sum); target.setUint32(at + 8, offset); target.setUint32(at + 12, table.data.length); output.set(table.data, offset); offset += table.data.length + 3 & ~3; });
    const extension = flavour === 0x4f54544f ? 'otf' : 'ttf'; return { name: `${stem(file.name)}.${extension}`, blob: new Blob([output], { type: MIME[extension.toUpperCase()] }) };
  }
  if (![0x00010000, 0x4f54544f, 0x74727565].includes(signature)) throw new Error('That is not a TrueType or OpenType font.');
  const count = view.getUint16(4), tables = []; let totalLength = 12 + 16 * count;
  for (let index = 0; index < count; index++) { const at = 12 + index * 16, offset = view.getUint32(at + 8), length = view.getUint32(at + 12), raw = bytes.subarray(offset, offset + length), compressed = pako.deflate(raw); tables.push({ tag: view.getUint32(at), sum: view.getUint32(at + 4), raw, data: compressed.length < raw.length ? compressed : raw }); totalLength += length + 3 & ~3; }
  let size = 44 + 20 * count; tables.forEach(table => { size += table.data.length + 3 & ~3; });
  const output = new Uint8Array(size), target = new DataView(output.buffer);
  target.setUint32(0, 0x774f4646); target.setUint32(4, signature); target.setUint32(8, size); target.setUint16(12, count); target.setUint32(16, totalLength); target.setUint32(20, 1);
  let offset = 44 + 20 * count;
  tables.forEach((table, index) => { const at = 44 + index * 20; target.setUint32(at, table.tag); target.setUint32(at + 4, table.sum); target.setUint32(at + 8, offset); target.setUint32(at + 12, table.data.length); target.setUint32(at + 16, table.raw.length); output.set(table.data, offset); offset += table.data.length + 3 & ~3; });
  return { name: `${stem(file.name)}.woff`, blob: new Blob([output], { type: MIME.WOFF }) };
}

function safeArchivePath(path) {
  const clean = String(path).replace(/\\/g, '/').replace(/^\/+/, '').split('/').filter(part => part && part !== '.');
  const output = []; for (const part of clean) { if (part === '..') { if (!output.length) output.push('_'); else output.pop(); } else output.push(part.replace(/^([a-z]):/i, '$1')); }
  return output.join('/') || 'file';
}
function validTar(bytes) {
  if (bytes.length < 512) return false;
  const header = bytes.subarray(0, 512), checksum = parseInt(new TextDecoder().decode(header.subarray(148, 156)).trim(), 8);
  if (!Number.isFinite(checksum)) return false;
  let total = 0; for (let index = 0; index < 512; index++) total += index >= 148 && index < 156 ? 32 : header[index];
  return total === checksum;
}
function tarRead(bytes) {
  const files = [], decoder = new TextDecoder(); let pointer = 0, longName = null;
  while (pointer + 512 <= bytes.length) {
    const header = bytes.subarray(pointer, pointer + 512); if (header.every(value => value === 0)) break;
    const string = (start, length) => decoder.decode(header.subarray(start, start + length)).replace(/\0.*$/s, '');
    let name = string(0, 100); const prefix = string(345, 155); if (prefix && string(257, 5) === 'ustar') name = `${prefix}/${name}`;
    const size = parseInt(string(124, 12).trim() || '0', 8) || 0;
    if (!Number.isFinite(size) || size < 0 || pointer + 512 + size > bytes.length) throw new Error('That TAR archive is truncated.');
    const type = String.fromCharCode(header[156] || 48), data = bytes.subarray(pointer + 512, pointer + 512 + size);
    if (type === 'L') longName = decoder.decode(data).replace(/\0.*$/s, '');
    else if (type === 'x') { const match = /\d+ path=([^\n]+)\n/.exec(decoder.decode(data)); if (match) longName = match[1]; }
    else if (['0', '\0', '7'].includes(type)) { files.push({ name: safeArchivePath(longName || name), data }); longName = null; }
    else if (type !== 'g') longName = null;
    pointer += 512 + (size + 511 & ~511);
  }
  return files;
}
function tarWrite(files) {
  const encoder = new TextEncoder(), parts = [], octal = (value, length) => encoder.encode(value.padStart(length - 1, '0') + '\0');
  const header = (name, size, type) => {
    const output = new Uint8Array(512); output.set(encoder.encode(name).subarray(0, 100)); output.set(octal('644', 8), 100); output.set(octal('0', 8), 108); output.set(octal('0', 8), 116); output.set(octal(size.toString(8), 12), 124); output.set(octal(Math.floor(Date.now() / 1000).toString(8), 12), 136); output[156] = type.charCodeAt(0); output.set(encoder.encode('ustar\0'), 257); output.set(encoder.encode('00'), 263); output.fill(32, 148, 156);
    let sum = 0; for (const value of output) sum += value; output.set(octal(sum.toString(8), 7), 148); return output;
  };
  const block = data => [data, new Uint8Array((512 - data.length % 512) % 512)];
  for (const file of files) { const name = safeArchivePath(file.name); if (encoder.encode(name).length > 100) { const longName = encoder.encode(`${name}\0`); parts.push(header('././@LongLink', longName.length, 'L'), ...block(longName)); } parts.push(header(name, file.data.length, '0'), ...block(file.data)); }
  parts.push(new Uint8Array(1024)); return new Blob(parts, { type: MIME.TAR });
}
async function convertArchive(file, format) {
  await script('pako.min.js');
  let bytes = new Uint8Array(await file.arrayBuffer()), files;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const zip = await zipOf(file); files = [];
    for (const name of Object.keys(zip.files)) {
      if (zip.files[name].dir) continue;
      if (files.length >= MAX_ARCHIVE_FILES) throw new Error(`Archives are limited to ${MAX_ARCHIVE_FILES} files.`);
      let expanded = 0;
      const data = await zip.file(name).async('uint8array', metadata => {
        expanded = metadata.uncompressedSize;
        if (expanded > MAX_EXPANDED_BYTES) throw new Error('Archive expands beyond 1 GB.');
      });
      files.push({ name: safeArchivePath(name), data });
      if (files.reduce((total, item) => total + item.data.length, 0) > MAX_EXPANDED_BYTES) throw new Error('Archive expands beyond 1 GB.');
    }
  } else {
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      let expanded = 0;
      bytes = pako.ungzip(bytes, { chunkSize: 1024 * 1024, onChunk: chunk => { expanded += chunk.length; if (expanded > MAX_EXPANDED_BYTES) throw new Error('Archive expands beyond 1 GB.'); } });
      if (bytes.length > MAX_EXPANDED_BYTES) throw new Error('Archive expands beyond 1 GB.');
    }
    const isTar = (isTgz(file.name) || /\.tar$/i.test(file.name)) && (new TextDecoder().decode(bytes.subarray(257, 262)) === 'ustar' || bytes.length >= 1024 && bytes.length % 512 === 0 && validTar(bytes));
    files = isTar ? tarRead(bytes) : [{ name: safeArchivePath(file.name.replace(/\.gz$/i, '') || 'file'), data: bytes }];
  }
  if (!files.length) throw new Error('That archive is empty.');
  if (format === 'ZIP') { await loadZip(); const zip = new JSZip(); files.forEach(item => zip.file(item.name, item.data)); return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }); }
  const tar = tarWrite(files); if (format === 'TAR') return tar;
  return new Blob([pako.gzip(new Uint8Array(await tar.arrayBuffer()))], { type: MIME.TGZ });
}
async function packAny(file, format) {
  if (format === 'GZ') { await script('pako.min.js'); return new Blob([pako.gzip(new Uint8Array(await file.arrayBuffer()))], { type: MIME.GZ }); }
  await loadZip(); const zip = new JSZip(); zip.file(safeArchivePath(file.name), file); return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

async function decodeAudio(file) {
  const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) throw new Error('This browser cannot decode audio directly.');
  const context = new Audio();
  try { return await context.decodeAudioData(await file.arrayBuffer()); } finally { await context.close?.(); }
}
function wav(buffer) {
  const channels = Math.min(2, buffer.numberOfChannels), rate = buffer.sampleRate, length = buffer.length, bytes = length * channels * 2, view = new DataView(new ArrayBuffer(44 + bytes)); let offset = 0;
  const string = value => { for (const char of value) view.setUint8(offset++, char.charCodeAt(0)); }, u32 = value => { view.setUint32(offset, value, true); offset += 4; }, u16 = value => { view.setUint16(offset, value, true); offset += 2; };
  string('RIFF'); u32(36 + bytes); string('WAVE'); string('fmt '); u32(16); u16(1); u16(channels); u32(rate); u32(rate * channels * 2); u16(channels * 2); u16(16); string('data'); u32(bytes);
  const data = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  for (let index = 0; index < length; index++) for (let channel = 0; channel < channels; channel++) { const value = Math.max(-1, Math.min(1, data[channel][index])); view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true); offset += 2; }
  return new Blob([view.buffer], { type: MIME.WAV });
}
async function mp3(buffer) {
  await script('lame.min.js');
  const channels = Math.min(2, buffer.numberOfChannels), encoder = new lamejs.Mp3Encoder(channels, buffer.sampleRate, 192), convert = array => { const output = new Int16Array(array.length); for (let i = 0; i < array.length; i++) { const value = Math.max(-1, Math.min(1, array[i])); output[i] = value < 0 ? value * 0x8000 : value * 0x7fff; } return output; }, left = convert(buffer.getChannelData(0)), right = channels > 1 ? convert(buffer.getChannelData(1)) : null, output = [], block = 1152 * 40;
  for (let index = 0; index < left.length; index += block) { const l = left.subarray(index, index + block), r = right?.subarray(index, index + block), encoded = r ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l); if (encoded.length) output.push(new Uint8Array(encoded)); await tick(); }
  const end = encoder.flush(); if (end.length) output.push(new Uint8Array(end)); return new Blob(output, { type: MIME.MP3 });
}

let worker, workerReady, workerId = 0;
const pending = new Map();
function ffmpegCall(message, transfer = [], onProgress = null) {
  return new Promise((resolve, reject) => {
    const id = ++workerId; pending.set(id, { resolve, reject, callback: onProgress });
    worker.postMessage({ ...message, id }, transfer);
  });
}
function ffmpeg() {
  if (!workerReady) {
    worker = new Worker(new URL('./ffmpeg-worker.js', import.meta.url));
    worker.onmessage = event => {
      const message = event.data;
      if (message.t === 'progress') { pending.get(message.id)?.callback?.(message.progress); return; }
      const request = pending.get(message.id); if (!request) return; pending.delete(message.id);
      if (message.err) request.reject(new Error(message.err)); else request.resolve(message);
    };
    worker.onerror = event => { const error = new Error(event.message || 'The media engine stopped unexpectedly.'); for (const request of pending.values()) request.reject(error); pending.clear(); workerReady = null; worker.terminate(); };
    const core = vendor('ffmpeg-core.js'), wasm = vendor('ffmpeg-core.wasm');
    workerReady = ffmpegCall({ t: 'load', core, wasm }).catch(error => { workerReady = null; worker.terminate(); throw new Error(`Could not start the media engine: ${error.message}`); });
  }
  return workerReady;
}
function ffmpegArguments(format, input, output, sourceExtension, pre = []) {
  const even = 'scale=trunc(iw/2)*2:trunc(ih/2)*2', h264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-vf', even, '-c:a', 'aac', '-b:a', '160k'];
  const audio = { MP3: ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k'], WAV: ['-vn', '-c:a', 'pcm_s16le'], M4A: ['-vn', '-c:a', 'aac', '-b:a', '192k'], OGG: ['-vn', '-c:a', 'libvorbis', '-q:a', '5'], FLAC: ['-vn', '-c:a', 'flac'], OPUS: ['-vn', '-c:a', 'libopus', '-b:a', '128k'] };
  const base = [...pre, '-i', input]; if (audio[format]) return [[...base, ...audio[format], output]];
  if (format === 'GIF') return [[...base, '-t', '20', '-vf', "fps=12,scale='min(480,iw)':-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", '-loop', '0', output]];
  if (format === 'WEBM') return [[...base, '-c:v', 'libvpx', '-b:v', '1500k', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus', '-b:a', '128k', output]];
  const move = format === 'MOV' ? [] : ['-movflags', '+faststart'], attempts = [];
  if (['mp4', 'mov', 'm4v', 'mkv', '3gp'].includes(sourceExtension)) attempts.push([...base, '-map', '0:v:0?', '-map', '0:a:0?', '-c', 'copy', ...move, output]);
  attempts.push([...base, ...h264, ...move, output]); return attempts;
}
async function viaFfmpeg(file, format, progress) {
  await ffmpeg();
  const extension = EXT(file.name) || 'bin', input = `in.${extension}`, output = `out.${format.toLowerCase()}`, data = new Uint8Array(await file.arrayBuffer());
  const result = await ffmpegCall({ t: 'run', input, output, data, tries: ffmpegArguments(format, input, output, extension) }, [data.buffer], progress);
  if (!result.out?.length) throw new Error(kind(file) === 'video' && ['MP3', 'WAV'].includes(format) ? 'That video has no audio stream, or its codec is unsupported.' : 'The media engine could not read that file.');
  return new Blob([result.out], { type: MIME[format] });
}
async function pcmViaFfmpeg(buffer, format, progress) {
  if (format === 'OPUS' && buffer.sampleRate !== 48000) {
    const context = new OfflineAudioContext(Math.min(2, buffer.numberOfChannels), Math.ceil(buffer.duration * 48000), 48000), source = context.createBufferSource(); source.buffer = buffer; source.connect(context.destination); source.start(); buffer = await context.startRendering();
  }
  await ffmpeg();
  const channels = Math.min(2, buffer.numberOfChannels), length = buffer.length, interleaved = new Float32Array(length * channels), left = buffer.getChannelData(0), right = channels > 1 ? buffer.getChannelData(1) : null;
  for (let index = 0; index < length; index++) { interleaved[index * channels] = left[index]; if (right) interleaved[index * channels + 1] = right[index]; }
  const data = new Uint8Array(interleaved.buffer), output = `out.${format.toLowerCase()}`, pre = ['-f', 'f32le', '-ar', String(buffer.sampleRate), '-ac', String(channels)];
  const result = await ffmpegCall({ t: 'run', input: 'in.raw', output, data, tries: ffmpegArguments(format, 'in.raw', output, 'raw', pre) }, [data.buffer], progress);
  if (!result.out?.length) throw new Error('The media engine could not encode that audio.'); return new Blob([result.out], { type: MIME[format] });
}
async function videoFrames(file, progress) {
  await ffmpeg(); const extension = EXT(file.name) || 'bin', data = new Uint8Array(await file.arrayBuffer());
  const result = await ffmpegCall({ t: 'run', input: `in.${extension}`, output: 'out%04d.jpg', multi: '.jpg', data, tries: [['-i', `in.${extension}`, '-vf', "fps=1,scale='min(1920,iw)':-2", '-frames:v', String(MAX_VIDEO_FRAMES), '-q:v', '3', 'out%04d.jpg']] }, [data.buffer], progress);
  if (!result.out?.length) throw new Error('No video frames could be extracted.');
  return bundle(file, 'JPG', result.out.map((data, index) => ({ name: `${stem(file.name)}-${String(index + 1).padStart(3, '0')}s.jpg`, blob: new Blob([data], { type: MIME.JPG }) })), 'frames');
}

export async function convert(file, format = defaultFormat(file), { onProgress = () => {} } = {}) {
  if (!format || !targets(file).includes(format)) throw new Error(`${format || 'That output'} is not supported for this file.`);
  if (file.size > MAX_FILE_BYTES) throw new Error('Files are limited to 500 MB each.');
  onProgress(-1);
  const type = kind(file), name = outputName(file.name, format);
  if (['image', 'heic', 'tiff', 'svg', 'raw', 'psd'].includes(type)) return { name, blob: await encodeImage(await decodeImage(file), format) };
  if (type === 'pdf') return format === 'TXT' ? { name, blob: await pdfToText(file) } : format === 'DOCX' ? { name, blob: await pdfToDocx(file) } : pdfToImages(file, format);
  if (['doc', 'text', 'ebook', 'slides'].includes(type)) return { name, blob: await convertDocument(file, format) };
  if (type === 'sheet' && ['YAML', 'XML'].includes(format)) return { name, blob: await convertData(file, format) };
  if (type === 'sheet') return convertSheet(file, format);
  if (type === 'data') return { name, blob: await convertData(file, format) };
  if (type === 'subs') return { name, blob: convertSubtitles(await file.text(), format) };
  if (type === 'font') return convertFont(file);
  if (type === 'archive') return { name, blob: await convertArchive(file, format) };
  if (type === 'any') return { name: format === 'GZ' ? `${file.name}.gz` : name, blob: await packAny(file, format) };
  if (type === 'video' && format === 'JPG') return videoFrames(file, onProgress);
  if (type === 'audio') {
    let buffer;
    try { buffer = await decodeAudio(file); } catch { /* FFmpeg handles formats Web Audio cannot. */ }
    if (buffer) return { name, blob: format === 'WAV' ? wav(buffer) : format === 'MP3' ? await mp3(buffer) : await pcmViaFfmpeg(buffer, format, onProgress) };
  }
  return { name, blob: await viaFfmpeg(file, format, onProgress) };
}

export { canAvif, defaultFormat, kind, targets };
