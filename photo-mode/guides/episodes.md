# Episodes

`episode.html` ("DIBS Episodes") makes a whole cardboard-puppet video, from 2 to 15 minutes long, and saves it as one MP4. Movie Maker and the Puppet Studio Show tab now live here.

An episode is made of **scenes**. A scene is made of **shots**. Each shot is one piece of action on one set (a backdrop, a floor and props) with one to four puppets. Every shot gets its action from one of three places:

- **Script**: you type short lines and the puppets act them out.
- **Live**: you play the puppets yourself (controller or keyboard) and record a take.
- **Storyboard**: a still picture that stays on the screen with a slow, gentle push in. Good for a rough draft (an animatic) before you make the real shot.

It works offline. Nothing is uploaded.

## Screen layout

- The **stage** on the left shows the picture. Under it: back one frame, **Play**, forward one frame, a slider to scrub, and the time (`0:42 / 3:10`).
- A note under the time tells you when the episode is short (under 2 minutes), long (over 15 minutes) or too long (past 20 minutes, which gets cut off).
- The **timeline** under it shows every shot as a block, with lanes for voices, music and sound effects. Click a block to pick the shot. Drag the edge of a block to trim it. Drag along the ruler to scrub. **−**, **Fit** and **+** zoom it. **Undo** and **Redo** are here too.
- The **tabs** on the right: **Episode, Shot, Sound, Pocket, Export, Save**.
- Keys: **Space** plays or pauses, **left and right arrows** step one frame (Shift for one second), **Ctrl or Cmd + Z** undoes, **Ctrl or Cmd + Shift + Z** (or Ctrl + Y) redoes, **Ctrl or Cmd + S** saves in this browser.

## Making scenes and shots (Episode tab)

1. Give the episode a **name**, and pick its **shape**: Wide 16:9 or Tall 9:16.
2. Each scene has a name box, **Play** (plays just that scene), up and down arrows, and a delete button. **Add a scene** at the bottom.
3. In each scene press **Add script shot**, **Add live shot** or **Add storyboard shot**.
4. Each shot is a row. Click it to work on it. Use the handle on its left to drag it somewhere else (even into another scene). The arrows move it earlier or later, **+1** copies it, **×** deletes it.

An episode always keeps at least one scene. Deleting a scene deletes its shots, but Undo brings them back.

## The Shot tab

Pick a shot, then use the Shot tab. From top to bottom:

- **Name**, and **Where the action comes from** (Script, Live or Storyboard). **Play this shot** plays just this shot.
- **Set**: pick a starter set or one you saved, then change the **backdrop**, the **floor** and the **framing** (Wide is the whole stage, Medium is closer, Close follows the main puppet). Props can be removed here. **Save this set** keeps it by name (Puppet Studio can open it too). **Use this set for every shot** copies it to all shots.
- **Cast**: choose which puppet (and color) is in the shot. **Add a puppet** gives up to 4.
- Then one of the three boxes below, depending on where the action comes from.
- **Into the next shot**: **Cut**, **Fade** or **Paper wipe**.
- **Effects on this shot**: see "Effects" below.
- **Note**: a note for yourself.

### Script shots: the script lines

Type one line for each thing that happens. Lines run one after another. Blank lines and lines that start with `#` are ignored. Names are the puppet names in any capital letters (Dibs, Wacker, Pigeon, Chance, Hiram, Ivy, Monty, Sue, Ellester). The box shows the names your cast can use, and warns you under the box about any line it cannot read.

| Line | Example | What happens |
|---|---|---|
| Speech | `Dibs: Hello there!` | The puppet talks. The mouth flaps, about 2.6 words a second (at least 0.8 s). |
| Speak together | `Dibs & Wacker: Hi!` | Both talk at the same time. |
| Walk | `Dibs walks to left` (or `center`, `right`, or another puppet like `Wacker`) | Walks across the stage. |
| Come in | `Dibs enters from left` | Walks in from off the stage. Before this line the puppet is not on stage. |
| Go out | `Dibs exits right` | Walks off the stage. Gone after this line. |
| Moves | `Dibs hops`, `Dibs waves`, `Dibs turns around` | A hop, a wave, a turn. |
| Look | `Dibs looks at Wacker` | Turns the head to the other puppet. |
| Feelings | `Wacker feels laugh` (also `love`, `mad`, `confused`, `sad`) | Shows that emote. |
| Wait | `Hold 2` | Waits 2 seconds. |
| Camera | `Camera: close on Dibs` (also `wide`, `medium`) | Changes the framing. `on Dibs` picks who it follows. |
| Caption | `Caption: A good day in Chicago` | Puts words on the screen. `Caption: off` takes them away. |

