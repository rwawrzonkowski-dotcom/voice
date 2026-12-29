# VOICE Print Studio: build plan

Goal: pick words from the V.O.I.C.E. app and get files ready to open in Bambu Studio for a Bambu Lab A1 with AMS Lite. Runs with no internet.

## Decided by Rich (2026-12-29)
- Flat tile, raised icon, word underneath, layered paper-craft look.
- AMS Lite (4 filaments). 3MF opened and sliced in Bambu Studio.
- A low-tech frame that tiles slot into, to make custom boards.

## Source
- `AAC-App/data/core-board.json`: 1,734 words, 1,499 with a picture and 235 text-only (little words). Categories and the app's 24 (6x4), 45 (9x5) and 84 (12x7) boards come from the same file.
- `AAC-App/images/symbols`: 1,491 SVGs. `tools/build-data.mjs` packs them so the app is one offline page. AAC-App is only read.

## Sizes (tile and frame share one set of numbers, in `js/geom.js`)
- Tile 45 x 45 mm, base 2.4 mm, raised colors 0.4 to 0.8 mm. The top and bottom edges slope in 1.2 mm.
- Frame rails have the matching undercut at 45 degrees, so tiles slide in along a row, cannot lift out, and nothing needs supports.
- Clearance 0.25 mm each side, adjustable, with a small fit-test print to do first.
- Row pitch 45 + 0.5 + 3 = 48.5 mm. A 5 x 5 section is about 248 mm and fits the 256 mm bed. Bigger boards split into sections joined by bow-tie keys from underneath.
- Tile size is a setting (40 to 60 mm); frame sections are recalculated from it.

## Tile
- White base. Each picture is reduced to the plate's 4 filaments; each color is its own raised layer (0.4 mm steps, black lines highest).
- Color rim by word type, like the app's button colors, is optional because it uses a filament.
- Words are grouped onto plates so each plate needs at most 4 filaments.

## Quality checks
- Lines thinner than the nozzle can print are thickened; specks are removed. Tile is marked Good, Fixed, or Check.
- Small text, lost detail, bed fit, closed (watertight) solids and small parts are checked.

## Credits
- Mulberry and OpenMoji pictures are CC BY-SA 4.0: prints and files that are shared need credit and the same license. Each export contains a credits file for the words used.

## Tests
- Every word through the maker; every solid closed; a real slice of sample plates and frames.
