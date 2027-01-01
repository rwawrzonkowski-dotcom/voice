# VOICE website: change log

Newest first. Add a line here every time the site changes.

## 2027-01-01: DIBS Daily Dance

- New tool `photo-mode/dance.html`: a dance video with Dibs and a word of the day, 1080 x 1920, for TikTok. Each word has its own move, and the word card shows on the wall behind the dancers with "Now you try it!" at the end.
- Pick a board word or type any word (with your own picture), change any of the eight steps, the tempo, the dancers and the backdrop, then Save video. The video has no music: add a sound in TikTok. The caption is written for you and used words are marked.
- Twelve new word moves in `js/pp-dance.js` (a separate list, so the Puppet Studio dance buttons are the same). New files `js/dd-build.js`, `js/dd-draw.js`, `js/dd-ui.js`, `css/dance.css`, test `tools/test-dance.js`. Cache bumped to v31.

## 2026-12-31: DIBS tools, the character stays on screen on phones

- Stickers, Puppet Studio, Episodes and Memes: on a phone the preview now stays put and only the controls scroll.
- One Tools menu in all five tools replaces the row of links. The tab row is one strip with a yellow tile that glides to the tab you tap (no motion with reduced motion).
- Puppet Studio on a phone: Record, Mouth, Blink, Hop and Emote sit under the puppet; the wall and shape choices are in the Set tab. Episodes on a phone: the timeline is its own tab, Undo and Redo sit by Play. Memes on a phone: Pick a meme and Change it.
- New shared files `photo-mode/css/shell.css` and `photo-mode/js/shell.js` (a new tool adds one line to the list there). Cache bumped to v30.

## 2026-12-29: Today's sheet links to the website

- The bottom of the printed sheet now says Visit the V.O.I.C.E. website, with the address (a link in saved PDFs) and a QR code (`img/qr-site.svg`). If the site's address changes, make a new QR code and update `js/daily-sheet.js`.

## 2026-12-29: Today's sheet, a printable check-in page

- New page `daily-sheet.html` (`css/daily-sheet.css`, `js/daily-sheet.js`, `js/daily-art.js`), in the Learn menu, with a Make today's sheet button on the home page. It makes one US Letter page from today's date with the six Check-in questions: day, month, year, weather, temperature (with High, Low and Feels like) and who is here.
- Three levels: Match (find the same picture), Circle (pick from a few choices, the default) and Trace and write. The place of the right answer changes from day to day.
- The adult can add the weather, the temperatures, a name or another date. Anything left empty becomes a blank for the child. Nothing is saved or sent, and it works from a folder with no internet.
- The pictures come from the sticker maker's `photo-mode/js/sk-ci-art.js`, so a change there also changes the sheet.
- Also: Learn menu icon, no-script links, sitemap, a line on About and on Privacy. `js/site.js` version bumped on every page.

## 2026-12-29: Stickers check-in gets High, Low and Feels like, and a smoother whole video

- Weather answer: three new fields (High, Low, Feels like). A paper forecast card pops in row by row beside the window, the message bar says the numbers, and the character reacts to Feels like.
- Whole check-in video: a title card only at the start and the end. Between questions the question banner slides, the tablet screen dissolves and the pictures cross over, with no full-screen page rolls. Single clips are staged as before. Cache bumped to v29.

## 2026-12-24: Photo mode uses far less memory and recovers after a crash

- Photo mode crashed on iPhone ("A problem repeatedly occurred"). Every puppet part kept a full 1024 px sheet twice, once in the page and once on the graphics chip, so a full scene needed about 1.1 GB, and the autosave opened the same scene again on every reload.
- `js/puppets.js`: puppet parts, emotes and worn things are trimmed to the drawn area at the same sharpness, the same drawing is shared by every item that shows it, and the page's own copy is let go once the graphics chip has it. `js/sets.js`: the backdrop strips let go of their copy too. The nine characters in hats and sweaters on the skyline went from about 1,135 MB to 156 MB, the starter scene from 296 MB to 80 MB.
- After a crash the scene opens with smaller pictures for a week. If it crashes again right away, the scene is kept in the saved scenes as "Rescued scene" and the starter scene opens.
- If the browser resets the graphics, the scene is drawn again by itself. Cache bumped to v28.

## 2026-12-19: Clean-up: Movie Maker retired, Shows moved to Episodes

- `photo-mode/movie.html` is now a short page that says Movie Maker moved into Episodes. It has an Open Episodes link and a Download my saved movies button (`js/movie-retired.js`) that reads the old saved movies and recipes from this browser and saves them as one JSON file. The Movie Maker scripts and `css/movie.css` are removed.
- Puppet Studio: the Show tab is now an Episodes tab that opens `episode.html`. `js/pp-showui.js` is removed; `js/pp-show.js` stays because Episodes reads old Shows with it.
- Every page links to Photo mode, Puppet Studio, Episodes, Stickers and Memes (not itself). No page links to Movie Maker.
- `photo-mode/README.md` is now a short index. The how-to text is in `photo-mode/guides/` (one file for each page, including a new Episodes guide with the Procreate Pocket steps).
- New `photo-mode/tools/check-sw.js` checks that every file in `sw.js` exists.

## 2026-12-13: Ellester and holiday extras in photo mode

- New character Ellester™ (five squirrels in one yellow ball gown, from V.O.I.C.E. 3.9) in every photo mode tool: photo mode, Puppet Studio, Stickers, movies and memes, with the body colors. Her two sleeves (each with a squirrel) pose like wings; the feet and the squirrel peeking under the hem are the legs. All rights reserved.
- New costumes, the same as the app's Extras: Square glasses, Santa hat, Reindeer antlers and Beanie (head; the glasses use the head spot, so they replace a hat), Holiday sweater (neck) and Mitten (holding). Script words: glasses, santa hat, antlers, beanie, sweater, mitten.
- Stickers: Mitten added to Holding.
- `art/characters/ellester.svg`, `art/costumes/{glasses,santa,antlers,beanie,sweater,mitten}.svg`; `js/assets.js` rebuilt. Cache bumped to v24.

## 2026-12-08: Puppet Studio shows and storyboard, Stickers Segments

- Puppet Studio has a Show tab (`js/pp-show.js`, `js/pp-showui.js`). A show is scenes and shots; each shot has its own set, one or two puppets, a Wide, Medium or Close framing, a script line and a note. Add, move up or down (or drag), duplicate and delete shots; select one to load it on the stage. The script shows large above the stage while you record that shot and is never in the video. Keep several takes per shot and star the best. Storyboard sheet as a PNG, a print view and a printable HTML page. Export show makes a zip with `01-01-name.mp4` clips of the starred takes (30 fps, 1080 by 1920 or 1920 by 1080 of the framing), the storyboard picture and `shot-list.txt` (how to import in order into iMovie and CapCut). Show window is a clean full screen stage for Zoom or Meet, left with Esc or by holding View. Shows are kept by name in this browser and as `.dibsshow` files.
- DIBS Stickers has a fifth mode, Segments (`js/sk-seg.js`, `js/sk-segui.js`): an intro card, 3 to 6 segments and a goodbye, about 30 to 60 seconds, 9 by 16 or square, on the same paper VOICE screens as Check-in. Types: Question and choices, Word of the day, Feelings check, This or that, Count it, Calendar and Steps. Three starter templates (Feelings, Word of the day, How-to steps). A GIF, video or picture of each segment, and the whole video as one MP4 at 30 frames a second. Check-in is unchanged.
- Cache bumped to v22, new files added to the service worker.

## 2026-12-08: Puppet Studio Chicago walls and dance mode

