export const EXT = name => (String(name).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
export const isTgz = name => /\.(tgz|tar\.gz)$/i.test(name);
export const stem = name => String(name).replace(/\.[^.]+$/, '') || 'file';

const GROUPS = {
  heic: ['heic', 'heif'], tiff: ['tif', 'tiff'], svg: ['svg'],
  image: ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'bmp', 'avif', 'ico'],
  audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'weba', 'caf', 'aif', 'aiff', 'wma', 'amr', 'ac3', 'mka'],
  video: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', '3gp', 'flv', 'wmv', 'mpg', 'mpeg', 'ts', 'mts', 'm2ts', 'ogv'],
  raw: ['dng', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'raf', 'orf', 'rw2', 'pef', 'srw', '3fr', 'erf', 'kdc', 'mrw', 'x3f', 'iiq'],
  psd: ['psd'], pdf: ['pdf'], doc: ['docx', 'odt', 'rtf'], text: ['txt', 'md', 'markdown', 'html', 'htm'],
  slides: ['pptx'], ebook: ['epub'], subs: ['srt', 'vtt'],
  sheet: ['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json'], data: ['yaml', 'yml', 'xml'],
  font: ['ttf', 'otf', 'woff'], archive: ['zip', 'tar', 'tgz', 'gz'],
};

export function kind(file) {
  const ext = EXT(file.name), mime = file.type || '';
  for (const group in GROUPS) if (GROUPS[group].includes(ext)) return group;
  if (mime === 'application/pdf') return 'pdf';
  if (/hei[cf]/.test(mime)) return 'heic';
  if (mime === 'image/svg+xml') return 'svg';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('text/')) return 'text';
  return 'any';
}

let avifSupport;
export function canAvif() {
  if (avifSupport === undefined) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 2;
      avifSupport = canvas.toDataURL('image/avif').startsWith('data:image/avif');
    } catch { avifSupport = false; }
  }
  return avifSupport;
}

const IMAGE_OUT = () => ['JPG', 'PNG', 'WEBP', ...(canAvif() ? ['AVIF'] : []), 'GIF', 'SVG', 'BMP', 'ICO', 'TIFF', 'PDF'];
const TARGETS = {
  image: IMAGE_OUT, heic: IMAGE_OUT, tiff: IMAGE_OUT, svg: IMAGE_OUT, raw: IMAGE_OUT, psd: IMAGE_OUT,
  audio: () => ['MP3', 'WAV', 'M4A', 'OGG', 'FLAC', 'OPUS'],
  video: () => ['MP4', 'MOV', 'WEBM', 'GIF', 'JPG', 'MP3', 'WAV'],
  pdf: () => ['DOCX', 'JPG', 'PNG', 'TXT'],
  doc: () => ['PDF', 'DOCX', 'HTML', 'TXT', 'MD'],
  text: file => EXT(file.name).startsWith('htm') ? ['PDF', 'DOCX', 'TXT', 'MD'] : ['PDF', 'DOCX', 'HTML', 'TXT', 'MD'],
  ebook: () => ['PDF', 'DOCX', 'TXT', 'HTML', 'MD'],
  slides: () => ['PDF', 'DOCX', 'TXT', 'MD'],
  subs: () => ['SRT', 'VTT', 'TXT'],
  sheet: file => EXT(file.name) === 'json' ? ['XLSX', 'CSV', 'TSV', 'YAML', 'XML', 'ODS', 'HTML'] : ['XLSX', 'CSV', 'TSV', 'JSON', 'ODS', 'HTML'],
  data: () => ['JSON', 'YAML', 'XML'],
  font: file => EXT(file.name) === 'woff' ? ['TTF'] : ['WOFF'],
  archive: () => ['ZIP', 'TAR', 'TGZ'],
  any: () => ['ZIP', 'GZ'],
};
const SAME = { jpeg: 'jpg', jfif: 'jpg', tif: 'tiff', htm: 'html', markdown: 'md', aif: 'aiff', oga: 'ogg', yml: 'yaml', tgz: 'tgz' };

export function targets(file) {
  const ext = isTgz(file.name) ? 'tgz' : SAME[EXT(file.name)] || EXT(file.name);
  return TARGETS[kind(file)](file).filter(format => format.toLowerCase() !== ext);
}

export function defaultFormat(file) {
  const ext = SAME[EXT(file.name)] || EXT(file.name), available = targets(file);
  const preferred = {
    image: ext === 'jpg' ? 'PNG' : 'JPG', heic: 'JPG', tiff: 'JPG', svg: 'PNG', raw: 'JPG', psd: 'PNG',
    audio: ext === 'mp3' ? 'WAV' : 'MP3', video: ext === 'mp4' ? 'MP3' : 'MP4', pdf: 'DOCX',
    doc: ext === 'docx' ? 'PDF' : 'DOCX', text: ext === 'md' ? 'HTML' : 'PDF', ebook: 'PDF', slides: 'PDF',
    subs: ext === 'srt' ? 'VTT' : 'SRT', sheet: ['csv', 'json', 'tsv'].includes(ext) ? 'XLSX' : 'CSV',
    data: 'JSON', font: ext === 'woff' ? 'TTF' : 'WOFF', archive: ext === 'zip' ? 'TGZ' : 'ZIP', any: 'ZIP',
  }[kind(file)];
  return available.includes(preferred) ? preferred : available[0] || null;
}

export function outputName(filename, format, index) {
  const base = isTgz(filename) ? String(filename).replace(/\.(tgz|tar\.gz)$/i, '') : stem(filename);
  const suffix = index > 1 ? `-${index}` : '';
  return `${base}${suffix}.${format === 'TGZ' ? 'tar.gz' : format.toLowerCase()}`;
}

export const MIME = {
  JPG: 'image/jpeg', PNG: 'image/png', WEBP: 'image/webp', AVIF: 'image/avif', GIF: 'image/gif', BMP: 'image/bmp', ICO: 'image/x-icon', TIFF: 'image/tiff',
  PDF: 'application/pdf', MP3: 'audio/mpeg', WAV: 'audio/wav', M4A: 'audio/mp4', OGG: 'audio/ogg', FLAC: 'audio/flac', OPUS: 'audio/ogg', MP4: 'video/mp4', MOV: 'video/quicktime', WEBM: 'video/webm',
  TXT: 'text/plain', HTML: 'text/html', MD: 'text/markdown', SVG: 'image/svg+xml', DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', SRT: 'application/x-subrip', VTT: 'text/vtt', YAML: 'application/yaml', XML: 'application/xml',
  TTF: 'font/ttf', OTF: 'font/otf', WOFF: 'font/woff', ZIP: 'application/zip', TAR: 'application/x-tar', TGZ: 'application/gzip', GZ: 'application/gzip', CSV: 'text/csv', TSV: 'text/tab-separated-values', JSON: 'application/json', XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ODS: 'application/vnd.oasis.opendocument.spreadsheet',
};
