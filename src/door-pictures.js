// Small pictures of doors for the settings. Every one of them is a real door, or a close look at a part of it.
import { LIGHTS, bestDoorSize, defaultDoor } from './door-looks.js';
import { buildDoor } from './doors.js';
import { MATERIALS, photograph, picture } from './window-pictures.js';

/** Shows a part of a door, as { size, high, middle }, or the whole of it when that is left out. */
const taken = (part) => (ctx, { material }, look) => {
  const { width, height } = part?.size ?? bestDoorSize(look);
  photograph(ctx, buildDoor({ type: 'door', width, height, look }, 0.2, MATERIALS), {
    stone: material === 'stone', wide: part?.high ?? width + 0.35, high: part?.high ?? height + 0.16, middle: part?.middle ?? [0, height / 2 + 0.02],
  });
};
const doorPicture = (look, part = null) => picture({ kind: 'door', ...look, part: JSON.stringify(part) }, look, taken(part));

const partly = ({ material, frame, paint, metal }) => ({ ...defaultDoor(material), frame, paint, metal });
const TALL = { width: 1.05, height: 2.1 };
const HANDLE = { size: TALL, high: 0.42, middle: [0.3, 1.0] };
/** Where to look for each part. Everything else is shown on a whole door. */
const CLOSE = {
  body: { size: TALL, high: 1.3, middle: [0, 0.98] },
  hinge: { size: TALL, high: 0.72, middle: [-0.12, 0.46] },
  ring: HANDLE,
  latch: HANDLE,
  lion: { size: TALL, high: 0.42, middle: [0, 1.36] },
  hand: { size: TALL, high: 0.42, middle: [0, 1.36] },
  lock: { size: TALL, high: 0.36, middle: [0.33, 0.86] },
  bolt: { size: TALL, high: 0.5, middle: [0.24, 1.3] },
  stars: { size: TALL, high: 0.9, middle: [0, 1.1] },
  bell: { size: TALL, high: 0.5, middle: [0.5, 1.63] },
};

/** The picture of one choice. key says which part of the look it belongs to. */
export function choicePicture(finish, key, id) {
  const base = partly(finish);
  if (key === 'shape') return doorPicture({ ...base, shape: id, body: finish.body });
  if (key === 'body') return doorPicture({ ...base, body: id, hinge: 'none' }, CLOSE.body);
  if (key === 'light') return doorPicture({ ...base, light: id, glass: LIGHTS.find((l) => l.id === id).kind ?? 'diamonds', shape: id === 'coloured' || id === 'fan' ? 'round-arch' : id === 'mosaic' ? 'ogee' : 'straight', hinge: 'none', handle: [] });
  if (key === 'hinge') return doorPicture({ ...base, hinge: id, handle: [] }, CLOSE.hinge);
  const none = { ...base, hinge: 'none', handle: [], details: [] };
  return doorPicture(id === 'none' ? none : { ...none, [key]: [id] }, CLOSE[id] ?? HANDLE);
}
