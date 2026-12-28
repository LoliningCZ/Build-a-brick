import { BIOMES } from './biome.js';
import { createCommands } from './commands.js';
import { createModel } from './model.js';
import { createPlacement } from './placement.js';
import { createUi } from './ui.js';
import { createView } from './view3d.js';

const canvas = document.getElementById('scene');
const model = createModel();
const view = createView(canvas, BIOMES.meadow);
const commands = createCommands(model, () => placement.refresh());
const ui = createUi({ model, commands, getPlacement: () => placement, goHome: view.goHome });
const placement = createPlacement({ canvas, model, commands, view, onUpdate: (state) => ui.update(state) });

placement.refresh();
view.goHome();

// Safari would otherwise zoom the whole page when two fingers pinch.
addEventListener('gesturestart', (event) => event.preventDefault());

// Handy in the browser console while developing.
if (import.meta.env.DEV) window.builder = { model, commands, view, placement };
