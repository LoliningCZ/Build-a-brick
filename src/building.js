// Everything that is built, as it stands in the scene: walls, floors, and the wall you are drawing.
import * as THREE from 'three';
import { buildFloor } from './floors.js';
import { findRooms } from './rooms.js';
import { buildWallGroup, describeWall, standOn } from './wall-group.js';

const DRAFT_ID = 0;

export function createBuilding(scene, materials) {
  // Walls and floors are only built again when something about them changed.
  const walls = new Map();
  const floors = new Map();
  let draft = null;
  let leaves = [];

  function dispose(group) {
    scene.remove(group);
    group.traverse((o) => {
      o.geometry?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }

  /** Shows these walls and their floors. Returns the rooms, and whether anything changed. */
  function show(list) {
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

    const rooms = changed ? findRooms(list).sort((p, q) => q.area - p.area) : null;
    if (rooms) {
      const wanted = new Map(rooms.map((room, i) => [JSON.stringify([i, room.points.map((p) => p.map((v) => v.toFixed(3)))]), [room, i]]));
      for (const [key, floor] of floors) {
        if (wanted.has(key)) continue;
        dispose(floor);
        floors.delete(key);
      }
      for (const [key, [room, i]] of wanted) {
        if (floors.has(key)) continue;
        const floor = buildFloor(room, i, materials);
        scene.add(floor);
        floors.set(key, floor);
      }
    }
    return { rooms, changed };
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

  /** Swings all doors and windows. opennessOf gives 0 to 1 for the id of a door or window. */
  function swing(opennessOf) {
    for (const { leaf } of leaves) leaf.rotation.y = leaf.userData.openAngle * opennessOf(leaf.userData.openingId);
    // Vines and cobwebs are out of the way before the window reaches them.
    for (const { makeWay } of walls.values()) makeWay?.((id) => Math.min(1, opennessOf(id) * 3));
  }

  return { show, showDraft, swing, getLeaves: () => leaves };
}
