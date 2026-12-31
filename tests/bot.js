'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { C, World, speedAt } = require('../js/world.js');

const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const DT = 1 / 120;

// 先読みして泳ぐボット。逃げ道が本当にあることを、実際の物理で確かめる。
function botTap(w) {
  const STEP = 0.1, wantAir = w.breath < 11;
  let beam = [{ y: w.y, vy: w.vy, first: null, cost: 0 }];
  let px = w.scroll;
  for (let n = 1; n <= 26; n++) {
    const time = w.time + n * STEP;
    px += speedAt(w.level, time) * STEP;
    const circles = w.fish.flatMap((f) => w.hitCircles(f, time)).filter((c) => Math.abs(c[0] - px) < 90);
    const top = Math.max(C.SURFACE - 10, w.ceilAt(px) + C.R);
    const bottom = w.floorAt(px) - C.R, pit = w.pitAt(px);
    const seen = new Map();
    for (const s of beam) for (const tap of [false, true]) {
      let vy = tap ? Math.max(Math.min(s.vy, 40) - C.TAP, -C.MAX_RISE) : s.vy;
      const v2 = Math.min(vy + C.GRAVITY * STEP, C.MAX_FALL);
      let y = s.y + ((vy + v2) / 2) * STEP; vy = v2;
      if (y < top) { y = top; vy = Math.max(vy, 0); }
      if (y > bottom) { if (pit) continue; y = bottom; vy = Math.min(vy, 0); }
      let near = 0, dead = false;
      for (const [cx, cy, r] of circles) {
        const d = Math.hypot(Math.max(0, Math.abs(cx - px) - 24), cy - y) - r - C.R;
        if (d < 3) { dead = true; break; }
        if (d < 25) near += (25 - d) / 10;
      }
      if (dead) continue;
      const goal = wantAir ? C.SURFACE : 260;
      const cost = s.cost + near + Math.abs(y - goal) / (wantAir ? 100 : 900);
      const key = Math.round(y / 8) * 100 + Math.round(vy / 40);
      if (!seen.has(key) || seen.get(key).cost > cost) seen.set(key, { y, vy, first: s.first ?? tap, cost });
    }
    if (!seen.size) break;
    beam = [...seen.values()];
  }
  return beam.reduce((a, b) => (a.cost < b.cost ? a : b)).first;
}

// 難易度ごとに別ファイルから呼び、並列に走らせる
module.exports = function checkRoute(level) {
  const SEEDS = 10, LIMIT = 90;
  for (const viewW of [540, 1067]) test(`逃げ道がある: ${level} 幅${viewW}`, (ctx) => {
    let ok = 0, tunnels = 0, seconds = 0, spawned = 0; const why = [];
    for (let s = 1; s <= SEEDS; s++) {
      const w = new World(level, { rng: seeded(s * 77), viewW });
      const push = w.spawn.bind(w);
      w.spawn = () => { const n = w.fish.length; push(); spawned += w.fish.length - n; };
      let inT = false;
      for (let i = 0; w.time < LIMIT && !w.over; i++) {
        if (i % 12 === 0 && botTap(w)) w.tap();
        w.update(DT);
        const c = w.ceilAt(w.scroll) > 0;
        if (c && !inT) tunnels++;
        inT = c;
      }
      seconds += w.time;
      if (!w.over) ok++;
      else why.push(`seed${s}:${w.over.type}/${w.over.kind || ''}@${w.time.toFixed(0)}s`);
    }
    ctx.diagnostic(`${level}/${viewW}: ${ok}/${SEEDS} 完泳, トンネル${tunnels}, 魚${(spawned / seconds).toFixed(2)}匹/秒 ${why.join(' ')}`);
    assert.ok(ok >= SEEDS * 0.8);
    assert.ok(tunnels > 0);
  });
};
