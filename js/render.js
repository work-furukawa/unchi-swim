// Canvasへの描画。ゲームの状態は変更しない。
(function () {
  'use strict';
  const { C, morayWave, lerp, clamp } = window.Unchi;
  const TAU = Math.PI * 2;

  const THEMES = {
    morning: {
      sky: ['#ff9e8a', '#ffd9a0'], water: ['#ffc9a3', '#5fc4c0', '#1f7f97'], line: '#fff3dc',
      hill: ['#4fb0b3', '#3593a0'], sand: ['#f6d9a4', '#c9965f'], rock: ['#8c6f7e', '#6a5064'],
      grass: '#5aa874', ink: '#3b2433', orb: '#fff4c9', orbY: 0.72, beam: 0.16, cloud: '#fff0e0',
    },
    noon: {
      sky: ['#4cb8f5', '#c8f0ff'], water: ['#5fe0ea', '#1fa5d8', '#0b63ad'], line: '#ffffff',
      hill: ['#2c9fce', '#1b83b9'], sand: ['#ffe9ad', '#dcae64'], rock: ['#6d8296', '#4f6278'],
      grass: '#58bf6b', ink: '#12324f', orb: '#fff7b8', orbY: 0.3, beam: 0.2, cloud: '#ffffff',
    },
    night: {
      sky: ['#0d1440', '#35397c'], water: ['#3a52a4', '#1b2b70', '#0c1440'], line: '#bcd0ff',
      hill: ['#22347c', '#182763'], sand: ['#7d83b5', '#454a80'], rock: ['#4b4f86', '#33366a'],
      grass: '#3f7f86', ink: '#070b26', orb: '#fdf3c4', orbY: 0.3, beam: 0.08, cloud: '#4b5196',
      rim: '#dfe7ff', stars: true, glow: '#ffe98a',
    },
    deep: {
      sky: ['#05060f', '#141a30'], water: ['#123447', '#08182b', '#02050d'], line: '#5fd6cf',
      hill: ['#0b2136', '#071727'], sand: ['#34465c', '#18222f'], rock: ['#2e3b52', '#1d2738'],
      grass: '#1f5a5c', ink: '#010308', orb: null, beam: 0, cloud: '#1b2138',
      rim: '#a9f5ea', stars: true, glow: '#6ff5e1', lamp: true,
    },
  };

  // 番号から決まる疑似乱数（毎フレーム同じ場所に描くため）
  const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  function Renderer(canvas) {
    let g = canvas.getContext('2d');
    let W = 1000, VH = 600, scale = 1, oy = 0, th = THEMES.noon;

    function resize() {
      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const s = Math.min(w / 540, h / C.H);   // 縦長の画面でも横540は見えるように
      scale = s * dpr;
      W = w / s;
      VH = h / s;
      oy = (VH - C.H) * 0.6;
      return W;
    }

    const grad = (y0, y1, colors) => {
      const q = g.createLinearGradient(0, y0, 0, y1);
      colors.forEach((c, i) => q.addColorStop(i / (colors.length - 1), c));
      return q;
    };
    const ell = (x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); };
    const paint = (fill, width = 5) => {
      g.lineWidth = width; g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = th.ink; g.stroke();
      g.fillStyle = fill; g.fill();
    };
    // 暗い背景では、輪郭の外に明るいふちを付けて見やすくする
    const rim = (path, w = 9) => {
      if (!th.rim) return;
      path(); g.strokeStyle = th.rim; g.globalAlpha = 0.55; g.lineWidth = w; g.lineJoin = 'round';
      g.stroke(); g.globalAlpha = 1;
    };
    const eye = (x, y, r = 5) => {
      ell(x, y, r, r); g.fillStyle = '#fff'; g.fill();
      g.lineWidth = 2; g.strokeStyle = th.ink; g.stroke();
      ell(x - r * 0.3, y, r * 0.5, r * 0.5); g.fillStyle = '#111'; g.fill();
    };

    // ---- 魚（左向き） ------------------------------------------------------
    const draw = {
      tai(a) {
        const wag = Math.sin(a * 11) * 5;
        const body = () => {
          g.beginPath();
          g.moveTo(-33, 2);
          g.bezierCurveTo(-26, -24, 4, -26, 20, -5);
          g.lineTo(36, -17 + wag); g.lineTo(31, wag); g.lineTo(36, 17 + wag); g.lineTo(20, 5);
          g.bezierCurveTo(4, 24, -24, 22, -33, 2);
          g.closePath();
        };
        g.beginPath(); g.moveTo(-14, -14); g.quadraticCurveTo(0, -34, 14, -8); g.closePath(); paint('#d93a4a', 4);
        rim(body); body(); paint('#ff6b6b');
        g.save(); body(); g.clip();
        ell(-6, 17, 26, 10); g.fillStyle = '#ffd3c9'; g.fill();
        g.fillStyle = '#8fdcff';
        [[-2, -9], [7, -5], [2, -1]].forEach(([x, y]) => { ell(x, y, 1.8, 1.8); g.fill(); });
        g.restore();
        g.beginPath(); g.moveTo(-6, 5); g.quadraticCurveTo(6, 14, 8, 4 + wag * 0.4); g.closePath();
        g.fillStyle = '#d93a4a'; g.fill();
        eye(-19, -3);
      },
      ray(a) {
        const f = Math.sin(a * 5) * 9;
        const body = () => {
          g.beginPath();
          g.moveTo(-36, 2);
          g.quadraticCurveTo(-14, -16, 2, -18 - f);
          g.quadraticCurveTo(16, -10, 32, 0);
          g.quadraticCurveTo(16, 10, 2, 17 + f * 0.5);
          g.quadraticCurveTo(-14, 14, -36, 2);
          g.closePath();
        };
        g.beginPath(); g.moveTo(28, 0); g.quadraticCurveTo(46, -8 - f, 64, 2 + f * 0.7);
        g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = th.ink; g.stroke();
        g.lineWidth = 3; g.strokeStyle = '#8f7fd0'; g.stroke();
        rim(body); body(); paint('#9d8be0');
        g.fillStyle = '#d6ccff';
        [[-2, -5, 3.5], [9, 0, 3], [0, 7, 2.5]].forEach(([x, y, r]) => { ell(x, y, r, r); g.fill(); });
        eye(-22, -4, 4.5);
      },
      octopus(a) {
        for (let i = 0; i < 5; i++) {
          const x = -18 + i * 9, s = Math.sin(a * 6 + i * 1.2) * 7;
          g.beginPath(); g.moveTo(x, 4); g.quadraticCurveTo(x + s, 18, x - s * 0.6 + (i - 2) * 3, 32);
          g.lineCap = 'round'; g.lineWidth = 12; g.strokeStyle = th.ink; g.stroke();
          g.lineWidth = 7.5; g.strokeStyle = '#ff8a4d'; g.stroke();
        }
        const head = () => ell(0, -12, 25, 23);
        rim(head); head(); paint('#ff8a4d');
        ell(9, -24, 6, 4, 0.5); g.fillStyle = '#ffc6a0'; g.fill();
        eye(-13, -12); eye(3, -12);
        ell(-6, 0, 5, 4); g.fillStyle = '#a33a1c'; g.fill();
      },
      whale(a) {
        const w = Math.sin(a * 2.4) * 12;
        g.beginPath(); g.moveTo(80, -6);
        g.quadraticCurveTo(108, -12, 128, -36 + w); g.quadraticCurveTo(132, -12 + w, 116, 2 + w * 0.6);
        g.quadraticCurveTo(134, 10 + w, 134, 28 + w); g.quadraticCurveTo(106, 24, 80, 10); g.closePath();
        paint('#3f6fb5', 6);
        const body = () => {
          g.beginPath(); g.moveTo(-130, 8);
          g.bezierCurveTo(-130, -52, -60, -58, -14, -52);
          g.bezierCurveTo(40, -46, 74, -18, 100, -8);
          g.bezierCurveTo(84, 22, 30, 50, -40, 50);
          g.bezierCurveTo(-96, 50, -128, 38, -130, 8); g.closePath();
        };
        rim(body, 11); body(); paint('#4c82cc', 6);
        g.save(); body(); g.clip();
        ell(-62, 50, 92, 32); g.fillStyle = '#e8f2ff'; g.fill();
        g.strokeStyle = '#a9c0df'; g.lineWidth = 2.5;
        for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-122 + i * 22, 24 + i); g.quadraticCurveTo(-112 + i * 22, 40, -96 + i * 22, 52); g.stroke(); }
        g.restore();
        g.beginPath(); g.moveTo(-20, 20); g.quadraticCurveTo(0, 48 + w * 0.6, 28, 46 + w); g.quadraticCurveTo(26, 24, 6, 12); g.closePath();
        paint('#3f6fb5', 5);
        eye(-88, -4, 6);
        g.beginPath(); g.moveTo(-126, 16); g.quadraticCurveTo(-104, 24, -86, 14);
        g.strokeStyle = th.ink; g.lineWidth = 3; g.stroke();
      },
      moray(a) {
        const line = () => {
          g.beginPath();
          for (let x = -84; x <= 96; x += 6) g.lineTo(x, morayWave(x, a));
        };
        g.lineJoin = g.lineCap = 'round';
        const stroke = (w, c, al = 1) => { line(); g.globalAlpha = al; g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.globalAlpha = 1; };
        if (th.rim) stroke(33, th.rim, 0.55);
        stroke(28, th.ink); stroke(22, '#d6a531');
        g.fillStyle = '#7d5313';
        for (let x = -58; x < 92; x += 17) { const k = hash(x); ell(x, morayWave(x, a) + (k - 0.5) * 9, 4.5, 3.2, k * 3); g.fill(); }
        const hy = morayWave(-84, a);
        ell(-86, hy, 16, 14); g.fillStyle = '#d6a531'; g.fill();
        g.beginPath(); g.moveTo(-104, hy + 1); g.lineTo(-84, hy + 4); g.lineTo(-101, hy + 9); g.closePath();
        g.fillStyle = '#7a1f2b'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = th.ink; g.stroke();
        eye(-86, hy - 6, 4.5);
      },
    };

    // ---- うんち ------------------------------------------------------------
    const swirl = () => {
      g.beginPath();
      g.moveTo(-18, 22);
      g.bezierCurveTo(-34, 22, -34, 4, -21, 3);
      g.bezierCurveTo(-29, -8, -20, -15, -13, -14);
      g.bezierCurveTo(-15, -24, -2, -22, 1, -33);
      g.bezierCurveTo(13, -29, 16, -20, 12, -14);
      g.bezierCurveTo(23, -13, 26, -3, 20, 3);
      g.bezierCurveTo(34, 5, 33, 22, 18, 22);
      g.closePath();
    };
    const shape = (fill, width, points) => {   // [x, y] または [制御x, 制御y, x, y]
      g.beginPath();
      points.forEach((p, i) => (i === 0 ? g.moveTo(...p) : p.length === 2 ? g.lineTo(...p) : g.quadraticCurveTo(...p)));
      g.closePath(); paint(fill, width);
    };
    const cross = (x, y, r = 4) => {
      g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r);
      g.strokeStyle = th.ink; g.lineWidth = 3.5; g.lineCap = 'round'; g.stroke();
    };
    // 右向きの目。苦しいと細くなり、ミスすると×になる
    const lookEye = (x, y, r, mood) => {
      if (mood === 'miss') return cross(x, y, r * 0.75);
      ell(x, y, r, mood === 'low' ? r * 0.55 : r); paint('#fff', 4);
      ell(x + r * 0.25, y, r * 0.5, mood === 'low' ? r * 0.35 : r * 0.55); g.fillStyle = '#1c1008'; g.fill();
    };

    // 種類ごとに、back=体の後ろ、front=体の手前。体のぐるぐるは共通。
    // k は -1〜1 で動くひれの振り、flap はタップ直後に1から0へ減る
    const LOOKS = {
      normal: {
        back(k) {
          [[1, 12], [-1, 5]].forEach(([d, y]) =>
            shape('#ffcf3f', 4, [[-20, y], [-40, y - 5 + d * k * 7], [-38, y + 7 + d * k * 7]]));
        },
        front(k, flap, mood) {
          if (mood === 'miss') {
            cross(-3, -2); cross(14, -2);
            ell(6, 13, 5, 4); g.fillStyle = '#4a1608'; g.fill();
            return;
          }
          // 水中メガネ
          g.beginPath(); g.moveTo(-23, -4); g.lineTo(-8, -3); g.lineWidth = 5; g.strokeStyle = '#ff5d73'; g.stroke();
          g.beginPath(); g.roundRect(-10, -12, 33, 17, 8); g.lineWidth = 4; g.strokeStyle = '#ff5d73'; g.fillStyle = '#d9f6ff'; g.fill(); g.stroke();
          [-1, 14].forEach((x) => { ell(x, -3, 2.8, mood === 'low' ? 1.6 : 4); g.fillStyle = '#1c1008'; g.fill(); });
          if (mood === 'low') { ell(8, 13, 7, 5); g.fillStyle = '#ffb9a8'; g.fill(); }
          else { g.beginPath(); g.arc(8, 9, 5, 0.15, Math.PI - 0.15); g.closePath(); g.fillStyle = '#5a1a0a'; g.fill(); }
        },
      },
      fish: {
        back(k) {
          const w = k * 6;
          shape('#ff9a52', 4, [[-22, 9], [-34, -2, -47, -11 + w], [-41, 7 + w * 0.6], [-48, 25 + w], [-34, 20, -22, 13]]);
          shape('#ff9a52', 4, [[-8, -17], [-24, -28, -29, -16], [-25, -6, -20, -4]]);
        },
        front(k, flap, mood) {
          g.strokeStyle = 'rgba(255,214,165,.8)'; g.lineWidth = 2.2;   // うろこ
          [[-19, 13], [-11, 15], [-12, 1], [-5, -10]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4, -1.4, 1.4); g.stroke(); });
          shape('#ff9a52', 3.5, [[-3, 9], [-20, 8 + k * 5, -17, 19 + k * 5], [-5, 21, 0, 15]]);
          lookEye(12, -3, 7, mood);
          ell(25, 12, 4, mood === 'low' ? 6 : 4.5); paint('#ffb9a8', 3.5);
        },
      },
      bird: {
        back(k) {
          shape('#ffe9c2', 4, [[-20, 12], [-44, 1 + k * 3], [-39, 9 + k * 2], [-47, 13 + k * 2], [-37, 18], [-20, 19]]);
          [-3, 8].forEach((x) => {
            g.beginPath(); g.moveTo(x, 20); g.lineTo(x - 5, 30 + k * 2); g.moveTo(x - 5, 30 + k * 2); g.lineTo(x - 12, 30 + k * 2);
            g.lineWidth = 7; g.strokeStyle = th.ink; g.lineCap = 'round'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#ffb02e'; g.stroke();
          });
        },
        front(k, flap, mood) {
          shape('#ffb02e', 4, mood === 'miss' ? [[18, 3], [36, -2], [27, 8], [35, 16], [18, 13]] : [[18, 2], [30, 1, 39, 9], [28, 14, 18, 13]]);
          if (mood !== 'miss') { g.beginPath(); g.moveTo(20, 8); g.lineTo(35, 9); g.lineWidth = 2.5; g.strokeStyle = th.ink; g.stroke(); }
          lookEye(10, -5, 6.5, mood);
          const tip = lerp(k * 9, 26, flap);   // 翼。タップで大きく羽ばたく
          shape('#ffe9c2', 4, [[2, 3], [-12, -8 + tip * 0.5, -31, -12 + tip], [-25, -4 + tip], [-31, 1 + tip], [-21, 5 + tip * 0.8], [-22, 11 + tip * 0.6], [-6, 19, 2, 11]]);
        },
      },
      turtle: {
        back(k, flap, mood) {
          const skin = mood === 'miss' ? '#8fa08c' : '#6fc27a', s = lerp(k * 6, 12, flap);
          shape(skin, 4, [[-21, 14], [-33, 13, -41, 23 - k * 4], [-31, 28, -16, 21]]);
          shape(skin, 4, [[-26, 14], [-35, 14], [-27, 19]]);
          // 頭
          g.beginPath(); g.moveTo(16, 13); g.lineTo(32, 7); g.lineCap = 'round';
          g.lineWidth = 17; g.strokeStyle = th.ink; g.stroke(); g.lineWidth = 12; g.strokeStyle = skin; g.stroke();
          ell(36, 3, 13, 11); paint(skin, 4);
          ell(29, 8, 6, 5.5); g.fillStyle = skin; g.fill();
          lookEye(38, 0, 5, mood);
          g.beginPath(); g.moveTo(37, 9); g.quadraticCurveTo(42, mood === 'ok' ? 12 : 6, 46, 7); g.lineWidth = 2.5; g.strokeStyle = th.ink; g.stroke();
          shape(skin, 4, [[17, 17], [16, 30 + s, -3, 39 + s], [-6, 28 + s * 0.5, 2, 18]]);
        },
        front() {
          // こうらの模様
          g.strokeStyle = 'rgba(255,214,150,.75)'; g.lineWidth = 2.4; g.lineJoin = 'round';
          [[0, 13, 6], [-15, 13, 5], [15, 13, 5], [-8, -4, 5], [6, -4, 5], [0, -19, 4]].forEach(([x, y, r]) => {
            g.beginPath();
            for (let i = 0; i < 6; i++) g.lineTo(x + r * Math.cos(i * TAU / 6), y + r * Math.sin(i * TAU / 6));
            g.closePath(); g.stroke();
          });
        },
      },
    };

    // mood: 'ok' | 'low'(息が苦しい) | 'miss'
    function unchi(x, y, { kind = 'normal', t = 0, tilt = 0, squash = 0, mood = 'ok', size = 1 }) {
      const look = LOOKS[kind] || LOOKS.normal, k = Math.sin(t * 9);
      g.save();
      g.translate(x, y); g.rotate(tilt);
      g.scale(size * (1 - squash * 0.14), size * (1 + squash * 0.2));
      rim(swirl, 10);
      look.back(k, squash, mood);
      swirl();
      const blue = mood === 'low' ? 0.5 + 0.5 * Math.sin(t * 9) : 0;
      paint(mood === 'miss' ? '#8d7566' : blue > 0.5 ? '#7a6f96' : '#9a5a2b', 5);
      g.lineWidth = 3; g.strokeStyle = 'rgba(60,28,8,.4)'; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-12, -12); g.quadraticCurveTo(0, -7, 11, -14); g.moveTo(-20, 5); g.quadraticCurveTo(0, 13, 20, 4); g.stroke();
      g.beginPath(); g.moveTo(-23, 11); g.quadraticCurveTo(-24, 15, -20, 17); g.moveTo(-16, -7); g.lineTo(-18, -3);
      g.strokeStyle = 'rgba(255,225,190,.65)'; g.stroke();
      look.front(k, squash, mood);
      g.restore();
    }

    // 設定画面の見本
    function preview(target, kind) {
      const sea = g, theme = th;
      target.width = 220; target.height = 160;
      g = target.getContext('2d'); th = THEMES.noon;
      unchi(110, 78, { kind, size: 1.9 });
      g = sea; th = theme;
    }

    // ---- 背景 --------------------------------------------------------------
    function sky(t, cam) {
      const top = -oy;
      g.fillStyle = grad(top, C.SURFACE, th.sky); g.fillRect(0, top, W, C.SURFACE + 12 - top);
      const h = C.SURFACE - top;
      if (th.stars) {
        g.fillStyle = '#fff';
        for (let i = 0; i < 50; i++) {
          g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + i);
          const r = 0.8 + hash(i + 9) * 1.3; ell(hash(i) * W, top + hash(i + 50) * h * 0.85, r, r); g.fill();
        }
        g.globalAlpha = 1;
      }
      if (th.orb) {
        const r = Math.min(34, 20 + h * 0.06), x = W * 0.78, y = top + h * th.orbY;
        g.fillStyle = th.orb; g.globalAlpha = 0.25; ell(x, y, r * 1.6, r * 1.6); g.fill();
        g.globalAlpha = 1; ell(x, y, r, r); g.fill();
        if (th.stars) { ell(x - r * 0.42, y - r * 0.2, r * 0.85, r * 0.85); g.fillStyle = '#1c2358'; g.fill(); }
      }
      g.fillStyle = th.cloud; g.globalAlpha = 0.85;
      const span = W + 300;
      for (let i = 0; i < 5; i++) {
        const x = span - ((cam * 0.06 + t * 4 + i * span / 5 + hash(i) * 90) % span) - 150;
        const y = top + h * (0.2 + 0.5 * hash(i + 20)), s = Math.min(1.1, 0.45 + h / 500);
        g.beginPath(); g.ellipse(x, y, 46 * s, 11 * s, 0, 0, TAU); g.ellipse(x - 12 * s, y - 9 * s, 20 * s, 15 * s, 0, 0, TAU); g.ellipse(x + 14 * s, y - 6 * s, 16 * s, 11 * s, 0, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }

    const waveY = (x, t) => C.SURFACE + 4 * Math.sin(x * 0.021 + t * 1.6) + 2 * Math.sin(x * 0.05 - t * 2.1);
    function wavePath(cam, t) {
      g.beginPath();
      for (let x = 0; x <= W + 12; x += 12) g.lineTo(x, waveY(x + cam, t));
    }

    function hills(cam, depth, color, base, amp) {
      g.beginPath(); g.moveTo(0, C.H + VH);
      for (let x = 0; x <= W + 16; x += 16) {
        const u = x + cam * depth;
        g.lineTo(x, base - amp * (0.5 + 0.3 * Math.sin(u * 0.006) + 0.2 * Math.sin(u * 0.017 + 1)));
      }
      g.lineTo(W + 16, C.H + VH); g.closePath(); g.fillStyle = color; g.fill();
    }

    function water(t, cam) {
      wavePath(cam, t); g.lineTo(W + 12, C.H + VH); g.lineTo(0, C.H + VH); g.closePath();
      g.fillStyle = grad(C.SURFACE, C.FLOOR + 40, th.water); g.fill();
      if (th.beam) {
        g.fillStyle = grad(C.SURFACE, 430, ['#ffffff', 'rgba(255,255,255,0)']);
        for (let i = 0; i < 6; i++) {
          const x = ((i * 260 - cam * 0.15) % (W + 500) + W + 500) % (W + 500) - 150, w = 40 + hash(i) * 60;
          g.globalAlpha = th.beam * (0.6 + 0.4 * Math.sin(t * 0.8 + i * 2));
          g.beginPath(); g.moveTo(x, C.SURFACE + 8); g.lineTo(x + w, C.SURFACE + 8); g.lineTo(x + w - 110, 430); g.lineTo(x - 170, 430); g.fill();
        }
        g.globalAlpha = 1;
      }
      hills(cam, 0.18, th.hill[0], 500, 190);
      hills(cam, 0.36, th.hill[1], 520, 110);
      for (let i = 0; i < 26; i++) {   // 泡やプランクトン
        const span = W + 60, x = (((hash(i) * span - cam * (0.3 + hash(i + 7) * 0.4)) % span) + span) % span - 30;
        const y = C.FLOOR - ((hash(i + 40) * 420 + t * (8 + hash(i) * 16)) % 415), r = 1.5 + hash(i + 3) * 3;
        ell(x, y, r, r);
        if (th.glow) { g.fillStyle = th.glow; g.globalAlpha = 0.25 + 0.3 * Math.sin(t * 2 + i); g.globalAlpha = Math.max(0.05, g.globalAlpha); g.fill(); }
        else { g.strokeStyle = '#fff'; g.globalAlpha = 0.45; g.lineWidth = 1.3; g.stroke(); }
      }
      g.globalAlpha = 1;
    }

    // ---- 地形 --------------------------------------------------------------
    function ground(world, cam) {
      const bottom = VH - oy + 10;
      const pits = world.pits.filter((p) => p.x - cam < W + 60 && p.x + p.w - cam > -60);
      const slab = (inset) => {
        g.beginPath();
        let x = -40;
        for (const p of pits) {
          const a = p.x - cam, b = a + p.w;
          if (a > x) {
            g.moveTo(x, C.FLOOR + inset); g.lineTo(a - 8, C.FLOOR + inset); g.quadraticCurveTo(a, C.FLOOR + inset, a, C.FLOOR + inset + 12);
            g.lineTo(a - 10, bottom); g.lineTo(x, bottom); g.closePath();
          }
          x = b;
        }
        if (x < W + 40) {
          g.moveTo(x, C.FLOOR + inset + 12); g.quadraticCurveTo(x, C.FLOOR + inset, x + 8, C.FLOOR + inset);
          g.lineTo(W + 40, C.FLOOR + inset); g.lineTo(W + 40, bottom); g.lineTo(x + 10, bottom); g.closePath();
        }
      };
      for (const p of pits) {
        g.fillStyle = grad(C.FLOOR, C.FLOOR + 110, ['rgba(0,8,25,.45)', 'rgba(0,4,14,.96)']);
        g.fillRect(p.x - cam - 12, C.FLOOR + 4, p.w + 24, bottom - C.FLOOR);
      }
      slab(0); g.fillStyle = grad(C.FLOOR, Math.max(C.H, bottom), th.sand); g.fill();
      g.lineWidth = 4; g.strokeStyle = th.ink; g.stroke();
      g.save(); slab(0); g.clip();   // 砂粒と、縦長画面で見える地層
      g.fillStyle = th.ink; g.globalAlpha = 0.16;
      for (let k = Math.floor(cam / 46); k * 46 < cam + W + 46; k++) {
        const x = k * 46 - cam;
        ell(x + hash(k) * 30, C.FLOOR + 16 + hash(k + 5) * 44, 3 + hash(k) * 3, 2); g.fill();
        ell(x + hash(k + 2) * 40, C.FLOOR + 90 + hash(k + 8) * 230, 7 + hash(k) * 9, 4 + hash(k + 1) * 4); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
    }

    function coral(c, x, t) {
      const colors = ['#ff7fa5', '#ffb347', '#b98cff', th.grass];
      g.save(); g.translate(x, C.FLOOR + 3); g.scale(c.s, c.s);
      if (th.lamp) g.globalAlpha = 0.75;
      g.lineCap = g.lineJoin = 'round';
      const path = () => {
        g.beginPath();
        if (c.kind === 0) { // 枝サンゴ
          g.moveTo(0, 0); g.lineTo(0, -44); g.moveTo(0, -14); g.quadraticCurveTo(-18, -18, -18, -38);
          g.moveTo(0, -22); g.quadraticCurveTo(16, -26, 17, -48);
        } else if (c.kind === 1) { // 指サンゴ
          [-16, -5, 6, 17].forEach((d, i) => { g.moveTo(d * 0.6, 0); g.lineTo(d, -18 - hash(c.seed * 90 + i) * 20); });
        } else { // 海藻
          [-10, 0, 10].forEach((d, i) => {
            const s = Math.sin(t * 1.6 + i + c.seed * 9) * 9, h = 40 + hash(c.seed * 50 + i) * 34;
            g.moveTo(d, 0); g.bezierCurveTo(d - 8 + s * 0.3, -h * 0.4, d + 9 + s * 0.6, -h * 0.7, d + s, -h);
          });
        }
      };
      const w = c.kind < 2 ? 10 : 6;
      path(); g.lineWidth = w + 5; g.strokeStyle = th.ink; g.stroke();
      g.lineWidth = w; g.strokeStyle = c.kind < 2 ? colors[Math.floor(c.seed * 3)] : colors[3]; g.stroke();
      g.restore();
    }

    function rock(world, r, cam) {
      g.beginPath();
      const a = r.x - r.w / 2, b = r.x + r.w / 2;
      g.moveTo(a - cam, C.FLOOR + 5);
      for (let i = 0; i <= 14; i++) {
        const d = Math.abs(i / 7 - 1), k = 1 - d;
        g.lineTo(lerp(a, b, i / 14) - cam, C.FLOOR + 2 - r.h * k * k * (3 - 2 * k));
      }
      g.lineTo(b - cam, C.FLOOR + 5); g.closePath(); paint(th.rock[0], 5);
      g.beginPath(); g.moveTo(r.x - cam - r.w * 0.08, C.FLOOR - r.h * 0.72); g.lineTo(r.x - cam + r.w * 0.04, C.FLOOR - r.h * 0.45); g.lineTo(r.x - cam - r.w * 0.03, C.FLOOR - r.h * 0.2);
      g.strokeStyle = th.rock[1]; g.lineWidth = 4; g.stroke();
    }

    function tunnel(world, tn, cam) {
      const a = tn.x - cam, b = a + tn.w;
      if (b < -60 || a > W + 60) return;
      const L = Math.max(a, -60), R = Math.min(b, W + 60);
      const under = (first) => {
        for (let x = R; x > L; x -= 14) g.lineTo(x, world.ceilAt(x + cam));
        if (first) g.lineTo(L, world.ceilAt(L + cam + 0.01));
      };
      g.save();   // トンネルの奥
      g.beginPath(); g.moveTo(L, C.FLOOR + 4); g.lineTo(R, C.FLOOR + 4); under(true); g.closePath();
      const shade = g.createLinearGradient(a, 0, b, 0), edge = Math.min(0.5, 260 / tn.w);
      shade.addColorStop(0, 'rgba(0,6,22,0)'); shade.addColorStop(edge, 'rgba(0,6,22,.36)');
      shade.addColorStop(1 - edge, 'rgba(0,6,22,.36)'); shade.addColorStop(1, 'rgba(0,6,22,0)');
      g.fillStyle = shade; g.fill(); g.restore();
      const topY = (x) => {
        const d = Math.min(x - a, b - x);
        return C.SURFACE - 40 - Math.min(24, d * 0.3) - 7 * hash(Math.round((x + cam) / 28));
      };
      g.beginPath();
      const s0 = Math.floor((L + cam) / 28) * 28 - cam;
      g.moveTo(L, Math.min(topY(L), world.ceilAt(L + cam + 0.01)));
      for (let x = s0 + 28; x < R; x += 28) g.lineTo(x, topY(x));
      g.lineTo(R, C.SURFACE - 40); under(true); g.closePath();
      paint(th.rock[0], 6);
      g.save(); g.clip();
      g.fillStyle = th.grass; // 上は島
      for (let k = Math.floor((L + cam) / 28); k * 28 - cam < R; k++) { ell(k * 28 - cam, C.SURFACE - 66, 22, 16 + hash(k) * 8); g.fill(); }
      g.fillStyle = th.rock[1];
      for (let k = Math.floor((L + cam) / 70); k * 70 - cam < R; k++) {
        ell(k * 70 - cam + hash(k) * 40, C.SURFACE + 8 + hash(k + 3) * 85, 16 + hash(k) * 12, 6 + hash(k + 1) * 6, 0.2); g.fill();
      }
      g.restore();
    }

    // ---- 1フレーム ---------------------------------------------------------
    function frame(s) {
      th = THEMES[s.theme] || THEMES.noon;
      const { world: w, t } = s;
      const cam = w.scroll - w.playerScreenX;
      g.setTransform(scale, 0, 0, scale, 0, oy * scale);
      if (s.shake) g.translate((hash(t * 60) - 0.5) * s.shake, (hash(t * 60 + 5) - 0.5) * s.shake);
      sky(t, cam);
      water(t, cam);

      const seen = (x, m) => x - cam > -m && x - cam < W + m;
      for (const c of w.corals) if (seen(c.x, 60)) coral(c, c.x - cam, t);
      for (const r of w.rocks) if (seen(r.x, 120)) rock(w, r, cam);
      ground(w, cam);
      for (const tn of w.tunnels) tunnel(w, tn, cam);

      for (const f of w.fish) {
        const p = w.fishPos(f, w.time);
        if (!seen(p.x, 180)) continue;
        g.save(); g.translate(p.x - cam, p.y);
        draw[f.kind](p.age);
        g.restore();
      }

      if (s.player) {
        for (const b of s.bubbles) {
          g.globalAlpha = clamp(b.life, 0, 1) * 0.8; g.lineWidth = 1.8; g.strokeStyle = '#fff';
          ell(b.x - cam, b.y, b.r, b.r); g.stroke();
        }
        g.globalAlpha = 1;
        const p = s.player;
        if (th.lamp) {
          const x = w.scroll - cam, q = g.createRadialGradient(x, p.y, 10, x, p.y, 190);
          q.addColorStop(0, 'rgba(255,244,190,.26)'); q.addColorStop(1, 'rgba(255,244,190,0)');
          g.fillStyle = q; g.fillRect(x - 190, p.y - 190, 380, 380);
        }
        unchi(w.scroll - cam, p.y, { t, kind: s.kind, ...p });
      }
      // 手前の水面
      wavePath(cam, t); g.lineWidth = 4; g.strokeStyle = th.line; g.globalAlpha = 0.75;
      g.save();
      const line = new Path2D(); line.rect(-20, -oy - 20, W + 40, VH + 40);
      for (const tn of w.tunnels) if (tn.x - cam < W && tn.x + tn.w > cam) line.rect(tn.x - cam + 2, -oy - 20, tn.w - 4, VH + 40);
      g.clip(line, 'evenodd');
      wavePath(cam, t); g.stroke(); g.restore(); g.globalAlpha = 1;
      // 穴の暗がり（落ちたうんちを隠す）
      for (const p of w.pits) if (seen(p.x, p.w + 60)) {
        g.fillStyle = grad(C.FLOOR + 30, C.FLOOR + 110, ['rgba(0,4,14,0)', 'rgba(0,4,14,.96)']);
        g.fillRect(p.x - cam + 2, C.FLOOR + 30, p.w - 4, VH);
      }
    }

    return { resize, frame, preview };
  }

  window.Unchi.Renderer = Renderer;
})();
