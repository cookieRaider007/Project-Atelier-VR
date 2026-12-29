# Paint engine

Code: `src/painting`, `src/pigments`, `src/brushes`, `src/canvas/painting.js`.

## Data

Each layer is a surface of three textures. Display lighting is never written back into them.

| Texture | Format | Holds |
|---|---|---|
| A | RGBA16F | Wet pigment, three-band absorption and scattering amounts |
| B | RGBA8 | Dry color (square-root encoded) and coverage |
| C | RG16F | Wet height and dry height |

A brush is its own 64 x 64 pair of textures: pigment and volume per bristle. That gives loading, running dry, two colors on one brush, and a brush that stays dirty.

## Mixing

`pigments/km.js` uses a three-band Kubelka-Munk model: paints combine by absorbing and scattering light, not by averaging RGB. Tinting strength, opacity and tone are tuned per paint in `pigments.js`. This is a calibrated approximation, not spectral measurement.

## A stroke

`StrokeDriver` turns input samples into evenly spaced contacts, so fast movement has no gaps. For each contact:

1. `dab` updates a small region of the surface: drag wet paint, pick some up, put some down, push up a ridge.
2. `brush` updates the bristles with what they gave and took. On the palette they soak up paint quickly.

Rates are set per brush length, so spacing does not change the result. Regions are copied through a scratch texture. Nothing touches the whole canvas during a stroke.

`compose` then rebuilds only the changed rectangle of two display textures: color with coverage, and normal with gloss and height. The canvas shader lights these with a neutral lamp that is separate from the room.

## Undo

Touched 128 px tiles are copied to an atlas on the graphics card before they change. Oldest steps are dropped at the memory limit.

## Reading back

`engine.read()` and `snapshot()` use a pixel buffer and a fence, resolved by `engine.tick()`. Never call `readPixels` into memory while painting.

## Rules that have caused bugs

- Call `engine.begin()` before engine work. The frame loop resets three.js state when `engine.used` is set.
- Work started outside the frame loop must not leave a paint framebuffer bound. A WebXR runtime may clear it. `begin()` handles this.
- Paint memory per layer is about 16 bytes per pixel: roughly 48 MB at 2048 x 1536.

## Scripts

Strokes as data, `{t:'stroke', tool, size, mix, pts}`, run through the same engine. Reference pictures, instructor demonstrations, guides, checks and time-lapse all use this one format (`src/instructor/script.js`).
