// 画面の切り替え、操作、記録、ゲームループ
(function () {
  'use strict';
  const { C, LEVELS, FISH, World, Renderer, audio, clamp } = window.Unchi;
  const $ = (id) => document.getElementById(id);
  const THEMES = ['morning', 'noon', 'night', 'deep'];
  const KINDS = ['normal', 'fish', 'bird', 'turtle'];

  // ---- 保存（使えない環境でも遊べるようにする） ----------------------------
  const KEY = 'unchi-swim';
  const save = { theme: 'noon', kind: 'normal', bgm: true, se: true, best: {} };
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) || {};
    if (THEMES.includes(d.theme)) save.theme = d.theme;
    if (KINDS.includes(d.kind)) save.kind = d.kind;
    if (typeof d.bgm === 'boolean') save.bgm = d.bgm;
    if (typeof d.se === 'boolean') save.se = d.se;
    for (const l of LEVELS) if (Number.isFinite(d.best?.[l]) && d.best[l] > 0) save.best[l] = Math.floor(d.best[l]);
  } catch { /* 初期値で続ける */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 保存できなくても続ける */ } };

  // ---- 状態 ---------------------------------------------------------------
  const canvas = $('sea');
  const renderer = Renderer(canvas);
  let viewW = renderer.resize();
  // menu → countdown → playing → dying → result。pausedは別に持つ
  let state = 'menu', paused = false, level = 'easy';
  let world, bubbles = [], t = 0, last = 0, rest = 0, timer = 0, count = -1, squash = 0, shake = 0, tilt = 0;
  let deadY = 0, deadVy = 0, noticed = null, noticeFor = 0;

  // メニューの背景用。魚も穴も出さず、流れるだけ
  function idleWorld() {
    const w = new World('easy', { viewW });
    w.pits = []; w.tunnels = [];
    return w;
  }

  function show(name) {
    for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== name;
    $('hud').hidden = !['countdown', 'playing', 'dying'].includes(state);
  }

  function menu() {
    state = 'menu'; paused = false;
    world = idleWorld(); bubbles = [];
    for (const l of LEVELS) $('best-' + l).textContent = save.best[l] ? `${save.best[l]}m` : '--';
    danger(0); $('count').textContent = ''; $('notice').hidden = true;
    show('menu');
  }

  function start(l) {
    level = l;
    state = 'countdown'; paused = false;
    world = new World(level, { viewW });
    bubbles = []; rest = 0; timer = 0; count = -1; squash = shake = tilt = 0; noticed = null; noticeFor = 0;
    $('hud-level').textContent = level.toUpperCase();
    $('hud-best').textContent = `最高 ${save.best[level] || 0}m`;
    $('notice').hidden = true;
    danger(0); hud();
    // 押したボタンにフォーカスが残ると、Spaceキーで再び押してしまう
    document.activeElement?.blur();
    show(null);
  }

  function miss() {
    state = 'dying'; timer = 0; shake = 14;
    deadY = world.y; deadVy = world.over.type === 'pit' ? 90 : -190;
    danger(0); $('notice').hidden = true; $('count').textContent = '';
    audio.miss();
  }

  function result() {
    const m = world.meters, best = save.best[level] || 0, isNew = m > best, o = world.over;
    if (isNew) { save.best[level] = m; store(); }
    $('cause').textContent = o.type === 'fish' ? `${FISH[o.kind].name}にぶつかった！` : o.type === 'pit' ? '深い穴に落ちた！' : '息が続かなかった！';
    $('distance').textContent = m;
    $('record').textContent = isNew ? '自己記録こうしん！' : `${level.toUpperCase()}の最高記録 ${best}m`;
    $('record').classList.toggle('new', isNew);
    state = 'result';
    show('result');
  }

  function pause() {
    if (paused || !['countdown', 'playing'].includes(state)) return;
    paused = true; audio.suspend(); show('pause');
  }
  function resume() {
    if (!paused) return;
    paused = false; last = 0; audio.unlock();
    document.activeElement?.blur();
    show(null);
  }

  // ---- 表示 ---------------------------------------------------------------
  function hud() {
    $('meters').textContent = world.meters;
    const b = world.breath;
    $('breath-bar').style.transform = `scaleX(${clamp(b / C.BREATH, 0, 1)})`;
    $('breath-sec').textContent = Math.ceil(b);
    $('breath').classList.toggle('low', b <= C.BREATH_WARN);
  }
  function danger(v) { $('danger').style.opacity = v; }

  // ---- 操作 ---------------------------------------------------------------
  function swim() {
    if (state !== 'playing' || paused) return;
    world.tap(); squash = 1; audio.swim();
    for (let i = 0; i < 3; i++) bubble(-16 - Math.random() * 14, 12 + Math.random() * 12);
  }
  function bubble(dx, dy) {
    if (world.y + dy > C.SURFACE + 14) bubbles.push({ x: world.scroll + dx, y: world.y + dy, r: 2 + Math.random() * 4, life: 1.2 });
  }
  $('stage').addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (e.button !== 0 || e.target.closest('button, .panel')) return;
    e.preventDefault();
    swim();
  });
  window.addEventListener('keydown', (e) => {
    audio.unlock();
    if (e.code === 'Escape') {
      if (state === 'settings') closeSettings(); else if (paused) resume(); else pause();
    } else if ((e.code === 'Space' || e.code === 'ArrowUp') && ['countdown', 'playing', 'dying'].includes(state) && !paused) {
      e.preventDefault();
      if (!e.repeat) swim();
    }
  });
  // iOSは指を離したときに初めて音を許可することがある
  window.addEventListener('pointerup', () => { if (!paused) audio.unlock(); });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); audio.suspend(); } else if (!paused) audio.unlock();
  });
  window.addEventListener('blur', pause);
  window.addEventListener('resize', () => { viewW = renderer.resize(); world.viewW = viewW; });

  for (const b of document.querySelectorAll('[data-level]')) b.addEventListener('click', () => start(b.dataset.level));
  $('retry').addEventListener('click', () => start(level));
  $('resume').addEventListener('click', resume);
  $('pause-btn').addEventListener('click', pause);
  for (const b of document.querySelectorAll('.to-menu')) b.addEventListener('click', () => { audio.unlock(); menu(); });

  // ---- 設定 ---------------------------------------------------------------
  function syncSettings() {
    for (const b of document.querySelectorAll('[data-theme]')) b.setAttribute('aria-pressed', b.dataset.theme === save.theme);
    for (const b of document.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === save.kind);
    for (const k of ['bgm', 'se']) { $(k).checked = save[k]; audio.set(k, save[k]); }
  }
  function closeSettings() { state = 'menu'; show('menu'); }
  $('open-settings').addEventListener('click', () => { state = 'settings'; show('settings'); });
  $('close-settings').addEventListener('click', closeSettings);
  for (const b of document.querySelectorAll('[data-theme]')) {
    b.addEventListener('click', () => { save.theme = b.dataset.theme; store(); syncSettings(); });
  }
  for (const b of document.querySelectorAll('[data-kind]')) {
    renderer.preview(b.querySelector('canvas'), b.dataset.kind);
    b.addEventListener('click', () => { save.kind = b.dataset.kind; store(); syncSettings(); });
  }
  for (const k of ['bgm', 'se']) $(k).addEventListener('change', () => { save[k] = $(k).checked; store(); syncSettings(); if (k === 'se') audio.swim(); });

  // ---- ループ -------------------------------------------------------------
  const STEP = 1 / 120;
  const COUNT = ['3', '2', '1', 'Start!'];

  function tick(dt) {
    t += dt;
    if (state === 'countdown') {
      timer += dt;
      const n = Math.min(3, Math.floor(timer / 0.8));
      if (n !== count) {
        count = n;
        const el = $('count');
        el.textContent = COUNT[n];
        el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
        if (n < 3) audio.count(); else { audio.start(); state = 'playing'; timer = 0; }
      }
    } else if (state === 'playing') {
      timer += dt;
      if (timer > 0.8 && $('count').textContent) $('count').textContent = '';
      rest += dt;
      while (rest >= STEP && !world.over) { world.update(STEP); rest -= STEP; }
      if (Math.random() < dt * 3) bubble(4, -20);
      hud();
      // 残り5秒から赤く点滅（1秒に約2回）
      danger(world.breath <= C.BREATH_WARN ? 0.2 + 0.8 * (0.5 - 0.5 * Math.cos((C.BREATH_WARN - world.breath) * Math.PI * 4)) : 0);
      const next = world.tunnels.find((n) => n.x > world.scroll && n.x - world.scroll < world.speed * 3.5);
      if (next && next !== noticed) { noticed = next; noticeFor = 2.6; $('notice').hidden = false; }
      if (noticeFor > 0 && (noticeFor -= dt) <= 0) $('notice').hidden = true;
      if (world.over) miss();
    } else if (state === 'dying') {
      timer += dt;
      deadVy += 420 * dt; deadY += deadVy * dt;
      if (timer > 1.25) result();
    } else if (state === 'menu' || state === 'settings') {
      world.scroll += 60 * dt;
      world.generate(); world.pits = []; world.tunnels = [];
    }
    squash = Math.max(0, squash - dt * 5);
    shake = Math.max(0, shake - dt * 30);
    for (const b of bubbles) { b.y -= 42 * dt; b.life -= dt; }
    bubbles = bubbles.filter((b) => b.life > 0 && b.y > C.SURFACE + 6);
  }

  function frame(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (!paused) tick(dt);
    let player = null;
    if (state === 'countdown') player = { y: world.y + Math.sin(t * 3) * 5, tilt: 0 };
    else if (state === 'playing') {
      tilt += (clamp(world.vy / 500, -0.5, 0.35) - tilt) * Math.min(1, dt * 10);
      player = { y: world.y, tilt, squash, mood: world.breath <= C.BREATH_WARN ? 'low' : 'ok' };
    } else if (state === 'dying') player = { y: deadY, tilt: timer * 5, mood: 'miss' };
    renderer.frame({ world, t, theme: save.theme, kind: save.kind, bubbles, player, shake });
    requestAnimationFrame(frame);
  }

  syncSettings();
  audio.startBgm();
  menu();
  requestAnimationFrame(frame);
})();
