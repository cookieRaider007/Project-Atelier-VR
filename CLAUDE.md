# Atelier VR: notes for future sessions

Owner: EJ. Read `DEVELOPMENT_STATUS.md` first, then continue from the existing code. Do not restart or rewrite working systems.

## Must always hold

- Priorities, in order: stability and artwork safety, realistic painting, beginner academy, pigment mixing, ghost instructor, Quest 3 speed and battery, controllers, hands, mixed reality, rooms, advanced tools, gallery and exports.
- Existing paintings and lesson progress must survive every update. Change stored formats only with a migration (`src/persistence/projects.js`, `migrateProgress` in `src/academy/progress.js`).
- The hand menu opens only for: palm to face, steady, pinch, release, second pinch, not painting or holding anything. Never loosen this.
- The instructor never paints on the user's canvas. References, guides and grids are never exported.
- No accounts, paid services, tracking or uploads. No runtime downloads from other sites.
- Never claim physical headset testing, and never describe unfinished work as done.
- Do not change repository visibility. The owner chose to keep it public.
- Feedback measures strokes, color, value and coverage. It never judges beauty.

## Working on it

- `npm run lint`, `npm test`, `npm run build`, `npm run validate`, `npm run test:browser` before a push. One browser part: `node tests/browser/run.mjs xr`.
- `base` is relative, so the site works in any folder. Keep it that way.
- After changing scenes or lesson demos run `npm run bake` (needs Chromium) to refresh `public/references`.
- User text: plain, short, American spelling, sentence case.
- One frame loop, in `src/core/app.js`. Never add another.
- Menus are data in `src/ui/pages.js`, drawn as HTML on screens and on a canvas panel in VR.
- `window.atelier` is the running app, useful in tests and the console.

## Map

`core` app and desktop input, `painting` engine, `pigments`, `brushes`, `canvas` paintings and exports, `scene` studio objects, `environments` rooms, `xr` headset input and gestures, `academy` lessons and progress, `instructor` ghost and scripts, `assessment` feedback, `reference`, `gallery`, `recording` time-lapse, `persistence` storage, `performance` diagnostics, `ui`, `audio`, `settings`.
