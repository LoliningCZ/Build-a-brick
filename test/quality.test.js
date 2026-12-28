import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS, createQuality } from '../src/quality.js';

/** Runs a number of frames of the same length and gives the level it ends at, and how many were drawn. */
function run(phone, length, frames, moving = true) {
  const quality = createQuality(() => {}, phone);
  let drawn = 0;
  for (let i = 1; i <= frames; i++) if (quality.frame(i * length, moving)) drawn++;
  return { level: quality.level(), drawn };
}

test('a fast device keeps the best looks, a slow one gets lighter until it is smooth', () => {
  assert.equal(run(false, 16.7, 2000).level, 0);
  assert.equal(run(false, 8.3, 2000).level, 0);
  assert.equal(run(false, 40, 50).level, 1);
  assert.equal(run(false, 90, 50).level, 2);
  assert.equal(run(false, 90, 2000).level, LEVELS.length - 1);
  assert.equal(run(false, 400, 40).level, LEVELS.length - 1, 'a very slow device is not overlooked');

  const quality = createQuality(() => {}, false);
  for (let i = 1, time = 0; i <= 2000; i++) quality.frame(time += i % 20 ? 16.7 : 400, true);
  assert.equal(quality.level(), 0, 'now and then a long wait says nothing about the picture');
});

test('a phone starts lighter and draws half as often while nothing moves', () => {
  assert.equal(run(true, 16.7, 1000).level, 2);
  assert.ok(run(true, 16.7, 1000).drawn === 1000);
  assert.ok(run(true, 16.7, 1000, false).drawn < 620);
  assert.equal(run(true, 16.7, 1000, false).level, 2, 'resting is not mistaken for being slow');
  assert.equal(run(false, 16.7, 1000, false).drawn, 1000);
});
