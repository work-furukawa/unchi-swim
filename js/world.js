// ゲームのルール。DOMには触らない（Nodeでテストするため）。
(function (root) {
  'use strict';

  // ---- 調整値 -------------------------------------------------------------
  // 長さの単位は画面サイズに依存しない「ゲーム内単位」。海の高さはつねに同じ。
  const C = {
    H: 600,            // 遊ぶ範囲の高さ
    SURFACE: 90,       // 海面のy
    FLOOR: 520,        // 海底のy
    R: 18,             // うんちの当たり判定の半径（見た目より小さめ）
    GRAVITY: 330,      // 沈む加速度
    MAX_FALL: 150,     // 沈む速さの上限
    TAP: 170,          // 1タップで得る上向きの速さ
    MAX_RISE: 300,     // 浮く速さの上限
    BREATH: 20,        // 息が続く秒数
    BREATH_WARN: 5,    // 残り何秒から赤く点滅するか
    SPEED_STEP: 50,    // 30秒ごとに増える速さ ＝ 難易度1段ぶん
    SPEED_MAX: 400,
    SPAWN_SLOW: 1.9,   // 魚の出現間隔(秒)。いちばん遅いとき
    SPAWN_FAST: 0.62,  // 同、いちばん速いとき
    UNITS_PER_M: 40,
  };
  const LEVELS = ['easy', 'normal', 'hard', 'super', 'hell'];
  const BASE_SPEED = { easy: 160, normal: 210, hard: 260, super: 310, hell: 360 };

  const FISH = {
    tai:     { name: '鯛',     weight: 40, v: [40, 80], halfW: 34, halfH: 22 },
    ray:     { name: 'エイ',   weight: 20, v: [45, 75], halfW: 46, halfH: 24 },
    octopus: { name: 'タコ',   weight: 18, v: [20, 45], halfW: 30, halfH: 34 },
    moray:   { name: 'うつぼ', weight: 14, v: [55, 85], halfW: 100, halfH: 26 },
    whale:   { name: '鯨',     weight: 8,  v: [20, 35], halfW: 135, halfH: 56 },
  };
  // 当たり判定の円 [dx, dy, r]。魚は左向き。
  const HIT = {
    tai: [[-14, 0, 13], [6, 0, 14]],
    ray: [[-22, 0, 9], [0, 0, 13], [20, 0, 9]],
    octopus: [[0, -12, 18], [0, 12, 15]],
    whale: [[-92, 4, 34], [-48, 0, 44], [0, 0, 44], [44, 0, 32], [80, -4, 18]],
  };
  const MORAY_DX = [-84, -63, -42, -21, 0, 21, 42, 63, 84];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  const speedAt = (level, t) =>
    Math.min(C.SPEED_MAX, BASE_SPEED[level] + (t * C.SPEED_STEP) / 30);

  const morayWave = (dx, age) => 11 * Math.sin(dx * 0.045 - age * 5) * (0.55 + (dx + 100) / 260);

  class World {
    constructor(level, opts = {}) {
      this.level = level;
      this.rng = opts.rng || Math.random;
      this.viewW = opts.viewW || 1000;
      this.time = 0;
      this.scroll = 0;      // うんちのワールドx ＝ 泳いだ距離
      this.y = 230;
      this.vy = 0;
      this.breath = C.BREATH;
      this.over = null;     // ミスの原因 { type: 'fish'|'breath'|'pit', kind? }
      this.breathed = false;
      this.fish = [];
      this.pits = [];
      this.tunnels = [];
      this.rocks = [];
      this.corals = [];
      this.nextSpawn = 1.2;
      this.genX = this.scroll - 700;
      this.decorate(this.genX, 900);
      this.genX = 900;
      this.nextTunnel = this.speed * this.rand(16, 24);
      this.generate();
    }

    get speed() { return speedAt(this.level, this.time); }
    get meters() { return Math.floor(this.scroll / C.UNITS_PER_M); }
    get playerScreenX() { return Math.min(this.viewW * 0.24, 260); }
    rand(a, b) { return a + (b - a) * this.rng(); }

    // ---- 地形 -------------------------------------------------------------
    decorate(from, to) {
      for (let x = from + this.rand(30, 120); x < to - 60; x += this.rand(70, 230)) {
        if (this.rng() < 0.3) {
          this.rocks.push({ x, w: this.rand(90, 170), h: this.rand(26, 58), seed: this.rng() });
          x += 100;
        } else {
          this.corals.push({ x, kind: Math.floor(this.rng() * 4), s: this.rand(0.7, 1.35), seed: this.rng() });
        }
      }
    }

    generate() {
      while (this.genX < this.scroll + this.viewW + 1800) {
        const start = this.genX;
        if (start > this.nextTunnel) {
          const len = this.speed * this.rand(5, 8) + 340;
          this.tunnels.push({ x: start, w: len, ceil: this.rand(185, 225) });
          this.decorate(start, start + len);
          this.genX = start + len;
          this.nextTunnel = this.genX + this.speed * this.rand(18, 32);
        } else {
          const flat = this.rand(350, 1000);
          this.decorate(start, start + flat);
          const w = this.rand(130, 330);
          this.pits.push({ x: start + flat, w });
          this.genX = start + flat + w;
        }
      }
      const left = this.scroll - this.viewW - 400;
      for (const k of ['pits', 'tunnels', 'rocks', 'corals']) {
        this[k] = this[k].filter((o) => o.x + (o.w || 0) > left);
      }
    }

    pitAt(x) { return this.pits.find((p) => x > p.x + 6 && x < p.x + p.w - 6); }

    floorAt(x) {
      let bump = 0;
      for (const r of this.rocks) {
        const d = Math.abs(x - r.x) / (r.w / 2);
        if (d < 1) bump = Math.max(bump, r.h * smooth(1 - d));
      }
      return C.FLOOR - bump;
    }

    // トンネルの天井。トンネルの外では -Infinity。
    ceilAt(x) {
      for (const t of this.tunnels) {
        if (x >= t.x && x <= t.x + t.w) {
          const k = smooth(Math.min(1, Math.min(x - t.x, t.x + t.w - x) / 170));
          return lerp(C.SURFACE - 40, t.ceil + 7 * Math.sin(x / 47), k);
        }
      }
      return -Infinity;
    }

    // ---- 魚：位置は時刻だけで決まる（先読みできるように） ------------------
    fishPos(f, time) {
      const a = time - f.born;
      const { halfW, halfH } = FISH[f.kind];
      let x = f.x0 - f.v * a;
      let y = f.y0;
      if (f.kind === 'ray') {
        const lo = C.SURFACE + halfH, span = C.FLOOR - halfH - lo;
        const m = (((f.y0 - lo + f.slope * a) % (2 * span)) + 2 * span) % (2 * span);
        y = lo + (m > span ? 2 * span - m : m);
      } else if (f.kind === 'octopus') {
        y += 44 * Math.sin(a * 1.7 + f.p) + 26 * Math.sin(a * 3.1 + f.q);
        x += 22 * Math.sin(a * 2.3 + f.q);
      } else if (f.kind === 'whale') {
        y += 20 * Math.sin(a * 1.2 + f.p);
      } else if (f.kind === 'moray') {
        y += 24 * Math.sin(a * 2.1 + f.p);
      }
      const ceil = Math.max(this.ceilAt(x - halfW), this.ceilAt(x), this.ceilAt(x + halfW));
      y = clamp(y, Math.max(C.SURFACE, ceil) + halfH, Math.min(this.floorAt(x), C.FLOOR) - halfH);
      return { x, y, age: a };
    }

    hitCircles(f, time) {
      const p = this.fishPos(f, time);
      if (f.kind === 'moray') {
        return MORAY_DX.map((dx) => [p.x + dx, p.y + morayWave(dx, p.age), 10]);
      }
      return HIT[f.kind].map(([dx, dy, r]) => [p.x + dx, p.y + dy, r]);
    }

    pickKind() {
      let kinds = Object.keys(FISH);
      if (this.fish.some((f) => f.kind === 'whale')) kinds = kinds.filter((k) => k !== 'whale');
      let n = this.rng() * kinds.reduce((s, k) => s + FISH[k].weight, 0);
      return kinds.find((k) => (n -= FISH[k].weight) < 0) || 'tai';
    }

    makeFish() {
      const kind = this.pickKind();
      const d = FISH[kind];
      // ときどき、うんちのいる高さを狙う（同じ場所でじっとしていられないように）
      const y0 = this.rng() < 0.45
        ? this.y + this.rand(-45, 45)
        : this.rand(C.SURFACE + d.halfH, C.FLOOR - d.halfH);
      return {
        kind,
        born: this.time,
        x0: this.scroll - this.playerScreenX + this.viewW + d.halfW + 30,
        y0: clamp(y0, C.SURFACE + d.halfH, C.FLOOR - d.halfH),
        v: this.rand(d.v[0], d.v[1]),
        slope: this.rand(50, 90) * (this.rng() < 0.5 ? -1 : 1),
        p: this.rand(0, 6.28),
        q: this.rand(0, 6.28),
      };
    }

    // トンネル直前は、息継ぎできるように海面近くを空ける
    blocksLastBreath(f) {
      const T = (f.x0 - this.scroll) / (this.speed + f.v);
      const at = this.scroll + this.speed * T;
      return this.tunnels.some((t) => at > t.x - this.speed * 2.5 && at < t.x + 60) &&
        this.fishPos(f, this.time + T).y - FISH[f.kind].halfH < C.SURFACE + 85;
    }

    // いまの位置から、すべての魚を避けて進める道があるか
    hasRoute(fish) {
      const CELL = 10, DT = 0.1, top = C.SURFACE - 10;
      const N = Math.floor((C.FLOOR - C.R - top) / CELL) + 1;
      const idx = (y) => clamp(Math.round((y - top) / CELL), 0, N - 1);
      let open = new Uint8Array(N);
      open[idx(this.y)] = 1;
      const last = Math.max(...fish.map((f) =>
        (f.x0 - f.v * (this.time - f.born) + FISH[f.kind].halfW + 60 - this.scroll) / (this.speed + f.v)));
      let px = this.scroll;
      for (let t = DT; t <= last + DT; t += DT) {
        px += speedAt(this.level, this.time + t) * DT;
        const next = new Uint8Array(N);
        // 浮いている勢いが残るあいだは、すぐには沈めない
        const drift = this.vy + C.GRAVITY * t;
        const down = drift > 50 ? 1 : drift > -60 ? 0 : -1;
        const lo = idx(Math.max(top, this.ceilAt(px) + C.R));
        const hi = idx(this.floorAt(px) - C.R);
        for (let i = 0; i < N; i++) {
          if (!open[i]) continue;
          for (let j = i - 1; j <= i + down; j++) next[clamp(j, lo, hi)] = 1;
        }
        for (const f of fish) {
          for (const [x, y, r] of this.hitCircles(f, this.time + t)) {
            const rr = r + C.R + 8, dx = Math.abs(x - px) - 24; // 0.1秒の間に進むぶんの余裕
            if (dx >= rr) continue;
            const h = dx <= 0 ? rr : Math.sqrt(rr * rr - dx * dx);
            for (let i = Math.max(0, Math.ceil((y - h - top) / CELL)); i < N && top + i * CELL < y + h; i++) next[i] = 0;
          }
        }
        if (!next.includes(1)) return false;
        open = next;
      }
      return true;
    }

    spawn() {
      for (let i = 0; i < 5; i++) {
        const f = this.makeFish();
        if (!this.blocksLastBreath(f) && this.hasRoute([...this.fish, f])) {
          this.fish.push(f);
          return;
        }
      }
    }

    // ---- 進行 -------------------------------------------------------------
    tap() {
      if (!this.over) this.vy = Math.max(Math.min(this.vy, 40) - C.TAP, -C.MAX_RISE);
    }

    update(dt) {
      if (this.over) return;
      this.time += dt;
      this.scroll += this.speed * dt;
      this.generate();

      this.vy = Math.min(this.vy + C.GRAVITY * dt, C.MAX_FALL);
      this.y += this.vy * dt;

      const ceil = this.ceilAt(this.scroll);
      const top = Math.max(C.SURFACE - 10, ceil + C.R);
      if (this.y < top) { this.y = top; this.vy = Math.max(this.vy, 0); }

      if (!this.pitAt(this.scroll)) {
        const bottom = this.floorAt(this.scroll) - C.R;
        if (this.y > bottom) { this.y = bottom; this.vy = Math.min(this.vy, 0); }
      } else if (this.y > C.FLOOR + 22) {
        this.over = { type: 'pit' };
        return;
      }

      this.breath -= dt;
      this.breathed = ceil === -Infinity && this.y < C.SURFACE + 8;
      if (this.breathed) this.breath = C.BREATH;
      else if (this.breath <= 0) {
        this.breath = 0;
        this.over = { type: 'breath' };
        return;
      }

      this.nextSpawn -= dt;
      if (this.nextSpawn <= 0) {
        this.spawn();
        const k = clamp((this.speed - BASE_SPEED.easy) / (C.SPEED_MAX - BASE_SPEED.easy), 0, 1);
        this.nextSpawn = lerp(C.SPAWN_SLOW, C.SPAWN_FAST, k) * this.rand(0.75, 1.25);
      }

      const gone = this.scroll - this.playerScreenX - 160;
      this.fish = this.fish.filter((f) => this.fishPos(f, this.time).x > gone);
      for (const f of this.fish) {
        for (const [x, y, r] of this.hitCircles(f, this.time)) {
          const dx = x - this.scroll, dy = y - this.y, rr = r + C.R;
          if (dx * dx + dy * dy < rr * rr) {
            this.over = { type: 'fish', kind: f.kind };
            return;
          }
        }
      }
    }
  }

  const api = { C, LEVELS, BASE_SPEED, FISH, World, speedAt, morayWave, clamp, lerp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Unchi = api;
})(typeof window !== 'undefined' ? window : globalThis);
