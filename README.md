# Builder

A calm building game in a historical and fantasy setting, made with three.js.
It has a grassy field where you draw walls in any direction and put doors and windows in them.
Walls connect at their ends or partway along each other, and a closed shape becomes a room with a floor.
A wall can also be bent into a curve, up to half a circle; two half circles make a round tower.
Windows curve along with the wall, with flat panes. A piece can be cut out of any wall, which leaves two walls and the floor.
Scaling rebuilds them to suit their size: a door becomes a double door and then a gate, and a window gets more panes.
Every wall can be wood, stone or plaster, in many shapes and types, with timber beams in a pattern of your choice
and a special finish such as scorched, icy, mossy, overgrown with vines or full of cobwebs. Every special finish is on the outside of the wall and has a "How much" slider.
Every room has its own floor: 35 patterns of wood, parquet, stone, tile and earth, with a choice of colours, direction and border,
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
| Hold the grass until the ring is full, then drag | Draw a wall; let go to build it |
| Hold a wall or a floor, then drag | Draw a wall from there; it takes over the look of the wall it connects to |
| Press **+**, choose Door or Window, click a wall | Place it |
| Tap a door or window | Open or close it |
| Tap a shutter | Close the shutters, or open them again |
| Hold a door or window for a moment | Select it and open its settings: for a door its shape, how it is made, its colours, glass and ironwork, and for a window its shape, glass, frame, shutters and extras |
| Drag it once selected (or keep holding and drag) | Move it |
| Follow the dashed lines while placing, moving or scaling | Line it up with other doors and windows, space them evenly, or centre it in the wall |
| Drag a dot on its edge or corner | Scale it, width and height separately |
| Press Delete or the bin button | Remove the selected one |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Esc | Stop placing |
| Hold a wall and let go | Select it and open its settings on the right |
| Hold a floor and let go | Open its settings on the right |
| Press the scissors on a selected wall | Cut a piece out of it: slide the two markers, then press the tick (Enter) or the cross (Esc). The floor stays |
| Hold a floor beside a gap, then press the bin | Remove that floor |
| Drag the handle in the middle of a selected wall | Bend it, or push it back until it is straight |
| Drag a round handle at the end of a selected wall | Move that corner, or line it up with another wall; the floor, doors and windows follow |
| Drag the field | Turn the camera |
| Right-drag, or W A S D / arrow keys (Shift is faster) | Move around |
| Q, E | Turn left or right |
| Scroll, or pinch | Zoom |
| Home, or the house button | Back to the building |

On a touch screen, one finger turns the view and two fingers move and zoom. A second finger stops a wall you are drawing.

On a phone the tools sit at the bottom when you hold it upright, and the settings open there too: swipe sideways through the choices. Held sideways, the settings are on the right. The game draws less grass and fewer pixels when a device cannot keep up.

It needs a browser from 2022 or newer, such as Safari 15.4.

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
| `gaps.js` | Cuts pieces out of walls, and keeps the floor of the open room |
| `reshape.js` | Moves a corner or bends a wall, with everything attached to it |
| `commands.js` | Every change, with undo and redo |
| `placement.js` | Mouse and touch: drawing walls, placing, opening, selecting, moving, scaling |
| `opening-guides.js` | Lines a door or window up with others, and finds the dashed lines to show |
| `handles.js` | The dots for scaling |
| `markers.js` | The dots, dashed lines and length while you draw or reshape walls |
| `hold-ring.js` | The ring that fills while you hold something |
| `biome.js` | The land's colours, grass, hills, sky and light, as editable values |
| `field.js` | Builds the land from a biome |
| `finishes.js` | Every wall shape, type, beam pattern and special finish, as editable data |
| `walls.js`, `wall-group.js`, `trim.js`, `bend.js` | Put a wall together, cut its ends to fit, bend it and stand it in its place |
| `floor-finishes.js` | Every floor material, pattern, colour, border and special finish, as editable data |
| `floor-plan.js` | Which floor belongs to which room, also when walls move or divide it |
| `floor-patterns.js` | Draws the patterns of floors, piece by piece |
| `floors.js`, `floor-growth.js` | Build the floor of a room, with its border, and the moss, straw or gravel on it |
| `outline.js` | Cuts and shrinks shapes to fit rooms of any form |
| `building.js` | All walls and floors in the scene |
| `timber.js`, `masonry.js`, `plaster.js`, `beams.js` | Wooden, stone and plaster walls, and the beam patterns |
| `moss.js`, `vines.js`, `ice.js`, `cobwebs.js` | What grows or hangs on a wall |
| `surface.js` | Where the face and the ledge of a wall are |
| `doors.js`, `windows.js` | Build doors and windows for any size |
| `door-looks.js` | Every door shape, kind, place for glass, hinge, handle and metal, as editable data |
| `door-kinds.js`, `door-lights.js`, `ironwork.js` | The ways to make a door, the glass in it, and everything of metal on it |
| `pieces.js`, `bands.js` | Boards cut to the outline of a door, and frames of any shape |
| `window-looks.js` | Every window shape, glass and frame, as editable data |
| `shutters.js`, `window-extras.js`, `tracery.js`, `ribbon.js` | Shutters, everything around a window, patterns inside arches, and the bars they are made of |
| `window-shapes.js`, `holes.js` | The outlines of doors and windows, and holes of any shape in finished walls |
| `glass.js` | Draws leaded and coloured glass |
| `leaf.js` | The hinged part shared by doors and windows |
| `boxes.js`, `copies.js`, `noise.js`, `measure.js`, `cutout.js`, `polygons.js`, `materials.js`, `textures.js`, `random.js` | Shared helpers |
| `marks.js`, `floor-marks.js` | Shader code for cracks, dust and other marks |
| `camera.js` | Moving around |
| `view3d.js` | The three.js scene |
| `small-screen.js` | What is different on a phone, and room beside its settings for what you change |
| `quality.js` | Fewer pixels and less grass where the device cannot keep up |
| `ui.js`, `style.css` | The left panel and the hints |
| `settings-panel.js`, `wall-panel.js`, `floor-panel.js`, `floor-pictures.js`, `window-panel.js`, `window-pictures.js`, `door-panel.js`, `door-pictures.js` | The settings on the right, for walls, floors, windows and doors |

## Other commands

- `npm test` checks that doors and windows never leave their wall or overlap, that rooms and corners close, that floors fill their rooms, that cuts leave good walls, and that new walls snap where they should.
- `npm run build` makes a version for hosting, in `dist`.
