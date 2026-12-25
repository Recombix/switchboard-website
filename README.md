# Switchboard website

The website for [Switchboard](https://github.com/Recombix/switchboard-releases), the Mac app that runs coding agents side by side. It will be at <https://switchboardapp.dev>.

The first screen is a 3D scene: a robot operator at a telephone switchboard. A visitor clicks a free line and the robot plugs a cord in there. The robot works at all three bays of the board: its stool glides from one to the next. The side bays take clicks while every line of them is in the picture, which is the wide view of a window of about 17:10 or wider; in a narrower window and in the near view the robot keeps to the centre bay. A browser that cannot run the scene gets a still picture of it, and the page is complete without the scene.

The design is in [`docs/specs/2026-12-23-the-exchange-website-spec.md`](docs/specs/2026-12-23-the-exchange-website-spec.md). The site is built in four stages; this repository holds stage 1, the live first screen.

## Set-up

- Node 24: `nvm use`.
- `FONTAWESOME_PACKAGE_TOKEN` in the environment, for `npm install`. `.env.example` names it; this project loads it from `.envrc`.
- `npm install`
- `npx playwright install chromium`, once, for the browser tests and the stills.
- [Blender](https://www.blender.org/download/) 5.3 in `/Applications`, only to change the models.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Serves the site with live reload. |
| `npm run build` | Builds the site into `dist/`. |
| `npm test` | Unit tests: the board, the robot's rules, the gate, the camera positions, the model files. No browser. |
| `npm run check:models` | Checks the model files against the names the scene expects and the size budgets. |
| `npm run check:build` | Checks the built site against the code and first-still budgets. Run it after `npm run build`. |
| `npm run test:browser` | Browser tests: clicks, the keyboard, the time limits, the frame rate and every fallback. Then Lighthouse's accessibility check, which must score 95 or more: on a phone, on a desktop, and in a wide window where the side bays are open. They build the site first. They need a graphics card, so they run on a Mac and not in the Netlify build. |
| `npm run check:lighthouse` | Lighthouse's accessibility check alone. Run it after `npm run build`. |
| `npm run models` | Builds the models in Blender and packs them into `public/models/`. `npm run models -- robot` builds one file. |
| `npm run stills` | Builds the site and takes the stills in `public/stills/` from it: one for each range of window shapes, and the picture for link previews. Build again after it. |

After a change to the models or to how the scene looks, run `npm run stills` and look at the new pictures before you commit them.

## Where things are

| Path | What it holds |
| --- | --- |
| `index.html`, `src/site/` | The page: its markup and styles, and the gate, which decides between the still and the live scene. `src/site/stills.js` lists the stills and the window shapes that each one serves; `index.html` names the same files, and a unit test holds the two together. |
| `src/scene/` | The live scene. `board.js` and `robot.js` hold the state and the rules, with no drawing code. `rail.js` is the path of the robot's stool: a circle round the point that all three bays face. `view.js` draws them from the model parts. `stage.js` holds the renderer, the lights and the frame loop. `lamps.js` is the lamps: how hot each filament is, the lit glass, and the light that a lamp throws on the panel. `wear.js` is the scuffs round the sockets and the age of the brass, `cords.js` is the weight of a cord, and `lens.js` is what a camera adds: less light in the corners, and grain. `smooth.js` draws the scene with four samples of each pixel (two, where the graphics card offers no more), so that a part thinner than a pixel is not broken into dashes; a graphics card that cannot do this gets a filter on the finished picture. `input.js` handles the pointer and the keyboard. `contract.js` lists the part and material names that the models and the scene share, and the budgets. |
| `models/` | The Blender scripts that build the robot, the board and the room. |
| `public/models/` | The packed models, their baked shadow textures and `layout.json`, which says where every socket, cord and key is. They are generated, and they are committed. |
| `public/stills/` | The stills and the picture for link previews. They are generated, and they are committed. |
| `scripts/` | The model, build and stills scripts. |
| `tests/unit/`, `tests/browser/` | The tests. |

## Hosting

Netlify builds the site with the command in `netlify.toml`. The build runs the unit tests, the model check and the build check, and a failure stops the deploy. The Netlify site needs `FONTAWESOME_PACKAGE_TOKEN` in its environment variables.

The Download button is a link to `/download`, which `netlify.toml` sends to the latest release on GitHub.
