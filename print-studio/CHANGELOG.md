# VOICE Print Studio: change log

Newest first. Read this before any change, and add a line after.

## 2026-12-30: claude.ai copy and phone layout
- Added as a private artifact: https://claude.ai/artifact/GFmvKyuwArTPNH8gFPQfTL (needs the `downloads` capability). Republish `dist/voice-print-studio.html` there as index.html after each build.
- On claude.ai, files are saved through the viewer's save prompt. The offline file downloads as before.
- Phones get three tabs: Words, Tiles, Download. Pictures are no longer kept in memory between previews.
- No confirm pop-up for "Add all shown"; tap twice instead.
- Tested in a phone-sized Chromium with a stand-in for the save prompt. Not tested on a real iPhone.

## 2026-12-29: first version
- Offline one-page app: 1,734 words from AAC-App (1,490 pictures), search, categories, 24/45/84 boards, own text-only words.
- 45 mm paper-craft tiles (40 to 60), raised color layers, label under the picture, optional edge color by word type.
- Up to 4 filaments for each plate, chosen automatically or fixed. Thin lines thickened; tiles marked Good, Fixed or Check.
- One 3MF for each plate of up to 20 tiles, with a filament list and picture credits.
- Slot-in frame: rails that hold tiles down, end stop and bump, windows under each tile, sections for the 256 mm bed joined by keys, fit test.
- Tested: all 1,734 words make closed solids; frame and tile shape checks pass; sample files slice in PrusaSlicer. Not yet opened in Bambu Studio or printed.
