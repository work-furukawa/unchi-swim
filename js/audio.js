// BGMと効果音。すべてWeb Audioで合成する。
(function () {
  'use strict';
  let ctx = null, bgmBus = null, seBus = null, timer = null, step = 0, nextAt = 0;
  const on = { bgm: true, se: true };

  // タップなどの操作の中で呼ぶこと（スマホは操作なしでは音を出せない）
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.connect(ctx.destination);
      bgmBus = ctx.createGain(); seBus = ctx.createGain();
      bgmBus.gain.value = on.bgm ? 0.32 : 0;
      seBus.gain.value = on.se ? 0.6 : 0;
      bgmBus.connect(comp); seBus.connect(comp);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function note(bus, freq, at, len, { type = 'sine', vol = 0.3, to = freq, attack = 0.008 } = {}) {
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, at + len);
    v.gain.setValueAtTime(0.0001, at);
    v.gain.exponentialRampToValueAtTime(vol, at + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(v).connect(bus);
    o.start(at); o.stop(at + len + 0.02);
  }

  // ---- BGM: 8分音符 × 64（8小節）のループ ----------------------------------
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const EIGHTH = 60 / 112 / 2;
  const _ = 0;
  const MELODY = [
    76, _, 79, _, 84, _, 79, 76,  77, _, 81, _, 79, _, _, _,
    74, _, 77, _, 83, _, 79, 77,  76, _, 79, _, 72, _, _, _,
    76, _, 79, _, 84, _, 86, 88,  86, 84, 81, _, 84, _, _, _,
    83, _, 79, _, 81, 83, 86, _,  84, _, 79, 76, 72, _, _, _,
  ];
  const CHORDS = [[48, 64, 67], [53, 65, 69], [43, 62, 65], [48, 64, 67], [45, 64, 69], [53, 65, 69], [43, 62, 67], [48, 64, 67]];

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
    while (nextAt < ctx.currentTime + 0.35) {
      const i = step % 64, beat = i % 8, [root, a, b] = CHORDS[Math.floor(i / 8)];
      if (MELODY[i]) note(bgmBus, hz(MELODY[i]), nextAt, 0.32, { type: 'triangle', vol: 0.34 });
      if (beat === 0 || beat === 4) note(bgmBus, hz(beat ? root + 7 : root), nextAt, 0.3, { type: 'triangle', vol: 0.5 });
      if (beat === 2 || beat === 6) [a, b].forEach((n) => note(bgmBus, hz(n), nextAt, 0.12, { type: 'square', vol: 0.07 }));
      if (beat === 7 && Math.floor(i / 8) % 2) note(bgmBus, 300, nextAt, 0.09, { vol: 0.25, to: 900 }); // ぽこっ
      step++;
      nextAt += EIGHTH;
    }
  }
  function startBgm() { if (!timer) timer = setInterval(schedule, 100); }

  const se = (fn) => () => { if (ctx && ctx.state === 'running' && on.se) fn(ctx.currentTime); };

  window.Unchi.audio = {
    unlock, startBgm,
    set(kind, value) {
      on[kind] = value;
      if (ctx) (kind === 'bgm' ? bgmBus : seBus).gain.setTargetAtTime(value ? (kind === 'bgm' ? 0.32 : 0.6) : 0, ctx.currentTime, 0.02);
    },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    count: se((t) => note(seBus, 660, t, 0.18, { type: 'square', vol: 0.18 })),
    start: se((t) => { note(seBus, 1320, t, 0.5, { type: 'square', vol: 0.18 }); note(seBus, 990, t, 0.5, { type: 'triangle', vol: 0.25 }); }),
    swim: se((t) => { note(seBus, 260, t, 0.16, { vol: 0.4, to: 620 }); note(seBus, 700, t + 0.05, 0.09, { vol: 0.12, to: 1200 }); }),
    miss: se((t) => {
      note(seBus, 170, t, 0.35, { type: 'sawtooth', vol: 0.3, to: 60 });
      [392, 370, 349, 262].forEach((f, i) => note(seBus, f, t + 0.22 + i * 0.17, i === 3 ? 0.6 : 0.17, { type: 'square', vol: 0.16, to: i === 3 ? 190 : f }));
    }),
  };
})();