To make two things happen at the same time, put `&` between the names: `Dibs & Wacker hop`. The **Example** button fills the box with a short working script. **Hold at the end** adds quiet seconds after the last line.

### Live shots and overdub

- Switch the shot to **Live**, then press **Record live take**. You play the puppets (controller or keyboard, like in Puppet Studio). A 3, 2, 1 count comes first, then the red timer. Press **Stop and keep** when you are done. **Leave live mode** goes back without recording.
- Tick **Record my voice from the microphone** to record your voice. The mouth follows it. If the microphone is blocked, allow it in the browser address bar, or bring in an audio file instead.
- Every take is listed under **Takes**. **Star it** picks the one the episode plays. **Delete** removes one.
- Trim the start and end of the starred take with **Cut the start** and **Cut the end**, or drag its edges on the timeline.
- **Overdub**: pick one puppet and press **Overdub this puppet**. You play that puppet live while the others play from the script or from the starred take. This works on a script shot too.

### Storyboard shots

Pick a picture (from the Pocket tab), and set how many seconds it stays. **Bring a picture in from Pocket** opens the Pocket tab. **Make a picture from the shot before** draws the last shot's stage as the picture.

### Effects

Effects are pictures that go over the shot (sparkles, steam, a glow). Bring them in from the Pocket tab and add them to a shot. In the Shot tab, press **Move on stage** and drag the effect on the picture (drag the corner to make it bigger). Each effect has a **Blend** (Normal, Screen for glow, Multiply for shade, Add for bright), **See-through**, **Starts at**, **Ends at** (0 means the end of the shot) and **Keep repeating** for moving ones.

## Sound (Sound tab)

- **Voice for this shot**: **Record a voice** with the microphone, or **Bring in an audio file**. On a script shot, pick which script line the voice goes with. The line then lasts as long as the voice and the mouth follows it. For other shots, set **Starts at**.
- **Music for the whole episode**: **Bring in music**. It starts where the playhead is.
- **Sound effects**: **Bring in a sound effect**. Same idea.
- Every clip has **Volume**, **Fade in**, **Fade out**, **Play only** (how many seconds to play) and **Start at the playhead**.
- WAV, MP3, M4A and OGG files work. Everything is mixed together when you export.

## Timeline

Use it to see the shape of the whole episode. Block width is shot length. Lanes show voices, music and sound effects. Click to pick, drag edges to trim, drag the ruler to scrub, and use −, Fit and + to zoom.

## Making the video (Export tab)

Choose:

- **Shape**: Wide 16:9 or Tall 9:16.
- **Size**: **720p** (quicker) or **1080p**. Wide is 1280 by 720 or 1920 by 1080. Tall is 720 by 1280 or 1080 by 1920.
- **Speed**: **Fast** uses a lighter paper cut-out edge and re-uses puppets that stand still. **Best looking** looks exactly like Puppet Studio videos but takes about 2 to 3 times longer.
- **Choose the file name and place first** (shown in Chrome and Edge): best for long videos, because the file is written to disk as it goes.

Press **Make the MP4**. Keep the page open until it finishes. A bar shows progress and time left, and **Cancel** stops it. When it is done, press **Save**.

**Other ways**: **One MP4 for each scene (zip)** and **The sound only (.wav)**.

Good to know:

- Making an MP4 needs **Chrome or Edge on a computer**. Other browsers say so and do not make video.
- **Sound in the MP4 needs Chrome with AAC support.** If your browser cannot write AAC, the MP4 has no sound. The page says so, and you can save **The sound only (.wav)** and add it in a video app.
- A 15-minute episode takes a long time to make. Start with 720p and Fast to check the story, then make the final one at 1080p and Best looking.
- The video is cut off at 20 minutes.

## Saving (Save tab)

- **Save in this browser** keeps the episode here. It also saves as you work. **Saved in this browser** lists your episodes with **Open**, **Copy** and **Delete**.
- **Save a project file (.dibsep)** makes one file with everything in it: shots, takes, voices, music and pictures. Use it for a backup or to move the episode to another computer. **Open a project file (.dibsep)** brings it back.
- **New wide episode** and **New tall episode** start another one. The page asks before it throws away changes you have not saved.
- **Bring in old shows**: **Open a Puppet Studio show (.dibsshow)** reads a show file. Under "Shows already kept by Puppet Studio in this browser", **Bring in** turns an old Puppet Studio show into an episode. Every old shot becomes a live shot that plays its starred take.

## Procreate Pocket

Pocket is where you draw backdrops, props, storyboards and effects. Episodes sends frames to Pocket and takes your pictures back. Use the **Pocket** tab.

