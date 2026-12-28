// Everything that is built, as it stands in the scene: walls, floors, and the wall you are drawing.
import * as THREE from 'three';
import { settleFloors } from './floor-plan.js';
import { buildFloor, describeRoomFloor, visibleOutline } from './floors.js';
import { findOpenRooms } from './gaps.js';
import { buildWallGroup, describeWall, standOn } from './wall-group.js';

const DRAFT_ID = 0;

export function createBuilding(scene, materials) {
  // Walls and floors are only built again when something about them changed.
  const walls = new Map();
  const floors = new Map();
  let shownRooms = [];
  let shownFloors = '';
  let draft = null;
  let leaves = [];

  function dispose(group) {
    scene.remove(group);
    group.userData.release?.();
    group.traverse((o) => {
      o.geometry?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }

  /**
   * Shows these walls with the floors of their rooms. gaps are where a piece was cut out of a wall. moving is true while walls are being reshaped: then new floors
   * leave out what grows and lies on them. Returns the rooms with their floors, and whether anything changed.
   */
  function show(list, gaps, remembered, moving = false) {
    let changed = false;
    for (const [id, { group }] of walls) {
      if (list.some((w) => w.id === id)) continue;
      dispose(group);
      walls.delete(id);
      changed = true;
    }
    for (const wall of list) {
      const description = describeWall(wall, list);
      const key = JSON.stringify(description);
      const place = JSON.stringify([wall.a, wall.b]);
      let entry = walls.get(wall.id);
      if (entry?.key === key && entry.place === place) continue;
      changed = true;
      if (entry?.key !== key) {
        if (entry) dispose(entry.group);
        entry = { key, group: buildWallGroup(description, materials.of(wall.id)) };
        entry.leaves = [];
        entry.group.traverse((o) => {
          if (o.userData.openingId) entry.leaves.push(o);
          if (o.userData.makeWay) entry.makeWay = o.userData.makeWay;
        });
        scene.add(entry.group);
        walls.set(wall.id, entry);
      }
      entry.place = place;
      standOn(entry.group, wall);
    }
    leaves = [...walls].flatMap(([wallId, entry]) => entry.leaves.map((leaf) => ({ leaf, wallId })));

    const now = `${JSON.stringify([remembered, gaps])}${moving}`;
    if (changed || now !== shownFloors) {
      shownFloors = now;
      changed = true;
      const found = findOpenRooms(list, gaps);
      // While walls move, rooms can come and go that the building does not know yet.
      let guest = -1;
      const settled = settleFloors(remembered, found, () => guest--);
      shownRooms = found.map((room, i) => ({ ...room, ...settled[i] })).sort((p, q) => q.area - p.area);
      const thicknessOf = (id) => {
        const gap = gaps.find((g) => g.id === id);
        if (!gap) return list.find((w) => w.id === id).thickness;
        // In a gap the floor reaches to where the outside of the wall was, or to the floor of the next room.
        return shownRooms.filter(({ wallIds }) => wallIds.includes(id)).length > 1 ? 0 : -gap.thickness;
      };
      const wanted = new Map();
      shownRooms.forEach((room, i) => {
        const description = describeRoomFloor(room, i, shownRooms, thicknessOf);
        room.outline = visibleOutline(description);
        wanted.set(JSON.stringify(description), description);
      });
      for (const [key, floor] of floors) {
        if (wanted.has(key) && (moving || !floor.quick)) continue;
        dispose(floor.group);
        floors.delete(key);
      }
      for (const [key, description] of wanted) {
        if (!floors.has(key)) {
          const group = buildFloor(description, materials, moving);
          scene.add(group);
          floors.set(key, { group, quick: moving });
        }
        shownRooms.find(({ id }) => id === description.id).grass = floors.get(key).group.userData.grass;
      }
    }
    return { rooms: shownRooms, changed };
  }

  // The wall you are drawing is see-through, and red where it cannot stand.
  const seeThrough = new Map();
  function glassy(material, wrong) {
    const key = `${material.uuid}${wrong}`;
    if (!seeThrough.has(key)) {
      const copy = material.clone();
      copy.onBeforeCompile = material.onBeforeCompile;
      copy.customProgramCacheKey = material.customProgramCacheKey;
      copy.transparent = true;
      copy.opacity = 0.72;
      copy.color.multiply(new THREE.Color(wrong ? '#ff7a5c' : '#ffffff')).multiplyScalar(1.2);
      seeThrough.set(key, copy);
    }
    return seeThrough.get(key);
  }
  function showDraft(wall, list, wrong) {
    if (draft) dispose(draft);
    draft = null;
    if (!wall) return;
    // Vines and the like only appear once the wall stands.
    const plain = { ...wall, id: DRAFT_ID, finish: { ...wall.finish, special: 'none' } };
    draft = buildWallGroup(describeWall(plain, list), materials.of(DRAFT_ID));
    draft.traverse((o) => {
      if (!o.isMesh) return;
      o.material = glassy(o.material, wrong);
      o.castShadow = false;
    });
    standOn(draft, plain);
    scene.add(draft);
  }

  /** Whether a door or window has something that opens, or shutters when part says so. */
  const canMove = (id, part) => leaves.some(({ leaf }) => leaf.userData.openingId === id && leaf.userData.part === part);

  /**
   * Swings all doors and windows. opennessOf(id, part) gives how far one is open, from 0 to 1. For its shutters,
   * where part is 'shutters', it gives how far they are closed.
   */
  function swing(opennessOf) {
    for (const { leaf } of leaves) leaf.userData.move(opennessOf(leaf.userData.openingId, leaf.userData.part));
    // Vines and cobwebs are out of the way before the window reaches them.
    for (const { makeWay } of walls.values()) makeWay?.((id) => (canMove(id) ? Math.min(1, opennessOf(id) * 3) : 0));
  }

  return { show, showDraft, swing, canMove, getLeaves: () => leaves };
}