- Six new Chicago walls in flat cut paper (`js/pp-chicago.js`): Bean park, Lakefront beach, Pier and Ferris wheel, River and bridges with a Green river toggle, Fountain park and Two-flat street. They are in the Set tab (group Chicago), in the backdrop chips and in the View button cycle. No logos, names or signs.
- New Dance tab (`js/pp-dance.js`, `js/pp-danceui.js`): type a BPM, tap it, or load a song and find the tempo offline (60 to 180 BPM, with Half, Double and a nudge for the first beat). A beat light flashes on the stage, an optional click plays in your headphones while recording and is never saved, and the puppet bobs on every beat. In dance mode the face buttons and D-pad play Step, Spin, Arms up, Hop, Wiggle, Point, Clap and Slide on the next beat for 1, 2 or 4 beats while the sticks and triggers still run face and mouth. The countdown is on the beat.
- Backup dancers that imitate: up to two (default Chance and Ivy) copy the leader in sync or one beat later and show in the preview and every export.
- A dance take keeps the BPM, the beat offset, the move events and the song, so it draws again exactly. The Save sheet has "TikTok ready (silent, add the sound in TikTok)" as the default and "With my song" (song and voice mixed into the MP4 where the browser can write AAC, otherwise a silent MP4 and the song-timed .wav).
- Cache bumped to v21, new files added to the service worker.
## 2026-12-08: Dibs's Chicago joins the site

- Dibs's Chicago, the 3D city of therapy ideas for clinicians and staff, now lives at `chicago/` (one offline page, `app.js`, icons and a web app manifest). Same content security policy as the rest of the site: no inline scripts, no outside requests. Techniques marked Restricted Clinician stay hidden until the reader turns them on.
- New section on the For clinicians page with a link to it, a What's new line on About, and `/voice/chicago/` in the sitemap.
- The old address (rwawrzonkowski-dotcom.github.io/dibs-chicago) now shows a short moved note and sends readers here.
- NOTICE.md lists three.js (MIT, `chicago/LICENSE-three.txt`) and the Mulberry Symbols and OpenMoji symbols drawn in the city.

## 2026-12-03: Puppet Studio controller detection

- Rich reported the Xbox controller was not recognized after the Set maker went live. Not reproduced with a simulated controller; made detection sturdier: the main loop now starts at once (not after the first character loads), each part of a frame runs on its own so an error elsewhere can't stop the controller being read, the page listens for `gamepadconnected`, and the Controller tab says what it sees (no Gamepad support, or the last problem). Cache v20.

## 2026-12-03: DIBS Puppet Studio Set maker

- New Set tab in Puppet Studio: pick a wall (Classroom, City, City on the L, Classroom wall, Brick wall, Sky, paper colors, Green screen, Transparent or your own picture) and a floor (wood, tile, sidewalk, grass), then drop in flat cut-paper props with the same white die-cut, cardboard edge and hard shadow as the puppets: chalkboard, calendar, clock, window, bookshelf, desk, chair, plant, VOICE tablet, L train car, The L, L platform sign, lamp post, bench, tree, fire hydrant, hot dog stand, mailbox and bus stop sign. Your own pictures work as a wall or as cutout props.
- Three depth layers (back, middle, front). Puppets walk behind and in front of middle props: walking up the stick (hold X) moves the puppet up the floor and makes it smaller, and a puppet and a prop are sorted by where their feet are. The floor range for puppets is a little wider than before (about 0.80 to 0.89 of the stage height).
- Edit on the stage with a mouse or a finger: tap to select, drag to move (snaps to the floor), yellow corner to resize, buttons for Undo, Flip, Duplicate, Delete and Back, Middle, Front.
- Sets are kept by name in this browser (IndexedDB when pictures make one too big), with load, rename, delete, `.dibsset` export and import, and two starters, Classroom and Chicago street.
- A take file stores its set and reopens with it; older take files still open. All exports draw the set exactly; the green screen MP4 and the transparent PNG zip have a Keep props option (on) that replaces only the wall and floor.
- New files `js/pp-props.js`, `js/pp-set.js`, `js/pp-setui.js`, added to the service worker. Cache bumped to v19.

## 2026-12-03: DIBS Puppet Studio

- New offline page `photo-mode/puppet.html`, linked as Puppets from Photo mode, Movie maker and Stickers. Dibs and friends (all 8 characters) are live cardboard puppets played with an Xbox controller through the Gamepad API: sticks for head turn and tilt and for the pupils, triggers for the mouth and the eyelids, Y to switch the sticks to the arms, hold X to walk across the stage with a walk cycle, A to hop, B and the D-pad for emotes, LB and RB to change character, Menu to record, View for the next backdrop. Buttons can be remapped (saved in this browser), the keyboard works as a fallback, a second controller joins as Player 2, and a phone gets on-screen buttons.
- New mouth rig `js/pp-mouth.js` (one line in `SK.drawChar`): every character gets a mouth that opens with a dark gap, drawn in head art coordinates. Mouth can follow the microphone level as well as the trigger.
- Record with a 3, 2, 1 countdown (3 minutes at most), with the voice from the microphone. A take is stored as puppet numbers at exactly 30 frames a second plus the voice.
- Save sheet: MP4 vertical and wide, green screen MP4, transparent PNG sequence zip with the voice and a README, voice .wav, and a `.dibstake` take file that opens again to re-render with another backdrop, shape or character. Backdrops: Classroom, City, City on the L, Green screen, Transparent.
- `sk-mp4.js` takes an optional `audio` (AAC-LC when the browser can encode it; sticker exports are unchanged), `sk-zip.js` gained a streaming zip builder and a zip reader.
- Added to the service worker. Cache bumped to v18.

## 2026-12-02: DIBS Stickers video export for TikTok and Instagram

- New `photo-mode/js/sk-mp4.js`, used for every video export (reaction, Say it, check-in and whole check-in): where `VideoEncoder` exists the page renders each frame itself at exactly 30 frames a second (no real-time recording) and writes a standard faststart MP4 with its own muxer: H.264 Main@4.0 (falls back to Baseline or High), yuv420p limited range with BT.709 colour tags, constant 1/30 s spacing, keyframe every second, about 8 Mbps. A silent AAC-LC stereo track is added when `AudioEncoder` can do AAC; otherwise video only.
- Without `VideoEncoder` the old MediaRecorder path is kept, but now driven with `requestFrame()` at a steady 30 frames a second.
- Fixes MP4s that played on an iPhone but were not accepted properly by TikTok and Instagram (full range yuvj420p, about 4.6 fps, irregular timestamps). Shapes and layouts are unchanged.
- Added to the service worker and the standalone build. Cache bumped to v17.

## 2026-12-02: DIBS Stickers round 2

- Backdrops: the L on its tracks, Lakefront, Skyline at dusk and a Classroom calendar wall, all flat cut paper (`js/sk-backdrops.js`). Caption styles: paper label, L station sign, torn tape strip.
- Starter pack button: 12 ready transparent stickers (hi, thanks, yes, no, love, mad, sad, sleepy, LOL, wow, help, more) go into the pack and its zip.
- Say it on the app: new staging (tablet raised to use the whole frame, the character stands below or beside it and points with a long paper pointer, so no tile is covered).
- Extra words for Say it: searchable Add words picker over the 45 board words and all 88 app symbols, own word tiles (typed word, word-type color, optional picture from the device kept in this browser), board size Small 12, Medium 24, Full 45 or Only my words, saved word sets.
- New fourth mode Check-in: the character answers the morning meeting questions on a paper copy of the VOICE app screens (words and tile colors copied from the Days, Months and Weather screens), with an animation for each answer: Day (tear-off calendar), Month (wall calendar flips), Year (odometer), Weather (12 scenes), Temperature (thermometer) and Attendance (pocket chart, typed name). GIF, video and picture for each, and a Whole check-in video of all six. `tools/check-loops.js` checks the check-in loops too.
- Cache bumped to v16.

## 2026-12-02: DIBS Stickers polish

