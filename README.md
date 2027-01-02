# Chladni

Self-hosted, audio-reactive visuals in the browser. Static files behind nginx: no build step and no outside requests. An optional small helper adds phone control, OSC and lights. Audio is analysed in the browser and never uploaded. The name is a placeholder.

![Chladni in the browser: the Caverns scene with the control panel open](docs/images/web-app.jpg)

Nine of the 36 scenes:

<table>
<tr>
<td width="33%"><img src="docs/images/scene-horizon.jpg" alt="The Horizon scene"><br>Horizon</td>
<td width="33%"><img src="docs/images/scene-aurora.jpg" alt="The Aurora scene"><br>Aurora</td>
<td width="33%"><img src="docs/images/scene-city.jpg" alt="The City scene"><br>City</td>
</tr>
<tr>
<td width="33%"><img src="docs/images/scene-bulb.jpg" alt="The Bulb scene"><br>Bulb</td>
<td width="33%"><img src="docs/images/scene-growth.jpg" alt="The Growth scene"><br>Growth</td>
<td width="33%"><img src="docs/images/scene-halo.jpg" alt="The Halo scene"><br>Halo</td>
</tr>
<tr>
<td width="33%"><img src="docs/images/scene-tunnel.jpg" alt="The Tunnel scene"><br>Tunnel</td>
<td width="33%"><img src="docs/images/scene-stars.jpg" alt="The Stars scene"><br>Stars</td>
<td width="33%"><img src="docs/images/scene-clouds.jpg" alt="The Clouds scene"><br>Clouds</td>
</tr>
</table>

## Run it

```sh
cp .env.example .env    # set HOST, ENTRYPOINT and CERTRESOLVER to match Traefik
docker compose up -d
```

After updating the files, run `docker compose up -d --force-recreate`. Add the hostname to Unbound. Use HTTPS (or localhost): browsers block mic and tab capture on plain HTTP.

## Sound

- **File**: anything the browser can play. You can also drop a file on the page.
- **Mic**: any input, including an audio interface or a loopback device (BlackHole, VB-Cable, a PipeWire monitor).
- **Tab**: desktop Chrome or Edge. Tick "Also share tab audio".

## Akai LPD8 and other MIDI controllers

Press **Connect MIDI** in the Control section. An LPD8 is recognised by name. If a knob does nothing, press **Set up LPD8**, turn each knob, then hit each pad.

| | Default |
|---|---|
| K1, K2 | First and second slider of whichever scene is showing |
| K3 to K8 | Colour, Speed, Symmetry, Beat zoom, Beat flash, Brightness |
| Pads 1 to 4 | Previous scene, Next scene, Beat hit, Blackout while held |
| Pads 5 to 8 | Presets 1 to 4, in alphabetical order |

Change any of them under **LPD8 knobs and pads**. Keep the LPD8's pads in note mode. Momentary and toggle pads both work; toggle is detected after the first slow pair of presses. Beat hit is a kick you play by hand: it zooms and flashes the picture. **Pick-up** stops a value jumping when a preset has moved it: turn the knob to where the value is and it takes over. For other controllers use **MIDI learn**. Close other apps using the controller on Windows, because many drivers allow only one at a time.

## Playing it live

![The scene browser beside the tempo, autopilot, transition and text controls](docs/images/browse.jpg)

- **Browse all** (G) shows every scene as a picture. Keys 1 to 8 load presets.
- **Tempo** is found from the beat, or press **Tap tempo** (M). Scene and preset changes can wait for the next beat or bar, and **∿** can make a slider follow a wave, ramp, pulse or random step in time.
- **Autopilot** (A) picks something new every few bars: scenes, palettes, or layers and effects too. **Hard cuts** jump when the bass drops back in, or on big hits.
- **Transition** has 12 styles, from a plain fade to plasma, snail, blocks, zoom and glitch.
- **Glide between presets** moves every slider from one look to the next over up to 16 seconds.
- **Text** puts words over the picture: scrolling, one word per beat, or as a window the picture shows through.

## Clips and layers

![The clip grid, with three layers of eight clips](docs/images/clips.jpg)

Press C for a grid of 3 layers by 8 columns, in 4 decks. A square can hold a video, a picture or another scene. Click one to play it, or a number at the top (Shift+1 to 8) for the whole column. Starts wait for the next beat or bar if you have set that under Tempo.

