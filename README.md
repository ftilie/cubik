<img src="public/logo.svg" width="72" alt="">

# Cubik

Scramble. Explore. Solve.

A 3D Rubik's Cube for desktop and mobile. Scan your cube with the camera, paint it by hand or scramble one, then follow the solution one turn at a time.

- **Studio**: turn layers by dragging, with buttons or from the keyboard. Undo, redo, and random-state scrambles.
- **Scan**: show each side to the camera and it is captured by itself once it is steady. Or upload photos, one by one or all six at once in any order. Photos taken sideways are turned to fit.
- **3×3 only**: 2×2, 4×4 and larger cubes, pyramids and other puzzles are turned away with an explanation.
- **Editor**: paint stickers on a flat net or on the 3D cube, with plain-language checks for impossible cubes.
- **Solve**: 22 moves or fewer, with playback, stepping, speed control and a description of each turn.
- **Learn**: notation and a seven-step beginner's method, demonstrated in 3D.

There are no accounts, no database and no server. Photos and camera pictures never leave the device. Browsers only allow the camera on `https` pages and on `localhost`.

## Run it

Needs Node 20.9 or later and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm build` | Production build. Every page is static. |
| `pnpm test` | Unit and component tests |
| `pnpm test:e2e` | Browser tests, desktop and mobile. Run `pnpm build` first, and `pnpm exec playwright install chromium webkit` once. |
| `pnpm lint`, `pnpm typecheck` | Static checks |
| `pnpm icons` | Rebuilds the favicon and app icons from `public/logo.svg` |

## Deploy to Vercel

Import the repository at [vercel.com/new](https://vercel.com/new) and accept the defaults. No environment variables are needed. `vercel.json` sets the build commands and a few security headers, including the one that allows the camera.

## How it works

```text
src/
  app/                 Routes, metadata, icons
  components/          App shell, logo, shared layout
  theme/               Design tokens and the MUI theme
  features/
    cube/engine/       Cube logic. No React, no Three.js.
    cube/components/   3D scene and flat net
    solver/            CubeSolver interface, Kociemba implementation, Web Worker
    playback/          Session actions, timeline, Studio and Solve panels
    editor/  scanner/  learn/
```

- **The engine is the source of truth.** A cube is a 54-character string. The renderer draws that string and shows a turn as an offset that eases to zero, so an interrupted animation still ends on the right cube.
- **There is one 3D cube for the whole app.** Pages render `CubeView`, which only marks a place for it. The canvas moves between those places, so it can travel from page to page. See `stage-store.ts`.
- **Solving** uses Kociemba's two-phase algorithm from [cubejs](https://github.com/ldez/cubejs), in a Web Worker. Cubes within six turns of solved get a shortest solution. Every answer is replayed on the engine before it is shown.
- **Scanning** finds the 3×3 grid in each photo, then assigns all 54 colours together, using the rule that each appears nine times. To use another vision backend, implement `FaceRecognizer` in `src/features/scanner/recognize.ts`.
- **Design** follows the neutral theme of Meta's [Astryx](https://github.com/facebook/astryx), rebuilt as MUI tokens.

## License

[MIT](LICENSE)
