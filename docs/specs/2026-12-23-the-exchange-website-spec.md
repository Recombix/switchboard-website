# The Exchange: a new website for Switchboard

## Goal

Replace the current page with a new static website at switchboardapp.dev that amazes a developer in the first few seconds, looks like no other coding-agent product site, and then sells what Switchboard does today well enough that they download it.

## What you decided

| Question | Your decision |
| --- | --- |
| Brand | Keep the app icon only. The site has its own colours, type and world. |
| The wow | Something to play with. |
| The real app | Real screenshots appear later on the page, as proof. No app window on the first screen. |
| The idea | The Exchange: a telephone switchboard, in 3D, worked by an operator. |
| The operator | A robot. |
| The finish | Realistic: real materials, reflections and studio light. |
| How the robot is made | Modelled in Blender by script (option B), not built from simple shapes in the page's code. |

## What is already there

- **The repository** holds one static page (`index.html`, 40 KB, dark with neon colours, with copy that is out of date), `tokens.css`, a script that builds an icon sprite, and the app icons. It has no build step, no tests and no Netlify configuration.
- **Three studies** exist in the scratch folder. They are not site code and are not committed.
  - *The operator at the board.* The first 3D sketch, with a human-like operator made of simple shapes. The robot study replaced it.
  - *The robot at the board.* A working first screen: a robot built from simple shapes moves cords between lines, and a click on a free line makes it plug a cord in there. Its code is 303 KB compressed. In the test browser on this Mac it ran at 120 frames per second at 1440 × 900, and a clicked line was plugged in after 1.0 to 1.8 seconds.
  - *The head test.* The robot's head, modelled in Blender by script and shown beside the code-built head in the same light and paint. The numbers are in the table below.
- **The product facts** come from the public releases repository (`Recombix/switchboard-releases`) and the app's own documents.
- **A sibling task**, "New Product Website With Repeatable Screenshots", designs a conventional site for the same address. It is dormant. Only one of the two sites can go live.

### What the head test measured

| | Built in code | Modelled in Blender |
| --- | --- | --- |
| Triangles | 23,188 | 101,260 |
| Model file | none (the page builds it) | 2.8 MB, or 362 KB with Draco compression |
| Baked shadow texture | none | 269 KB (1024 × 1024 JPEG) |
| Time to build | none | about 5 seconds to model, 20 to 25 seconds to bake |
| Frame rate, both heads on screen | 117 per second at 1440 × 900 | (same page) |

The Blender head has separate painted panels with real gaps, rounded edges that catch the light, vents, screws, a glass visor and a padded headset. The code-built head is a ball with a line drawn on it. The compressed model file was measured but not yet loaded in a page: the test page loads the uncompressed file.

## The chosen approach, and why not the others

**The Exchange.** The site is a telephone switchboard, and a robot operator works it. The visitor chooses a line and the robot plugs the cord in. This comes from the product's own name, and it tells the true story of the app: you decide what happens, and the Operator does the work.

| Not chosen | Why |
| --- | --- |
| The Chord (giant keys that play notes) | Its link to the product is weak, and much of its effect depends on sound. |
| The Branch Line (a toy railway) | It can tell the wrong story: the visitor prevents crashes by hand, which is the work the app removes. |
| The Exchange as a flat page | You asked for 3D with an operator. The 3D page also moves before the visitor does anything, and looks less like the flat, bright page of Plexus. |
| A human operator | You asked for a robot. |
| The robot built in code | The head test shows the difference. Simple shapes cannot give real panel gaps or rounded edges. |
| A 3D artist | It costs money and adds weeks. The site is built so that an artist's model can replace a scripted one later: both are the same kind of file. |

## What the visitor sees

### The first screen

A yellow photographic studio. A switchboard with three bays curves around a robot, which sits with its back to the visitor and moves cords between the lines. The centre bay is marked AGENTS and has 55 lines. The side bays are marked PROJECTS and PULL REQUESTS and have 35 lines each. The headline is painted on the studio wall: **Every agent on its own line.** One line of text says what the app is, and there are two buttons: **Download** and **Sit at the board**.

- The robot works without the visitor. When a plug goes in, a lamp lights and a small card names the agent and its job, for example "Codex: Add dark mode".
- A click on a free line of the AGENTS bay makes the robot plug a cord in there. Lines on the side bays do not take clicks.
- The robot turns to the clicked line within 0.1 seconds, wherever its arm is. The one exception is the 0.2 seconds in which it pushes a plug in: it finishes that first. The plug is in the clicked line within 2 seconds of the click (the study measured 1.0 to 1.8).
- Only the latest click counts. A new click replaces one that is still waiting.
- **Sit at the board** moves the camera in over the robot's shoulder.
- The view shifts a little with the pointer.