### Sending to Pocket

Under **Send to Pocket**:

- **This frame as a layered PSD**: the picture at the playhead, split into layers (see the layer names below), so you can paint on or around any piece.
- **Storyboard PSD for this shot**: the shot's picture, an empty `sketch` layer to draw on, and a `notes` layer.
- **Storyboard PSDs for all shots (zip)**: one storyboard PSD for every shot.
- **Set kit PSD**: an empty `paint` layer and a faint `guides` layer (the floor line and the safe areas) to paint a new backdrop on.
- A single picture in the **Pictures in this episode** list can be saved as a **PNG**.

### Moving the files (AirDrop or Files)

1. Press the button. The file goes to your Downloads (or the place you chose).
2. On a Mac: **AirDrop** it to your iPad or iPhone. Or put it in **iCloud Drive** or another **Files** folder.
3. On the iPad or iPhone: open **Files**, find the file, and open it with Procreate Pocket (touch and hold, then **Share**, then **Procreate Pocket**; or use Pocket's own **Import**).

### Pocket's import

Pocket opens a **PSD** and keeps the **layers and groups** (the `BG` group stays a group). A **PNG** opens as one flat layer.

### Getting pictures back out of Pocket

In Pocket, use **Share** (the Actions menu, then Share):

- **PSD**: keeps all the layers. Best for backdrops, props and storyboards.
- **PNG** with **Share Layers**: each layer comes out as its own PNG file. Good when you want just one prop or effect.
- **Animated GIF** or **animated PNG**: for moving effects (sparkles, rain, steam). The page treats an animated picture as an effect that repeats. Several numbered PNGs (`spark1.png`, `spark2.png`, and so on) are joined into one moving effect.

Move the files back to the computer the same way (AirDrop or Files), then press **Bring in pictures** in the Pocket tab, or drop the files on the page.

### Bringing pictures in

1. Press **Bring in pictures** (PSD, PNG, JPEG or GIF; several at once is fine) or drop files on the page.
2. The page lists what it found. For each picture, check **what it is for**: Backdrop, Floor, Prop, Effect, Storyboard or Skip. A prop also asks where it goes (**Behind the puppets**, **Beside the puppets**, **In front**). An effect asks for a **Blend**.
3. Press **Add to the episode**. Backdrops, floors and props go into the shot you have picked. Effects go over it. Storyboard pictures become new shots.
4. Pictures already in the episode are listed under **Pictures in this episode**, with buttons to use one again as a backdrop, floor, prop, effect or storyboard shot.

### Layer names

If you name a layer in Pocket like this, Episodes knows what it is for. Capital letters do not matter.

| Layer name | What it is |
|---|---|
| `BG` | a backdrop (the wall) |
| `FLOOR` | a floor |
| `PROP name` | a prop, such as `PROP bench`. Add `@back` to put it behind the puppets, or `@front` to put it in front. With neither, it stands beside them. |
| `FX name` | an effect that goes over the picture, such as `FX sparkles` |
| `BOARD` | a storyboard picture, which becomes a shot |

Any other name: the page asks you what it is for.

### A worked example

You want a park scene with a bench, and a tree the puppets walk behind and a lamp post in front.

1. Open the Pocket tab. Press **This frame as a layered PSD**. Send `my-episode-frame-0m10s.psd` to your iPad with AirDrop.
2. Open it in Pocket. You see a `BG` group with a `BG` wall and a `FLOOR`, then the puppets, each on their own layer.
3. Make a new PSD, or work in the same file, with these layers: one called `BG` that is your park wall, one called `FLOOR` that is grass, one called `PROP bench`, one called `PROP tree @back` (the puppets walk in front of it), one called `PROP lamp @front` (the puppets walk behind it), and one called `FX leaves`.
4. In Pocket, **Share** as **PSD** and AirDrop it back to the computer.
5. In Episodes press **Bring in pictures** and choose the PSD. The page lists five pictures and has already guessed each one's use from its name. Check them, then press **Add 5 to the episode**.
6. The park is now in the shot you picked. The tree is behind the puppets, the lamp is in front, and the leaves float over everything. Press **Play this shot** to see it.
7. Press **Save this set** in the Shot tab to use the park again in other shots.

## If something goes wrong

- **The page says it cannot make MP4**: use Chrome or Edge on a computer.
- **The MP4 has no sound**: your browser cannot write AAC. Save **The sound only (.wav)** and add it in a video app.
- **The microphone does nothing**: allow the microphone in the address bar, or bring in an audio file.
- **A script line is ignored**: read the warnings under the script box. They name the line.
- **You closed the page by mistake**: open the episode from **Saved in this browser** on the Save tab.
