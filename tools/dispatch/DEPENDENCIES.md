# Jae's Dispatch dependencies

All third-party engines are pinned and vendored in `tools/dispatch/vendor/`. They are fetched by the browser only when a conversion needs them; FFmpeg's approximately 31 MB WASM file is not part of the initial page load. Source distributions were downloaded from jsDelivr/npm on 26 December 2026. Jae approved the downloads during the build.

| Package | Version | Publisher/source | Purpose | Declared licence |
|---|---|---|---|---|
| heic2any | 0.0.4 | Alex Corvi | HEIC/HEIF decoding | MIT |
| lamejs | 1.2.1 | Zhuker / LAME project | MP3 encoding | LGPL-3.0 |
| pdf-lib | 1.17.1 | Andrew Dillon | PDF writing | MIT |
| pdfjs-dist | 4.10.38 | Mozilla | PDF reading/rendering | Apache-2.0 |
| JSZip | 3.10.1 | Stuart Knightley and contributors | ZIP, DOCX and bundle writing | MIT OR GPL-3.0-or-later (use MIT) |
| UTIF | 3.1.0 | Photopea / Ivan Kuckir | TIFF decode/encode | MIT |
| pako | 2.1.0 | Vitaly Puzrin and contributors | Deflate/GZIP, fonts and TIFF | MIT AND Zlib |
| Mammoth | 1.8.0 | Michael Williamson | DOCX to HTML | BSD-2-Clause |
| SheetJS xlsx | 0.20.3 | SheetJS (official CDN distribution) | Workbook conversion | Apache-2.0 |
| @pdf-lib/fontkit | 1.1.1 | Andrew Dillon / Devon Govett | Unicode PDF font embedding | MIT |
| Noto Sans regular | Expo package 0.2.3 | Google Noto / Expo distribution | Latin, Greek and Cyrillic PDF text | SIL Open Font Licence 1.1 |
| Noto Sans CJK JP Regular | noto-cjk current 2026-12-26 | Google Noto CJK | Static Japanese PDF font, loaded only when needed | SIL Open Font Licence 1.1 |
| gifenc | 1.0.3 | Matt DesLauriers | GIF encoding | MIT |
| Marked | 15.0.0 | Marked contributors | Markdown parsing | MIT |
| ImageTracer | 1.2.6 | András Jankovics | Raster to SVG tracing | Unlicense |
| js-yaml | 4.1.0 | Vitaly Puzrin and contributors | YAML parsing/writing | MIT |
| @ffmpeg/core | 0.12.10 | FFmpeg.wasm / FFmpeg contributors | Audio/video decode/encode in Worker | GPL-2.0-or-later |

The FFmpeg package itself declares `GPL-2.0-or-later` in its `package.json`. It is used as a separately loaded WebAssembly engine, not linked into a server executable. Include its source and licence notices when publishing the distribution. See https://github.com/ffmpegwasm/ffmpeg.wasm/tree/v0.12.10 and https://ffmpeg.org/legal.html. This is documentation, not legal advice.

## Source and notices

The vendored files retain upstream header comments. `vendor/NOTICES.txt` includes the applicable licence texts, including GPL-2.0 and both Noto OFL texts. The FFmpeg 0.12.10 WASM distribution and its corresponding source are offered from https://github.com/ffmpegwasm/ffmpeg.wasm/releases/tag/v0.12.10 and https://github.com/ffmpegwasm/ffmpeg.wasm/tree/v0.12.10; the upstream build scripts identify the FFmpeg/x264/x265 sources. Retain the notices and this source offer with the deployed page. Package metadata alone is not a substitute for those notices. The exact upstream sources are:

- https://github.com/alexcorvi/heic2any
- https://github.com/zhuker/lamejs
- https://github.com/Hopding/pdf-lib
- https://github.com/mozilla/pdf.js
- https://github.com/Stuk/jszip
- https://github.com/photopea/UTIF.js
- https://github.com/nodeca/pako
- https://github.com/mwilliamson/mammoth.js
- https://github.com/SheetJS/sheetjs
- https://github.com/mattdesl/gifenc
- https://github.com/markedjs/marked
- https://github.com/jankovicsandras/imagetracerjs
- https://github.com/nodeca/js-yaml
- https://github.com/ffmpegwasm/ffmpeg.wasm

## Practical limits

Files are capped at 500 MB before conversion. PDF rendering/text extraction is capped at 100 pages. Video-to-GIF uses the first 20 seconds at 12 fps and at most 480px wide. JPEG frame extraction takes at most one frame per second and 120 frames. Media conversion also depends on browser memory and supported codecs; the UI reports failures rather than claiming universal codec support.

Generated artwork and the tiny `test.mp4` fixture were created locally for this project. The test video uses FFmpeg's standard `testsrc2` pattern and a generated sine tone, with no third-party media.
