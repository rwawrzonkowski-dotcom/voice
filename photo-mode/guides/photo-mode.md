# Photo mode

A photo mode for making social posts and cover pictures. Dibs, Wacker, a plain pigeon and the Chicago critters (Chance, Hiram, Ivy, Monty and Sue) stand in a small 3D paper diorama as flat cutouts. You pose them, give them emotes, costumes and props to hold, move a 3D camera, set the lens and the light, add stickers and a frame, and take a PNG for the platform you pick.

It works offline. Nothing is loaded from other sites and nothing is uploaded.

## Open it

Open `photo-mode/index.html` (see the [README](../README.md) for how to open it offline).

## Using it

**Editing works from the picture.** Tap Dibs (or anything) in the picture. A small paper bar pops up just above it with only that item's tools, and three tabs sit on its ring. Tap empty ground to put it all away. One finger on empty ground still turns the camera.

- **The bar**: a character has **Pose, Turn, Size, Wear, Emote, Hold, Copy, Delete**. A prop, symbol, your own picture or the L has **Turn, Size, Flip, Emote, Copy, Delete** (plus **Give** when it is near a character, one tap gives it to the nearest one). A speech bubble has **Words, Color, Tail, Turn, Size, Copy, Delete**. Each button opens one short sheet with only that control. The bar follows the item when the camera moves.
- **Handles on the ring**: the yellow tab lifts the item, the blue round tab turns it (drag around the ring) and the green tab resizes it (drag away to grow, toward it to shrink). They are 44 px.
- **Two fingers**: when an item is picked and the fingers start on it (or its ring), pinch sizes it and twist turns it. Fingers that start somewhere else move the camera. On a computer, hold **Alt** and drag to turn the picked item, or hold **Shift** and use the wheel to size it.
- **Near misses count**: a tap within about 20 px of a cutout picks it, and the ring of the picked item counts as the item.
- **Pose sheet**: one scrolling strip of poses (Stand, Wave, Shrug, Proud, Peek, Hop, Look left, Look right, Point). **Fine tune** has the sliders, looking and body color. While the sheet is open, small brass dots show on the head and the wings (the brad places). Drag a dot, or drag the wing or head itself, and the part swings about its joint within the slider's limits while the slider follows. A second tap on a picked character, or a long press, opens Pose. The tail has no pose value of its own, so it has no dot.
- **Size sheet**: size, height off the ground, Mount (when raised) and **Place and tilt** (left or right, closer or farther, tilt, flip).
- **Turn sheet**: the turn slider, **Face camera**, **Face ...** for each other character, **Snap**, **Line up** and **Face each other**.
- **Snap** (the Snap button next to Undo, or in the Turn sheet; off at first): positions land on a 0.25 grid and turns on 15 degrees. A faint paper grid shows on the floor only while you drag. **Line up** moves the picked item to the z of the nearest other character. **Face each other** turns the picked character and the nearest one toward each other (kept within 55 degrees of facing the camera, because a paper card cannot turn edge on).
- **Wear, Emote, Hold**: costumes, emotes (with their move) and holding, each in its own sheet. Emote **Fine tune** has the left or right and size sliders. Hold has the five places, a strip of what is held, **Let go**, **Take off** and Fine tune for size, turn and offset.
- **Undo and redo**: Undo and Redo buttons sit beside the shutter on a phone and at the top of the side panel on a computer (Ctrl or Cmd + Z, Shift + Ctrl + Z, Ctrl + Y). Up to 50 steps of the scene (items, backdrop, photo, light, look, stickers, frame). Camera moves are not steps. A drag, a slider change, a pose, an add, a copy or a delete is one step each. Opening or importing a scene starts a fresh history. Ctrl or Cmd + D copies the picked item and Delete removes it.
- **Which hand** (Save tab): Right-handed (the default) or Left-handed. Left-handed moves the shutter, Undo, Redo and Snap, and the Done button of the sheets to the left (on a computer the side panel goes to the left). It is kept on this device.

**The six tabs**

- **Add**: add a character, the L (eight line colors), a speech bubble, a prop or your own picture. **In the scene** lists everything; tap a row to pick it and its bar appears. On a phone the sheet steps away after you add something.
- **Set**: **Backdrops** (thirteen drawn Chicago sets; a set can suggest a light), **Your photo** (Take a picture or Choose a picture; size, left or right, up or down, distance; **Floor** Paper floor, Photo only or Hidden; **Flat on floor**) and **Background motion** (Off, Matte pan, Paper loop; speed, direction, Play or Pause; it stops while the tab is hidden, starts paused if your device asks for reduced motion, and the photo freezes the current frame; `App.setBackgroundTime(seconds)` sets the phase for skits).
- **Camera**: Orbit (drag to go around, scroll or pinch to move closer, right-drag or two fingers to slide) or Fly (drag to look, pad or W A S D, Q and E to move). Lens 14 to 200 mm, aperture f/1.4 to f/22 (blur follows the thin-lens formula), tap to focus, focus distance, camera tilt, exposure, thirds grid.
- **Light & look**: a small **Light | Look** switch. Light has time of day presets, sun direction and warmth, fill light, shadow edge and the spotlight. Look has Craft detail (Crafty is the default: corrugated cardboard edges, rough cut edges, a little curl, brass brads, tape, glue tabs and torn tops on the set; Clean is the flat paper look), filters (Warm, Cool, Newsprint, B&W, Faded film, Chicago night, Pop), brightness, contrast, color, vignette and paper grain.
- **Decorate**: a small **Stickers | Frame** switch. Stickers are speech and thought bubbles, text labels, badges, shapes, tape, all the app symbols and your own pictures (drag to move, drag the corner dot to resize and turn, or pinch and twist). Frame has the platform size (Instagram, Threads, TikTok, YouTube, X, profile pictures, free), 1x or 2x export, safe-area guides and paper frames.
- **Save**: the scene saves itself on this device. Keep named scenes, export a `.dibsscene.json` file, import one, open the last 12 photos again, and pick your hand.

**Take photo** makes the picture at full size (up to 4096 px on the long side) and opens a sheet with Download and Share. The bar, handles, dots and grid are only on the screen, never in the picture.

On a phone the picture keeps its size while you edit: the short sheets open over the bottom of the screen, and the picture only gets smaller as far as it must so everything stays in view. Tap the picture, Done, swipe the top of a sheet down, or press Escape to put a sheet away.

Keyboard: Delete removes the picked item, arrow keys nudge it (Shift for bigger steps), Ctrl or Cmd + D copies it. With nothing picked, arrow keys turn the camera and + and - move it closer or farther. The handles can be reached with Tab and moved with the arrow keys.

## Files and tools

- `js/assets.js` is generated. After you change a drawing in `img/dibs`, `img/wacker`, `img/symbols` or `photo-mode/art`, run `node photo-mode/tools/build-assets.js` from the repo root.
- Drawings are kept as text inside `assets.js` because browsers block textures loaded from image files when a page is opened straight from disk.
- Dibs, Wacker, the critters, costumes, the L and the symbols keep the licenses in `NOTICE.md`; the drawing rules for `art/` are in `art/README.txt`. In photo mode only, Dibs wears a Chicago flag neck band and the Pigeon a solid black one.
- Anything you add stays on your device. Nothing is uploaded.
- If photo mode crashes, reopen it. The first time it shows the same scene with slightly softer pictures (for a week). If it crashes again right away it opens the starter scene and keeps yours in the Save tab as "Rescued scene" with the date.
