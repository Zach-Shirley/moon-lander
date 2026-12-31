# Moon Lander

**Status: Finished (v1.1, December 2026).** Playable on desktop and phones, installable, plays offline.

A lunar landing game. Turn your little lander, fire the engine against gravity and touch down gently on a flat landing pad. Smaller pads score more. There are 20 missions with their own ground, fuel, gravity and wind, and a built-in autopilot proves every one can be landed.

**Play:** https://zach-shirley.github.io/moon-lander/

![Moon Lander: a white lander firing its engine just above a glowing landing pad on grey moon ground](docs/screenshot.png)

## How to play

- **← →** (or A and D) turn the lander. **↑**, **W** or **Space** fires the engine, which pushes the way the lander's top points.
- On a phone, use the **⟲ ⟳** buttons to turn and hold **ENGINE** to fire.
- Land on a flat pad with both feet, slowly, upright and not sliding. The Down and Side boxes turn green when your speed is safe.
- A dotted line shows where you would come down with the engine off: green over a pad, red when it is time to brake. Your speed is written beside the lander. The first mission tells you what to do as you fly.
- Pads are marked ×1 to ×5. Smaller pads are worth more. The engine uses fuel, so don't waste it.
- Stars: ★ for landing, ★ for a soft touchdown, ★ for keeping 30% of your fuel.
- Five worlds of four missions, each with something new:
  - **Grey Moon:** learn to land.
  - **Ice Moon:** geysers that throw you upwards, for a free lift or a nasty surprise.
  - **Red Rocks:** fuel cans to fly through, a little off the easy way.
  - **Storm Moon:** wind and gusts, shown by streaks in the air.
  - **Fire Moon:** the wide pad floats on lava and drifts; the small one stays still.
- Landing a mission opens the next one, and landing any two on a world opens the next world. Esc or P pauses; R retries.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5631
npm test
npm run build      # base "/"
BASE_PATH=/play/moon-lander/ npm run build   # or: npx vite build --base=/play/moon-lander/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`.

## How it works

Vite and TypeScript with no runtime dependencies, drawn on a 2D canvas.

- `src/engine.ts` holds the physics and rules.
  - Each mission's ground comes from a seeded random walk, with flat pads cut into it.
  - The lander turns, thrusts, burns fuel, and feels gravity and wind. It steps at a fixed 120 times a second.
  - Touchdown checks the two feet and the body against the ground: on a pad, upright and slow means a landing, otherwise a crash with the reason.
  - An autopilot picks the best pad, stays above the hills on the way, leans into the wind and settles down slowly. It flies the menu's demo and the tests.
- `src/scenery.ts` draws each world: sky, hills, ground, weather, geysers and cans.
- `src/main.ts` draws the lander and pads. The camera fits the whole world, zooms in near the ground, and follows the lander sideways on narrow screens. Arrows at the screen edge point to pads out of view. It also handles flame and dust particles, the explosion, the HUD and the menus.

All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): a slow, spacey original pad tune in A minor, an engine roar made from filtered noise, a low-fuel beep, and landing and crash sounds. The live site is built and published to GitHub Pages by `.github/workflows/pages.yml` (tests, then a build with base path `/moon-lander/`). `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (16 tests):
  - geysers, fuel cans and floating pads follow their rules, and floating pads can be landed on;
  - any two landings open the next world, and old saves keep what they had open;
  - every mission has flat pads above the ground and inside the world;
  - falling with no engine crashes;
  - the engine burns fuel, and an empty tank gives no thrust;
  - touching a pad too fast crashes, while slow and upright lands;
  - the dotted line ends where an unpowered lander really comes down, and the brake warning leaves time to stop;
  - a simulated beginner who only follows the first mission's advice, a third of a second late, lands at least 36 times in 40;
  - the autopilot lands every one of the 20 missions.
- Headless Chromium (Playwright):
  - how-to, menu (with the autopilot demo), flying, missions and end screens at 1280×720, 390×844 and 844×390;
  - real keys turn and thrust;
  - pause;
  - letting the lander fall gives a crash with a useful tip;
  - missions 1 to 3 landed in the real game (3 stars each, saved), with Next mission;
  - the missions list shows stars, best scores and locks;
  - the touch ENGINE button thrusts;
  - the service worker registers;
  - no console errors.
- A separate AI play-test of the live game landed with real keys and touch, reached every crash reason, and checked unlocking, saving and pause. Fixed in v1.1:
  - pressing R within about 1 s of touchdown lost the landing's stars and score (they are now saved at touchdown);
  - running out of fuel gave a "came down too fast" tip (it now says "Out of fuel!", with Low fuel and Out of fuel banners in flight);
  - turning was twitchy (now slower, and "upright" allows 15° instead of 12.6°; the autopilot still lands all 12 missions);
  - an edge arrow covered a pad label on phones, and the how-to said pads start at ×2.
- Not tested: real phones, how the music sounds on phone speakers, and human play of the windy late missions.

## Known limitations

- The ground is the same each time you fly a mission, so a mission can be learned.
- No gamepad support.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Lunar landing games are a familiar genre. This game's own pieces are the missions with wind and heavy gravity, the green safe-speed boxes, the star rules, the autopilot demo and the music.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, art, missions, autopilot, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
