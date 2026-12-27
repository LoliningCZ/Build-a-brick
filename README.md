# Builder

A calm building game in a historical and fantasy setting, made with three.js.
It has a grassy field where you draw walls in any direction and put doors and windows in them.
Walls connect at their ends or partway along each other, and a closed shape becomes a room with a floor.
A wall can also be bent into a curve, up to half a circle; two half circles make a round tower.
Scaling rebuilds them to suit their size: a door becomes a double door and then a gate, and a window gets more panes.
Every wall can be wood, stone or plaster, in many shapes and types, with timber beams in a pattern of your choice
and a special finish such as scorched, icy, mossy, overgrown with vines or full of cobwebs. Every special finish is on the outside of the wall and has a "How much" slider.
Every room has its own floor: 36 patterns of wood, parquet, stone, tile and earth, with a choice of colours, direction and border,
and cracked, dusty or mossy as special finishes.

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
| Press **+**, choose Wall, drag over the grass | Draw a wall, then the next one; Esc or the cross stops |
| Start or end the drag at another wall | Connect them; the new wall takes over that wall's look |
| Press **+**, choose Door or Window, click a wall | Place it |
| Tap a door or window | Open or close it |
| Hold it for a moment | Select it |
| Drag it once selected (or keep holding and drag) | Move it |
| Drag a dot on its edge or corner | Scale it, width and height separately |
| Press Delete or the bin button | Remove the selected one |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Esc | Stop placing |
| Hold a wall for a moment | Select it and open its settings on the right |
| Hold a floor for a moment | Open its settings on the right |
| Drag the handle in the middle of a selected wall | Bend it, or push it back until it is straight |
| Drag a round handle at the end of a selected wall | Move that corner, or line it up with another wall; the floor, doors and windows follow |
| Drag the field | Turn the camera |
| Right-drag, or W A S D / arrow keys (Shift is faster) | Move around |
| Q, E | Turn left or right |
| Scroll, or pinch | Zoom |
| Home, or the house button | Back to the building |

On a touch screen, one finger turns the view and two fingers move and zoom. While you draw walls, one finger draws and two fingers move the view.
With a mouse, the right button still moves the view while you draw.

There is no saving yet: reloading the page starts again with one empty wall.

## Files in `src`

| File | What it does |
| --- | --- |
| `main.js` | Starts the game and connects the parts |
| `model.js` | The building as plain data, with default sizes and margins |
| `openings.js` | Finds where a door or window fits in the wall |
| `plane.js` | Distances and directions on the ground |
| `curve.js` | The line a wall follows, straight or curved |
| `wall-plan.js` | Where a new wall snaps to, and where it cannot stand |
| `joints.js` | How walls meet at corners and partway along each other |
| `rooms.js` | Finds the rooms that walls close in, and which side is outside |
| `reshape.js` | Moves a corner or bends a wall, with everything attached to it |
| `commands.js` | Every change, with undo and redo |
| `placement.js` | Mouse and touch: drawing walls, placing, opening, selecting, moving, scaling |
| `handles.js` | The dots for scaling |
| `markers.js` | The dots, dashed lines and length while you draw or reshape walls |
| `biome.js` | The land's colours, grass, hills, sky and light, as editable values |
| `field.js` | Builds the land from a biome |
| `finishes.js` | Every wall shape, type, beam pattern and special finish, as editable data |
| `walls.js`, `wall-group.js`, `trim.js`, `bend.js` | Put a wall together, cut its ends to fit, bend it and stand it in its place |
| `floor-finishes.js` | Every floor material, pattern, colour, border and special finish, as editable data |
| `floor-plan.js` | Which floor belongs to which room, also when walls move or divide it |
| `floor-patterns.js` | Draws the patterns of floors, piece by piece |
| `floors.js`, `floor-growth.js` | Build the floor of a room, with its border, and the moss, straw, gravel or leaves on it |
| `outline.js` | Cuts and shrinks shapes to fit rooms of any form |
| `building.js` | All walls and floors in the scene |
| `timber.js`, `masonry.js`, `plaster.js`, `beams.js` | Wooden, stone and plaster walls, and the beam patterns |
| `moss.js`, `vines.js`, `ice.js`, `cobwebs.js` | What grows or hangs on a wall |
| `surface.js` | Where the face and the ledge of a wall are |
| `doors.js`, `windows.js` | Build doors and windows for any size |
| `leaf.js` | The hinged part shared by doors and windows |
| `boxes.js`, `copies.js`, `noise.js`, `measure.js`, `cutout.js`, `polygons.js`, `materials.js`, `textures.js`, `random.js` | Shared helpers |
| `marks.js`, `floor-marks.js` | Shader code for cracks, dust and other marks |
| `camera.js` | Moving around |
| `view3d.js` | The three.js scene |
| `ui.js`, `style.css` | The left panel and the hints |
| `settings-panel.js`, `wall-panel.js`, `floor-panel.js`, `floor-pictures.js` | The settings on the right, for walls and floors |

## Other commands

- `npm test` checks that doors and windows never leave their wall or overlap, that rooms and corners close, that floors fill their rooms, and that new walls snap where they should.
- `npm run build` makes a version for hosting, in `dist`.