- Drop files on a square, or click an empty one. Right-click or long-press to change a clip.
- Each layer has an opacity slider, which can follow the music, and a blend: Normal, Add, Screen, Multiply, Difference, Lighten or Mask. **Mask** shows what is below only where this layer is bright.
- A video can loop, play once, or stretch to last a set number of beats.
- **LPD8 pads play columns** turns the eight pads into clip launchers.

Files you add stay in that browser. Files in the media folder work everywhere.

## Phone remote, OSC and lights

![The phone remote: an XY pad, scenes, clips and sliders](docs/images/remote.jpg)

`docker compose up -d` also starts a small helper, `link`. On the computer showing the visuals, press **Switch on** under Phone, OSC and lights, then open `/remote.html` on a phone.

Anyone who can open that page can control the visuals. To stop that, set `LINK_KEY` in `.env`, give the display the same key, and open `/remote.html#key=...` on the phone. OSC has no password, so keep its port on a network you trust.

**OSC in** arrives on UDP port 9000, for TouchOSC, Medialon, QLab and the like:

| Address | Value |
|---|---|
| `/chladni/set/hue` | 0 to 1. Any slider: `bright`, `speed`, `clip1:op`. `p0` and `p1` are the scene's own first two |
| `/chladni/scene` | A name (`tunnel`) or a number from 1 |
| `/chladni/preset` | A name, or a number from 1 |
| `/chladni/column/3`, `/chladni/clip/1/3` | 1 to play a column, or a layer and column |
| `/chladni/action/black` | 1 on, 0 off. Also `next prev hit tap shuffle palette freeze auto clipstop stop1` |
| `/chladni/text`, `/chladni/bpm` | Words, or 50 to 220 |

**OSC out** goes to `OSC_OUT`: `/chladni/beat`, `/chladni/bar`, `/chladni/scene` and `/chladni/levels` (bass, middle, treble).

**Lights**: set `ARTNET` to your node's address. The picture is shrunk to the number of lamps you choose, left to right then down, three channels (RGB) each, and sent as Art-Net about 30 times a second.

## MilkDrop and Swarm

![Swarm as a galaxy of particles](docs/images/swarm.jpg)

