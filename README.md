# Builder

A calm building game in a historical and fantasy setting, made with three.js.
It has a grassy field and a wooden wall you can put doors and windows in.
Scaling rebuilds them to suit their size: a door becomes a double door and then a gate, and a window gets more panes.
The wall can be wood, stone or plaster, in many shapes and types, with timber beams in a pattern of your choice
and a special finish such as scorched, icy, mossy, overgrown with vines or full of cobwebs. Every special finish is on the outside of the wall and has a "How much" slider.

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer. In this folder, run:

```
npm install
npm run dev
```

`npm install` is only needed the first time. The game opens in your browser.

## Controls

| Do this | To |
| --- | --- |
| Press **+**, choose Door or Window, click the wall | Place it |
| Tap a door or window | Open or close it |
| Hold it for a moment | Select it |
| Drag it once selected (or keep holding and drag) | Move it |
| Drag a dot on its edge or corner | Scale it, width and height separately |
| Press Delete or the bin button | Remove the selected one |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Esc | Stop placing |
| Hold the wall for a moment | Open its settings on the right |
| Drag the field | Turn the camera |
| Right-drag, or W A S D / arrow keys (Shift is faster) | Move around |
| Q, E | Turn left or right |
| Scroll, or pinch | Zoom |
| Home, or the house button | Back to the building |

On a touch screen, one finger turns the view and two fingers move and zoom.

There is no saving yet: reloading the page starts again with an empty wall.

## Files in `src`

| File | What it does |
| --- | --- |
| `main.js` | Starts the game and connects the parts |
| `model.js` | The building as plain data, with default sizes and margins |
| `openings.js` | Finds where a door or window fits in the wall |
| `commands.js` | Every change, with undo and redo |
| `placement.js` | Mouse and touch: placing, opening, selecting, moving, scaling |
| `handles.js` | The dots for scaling |
| `biome.js` | The land's colours, grass, hills, sky and light, as editable values |
| `field.js` | Builds the land from a biome |
| `finishes.js` | Every wall shape, type, beam pattern and special finish, as editable data |
| `walls.js` | Puts a wall together |
| `timber.js`, `masonry.js`, `plaster.js`, `beams.js` | Wooden, stone and plaster walls, and the beam patterns |
| `moss.js`, `vines.js`, `ice.js`, `cobwebs.js` | What grows or hangs on a wall |
| `surface.js` | Where the face and the ledge of a wall are |
| `doors.js`, `windows.js` | Build doors and windows for any size |
| `leaf.js` | The hinged part shared by doors and windows |
| `boxes.js`, `copies.js`, `noise.js`, `measure.js`, `cutout.js`, `polygons.js`, `materials.js`, `random.js` | Shared helpers |
| `camera.js` | Moving around |
| `view3d.js` | The three.js scene |
| `ui.js`, `wall-panel.js`, `style.css` | The left panel, the wall settings and hints |

## Other commands

- `npm test` checks that doors and windows never leave the wall or overlap.
- `npm run build` makes a version for hosting, in `dist`.