- Auto-fit: the whole sticker (every pose of a loop, emote, bubble, caption, outline, cardboard edge, shadow) is measured and fitted to about 85 percent of the frame for every character, pose and move, in the preview and in every export. Nothing is clipped.
- One-piece cutout: one white die-cut and one crisp, thicker corrugated cardboard edge (down and right only, no fuzzy edge) for the whole character, thin ink seams between parts, brads kept.
- Emotes stay in the picture the whole loop and bob; they pop in once only in the first loop of a video.
- Say it on the app: bigger character beside the board holding the paper pointer, tip on each tile as it presses in; sentence bar and chips 1.5 times bigger; end with a flash, paper sound lines from a speaker button, a proud bounce and the bubble.
- Phone: mode and panel tabs fit on screen with no sideways scroll (Say it on the app shows as Say it); checked at 390 and 360 px.
- Eyes: cream eye-whites and thicker lid lines (Wacker, Sue, Monty, Ivy, and the rest); the two eyes can differ: Confused has a raised brow and uneven lids, new Wink move (19 moves) and Wink in the Eyes choice.
- One ink weight scale for characters, tiles, tablet, bubbles and captions.
- Animation: crouch before hops, squash and stretch on landing, head and wings trail the body, breathing in the Sticker preview and inside moves (saved stills stay still), seamless loops.
- New `photo-mode/tools/check-loops.js` loop check.
- Cache bumped to v15.

## 2026-12-01: DIBS Stickers get eyes that move

- New 2D eye rig in the sticker renderer only (photo mode and the movie maker are unchanged). Every character's eyes are redrawn over the head, inside its transform, with flat paper eyelids (top lid with a tilt, bottom lid, thin ink edge, no gradients), pupils that follow the look, heart pupils, spiral pupils, happy ^ ^ arcs and wide eyes.
- Natural blinks (three pictures) at a fixed place in each move's loop so GIFs stay seamless; stills are never mid blink. Mad squints with angled lids, Sad droops with pupils down, Sleepy half closes slowly and snaps open, Love has heart pupils, Laugh, Hop for joy and Celebrate close to happy arcs on the beats, Thank you shuts the eyes in the bow, Spin blinks when edge-on.
- Two new moves: Confused (pupils orbit, question mark) and Surprised (wide eyes, small pupils, exclaim). 18 moves in all.
- Extras panel has an Eyes choice (Auto, Open, Happy, Squint, Sad, Sleepy, Wide, Hearts, Spiral, Look up, Look left, Look right). Auto follows the emote or the move.
- Say it on the app blinks, looks up at the tile being tapped and ends with happy eyes.
- Cache bumped to v14.

## 2026-12-01: DIBS Stickers (stickers, reaction GIFs, Say it on the app)

- New offline page `photo-mode/stickers.html`, linked as Stickers from photo mode and the movie maker. Dibs, Wacker, the pigeon and the Chicago critters as 2D cardboard cutouts: white die-cut, corrugated brown edge, brass brads and a hard paper shadow.
- Sticker mode saves a transparent PNG (512, 618 or 1080 px) with a pose, emote, hat, scarf, held item, caption and speech bubble.
- Reaction GIF mode has 16 looping moves. It saves a GIF (transparent for GIPHY stickers, or on a backdrop; no dithering) or an .mp4 / .webm video for TikTok and Reels (1080 by 1920 or square).
- Say it on the app mode shows a character tapping the words of a typed phrase on a small cardboard VOICE board while the sentence builds up, saved as a GIF or video.
- My pack keeps items on the device and exports a .zip with iMessage and WhatsApp sizes, a tray icon and a how-to.
- Own GIF encoder and ZIP writer, no libraries. `photo-mode/tools/build-stickers-standalone.js` builds one self-contained HTML file.
- Offline cache is now `dibs-photo-mode-v13`.
## 2026-12-01: Trademarks

