# Jae's Dispatch

A free, local-first file converter with a little story: a rooftop operative drops your file into an ordinary-looking drainpipe, and a converted file arrives at another apartment window about five seconds later.

Live at [jaeswift.xyz/tools/dispatch/](https://jaeswift.xyz/tools/dispatch/).

## Why it exists

Most converters make you wait beside a spinner. Dispatch turns that wait into a small covert delivery through a rainy pixel-art block. The animation is not the conversion: the conversion runs independently, and the capsule waits in a pressure chamber if it needs longer. A download appears only when the real conversion has finished and the capsule has arrived.

**Files never leave the visitor's device.** No account, upload, watermark or server-side conversion is required.

## What it converts

The converter covers common images, audio, video, documents, spreadsheets/data, subtitles, fonts and archives. Unsupported files can be packed into ZIP or GZIP. Multiple files can be dispatched together, each with its own output format, and downloaded individually or as one ZIP.

Notable inputs and outputs include HEIC, JPG, PNG, WebP, AVIF where supported, GIF, TIFF, SVG, BMP, ICO, PSD and embedded camera-RAW previews; MP4, MOV, WebM, MKV, AVI, MP3, WAV, M4A, OGG, FLAC and Opus; PDF, DOCX, ODT, RTF, EPUB, PPTX, Markdown, HTML and TXT; XLSX, XLS, ODS, CSV, TSV, JSON, YAML and XML; SRT, VTT, TTF, OTF, WOFF, ZIP, TAR and TAR.GZ.

Document layout conversion is intentionally simplified. PDF to DOCX uses the text layer, not the exact page design. Scanned PDFs should be converted to images. RAW support extracts the embedded JPEG preview rather than performing full camera-specific demosaicing. Codec support depends on the pinned FFmpeg build and the browser. WOFF2 can be packed into ZIP/GZ; the explicit font converter handles TTF, OTF and WOFF.

Practical limits are shown beside the picker: 500 MB per file, 100 PDF pages, 20 seconds for video-to-GIF, up to 120 JPEG frames and up to 1,000 archive entries or 1 GB expanded. Large conversions still depend on available device memory.

## Technical overview

The app is static HTML, CSS and vanilla JavaScript, built with Vite. It has three deliberately separate parts:

- `converter.js` and `formats.js`: format detection, lazy library loading, conversion and output naming.
- `queue.js`: staged files, sequential conversion, batch queueing, errors and result ownership.
- `route.js` and `scene.js`: sampled pipe geometry, capsule state machines and Canvas rendering.

Heavy audio/video conversion uses the pinned FFmpeg WebAssembly engine in a classic Worker. Other engines load only when needed. There is no React, backend service, analytics endpoint or runtime package CDN dependency in the deployed app.

The scene uses exported pixel-art PNGs with Canvas-drawn pipe, capsule, rain, shutters and lighting. Regenerate the assets with `npm run art`; the generator uses only Node's standard library. Jae can replace or refine the assets without changing converter code.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The converter lives at `/tools/dispatch/`.

```sh
npm test
npm run build
npm run preview
```

The build emits `dist/index.html` and `dist/tools/dispatch/index.html`. Serve `dist/` from a static web server with `/tools/dispatch/` mapped to `dist/tools/dispatch/`; the generated asset URLs are root-relative. No server-side runtime is required. Ensure `.mjs` is served as JavaScript.

## Open-source notes

JaeSwift's original code and artwork are MIT licensed; see `LICENSE`. Third-party packages retain their own licences. The complete dependency inventory is in `tools/dispatch/DEPENDENCIES.md`, with notices in `tools/dispatch/vendor/NOTICES.txt`.

The separately loaded `@ffmpeg/core` 0.12.10 engine is **GPL-2.0-or-later**, not LGPL. Its source offer and upstream links are included in the dependency inventory. Other notable licences include LGPL-3.0 for lamejs, BSD-2-Clause for Mammoth, Apache-2.0 for PDF.js and SheetJS, and SIL OFL for Noto fonts. Preserve all notices when redistributing.

## Verification

The automated suite covers format selection, image and document conversion, Unicode PDF text, long-token wrapping, repeated PDF documents, HTML tables, archive paths, raw CSV identifiers, XML roots, queue ownership, duplicate results and capsule timing. Browser verification covers real image, audio/video, PDF, HEIC, TIFF, PSD, office, subtitle, data and font conversions, including production FFmpeg and visible progress.

See `tools/dispatch/tests/browser-checklist.md` for exact coverage and remaining device checks. Safari, Firefox, physical phones, screen readers and manufacturer-specific real camera RAW files still need their own pass. Japanese PDFs embed the full CJK font and can therefore be large.

## Built by

[JaeSwift](https://jaeswift.xyz), with independent code review from Claude Opus. Everything happens locally in your browser; only the converter engines come from the site hosting the app.
