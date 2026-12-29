# VOICE Print Studio

Pick words from the V.O.I.C.E. app and get files for a Bambu Lab A1 with AMS lite: raised picture tiles with the word underneath, and a frame they slide into to make low-tech boards.

## Use it
Open `voice-print-studio.html` in Chrome, Edge, Safari or Firefox. It needs no internet.

1. Pick words, or add the 24, 45 or 84 board.
2. Look at the tiles. "Check" means fine detail was changed or the label is small.
3. Download the tiles (one 3MF for each plate) and the frame.
4. In Bambu Studio, choose A1, 0.4 mm nozzle, 0.20 mm layers. Set up four filaments, then File > Import > Import 3MF. The READ-ME in each download lists which color goes in which slot.

Print the **fit test** first. If a tile is too tight, raise "Looseness" by 0.05 mm; if it rattles, lower it.

## Build it
`node tools/build.mjs <path to AAC-App>` writes `dist/voice-print-studio.html`. AAC-App is only read.
`node tools/test.js` checks the tile and frame shapes.

## Licenses
Mulberry Symbols and OpenMoji are CC BY-SA 4.0. V.O.I.C.E. drawings are all rights reserved (see the app's LICENSE and CREDITS.md). `vendor/earcut.js` is ISC.
