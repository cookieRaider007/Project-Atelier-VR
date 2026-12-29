# Development status

Version 1.0.0, 2026-12-29. The code for the features below exists and runs in Chromium. **Nothing has been tested on a physical Quest 3, phone or pen tablet.** Speed, comfort and battery use on the headset are unknown.

## Tested automatically

Run in headless Chromium with software graphics, on the development code and the production build. VR and hands use the IWER Quest 3 emulator.

- **Unit tests (124):** paint mixing, menu gesture, input shaping, lesson data and progress, storage helpers.
- **Painting:** tubes, loading, stroke, running dry, wet mixing, dry paint holding, undo and redo to the same pixels, layers, selection, symmetry, all 22 tools.
- **Saving:** autosave, reload to the same pixels, layers, palette, wet paint, export and import, duplicate and delete, damaged file, recovery from the previous save.
- **Files:** every export format, time-lapse, gallery wall, reference and projection, all menu pages on screen and in the VR panel.
- **Academy:** a tutorial that detects real actions, one full lesson from start to finish, a guided painting, two drills, progress after a reload.
- **VR, emulated:** starting, height fit, painting only on contact, buttons, tubes, brush rack, pointing at menus, switching to hands, the double-pinch menu and its refusals, five sessions in a row including mixed reality placement.
- **Stability:** all rooms, long undo, eight layers, repeated saves, many strokes, lost graphics context, opening offline.

Not covered by automation: each of the 75 lessons played through (their scripts were checked and every one was rendered to a picture), voice, sound quality, left-handed VR, resizing with both grips, spatial anchors, and memory over sessions lasting hours.

## Needs a real Quest 3

1. Frame rate in each room on Balanced. Aim for 72. Turn on Settings > Developer tools > Show frame rate.
2. Brush tip position against the controller, and the depth that feels right. Adjust under Comfort and controls.
3. Hand tracking: pen grip, picking up tools, palette hold, and thirty minutes of painting without the menu opening by accident.
4. Take the headset off for five minutes while painting, then return.
5. Mixed reality: floor placement, the easel staying put, recentering.
6. Memory and battery after an hour, and a 2048 canvas with several layers.
7. Text size and panel distance while seated.
8. Whether the menu button on the left controller reaches the app. The left stick press always opens the menu.
9. Move a painting to the S24 Ultra with an Atelier project file, and paint with the S Pen.

## Differences from the request

- Pressure in VR is worked out from contact depth and trigger. The hardware does not measure it.
- Paint uses a three-band approximation of pigment behavior, not full spectral data.
- Time-lapse repaints strokes with the average color the brush carried, so it is close but not identical. It is limited to 6,000 strokes.
- In mixed reality the easel, desk, palette and tools are placed as one set. The panel, reference and canvas can then be moved. Finished paintings cannot be hung on real walls yet.
- Room shadows are baked in, so there is no shadow quality setting.
- The practice room has timers, targets, scores and history, but no before-and-after view.
- Room sounds are not positioned in space. Voices depend on the browser. Text is always shown.
- Saving runs on the main thread in small steps, without a worker.
- 4096 canvases are optional and only sensible on a strong desktop.

## Continue from here

> Open the Project-Atelier-VR repository, read CLAUDE.md and DEVELOPMENT_STATUS.md, and continue from the existing code. Start with my Quest 3 test results, fix what they show, then take the next item in ROADMAP.md. Keep saved paintings and progress working.