### The stations

Below the first screen the page tells one benefit at a time. Each one is a *station*: a place in the same room, with a camera position, something that happens on the board, a few lines of real text and one real screenshot of the app.

| # | Station | On the board | What it says | App facts it covers |
| --- | --- | --- | --- | --- |
| 1 | Lines | A close view of the sockets. A printed strip under each line shows a branch name. | Every agent works in its own copy of your code, on its own branch. | Claude Code, Codex and OpenCode; one git worktree and branch for each task |
| 2 | Lamps | One lamp flashes. The robot's head turns to it. | You see at once which agent needs you. | Live status, notifications |
| 3 | Listening in | The robot plugs its headset into a line. A paper slip shows the changes. | Read an agent's changes while it works, and send your comments back. | Changes view, review comments, Auto-Review |
| 4 | Putting it through | A cord moves to the bay marked PULL REQUESTS and its lamp turns green. A three-way key on the desk reads Draft Only, Manual, Auto Merge. | From a branch to a merged pull request, with the control you choose. | Merge modes, merge queue, Auto Fix, GitHub and GitLab |
| 5 | The Operator | Job cards arrive from the bay marked PROJECTS. A wall clock turns. The board runs by itself. | Or let the Operator run the board. | The Operator, issue queues, dispatchers, schedules, SSH hosts |
| 6 | Download | The camera pulls back to the whole room. | Get Switchboard. | macOS 12 or later, Apple Silicon, Homebrew |

Every product claim on the page is checked against the app's release notes before launch.

### The download

- The **Download** button is on the first screen and at station 6. It points to `/download`, which Netlify redirects to the latest release page on GitHub.
- Station 6 also shows the three Homebrew commands with a copy button, and the requirements: macOS 12 or later, Apple Silicon.
- The page offers macOS on Apple Silicon only, because the public releases hold only those files.

### Phones, reduced motion and browsers without 3D

- The first screen and every station also exist as a **still**: a picture of the live scene, taken by a script, in a wide and a tall version. The page uses the tall version when the window is taller than it is wide.
- The page's own markup uses the stills. The live scene replaces them only when all of these are true: the browser has WebGL 2, the device has a mouse or a trackpad, the window is at least 900 pixels wide, and the visitor has not asked for reduced motion or for less data. Every other visitor gets the complete page with stills. That includes all phones and tablets until stage 4.
- A device is *slow* when the live scene averages under 30 frames per second for two seconds at its lowest quality. The page then goes back to stills.
- A visitor who asked for reduced motion gets stills and a **Play** button. Play starts the live scene if the other conditions are true. Every visitor can pause the live scene.
- **Sit at the board** and the buttons for the lines exist only while the live scene runs. With stills they are not on the page.
- On a device with a touch screen and no mouse, the main button is **Send the link to my Mac**. It opens the share sheet, or an email with the link where there is no share sheet. On every other device the main button is Download.

### Keyboard and screen readers

- The headline is painted in the scene, and the same words are the page's real `h1`.
- All other copy is real text in the page.
- Each free line on the centre bay is also a real button, in the reading order after the headline. Tab moves to a line and Enter plugs the cord in.
- When a plug goes in, the page announces it in words, for example "Codex started Add dark mode on line 14".

## The look

- **Colour:** paper yellow `#f7c41c`, ink `#1c1608`, cobalt blue `#0a30a8`, signal red `#d3200f`, cream `#ece6d8`, with brass, chrome and black glass. No dark page and no neon.
- **Type:** Overpass in heavy weights, served from the site itself.
- **The robot:** blue and cream painted panels over a dark frame, a black glass visor with two lit eyes, a red headset with a microphone and an aerial, and forearms that extend so that it reaches every line. It is seen mostly from behind. Its parts are rigid, as on a real machine, so it needs no skin or skeleton: each part is a separate object that the page moves.
- **The board:** yellow enamel bays, brass sockets, glass lamps, printed number strips, cloth cords and an ivory desk with keys. This spec assumes the yellow socket panel (see the open items).
- **The light:** a studio set with soft boxes, soft shadows from one key light, and reflections of the studio in every glossy part.
- **The app icon** appears once, small, beside the download at station 6.

## The parts

Each part does one job and can be tested alone.

