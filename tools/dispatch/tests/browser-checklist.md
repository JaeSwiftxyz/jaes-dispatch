# Dispatch browser verification

Verification performed against Vite development and `npm run preview` production builds on 26 December 2026, in Chromium through OpenCode's browser tools.

## End-to-end checks passed

- PNG→JPG through file staging, real conversion, five-second capsule journey and download.
- MP4→WebM through the production-built interface, including FFmpeg in a classic Worker.
- WAV→MP3 and WAV→OGG using generated one-second sine audio.
- MP4→GIF and MP4→JPEG frame ZIP using a generated two-second H.264/AAC video (two frames).
- Markdown→HTML and Markdown→PDF, PDF→TXT and PDF→DOCX, then DOCX→HTML.
- JSON→YAML, SRT→VTT, TXT→PDF and arbitrary input→ZIP.
- Queue conversion is sequential; early conversion still travels, late conversion waits, failures do not create downloads, repeated batches append and repeated output names get numeric suffixes.
- Desktop two-column layout and 390px portrait single-column layout; no horizontal overflow at 390px.
- Native file input, labelled output selects, remove/send/download buttons and live status are HTML controls outside Canvas.

## Production output

`npm run build` emits `dist/tools/dispatch/index.html`, the existing main `dist/index.html` and `dist/alpha/index.html`. FFmpeg and all other conversion engines are emitted under `dist/assets/` and loaded lazily. `dist/tools/dispatch/` maps to `/tools/dispatch/` through the existing server `/tools/` alias; verify the live nginx alias when deploying. Nothing has been pushed or deployed by this build.

## Fixture coverage and honest limits

Fixtures are small, locally generated and licence-clear. `test.mp4` includes H.264 video and AAC audio; `silent.mp4` has no audio. Other formats use small generated strings, Canvas output or files produced by the converter itself. Browser checks are supplemented by unit tests for invalid images, unsupported targets and oversize inputs.

HEIC→PNG, TIFF→JPG, ODT/EPUB/PPTX/RTF→TXT and TTF→WOFF have also passed through the production interface with real fixtures. PSD→PNG and a mock RAW container with embedded JPEG preview have passed too; camera-specific RAW containers still need representative real-camera fixtures before claiming exhaustive support. WOFF2 falls back to ZIP/GZ; the explicit font conversion is TTF/OTF/WOFF. PDF layout conversion is text-focused; it does not reproduce exact page design. Scanned PDFs need image output or an OCR feature (not included). Media codec support depends on the pinned FFmpeg build. Browser AVIF output is feature-detected.

## Final PDF regression checks

Two PDF conversions in one session preserve text independently. A roughly 200 KB English-prose document converted in about one second in the development browser. Japanese text and punctuation survive extraction with the static Noto Sans CJK JP font, which loads only when Japanese characters are present. Table cells, plain TAR, top-level JSON arrays and RTF plain-character Unicode fallbacks have regression tests. FFmpeg progress uses the pending job ID, and hidden-tab elapsed time is retained.

## Remaining browser checks

Run large-file memory checks on a lower-memory phone and check Safari, Firefox, physical phones and screen readers. Real camera RAW containers and rendered Japanese pages still need a visual/device pass. Reduced-motion timing, no-audio extraction errors, clear/unload URL cleanup and hidden-tab behaviour are implemented and covered by route logic, but hidden-tab behaviour was simulated rather than observed on a physical device. Final art approval is Jae's visual judgement; the code-generated scene is a detailed first pass, not yet a claim of Claude-level illustration.
