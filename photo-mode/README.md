# DIBS photo mode tools

A set of small pages that make pictures, stickers, memes and videos from Dibs, Wacker, the pigeon and the Chicago critters as paper cardboard cutouts. Everything works offline. Nothing is loaded from other sites and nothing is uploaded.

## The pages

| Page | What it is for | Guide |
|---|---|---|
| `index.html` Photo mode | Pose the characters in a 3D paper diorama and take a picture for a post. | [photo-mode.md](guides/photo-mode.md) |
| `puppet.html` Puppet Studio | Play the puppets live with a controller or keyboard, record a take with your voice, save an MP4 or PNG pictures. | [puppet-studio.md](guides/puppet-studio.md) |
| `dance.html` Daily Dance | A short dance video with a word of the day, ready to post on TikTok. | [daily-dance.md](guides/daily-dance.md) |
| `episode.html` Episodes | Make a whole video, 2 to 15 minutes: scenes, shots, a typed script or live takes, voices, music, and a trip to and from Procreate Pocket. | [episodes.md](guides/episodes.md) |
| `stickers.html` Stickers | Transparent stickers, reaction GIFs, "Say it on the app" clips and a morning check-in. | [stickers.md](guides/stickers.md) |
| `memes.html` Memes | 26 meme pictures with blank paper for your words. | [memes.md](guides/memes.md) |
| `movie.html` | A short note: Movie Maker moved into Episodes. It has a button to download your old saved movies. | (none) |

Every page has links to the others at the top.

## How to open it offline

- **On a computer**: open `photo-mode/index.html` by double-clicking it. No server is needed. Or visit `/photo-mode/` on the site.
- **On a phone or tablet**: visit `/photo-mode/` once, then use the browser's **Add to Home Screen**. After that first visit it works with no internet.
- The pages are kept for offline use by `sw.js`. After a change to the file list, raise `CACHE` in `sw.js` by one.

## Moving work between pages

- A **take** from Puppet Studio is a `.dibstake` file.
- An **episode** is a `.dibsep` file. Old Puppet Studio **shows** (`.dibsshow`) open in Episodes.
- A **set** (backdrop, floor, props) is a `.dibsset` file. Puppet Studio and Episodes both use them.
- Pictures go to and from **Procreate Pocket** as PSD or PNG files. See the "Procreate Pocket" part of [episodes.md](guides/episodes.md).

## Tools for the maker

Run these from the repo root:

- `node photo-mode/tools/build-assets.js`: rebuilds `js/assets.js` after you change a drawing in `img/dibs`, `img/wacker`, `img/symbols` or `photo-mode/art`.
- `node photo-mode/tools/test-psd.js` and `node photo-mode/tools/test-script.js`: tests for the Pocket file code and the script reader.
- `node photo-mode/tools/check-sw.js`: checks that every file in `sw.js` exists.
- `node photo-mode/tools/build-stickers-standalone.js`: writes the Stickers page as one HTML file.
- `node photo-mode/tools/check-loops.js` and `render-memes.js`: need Playwright and the site served. See the top of each file.

Dibs, Wacker, the critters, costumes, the L and the symbols keep the licenses in `NOTICE.md`.