Richard claimed V.O.I.C.E., Variable Output for Individualized Communication and Expression, Find your V.O.I.C.E.!, VOICE Pro, Dibs and the V.O.I.C.E. logos as trademarks (decided in the app's session, Beta 3.52/3.53). Rule: every logo shown as a logo carries ™; tiny icons (browser tab, Home Screen) don't. Not legal advice; the attorney checks before the App Store.

- `img/logo/*-tm.svg`: ™ versions of every logo, copied from the app repo's `tools/logo/` (226×200; the ™ sits at the upper right).
- Menu bar: small ™ after the name (after the pigeon icon on phones, where the name is hidden). Hidden from screen readers.
- Home: ™ logos in the hero and ™ after the full name. About: ™ logo, "About V.O.I.C.E.™", the trademark line in the credits section, and a What's new line.
- Footer on every page: "V.O.I.C.E.™, Variable Output for Individualized Communication and Expression™, Find your V.O.I.C.E.!™, VOICE Pro™, Dibs™ and the V.O.I.C.E. logos™ are trademarks of Richard Wawrzonkowski." Shorter version in the no-JavaScript footers.
- `LICENSE`: trademark paragraph (matches the app's). `NOTICE.md`: trademark line and a note on the `-tm` files.
- Link preview card `img/og-card.png`: ™ logo and ™ after the name; `og:image` links now carry `?v=20261201a` so Facebook fetches the new card.
- Guide videos: end cards re-rendered with the ™ logo and ™ after the name (last scene only; captions, posters and lengths unchanged).
- `.mark` logo images now size by height (the ™ files are wider). Version `?v=20261201a`.

## 2026-11-28: Movie Maker easier phone editing and two of the same character

- Simple mode on phones: the key list is hidden until you tap Keys in the play row (remembered on the device). A slim time bar under the play row still lets you drag through the shot.
- One panel at a time on phones: with Keys on, the key list takes the shot strip's place (a Shots button brings the strip back), and the key editor opens as a sheet over the bottom, so the picture keeps about two thirds of the screen.
- Full screen picture: a button on the picture's corner hides everything but the picture and a slim Play, time and Exit bar. Tapping characters still edits them. Escape or the back gesture leaves.
- Landscape phones: the picture on the left and the controls in a column on the right.
- Two of the same character: scripts can say `Pigeon 1:` and `Pigeon 2:` (also in look at, walk to, close on and Places). Each copy is its own character with its own body color. Templates number copies when you pick the same character twice, so in TikTok dance every pigeon dances the whole routine, and in a chat each one talks.
- Offline cache is now `dibs-photo-mode-v12`.

## 2026-11-28: Movie Maker videos save as .mp4 and go to Photos

- Export now records .mp4 (H.264) whenever the browser can, and .webm only as a fallback. iPhone Photos, Instagram and TikTok take .mp4. The export screen says which file type it will make.
- On a phone that can share files, the save button reads "Save to Photos or share" and opens the share sheet: Save Video puts it in Photos, or pick Instagram, TikTok and so on. Other devices still download the file.

## 2026-11-28: Movie Maker TikTok dance template and dance moves

- New beat-timed dance moves: Bounce, Sway (wing wave), Step left, Step right and Spin (a full turn showing the card's back). They are in Quick, Add a command, Dance, and in the script as `bounce 8`, `sway 4`, `step left 4`, `spin 2` (counted in beats).
- New script lines: `Tempo: 120` (beats per minute, 40 to 220) sets the beat for the lines after it. `Places: Dibs front, Chance back left, Ivy back right` stands characters in a dance line facing the camera.
- New template, TikTok dance: a leader plus up to 3 dancers (or Nobody), place (Lakefront sunset to start), tempo and caption. About 16 sec at 120 beats a minute: bounce, sway, side steps, then a spin and a proud pose with a push in. Add your song with Tools, Sound, and set Tempo to match it.
- Offline cache is now `dibs-photo-mode-v11`.

## 2026-11-28: Movie Maker easier deleting and adding (phone)

- The key list on a phone is taller (150px, was 96px). A tap picks the key nearest your finger, and the key bar has Previous key and Next key buttons, so keys packed close together are easy to reach.
- Tap a row name (like Position) to delete the whole row, or a group name (like Dibs or Camera) to delete all its keys. Each is one Undo step. If the keys came from Quick commands or Auto camera, a second button also clears those so the keys do not come back.
- Tools, Shot has Clear all keys.
- The picked shot in the strip has a round x to delete it (Undo brings it back).
- Add shot opens a short chooser: Blank shot, Copy this shot, From a template, More choices.
- When a shot starts with nobody on stage (they walk in), a note says when they arrive.

## 2026-11-28: Photo Mode and Movie Maker show updates right away

- The offline helper (`photo-mode/sw.js`) now gets pages from the network first and uses its saved copy only when offline. Before, it showed the saved copy first, so a new version (like the script upgrade) could stay hidden after an update. Install fetches fresh copies (`cache: 'reload'`). Offline cache is now `dibs-photo-mode-v10`.
- When a new version takes over, the page reloads itself once (`js/ui.js`, `js/movie-ui.js`).

## 2026-11-27: Movie Maker script upgrade and quick templates

- The Script (Tools, Quick, Script) understands more, all parsed on the device with no internet:
  - Plain short directions in the brackets: `walks over to Wacker`, `runs`, `turns to Dibs`, `faces camera`, `comes in from the right`. Words can be joined with commas, "and" or "then". A line that is not all commands is still spoken.
  - Walk to a place: `walk to Wacker` (stops beside them), `walk left`, `walk right`, `walk to middle`, `walk to front`, `walk back`.
  - `enter left` or `enter right` walks in from off screen. `exit left` or `exit right` walks off screen. The wide shot does not zoom out for these walks.
  - A line starting with `&` happens at the same time as the line before.
  - `holds food` (or any picture word, or `hot dog`, `snack`) puts a prop in the right hand for that shot. `holds nothing` empties it.
  - `Camera: wide`, `Camera: close on Dibs`, `Camera: push in`, `Camera: pull out`, `Camera: orbit`, `Camera: auto`. These need Auto camera, which the script turns on unless the shot has camera keys you made.
  - `Caption: text` shows a caption from that point. `Caption: off` hides it.
  - `Scene: Hot dog stand, morning` sets the light too (morning, noon, golden or sunset, blue hour or dusk, night, studio). `Scene: same` or `---` keeps the place, and characters start where they ended in the shot before.
  - On a new movie the script fills the first shot instead of adding a second one.
- Six templates at the top of the Script sheet: Tip of the day, Two-critter chat, Wacker steals a snack (three shots), Big reveal, Walk and talk, Word of the week. Pick one, change the place, cast and lines, then Put in my script or Build it now.
- The Script sheet has a new example and a "Words the script knows" list.
- New file `photo-mode/js/movie-templates.js`. Shots save `camCues` and `capCues`; older movies still open. Offline cache is now `dibs-photo-mode-v9`.

## 2026-11-27: Home Screen icon fixed

- The three icon pictures (`img/icons/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`) were blank: they had been made from a picture that failed to load. Replaced with the full circle-of-six logo on cream (the same files as the app logo pack's full set). Saving the site to a Home Screen now shows the logo.
- Icon links on every page now carry `?v=20261127c` so phones fetch the new pictures.

## 2026-11-27: Open to search engines

- The nine main pages now say `index, follow` (was `noindex, nofollow`). The 404 page stays `noindex`. `photo-mode/` is unchanged (another session owns it).
- `robots.txt` allows everything and points to the new `sitemap.xml` (the nine main pages). Note: crawlers only read robots.txt at the host root, so for this project site the meta tags are what count; submit the sitemap in Google Search Console to speed things up.

## 2026-11-27: Drawings are all rights reserved

- LICENSE and NOTICE.md: from November 27, 2026 the V.O.I.C.E. logo, Dibs, Wacker and the Chicago critters (with costumes and L train drawings) are all rights reserved, not CC BY-SA. Copies of the Dibs and critter drawings released before that date stay under CC BY-SA 4.0. Third-party parts (Universal Core, Mulberry, OpenMoji, fonts, three.js) keep their own licenses.

## 2026-11-27: New V.O.I.C.E. logo

- New logo files in `img/logo/` (full mark, dark full mark, one-pigeon icon, dark icon, icon on cream square). Rule: the full circle only at 48px and up, the one-pigeon icon below that.
- Menu bar: the speech-bubble V is now the one-pigeon icon, inline SVG in `js/site.js`. Ring and body follow the look's text color, the paper fill follows the bar background, and the wing V uses `--lgwing` set per look in `css/site.css`. The Home "boing" click is kept.
- Favicons: `icon-192.png`, `icon-512.png` and `apple-touch-icon.png` are rebuilt from `voice-icon-square.svg`; every page adds an SVG icon link before the PNG one.
- Link preview card `img/og-card.png` rebuilt with the full logo.
- Home hero (112px, 72px on phones; dark logo in High contrast, CVI and Dim) and About heading (96px) show the full logo.
- Credits line now says the logo is an original drawing too. About "What's new" has a new line.
- All CSS and JS links now use `?v=20261127b`.

## 2026-11-27: Contact email

- `contactEmail` set to Dibsthepigeon@zohomail.com. The "coming soon" notes on Home, About, Privacy and Questions are replaced by email links.
- All CSS and JS links now use `?v=20261127a`.

## 2026-11-27: Photo Mode round 4 (friendlier scene editing)

- Tap an item in the picture and a small paper bar pops up just above it with only its tools: **Pose, Turn, Size, Wear, Emote, Hold, Copy, Delete** for a character, **Turn, Size, Flip, Emote, Copy, Delete** (and **Give** near a character) for a prop, a picture or the L, and **Words, Color, Tail, Turn, Size, Copy, Delete** for a speech bubble. Each button opens one short sheet. The bar follows the item when the camera moves, flips below it when there is no room above, and goes away when you tap empty ground. Turning Dibs is now one drag and a Wave is Pose then Wave.
- Handles on the selection ring: the existing height tab, a blue turn tab (drag around the ring) and a green size tab (drag out or in). With an item picked, two fingers that start on it pinch to size and twist to turn; fingers that start elsewhere still move the camera. On a computer, Alt and drag turns, Shift and the wheel sizes.
- Grab a part to pose it: with the Pose sheet open (or after a second tap or a long press on a picked character) brass dots show on the head and wings. Drag a dot, or the part itself, to swing it about its joint within the slider limits; the sliders follow. Sliders are under Fine tune. The tail has no pose value, so it has no dot.
- The picture stays big on a phone: sheets open over the bottom instead of squeezing it, the picture only gets smaller as far as needed, and the short sheets use one scrolling strip of chips (poses, wear, emotes). Tap the picture, Done, swipe the sheet down, or Escape puts a sheet away.
- Six verb-named tabs, one row of six on a phone: **Add, Set, Camera, Light & look, Decorate, Save**. The Scene tab's Selected block and the Pose tab moved into the bar's sheets. Adding something picks it, shows its bar, and closes the Add sheet on a phone.
- Undo and Redo (50 steps of items, backdrop, photo, light, look, stickers and frame; camera moves are not steps) beside the shutter on a phone, at the top of the side panel on a computer, and on Ctrl or Cmd + Z, Shift + Ctrl + Z, Ctrl + Y. Ctrl or Cmd + D copies the picked item.
- Snap (off at first, one tap): floor positions on a 0.25 grid and turns on 15 degrees, with a faint paper grid on the floor while dragging. The Turn sheet adds Face camera, Face another character, Line up and Face each other.
- Which hand (Save tab): Left-handed moves the shutter, Undo, Redo, Snap and the sheets' Done button to the left; saved on the device.
- Near misses pick: a tap within 20 px of a cutout picks it, and the ring of the picked item counts as the item.
- New file `photo-mode/js/edit.js`; hooks in `app.js` and `controls.js` (Movie Maker uses them in round 4b). Rendering, light, depth of field, materials, craft detail and set art are unchanged, and older saved scenes and exports still open.
- Movie Maker now edits the same way (round 4b). Tap a character on the stage and the same paper bar pops up (Pose, Turn, Size, Wear, Emote, Hold, Copy, Delete) with the turn, size and height tabs, pinch and twist, brass pose dots, near-miss picking and the short sheets, so Tools, Characters is no longer the first step. Everything goes through the movie's own model: the first change of an edit pushes the movie's Undo step, and when it ends the change is written as keys at the playhead the way Set key does it (turn, position, height, wing, head, lean, bend and hop; pose chips, Wear and Emote write their usual keys; Size and Flip hold for the whole shot). Copy and Delete work on the shot. After Undo the same character is picked again.
- Movie Maker transport row: Undo and Redo are drawn icons, and a Snap toggle (0.25 floor grid, 15 degree turns) sits beside them. Short sheets open over the bottom of a phone so the picture keeps its size. Which hand (Tools, Movie) is the same setting as photo mode and mirrors the transport row on a phone and the side column on a computer.
- Movie Maker Tools sheet: the typed glyph icons on the rows are now drawn icons (bolt, clapper, person, camera, sun, T, note, film strip) on the same colored tiles, the arrow at the end of every row is gone (the live value stays), the back link is a drawn back icon with "Tools", and the plus and minus buttons and the Add shot plus are drawn.
- New file `photo-mode/js/movie-edit.js`; `edit.js` is now configured with `DP.edit.init({ history, hide, undo, redo })` (photo mode keeps its own history); `app.js` gained `App.begin`, `App.touch` and `App.commit` hooks (no effect in photo mode). Offline cache is now `dibs-photo-mode-v8`. Old `.dibsmovie.json` files and saved movies still open.

## 2026-11-26: Photo Mode round 3 (Chicago backdrops, moving backgrounds, papercraft detail)

- Seven new cut-paper backdrops: Lakefront at sunset, Michigan Avenue with the Water Tower, Riverwalk with bridges up, Pier with a Ferris wheel, Bungalow alley in snow (with a dibs chair), Ivy brick ballpark wall (generic scoreboard), and a Deep dish pizza parlor. No Bean, no logos, no brand names. Each suggests a light ("suggest light" in the Scene tab). The six older sets now tile seamlessly.
- Background motion in the Scene tab: Off (default), Matte pan (layers slide at depth-based speeds, like a multiplane matte painting) and Paper loop (a seamless repeating strip, like the spinning paper backgrounds of old cartoons). Speed, direction, Play and Pause. Starts paused with reduced motion, pauses when the tab is hidden, and a photo freezes the frame. `App.setBackgroundTime(seconds)` sets the motion phase for future skit rendering. Saved with the scene.
- Craft detail in the Look tab: Crafty (default) adds corrugated cardboard edges with flutes, a rough cut edge, slight curl, deckled tops on set layers, brass brads at puppet joints, tape and glue tabs on the stands. Clean keeps the earlier look. Character drawings are unchanged.
- New file `photo-mode/js/craft.js`. Offline cache is now `dibs-photo-mode-v6` (after merging with Movie Maker). Old saved scenes load as Crafty with motion off. Movie Maker (`movie.html`) now loads `js/craft.js` too, so its cutouts get the same craft detail.
## 2026-11-26: Movie Maker tools sheet (VOICE app settings style)

- On phones the stage, timeline and shots now show by default. One Tools button opens a settings sheet styled like the V.O.I.C.E. app's adult settings: dark top bar with an always-visible Done, grouped rows with colored icon tiles, a live value and a chevron, and a "‹ Tools" back link on each page. Tools reopens the last page used.
- The sheet closes with Done, Escape, the phone's back gesture, or a tap on the dimmed stage. On wide screens it docks beside the timeline, and Done collapses it.
- Draw path hides the sheet and shows a bar over the stage with Done and Cancel. The height handle and selection ring hide while drawing. One stroke finishes and returns to the commands with the new Walk opened.
- Add a command, Script, Export and confirm dialogs have Close in their top bar. Offline cache is now `dibs-photo-mode-v5`.

## 2026-11-26: Movie Maker quick scene tools

- New Quick tab (first on phones) so a scene takes a few taps:
  - Draw path: trace a line on the floor and the character waddles along it, facing where it walks, with an optional camera follow.
  - Commands: a list per character (Walk path, Wave, Say, Emote, Pose, Hop, Look, Wait, Wear) that runs in order and writes the keys and timing. Characters run at the same time. Hand-made keys are kept.
  - Auto camera: frames each speaker with a gentle push-in and focus. A manual camera key turns it off.
  - Script: type lines like "Dibs: Hey Chicago!" or "Dibs: shrug, question"; "Scene: Hot dog stand" starts a new shot. Unknown words get a plain note.
  - Recipes: save a command list and reuse it on any character. Three built in: Walk in and say hi, Big reveal, Wacker heckle.
- New files `js/movie-actions.js` and `js/movie-quick.js`. IndexedDB version 3 adds a `recipes` store (older data upgrades). Offline cache is now `dibs-photo-mode-v4`. Old `.dibsmovie.json` files still open.

## 2026-11-26: DIBS Movie Maker

- New `photo-mode/movie.html`: turn photo mode scenes into short paper-diorama movies, fully offline. It loads the same scripts as photo mode, so every character, pose, emote, costume, held prop, set, backdrop, bubble, light and filter is available, and no drawing is changed.
- A movie is a list of shots (add a blank shot, copy one, import a `.dibsscene.json`, or take photo mode's current scene). Each shot has a timeline with keys for the camera (position, aim, focal length, aperture, focus) and for each character (place, turn, height, pose). The camera moves smoothly; characters move in stop-motion steps at 12 frames a second.
- Timed speech bubbles, emotes, costumes, light presets, filters and L-sign captions switch on at their key. One-tap camera moves: Dolly in, Slow orbit, Crane up and down, Rack focus and Hold. Undo and redo.
- Optional sound from your own file, off by default, mixed into the export.
- Export video (WebM, or MP4 where only that is offered) at the platform size for 9:16, 16:9, 4:5 or 1:1, with a half-size option for phones, plus Save poster. Frames are drawn one at a time first and then recorded at an exact 30 frames a second, so slow devices still get correct timing. Movies are capped at 60 seconds.
- Movies autosave on the device (new `movies` store; the IndexedDB version is now 2), and can be saved and opened as `.dibsmovie.json`.
- Opens with a 20-second showcase movie of Dibs and Wacker that shows the editing features.
- Photo mode gets a small Movie maker link. Small hooks in `app.js` (boot options, no autosave for the movie page) and `puppets.js` (cached bubble art). Offline cache is now `dibs-photo-mode-v6` (after merging with Movie Maker).

## 2026-11-25: Photo Mode as a claude.ai artifact

- Photo mode also runs as a private claude.ai artifact (a copy of `photo-mode/` with fonts beside it). Inside an artifact the page cannot start downloads, so `js/ui.js` now saves photos and scene files through the viewer's downloads capability when it is there; everywhere else it downloads as before. The offline cache and home-screen install only work from the published site.

## 2026-11-25: Photo Mode round 2 (more characters, emotes, holding, photo backdrops)

- New paper puppets from the V.O.I.C.E. app drawings, used as drawn and only cut into parts to pose: Chance, Hiram, Ivy, Monty and Sue (`photo-mode/art/`, with the drawings' own README). Also a plain Pigeon extra (Dibs's shape with a solid black neck band) and the L in all 8 line colors.
- Dibs's neck band in photo mode follows the Chicago flag (white, light blue stripes, red six-pointed stars). The site's `img/dibs/` drawings are unchanged.
- The redrawn Dibs eye expressions (happy, wink) are removed so every drawing stays as made. Old saved scenes still load.
- Emotes for every character: 12 pop-up paper emotes above the head, plus body moves (Bounce, Tilt, Lean in, Shiver, Slump).
- Holding and wearing: any prop, symbol or uploaded image can be held in a hand or wing and moves with the pose ("Give to", "Let go"). Costumes (two caps, horns, scarf, hockey stick, football) snap to the head, neck or hand of each critter.
- Photo backdrop: take a picture with the phone camera or choose one. Size, position, distance, flat-on-floor, and floor modes (Paper, Photo only with shadows on the photo, Hidden). Saved with the scene.
- Height off the ground is at the top of every selected item (0 to 8) with a drag handle in the scene; raised items drop their paper stand and can hang on a stick or a string.
- 3D speech bubbles: Speech, Thought, Shout and Sign cutouts with editable text, color and tail. The flat sticker bubbles stay.
- Offline cache is now `dibs-photo-mode-v2`. NOTICE.md lists the new drawings (CC BY-SA 4.0, credit "Richard Wawrzonkowski, V.O.I.C.E.").

## 2026-11-25: DIBS Photo Mode (social media tool)

- New `photo-mode/` tool, not linked from the site menu, `noindex`. Build a 3D paper diorama and take pictures for Instagram, Threads, TikTok, YouTube and X posts and covers.
- Characters stand as die-cut paper cutouts with a white paper edge, a folded stand and cast shadows. Dibs (six body colors) and Wacker are paper puppets with nine poses (Stand, Wave, Shrug, Proud, Peek, Hop, Look, Point and more) plus sliders for head, wings, lean, hop and expression. Dibs on the L, Wacker flying, all word symbols and your own uploaded images can be added as props.
- Six layered cut-paper sets: Paper sweep, Chicago skyline, L platform, Lower Wacker, Hot dog stand, Chicago River.
- Camera: orbit or fly (drag, pinch, keys, on-screen joystick on phones), focal length 14 to 200 mm, aperture f/1.4 to f/22 with depth of field, tap to focus, roll, exposure, thirds grid.
- Light presets (Morning, Noon, Golden hour, Blue hour, Lower Wacker night, Studio), sun direction, warmth, fill, shadow edge and a spotlight. Look filters (Warm, Cool, Newsprint, B&W, Faded film, Chicago night, Pop), vignette and paper grain.
- Stickers (speech and thought bubbles, labels, tape, symbols, uploads) and seven paper frames. Aspect ratios with export sizes per platform, safe-area guides for 9:16, circle guides for profile pictures.
- Take photo makes a PNG at the platform size (1x or 2x) with Download and Share. Scenes autosave on the device; named scenes, a photo roll and `.dibsscene.json` export and import.
- Works offline: opens from a folder with no internet, and on the published site a service worker (`photo-mode/sw.js`, cache `dibs-photo-mode-v1`; bump it when files change) caches everything after one visit. Can be added to a phone home screen (`manifest.webmanifest`).
- three.js r170 (MIT) bundled locally in `photo-mode/vendor/`; NOTICE.md updated. Built-in art is packed into `photo-mode/js/assets.js` by `photo-mode/tools/build-assets.js` (re-run it after changing `img/dibs`, `img/wacker` or `img/symbols`).

## 2026-11-24: Menu, progress, Features start, guide shelf, faster loading

- Menu has five items: Get started, Features, Learn (Videos and guides, Questions, Practice games), For clinicians, and the Open V.O.I.C.E. button last. About and Privacy moved to the footer (pages and addresses unchanged). Learn is a disclosure button (`aria-expanded`, `aria-controls`): click or Enter opens a small panel, Escape closes it and returns focus to the button, Tab out or a click elsewhere closes it. Pages inside Learn get `aria-current="page"` and the Learn button gets `aria-current="true"`. On phones (820px and narrower) the bar is one row: logo (icon only at 440px and narrower), the hidden-word egg slot, Open V.O.I.C.E. and a Menu button that opens a full-width paper panel; Learn's three pages sit indented inside it. `js/site.js` moves the panel after the Menu button in the page order on phones so Tab order matches the look. 404.html still uses `data-root`. No-JavaScript nav fallbacks updated on every page; the no-JavaScript footer now lists About and Privacy.
- Mini scenes: six small inline SVG drawings in `js/site.js` (Dibs beside an iPad, a board of four tiles, a film strip, a speech bubble with a question mark, a maze corner with a hot dog stand awning, a clipboard with a data sheet). Hidden from screen readers. They show in the phone menu panel and the desktop Learn panel; the desktop bar stays clean.
- Time labels as plain text under titles: Dibs's First Day (About 2 minutes.), Find the favorite (3), Why did that happen? (5), Build a goal (4), Escape Lower Wacker (A few minutes per level.), and each guide video, read from the files with ffprobe (all rounded to 1 minute: 46 to 60 seconds). The First Day intro no longer says "two-minute".
- Get started: each step starts with "Step N of 5"; a polite status line announces the step and its title when it changes. Step dots stay.
- Features: new "Start with these" section with four demos first (board grows, hold dial, say it with feeling, scene maker). The other twelve stay under their section headings, each folded behind a `details` disclosure showing the title, one plain line and the number of examples (Show and Hide). Opening one leaves the others alone. Jump links and `#figN` links open the right section. Visible "Figure N" labels removed (internal ids and `data-fig` numbers unchanged); the heat map text names the demos instead of numbers. The "Scenes" section is gone because its only demo moved to the top. The Teaching and Adults hidden-word eggs now sit inside their folded sections. Privacy page no longer says "Figure 15".
- Videos and guides: the "Videos are coming" box is gone. New "Pick a guide" shelf of 11 poster cards (title and length) with CSS scroll-snap, Previous and Next buttons, mouse drag, and Tab through the cards; a card jumps to its guide below (the full guides are unchanged). Smooth scrolling is off with reduced motion.
- Faster on phones: every video is `preload="none"` with its poster; static images below the first screen use `loading="lazy" decoding="async"`.
- All CSS and JS links now use `?v=20261124a` (404.html too).

## 2026-11-23: Style cleanup (fewer dots, no glows, no left borders, no 'real')

Follows Richard's list of overused "AI design" tells.

- Fewer dots: no visible "·" separators left on any page. Home's top line "V.O.I.C.E. · Free AAC for iPad" is gone as a small label; the intro now starts "Free AAC for iPad." The shared footer (`js/site.js`) uses separate lines and short sentences. No-JavaScript nav and footer fallbacks use spaces and sentences. Maze status line and the two Practice games counters use full stops. Guide labels on Videos read "Guide 3 for parents and staff".
- The word "real" is removed as an adjective from all visible text (pages, games, story, maze, captions). Maze level 3 caption and Wacker's line now say "Yes, it exists."
- Left-border accent removed from the "Why did that happen?" stories. Each story now shows a place tile (symbol + word: home, store, bath, barber, kitchen, friend's house, living room, car, classroom, bus, hallway, lunch) beside the text, in a plain ink-outlined box. New symbols copied unmodified from the app into `img/symbols/`: `home.svg`, `bath.svg`, `haircut.svg`, `kitchen.svg`, `living-room.svg`, `car.svg`, `classroom.svg`, `bus.svg`, `lunch.svg` (Mulberry), `grocery-store.svg`, `friends-house.svg` (OpenMoji), `hallway.svg` (drawn for the app, CC BY-SA 4.0).
- Glows replaced by hard paper shapes. Tapped tiles in the First Day story and the Features "photo strip" are now pressed in (drop 3px, paper shadow gone, 3px ink outline, a shade darker, 0.3 s; no animation with reduced motion). Home's "Open V.O.I.C.E." button is a solid round disc with an ink ring and a hard offset shadow, colored per look. Maze street lamps are a post, a lamp head and a flat cut-paper cone (no gradient). Features "glowing" message bar is a crisp ring with a hard offset; the tone-wheel backdrop is a solid disc.
- All CSS and JS links now use `?v=20261123d` (404.html too).

## 2026-11-23: Escape Lower Wacker maze

- Practice games now has a 4th game, "Escape Lower Wacker" (`#maze`, with its own jump link). Dibs is lost on Lower Wacker Drive; the player gets him out with six core-word tiles: up, down, left, right, go and stop. Words practiced: direction words, go and stop.
- A new maze is made every play (randomized depth-first, always solvable, one entrance on the left, one exit on the right with a drawn hot dog stand awning and an EXIT sign). Three levels in a `.seg`: Upper Wacker 5x5 (daylight, river at the edge), Lower Wacker 7x7 (dim, lamp pools, puddles), Lower Lower Wacker 9x9 (darkest, a few amber lamps, "Yes, it's real."; 8x8 on phones where 9 across would make cells smaller than 36px). Levels 2 and 3 unlock after a win, in the page only; nothing is saved.
- Tiles: up, down, left, right, go, stop. Direction tiles set the way Dibs faces (a yellow arrow on Dibs shows it). "Go" walks cell by cell (about 180 ms each; with reduced motion Dibs jumps cell to cell, no gliding) until a wall, a crossing (more than two openings), a dead end or the exit. "Stop" halts him at once. A message bar shows the last four words with a Clear button. Moves = word taps (an arrow key or swipe counts as two: direction + go; Space counts as one). No timer.
- Also: arrow keys (direction + go) and Space (stop) while the maze or a tile has focus; swipe on the maze does the same as an arrow key. Sound switch (off by default) speaks words with the site's on-device voice.
- Wacker heckles from a girder (never chases or takes anything here): a line at each level start, a rotating line at dead ends, a line on each win. Spoken lower (pitch 0.6) with Sound on. Dibs says "Made it! Hot dog time!" on a win, with a small hop and confetti (none with reduced motion). The win panel shows moves used, Play again and Next level.
- The live region narrates level start, each move result and the win. Adult tip follows the Parent / School staff switch.
- New files: `js/maze.js`, `css/maze.css` (loaded on Practice games only). With `?test` in the address, `window.VOICE_MAZE_TEST` shows the maze (for the site's own tests); without it nothing is exposed.
- New symbols copied unmodified from the V.O.I.C.E. app into `img/symbols/` (sources from the app's `data/image-sources.json`, all CC BY-SA 4.0): `down.svg` (Mulberry), `left.svg` (Mulberry), `right.svg` (Mulberry). Already on the site: `up.svg` (Mulberry), `go.svg` (Mulberry), `stop.svg` (OpenMoji, 1F6D1 stop sign). Tile colors follow the app: up/down/left/right blue (place), go green (action), stop pink (social).
- Practice games page text now says "four" games. All CSS and JS links now use `?v=20261123c` (404.html too).

## 2026-11-23: Dibs's First Day story

- Get started now opens with "Dibs's First Day", a tap-through story in six short scenes. Sam gets a talker; the visitor chooses what the grown-up does (start with six words, show don't test, treat every tap as talking, make "stop" work, show "help" before helping). Wrong choices get a gentle "Not quite" and stay visible but marked; the right one makes Dibs hop and shows a reason.
- Wacker watches from the rooftop outside the window with his own bubble, spoken lower; in the last scene he flies off top-left (reduced motion: he just fades). Dibs and Wacker art are reused unchanged.
- The drawn iPad shows the six Stage 1 tiles (help, stop, more pink; eat, drink green; bathroom blue). A tapped tile glows. A small hand taps it, never a face. Sound switch (off by default) speaks the tile words with the site's on-device voice. Nothing is saved or sent.
- Last scene: a printable "Your first day" card (six reminders). "Print this card" prints only the card, black on white. Link on to step 1.
- Without JavaScript the section shows the six reminders as a plain list.
- New files: `js/story.js`, `css/story.css` (loaded on Get started only). All CSS and JS links now use `?v=20261123b`.

## 2026-11-23: Launch polish

- Link preview cards: new `img/og-card.png` (1200x630, cut-paper look with the name, the Stage 1 tiles and Dibs). Every page now has Open Graph and Twitter card tags with its own title, description and absolute address (`https://rwawrzonkowski-dotcom.github.io/voice/...`). Still noindex.
- New `404.html` ("This page flew the coop."): Dibs looks around, Wacker sits smugly with a speech bubble. All its links are absolute from `/voice/` because GitHub serves it at any depth. New `css/notfound.css`. `js/site.js` reads `data-root` on the body (set only on 404.html) and starts the menu and footer links from that root; other pages behave as before.
- About: app version now 3.5; What's new has entries for November 18, 20 and 23.
- All CSS and JS links now use `?v=20261123a`.

## 2026-11-23: Facebook link on

- `facebookUrl` set to the V.O.I.C.E. AAC page (https://www.facebook.com/61596526118540). Every page's footer now shows a plain "V.O.I.C.E. on Facebook" link. No Facebook scripts.

## 2026-11-20: Wacker the falcon (hot dog easter egg)

- Figure 4, "Lunch break" sticky note: tap ketchup five times (since the last "New hot dog") and Wacker, a peregrine falcon and Dibs's smug rival, swoops in and takes the hot dog. He sits on it for about 3.5 seconds with a speech bubble, then flies off with it. A tap anywhere in the figure sends him off at once. Dibs ruffles his feathers; Wacker never touches him.
- While the hot dog is gone, the note shows an empty plate with crumbs. Mustard and ketchup say "No hot dog to dress. Tap New hot dog." "New hot dog" brings back a fresh one and resets the count.
- Four taunts rotate across steals (starting at a random one). The caption (live region) says what happened and what Wacker said.
- Sound (only when the Figure 3 Sound switch is on): a soft whoosh on the swoop and the taunt in a lower voice, on-device voices only.
- Reduced motion: no swoop or flight. Wacker fades in (0.12 s), then fades out with the hot dog after the same delay. No shake on Dibs.
- The count is kept in the page only. Nothing is saved or sent.
- New art: `img/wacker/wacker.svg` (perched) and `img/wacker/wacker-fly.svg` (flying), original drawings in Dibs's style.
- Credits line in the footer now reads "Dibs the pigeon, V.O.I.C.E.'s mascot, and Wacker the falcon are original drawings." (LICENSE and NOTICE.md are not changed yet.)
- Changed: `js/features.js`, `css/features.css`, `js/site.js`. All CSS and JS links now use `?v=20261120a`.

## 2026-11-18: Facebook link (hidden until set)

- New setting `facebookUrl` in `js/config.js`. When filled with a `https://www.facebook.com/...` address, the footer shows a plain "V.O.I.C.E. on Facebook" link after "What's new". Blank (now) = no link.
- Plain link only: no Facebook scripts, widgets, pixels or embeds; opens with `noopener noreferrer`. Addresses not on facebook.com are ignored.
- All CSS and JS links now use `?v=20261118c`.

## 2026-11-18: Practice games

- New page, `games.html` ("Practice games" in the menu): three short games with Dibs. "Find the favorite" (pick the pretend child's favorite item by offering two at a time and recording each pick), "Why did that happen?" (match 8 short stories to a reason: attention, escape, an item, or feels good) and "Build a goal" (turn a vague goal into one with five parts: specific, measurable, achievable, relevant, time-bound).
- A switch at the top ("I'm a parent" / "I work in a school") changes the stories, items and goals. Clinical terms appear only in the school view, in parentheses after the plain words.
- Nothing is saved or sent. Everything resets when you leave the page. Privacy page has a new line saying so.
- All stories and names are invented. No photos of children.
- New files: `games.html`, `css/games.css`, `js/games.js`. New hidden sentence on the page: "I like that".
- Menu: "Practice games" added after "Questions" (also in the no-JavaScript menu on every page).
- Symbols copied unmodified from the V.O.I.C.E. app's Mulberry folder into `img/symbols/`: `computer.svg`, `stickers.svg`, `teacher.svg`.
- All CSS and JS links now use `?v=20261118b`.

## 2026-11-18: Common questions page

- New page, `faq.html` ("Questions" in the menu): 14 questions in four groups (Getting it, Using it with my child, Privacy and safety, Help). Tap a question to open its answer; it works without JavaScript, and a link like `faq.html#backup` opens that answer.
- For clinicians: new section "What the research says" (Millar, Light & Schlosser 2006; Schlosser & Wendt 2008; Romski & Sevcik 2005), which the family answers on AAC and speech and on readiness link to.
- Home (iPad panel) and Get started (last step) link to the new page. New hidden sentence on the page: "what do you want".
- All CSS and JS links now use `?v=20261118a`.

## 2026-11-17: license and notice

- Added `LICENSE` (© 2026 Richard Wawrzonkowski, all rights reserved) and `NOTICE.md` (third-party parts and their licenses). README has a License section.
- Correction: the Dibs drawings are shared under CC BY-SA 4.0, as the V.O.I.C.E. app's CREDITS.md already does for its critters, so LICENSE and NOTICE now say so.

## 2026-11-17: passcode surprises are saved

- Features, Figure 15: the surprises you find with the 1-2-3 passcode are now remembered in this browser (like the hidden words), and a collection panel under the figure shows all 81: V.O.I.C.E. words, Dibs's friends and celebrations, 27 each, with a progress bar and a Start over button. Privacy page updated to say so.
- Every page links its CSS and JS with a version number (?v=...) so phones load new files right away.

## 2026-11-17: board looks readable on phones

- Home in High contrast, CVI and Dim: the full-name line and the hidden-word tiles in the top area ("I" in the bar, "play" under the buttons) were dark purple or brown on black. They now use the look's light text color; hidden-word tiles get a light outline and a light picture. Every text on Home now passes 4.5:1 contrast in all five looks.
- Home: in High contrast, CVI and Dim, the chosen look's button lost its white card and its dark text disappeared on black. It now keeps a white card (yellow in CVI). Hover effects only apply on devices with a mouse, so they can't stick after a tap on phones.

## 2026-11-17: Figures 15 and 16 centered

- Features: the learners figure and the backup figure now sit centered in their cards (they were pushed to the left).

## 2026-11-17: all 11 guide videos

- Every guide on Videos and guides now plays a silent sample video with English captions (Guides 5–11 added: board looks, scenes, say it with feeling, help that fades, parent summary, sharing one iPad, backups). All title and end cards say V.O.I.C.E. with the full name on the end card. Drawn app screens carry an "Illustration" tag; sample data is labeled "Sample".

## 2026-11-17: the name is V.O.I.C.E.

- Every page now writes the name as V.O.I.C.E. (Variable Output for Individualized Communication and Expression). The full name appears on Home (under the eyebrow), About, the footer and at the first mention on each page. Page titles, the top bar, "Open V.O.I.C.E.", alt text and the text-me link changed too. Code names (VOICE_BOARD and the like) are unchanged.
- Quoted app wording (for example the parent-summary lines) now also says V.O.I.C.E.; the app will be renamed separately.

## 2026-11-17: guide videos 1, 2 and 4

- Guides 1 (Open VOICE and add it to the Home Screen, 54 s), 2 (Set up VOICE for your child, 60 s) and 4 (Grow the board one stage at a time, 58 s) now play silent sample videos with English captions, in the same style as Guide 3. Drawn app screens carry an "Illustration" tag. Seven guides still say "Video coming soon".

## 2026-11-17: first video (test)

- Guide 3 "Model your first six words" now plays a 1-minute sample video (no sound yet), stored in the site's own `video/` folder with a poster picture and English captions (`.vtt`, on by default, can be turned off). If a host can't serve the `.vtt` file, `js/captions.js` holds the same text and the page builds the captions itself. When a new video is added, update both. No outside video service; the page's safety policy already allows video from the site itself. Hidden when printing.

## 2026-11-17: VOICE 3.3 (Dibs is in the app)

- VOICE 3.3 made Dibs the pigeon the app's mascot and default model critter, with Chicago friends to choose from. The Clinicians page, Figure 9 and Guide 8 now say so (the Model prompt is a ring by default; an adult can add the critter).
- Dibs's picture now uses the app's own file, so they match exactly.
- About: "The current app is VOICE 3.3." The 45-button board is unchanged in 3.3.
- Word count: "about 1,200 words" is now "about 1,700 words" on Home and Clinicians (VOICE 3.3 has 1,734 words; 1,715 are placed on the board and in folders).

## 2026-11-17: Features fixes for laptops

- Scene maker: the camera now moves only when you click or drag in the room (or use the arrows), so moving the mouse to "Take photo" no longer drags it along. The page no longer jumps while the camera moves (Chrome was using the moving frame as a scroll anchor).
- Build a board: font names had quote marks that cut each tile's style short, so the look, label position and sizes didn't show. Fixed; the board now matches every option.

## 2026-11-17: new look and two new pages

- New look on every page: cut paper, sticky notes, numbered figures, and the premium buttons (segmented choices, switches, chip cards).
- Dibs the pigeon is the site's guide (an original drawing). The old owl picture is gone.
- New `features.html`: 16 working examples of VOICE, with three Chicago Easter eggs (Dibs rides the L, no ketchup on a hot dog, a dibs chair in the snow). Hidden sentence: "I can do that".
- New `videos.html`: 11 written step-by-step guides with "Video coming soon" spots, and a printable parent quick start.
- Fonts: OpenDyslexic added (SIL OFL, unmodified), for the Build a board example.
- Privacy page: the Features examples speak with on-device voices only and save nothing.
- Clinicians page: the Model-prompt "critter" sentence now says Dibs stands in for it on this site.

## 2026-11-14: spoken "I"

- The hidden word "I" was read aloud as "capital I". It is now spoken from a lowercase "i", the way VOICE does it.

## 2026-11-12: security, credits and privacy review

- Security: a Content-Security-Policy and no-referrer policy on every page; settings in `js/config.js` are only used if they are an https link or a plain email address; outside links open with `noopener noreferrer`.
- Speech: the demo board speaks only with on-device voices (cloud voices in some browsers are skipped).
- Credits: Universal Core credited under CC BY-SA 4.0 (UNC also lists CC BY 4.0), with the federal grant line; OpenMoji's suggested credit wording; links to every license; a note that symbols are shown dimmed or recolored; "not affiliated" and Apple trademark lines.
- Footer: copyright, "provided as is", Licensed Behavior Analyst in Illinois (license number optional in `js/config.js`).
- Privacy page: voices that need the internet (other devices), and that backup files are not encrypted.
- Support: gifts are not tax-deductible; current client families are asked not to give (BACB Code 1.12).
- Accuracy: "words keep their places as the board grows"; "includes all 36 Universal Core words"; "not speech-language therapy".
- Accessibility: resting board tiles brightened to meet 4.5:1 text contrast.

## 2026-11-12: first build (pilot pages)

- Five pages: Home, Get started, For clinicians, Privacy, About.
- Home: touch-the-board hero, unscrambling headline, five board looks, "Watch the board grow" (stages 1 to 4 from the app's own 45-button data), QR and text-me link, "Help keep VOICE free".
- Get started: five tap-through steps (all steps show if scripts are off or when printing).
- For clinicians: design principles, teaching sessions, a Model prompt fading demo, next-stage rule, reports, access options.
- Hidden words on every page (19 in all). Progress is saved only in the visitor's browser.
- Fonts, symbols, icons and the QR code are bundled. No outside files, cookies or analytics.
- Hidden from search engines for the pilot (`robots.txt` and a `noindex` tag on each page).
- Not yet filled in `js/config.js`: donation link, contact email, LBA state.