| Part | What it does | How it is used | What it depends on |
| --- | --- | --- | --- |
| **Model scripts** (`models/`) | Python scripts that Blender runs with no window. They build the robot, the board and the room, bake the soft shadows of each part into a texture, and write model files. | `npm run models`, on a developer's Mac. Their output is committed, because Netlify's build machines have no Blender. | Blender 5.3 |
| **Model files** (`public/models/`) | The contract between Blender and the page: `.glb` files with fixed object names, fixed material names and one shadow texture each, plus `layout.json` with the position of every socket and cord. | Loaded by the scene. Checked by a script against the names the scene expects and against the size budgets. | The model scripts |
| **Page** (`index.html`, `src/site/`) | All copy, the stations as plain sections with stills and screenshots, the download block, the copy button, Send to my Mac. | It is the whole site when the live scene does not run. | Nothing: plain HTML, CSS and a small script |
| **Stage** (`src/scene/stage`) | Sets up the renderer, the studio reflections, the lights and the effects. Runs and pauses the frame loop. Lowers the quality when frames are slow. | Started by the gate. | three.js |
| **Board** (`src/scene/board`) | Holds the state of every line, lamp and cord, with no drawing code. `plug(cord, line)`, `lamp(line, state)`. | Called by the robot, the stations and the input. | Nothing |
| **Robot** (`src/scene/robot`) | Decides what the robot does next and where its arms, body and head are. `send(line)` asks for a line; the arm changes its target in mid-move. | Called by the input and the stations. | Board |
| **Scene view** (`src/scene/view`) | Draws the board and the robot from their state: places the model's parts, draws the flexible cords, lights the lamps. | Called once a frame by the stage. | Stage, model files, Board, Robot |
| **Stations** (`src/scene/stations`) | The camera position and the set-up of each station, in the wide and the tall layout. | Read by the scene and by the stills script. | Board, Robot |
| **Input** (`src/scene/input`) | Turns pointer, touch and keyboard into `send(line)`, and keeps the real buttons and the spoken announcements in step with the board. | Listens to the page. | Board, Robot |
| **Gate** (`src/site/gate`) | Decides between the live scene and the stills, and swaps them. | Runs when the page loads. | Stage |
| **Stills script** (`scripts/stills`) | Opens the built site in a browser, sets the first screen and each station, and saves the stills and the picture for link previews. | `npm run stills`, on a developer's Mac. Its output is committed. | The built site, Playwright |
| **Build and hosting** | Vite bundles the page and the scene into static files. `netlify.toml` sets the build command, the redirect for `/download` and the cache rules. | Netlify builds on every push to `main`. | Node, Vite, and the Font Awesome token as a Netlify environment variable |

The old `index.html` and `tokens.css` are deleted. The icon sprite script stays, with its list cut to the icons the new page uses. `package.json` holds a private Font Awesome kit, so Netlify's install needs `FONTAWESOME_PACKAGE_TOKEN`, as the worktrees do today.

**Baked shadows and moving parts.** Each rigid part is baked alone, so its baked shadows stay correct when it moves. The shadows that parts cast on each other come from the live light.

**Cords** bend, so the page draws them. Their plugs are models.

## How data moves

```mermaid
flowchart LR
  subgraph mac["On a developer's Mac"]
    S[Model scripts] -->|Blender, no window| M[Model files and layout.json]
    B[Built site] -->|Stills script| T[Stills]
  end
  subgraph net["On Netlify"]
    M --> V[Vite build]
    T --> V
    P[Page and scene code] --> V
    V --> D[Static files on switchboardapp.dev]
  end
  subgraph br["In the browser"]
    D --> H[Page with stills]
    H --> G{Gate}
    G -->|can run it| L[Live scene]
    G -->|cannot| H
    L -->|click, tap, key| I[Input] --> R[Robot] --> O[Board]
    O --> W[Scene view]
    O --> A[Buttons and announcements]
  end
```

The text and the first still arrive first. The scene code and the models load after them and never block the page.

## When things fail

| What fails | What the visitor gets |
| --- | --- |
| No JavaScript, or no WebGL 2 | The page with stills. Nothing is missing except the play. |
| A model or the scene code fails to load, or takes more than 10 seconds | The stills stay. No error is shown. |
| Frames are slow | The stage lowers the quality in steps: sharper screens draw at lower density, then the live soft shadows go and the baked ones remain. Below 30 frames per second on the lowest step, the gate goes back to stills. |
| The browser drops the 3D context | The still returns. The scene starts again if the browser restores the context. |
| The tab is hidden | The frame loop stops. |
| A click during a move | The rule of the first screen applies: the arm turns to the new line, and only the latest click counts. No click is lost without a newer one replacing it. |
| The font fails to load | The system font, with the same layout widths. |
| The redirect target changes | `/download` is one line in `netlify.toml`. |

The Download button is a plain link. It works in every case above.

## Budgets

Each limit has a check. The limits are targets that the build must prove; the notes say what the studies measured.

