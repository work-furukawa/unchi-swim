'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { C, LEVELS, World, speedAt } = require('../js/world.js');

const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const DT = 1 / 120;
// 魚も穴もない世界
const calm = (level = 'easy') => {
  const w = new World(level, { rng: seeded(1) });
  w.spawn = () => {};
  w.generate = () => {};
  w.pits = []; w.tunnels = []; w.rocks = [];
  return w;
};
const run = (w, sec) => { for (let t = 0; t < sec && !w.over; t += DT) w.update(DT); };

test('各難易度の開始速度は、1つ下の難易度の30秒後', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.equal(speedAt(LEVELS[i], 0), speedAt(LEVELS[i - 1], 30));
  }
  assert.equal(speedAt('hell', 9999), C.SPEED_MAX);
});

test('放置で沈み、タップで浮き、連打するとより高く浮く', () => {
  const rise = (taps) => {
    const w = calm(); w.y = 400;
    for (let i = 0; i < taps; i++) w.tap();
    let min = 400;
    for (let i = 0; i < 200; i++) { w.update(DT); min = Math.min(min, w.y); }
    return 400 - min;
  };
  assert.equal(rise(0), 0);
  assert.ok(rise(1) > 15);
  assert.ok(rise(2) > rise(1) * 2);
});

test('海底では止まるだけでミスにならず、20秒で窒息する', () => {
  const w = calm();
  run(w, 19.9);
  assert.equal(w.over, null);
  assert.ok(Math.abs(w.y - (C.FLOOR - C.R)) < 1);
  run(w, 0.3);
  assert.deepEqual(w.over, { type: 'breath' });
});

test('海面に出ると息が回復する。トンネル内では回復しない', () => {
  const w = calm(); w.breath = 3; w.y = C.SURFACE;
  w.update(DT);
  assert.equal(w.breath, C.BREATH);
  const t = calm(); t.breath = 3; t.y = C.SURFACE;
  t.tunnels = [{ x: -1000, w: 5000, ceil: 200 }];
  t.update(DT);
  assert.ok(t.breath < 3);
  assert.ok(t.y > 200);
});

test('穴に落ちるとミス', () => {
  const w = calm(); w.pits = [{ x: -100, w: 5000 }];
  run(w, 10);
  assert.deepEqual(w.over, { type: 'pit' });
});

test('魚に当たるとミス、岩では止まるだけ', () => {
  const w = calm(); w.y = 300;
  w.fish = [{ kind: 'tai', born: 0, x0: 20, y0: 300, v: 50 }];
  w.update(DT);
  assert.deepEqual(w.over, { type: 'fish', kind: 'tai' });
  const r = calm(); r.y = 500; r.rocks = [{ x: 200, w: 120, h: 50 }];
  run(r, 3);
  assert.equal(r.over, null);
});