**MilkDrop** is a scene that plays several hundred classic presets through [Butterchurn](https://github.com/jberg/butterchurn). Press N for another. Each preset is named after the people who made it. It is a 2.5 MB download, fetched the first time you open it. **Swarm** draws up to 400,000 particles. Both work as a second scene and with every effect.

## Projection mapping and domes

![Three surfaces, each showing something different, with a masked window](docs/images/mapping.jpg)

**Pin to surfaces** fits the picture to up to four flat surfaces: drag the corners until the test pattern lines up, and use the arrow keys for the last pixel. Each surface can show the whole picture, the scene only, or one clip layer, with a soft edge. **Draw a mask** blacks out a window, a door or anything else you click round. The **Dome** shapes make a square dome picture. Mapping stays with the browser, not the preset, because it belongs to the room.

## Timeline

![The timeline, with scene cues and four automation lanes](docs/images/timeline.jpg)

Press T. Lanes follow the track when a file is playing and loop otherwise. **Record moves** writes slider and knob movements as you make them. Scene cues switch scene at a set time.

## Presets

Saved in the browser. Export one and put the JSON in `web/presets` to share it with every device. `?preset=name` opens it.

## Colour, layers and movement

**Palette** swaps the colour wheel for five colours; edit the swatches or take them from your image. **Second scene** draws another scene with the current one: added light, on top, behind, or only inside its shapes. **Glow** and **Trails** are in Look. The **∿** button beside a slider makes it follow bass, middle, treble, loudness or the beat. All of this is saved in presets, and older presets still load.

**Shuffle** (X) picks a new scene and palette. **Undo** (U or Ctrl+Z) steps back through changes made in the panel. **Save still** (S) saves a PNG, and **Frame shape** sets 16:9, 9:16, 1:1 or 4:5 for stills, recordings and the second window.

## Effects

Up to three finishing effects run in order on the finished picture: **Pixel sort**, **Datamosh**, **Dither**, **ASCII**, **Kaleidoscope**, **Refraction**, **RGB shift** and **VHS and CRT**. Each has four sliders that work with ∿, MIDI learn and the timeline. **↑** moves an effect earlier, and Strength 0 costs nothing. They are saved in presets.

To add one, write another entry in `web/effects.js`.

## Camera

Press **Camera** and your picture becomes the image layer; **Image chrome** turns it into liquid metal. It needs HTTPS or localhost, and nothing leaves the browser.

## 3D models

![A 3D knot in the chrome style](docs/images/3d-model.jpg)

GLB, GLTF, FBX, OBJ, STL and PLY, as chrome, shards, hologram, dust or the original materials. The model becomes the image layer, so it works in every Image scene.

## Link options

`?source=mic&ui=0&scene=tunnel&cycle=30`

`source` is `mic` or `demo`. `media=name.mp4` opens a file from the media folder. Any Look setting works too: `gain release speed hue spread bright sym punch flash glow trails lop cycle scale`. So do `palette=lagoon`, `layer=smoke`, `fx=sort,tape` (`sort mosh dither ascii kaleido refract shift tape`) and `frame=9:16`. `text=HELLO`, `trans=4` (-1 for a surprise each time) and `auto=8` (autopilot every 8 bars) work as well. A normal browser needs one click before it allows sound; an OBS browser source or a kiosk with autoplay allowed does not.

## Shadertoy shaders

Press **Add shader** under Scene and paste the Image tab. It is kept in that browser; **Download** it and put the file in `web/scenes` to have it everywhere. Any `.frag` with a `mainImage()` works there. Sound, noise, your image and the previous frame can go on any channel. Buffer tabs, cubemaps, 3D textures and the mouse are not supported, and the plugin does not run Shadertoy code.

Each shader belongs to its author, so check the licence in its code before you publish or sell anything using it.

## Add a scene

Drop a `.frag` file in `web/scenes` and refresh. Press R to reload it as you edit; shader errors appear on screen.

```glsl
// @param size 0.1 1 0.5 Size          <- name min max default label, becomes a slider
vec3 scene(vec2 uv, vec2 p) {          // uv 0..1, p centred with height -1..1
  return pal(p.x) * smoothstep(size + uBass * .3, 0., length(p));
}
```

Available: `uTime uDt uEnergy uBass uMid uHigh uLevel uBeat uBeats uRes uPrev uHasImage`, and `spec(x)`, `wave(x)`, `hist(x, age)`, `image(p)`, `pal(t)`, `rot(a)`, `hash(p)`, `noise(p)`, `fbm(p)`.

## Desktop app and plugin

![The desktop app showing the Bulb scene](docs/images/desktop-app.jpg)

`native/` builds a standalone app and a VST3 (plus an AU on Mac) that use the same scene files. On Windows it sends Spout, and on every system it sends NDI®. GitHub builds Windows, macOS, Arch and Debian (Intel/AMD and ARM) whenever they change; download them from the run's **Chladni-all** artifact. For a release, run `bin/version 2.6.0`, commit, then push the tag `v2.6.0`: that puts every package on a draft release for you to publish. Builds are unsigned, so Windows and macOS will warn.

- Put it on any track or the master. Audio passes through unchanged. It draws and sends Spout or NDI only while its window is open.
- Scene, look and four scene sliders are host parameters, so use your DAW's own automation.
- LPD8 factory-style layouts work directly: notes 36 to 43, with knobs on CC 1 to 8 or 70 to 77. Pads 5 to 8 pick a random scene.
- **NDI** sends the picture over the network as a source called Chladni, without sound. It uses the NDI runtime if this computer has one; get it from [ndi.video](https://ndi.video/). On Linux, put `libndi.so.6` where the system looks for libraries.
- Extra scenes go in `Documents/Chladni/scenes`.
- It takes still images. Video, 3D models and the timeline are in the web app only. There is no Syphon. Palettes, the second scene, effects, glow, trails, sliders that follow the music and the camera are web only too. So are clips, the phone remote, OSC, lights, MilkDrop, Swarm, text, mapping, the autopilot and the transition styles.

## Licences

Chladni is free software under the [GNU AGPL v3](LICENSE). It includes work by others:

`web/model.js` bundles three.js (MIT); `web/vendor/draco` is Google Draco (Apache 2.0). The plugin uses JUCE under the AGPLv3. Spout is BSD. `web/milkdrop.js` bundles Butterchurn and its preset packs (MIT); the presets are the work of the authors in their names.

NDI® is a registered trademark of Vizrt NDI AB. See [ndi.video](https://ndi.video/). Chladni does not include any NDI software.