| What | Limit | How it is checked | Measured so far |
| --- | --- | --- | --- |
| Scene code, compressed, with the model loader and the decoder for compressed models | 450 KB | Build check | 303 KB, without a loader or a decoder |
| All model files together, compressed | 2.5 MB | Model check | The head alone is 362 KB |
| All baked textures together | 1.8 MB | Model check | The head's is 269 KB |
| What the page needs before the first still shows | 400 KB | Build check | Not measured |
| Triangles in all models | 800,000 | Model check | The head has 101,260 |
| Frame rate on this project's M1 Pro MacBook, on its own screen at the default setting | 60 per second | Browser test | 120 per second in a test browser, at a quarter of the pixels |
| Click to the robot turning | 0.1 seconds | Browser test | Not measured |
| Click to the plug in the line | 2 seconds | Browser test | 1.0 to 1.8 seconds |

## How it is tested

- **Unit tests** (Vitest, no browser): the board's state; the robot's rules for a click in each phase of a move; that the hand reaches every socket; the gate's decision for each row of its rule (WebGL 2, mouse, width, reduced motion, less data).
- **Model checks** (a script): every model file has the object and material names the scene expects, `layout.json` has every socket, and the files are inside the model, texture and triangle budgets.
- **Build checks** (a script, after the build): the scene code and the first-still download are inside their budgets.
- **Browser tests** (Playwright): the page loads with no console errors; a click on a line ends with the cord in that line, and the robot turns, inside the time limits; the keyboard does the same; the frame rate is inside its budget; a browser with reduced motion, a narrow one, and one with no WebGL get the stills; the Download link and the copy button work.
- **Where they run:** the unit tests, the model checks and the build checks run in Netlify's build, and a failure stops the deploy. The browser tests need a graphics card, so they run on a developer's Mac before each release.
- **By eye:** the stills script's pictures are the record of how each station looks. They are reviewed when they change. They are not compared pixel by pixel, because graphics cards differ.
- **By hand, before launch:** Safari, Chrome and Firefox on a Mac, a high-resolution screen, a real iPhone and a real Android phone. None of these has been tested in the studies.
- **Lighthouse** on the built site, run with the browser tests: accessibility 95 or more.

## Stages

The site is built in four stages. The current page stays live until stage 2 is done.

1. **The live first screen.** The robot, the board and the room are modelled in Blender. The first screen is live and reacts to the visitor, with the keyboard path, the gate, the first-screen still in its wide and tall versions, the build, the Netlify set-up and the tests for all of these. The result is a one-screen site on a Netlify preview address. You look at it there before anything is built around it.
2. **The complete page.** The set-up and the extra objects of each station (the wall clock, the three-way key, the paper slip, the headset cord), their stills in the wide and tall versions, all copy, the screenshots, the download block and Send the link to my Mac. Stations 1 to 6 are plain sections with stills, text and screenshots. This stage replaces the current page.
3. **Live stations.** Scrolling moves the camera through the room, and each station's action plays and reacts to the visitor.
4. **A live scene on phones and tablets**, with lighter models. The tall camera positions exist from stage 2.

The implementation plan that follows this spec covers stage 1. Stages 2, 3 and 4 each get their own plan.

## Out of scope

- A new logo or app icon.
- Sound.
- Analytics, cookies and tracking.
- A version number or changelog on the page.
- Other pages: documentation, pricing, a blog.
- Windows and Linux downloads.

## Open items

1. **The socket panel's colour.** The study can show a yellow or a black panel. You have not chosen. This spec assumes yellow.
2. **Which site goes live.** This site and the sibling task's site are for the same address.
3. **The screenshots.** The sibling task's repeatable method could supply them, but that task is dormant. Without it, the screenshots are taken by hand in stage 2.
4. **One-click download.** The release files have the version in their names, so the site cannot link to the file itself. A file with a fixed name in each release would make Download a single click. That is a change in the app's repository and is not part of this work.
5. **The shared name.** At least three other tools for coding agents are called Switchboard. The page title and description must name the Mac app and Recombix, so that search results can tell them apart. The wording is settled with the copy.
6. **Wear and dirt.** The head test has clean paint. A baked layer of edge wear and dust would add realism, but it is untried. It is not in any stage unless you ask for it.
7. **Model compression.** Draco compression made the head's file nearly eight times smaller, but its decoder adds to the scene code, and no page has loaded a compressed model yet. Stage 1 measures Draco against Meshopt (model bytes plus decoder bytes) and keeps the smaller.
8. **Repository size.** Committed model files add a few megabytes each time they change. If that becomes a problem, they move to Git LFS.
