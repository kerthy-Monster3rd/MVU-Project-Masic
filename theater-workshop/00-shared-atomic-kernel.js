/* ==================== L1 · SHARED ATOMIC KERNEL (v10.2.3-shared-atomic) ==================== */
/* 通用共享像素与原子开发内核：零战斗武器耦合，供 01_combat / 02_character / 03_check / 04_loot_lvup / 05_vignette 共同复用 */

const MONO_KERNEL = (() => {
const KERNEL_VER = '10.2.3-shared-atomic';
let _hostWin = (() => {
  try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
  try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
  return typeof window !== 'undefined' ? window : globalThis;
})();
let _hostDoc = (() => {
  try { if (_hostWin && _hostWin.document) return _hostWin.document; } catch (_) {}
  return typeof document !== 'undefined' ? document : null;
})();
function setHostWindow(w) { if (w) { _hostWin = w; _hostDoc = w.document || _hostDoc; } }

const PALETTES = {
  octopath_hd2d: {
    name: 'HD-2D 全彩',
    mode: 'hd2d',
    isFullColor: true,
    K0: '#1c1824', K1: '#2f293c', K2: '#8e869c', K3: '#fff7e8',
    RED:    { core: '#fff4cf', hi: '#ffae52', mid: '#e04832', dark: '#752236', rim: '#3b1525' },
    GOLD:   { core: '#fff9df', hi: '#ffd566', mid: '#d4902c', dark: '#78481d', rim: '#3b2416' },
    CYAN:   { core: '#e8fbff', hi: '#7de3f4', mid: '#358fc4', dark: '#1f4478', rim: '#152548' },
    GREEN:  { core: '#ecffcf', hi: '#78e07c', mid: '#2da665', dark: '#1c5742', rim: '#132d2b' },
    VIOLET: { core: '#f6dfff', hi: '#cc7af0', mid: '#8744b8', dark: '#452269', rim: '#23143c' },
    hd2d: {
      outline: '#241b2f',
      shadowCool: '#1a1a32',
      shadowWarm: '#2a1d26',
      vignette: '#121024',
      atmo: {
        night: {
          sky: ['#0f152c', '#182242', '#233056', '#303f66'],
          far: '#253152', farNear: '#1d2742', mid: '#182138', midHi: '#2e3e63',
          mist: '#394b75', shaft: '#b8d4ff', shaftAlpha: 0.08,
          warmCore: '#fff1c4', warmHi: '#ffb94d', warmGlow: '#d96f2b',
          groundFar: '#26304a', groundMid: '#1f273d', groundNear: '#171d2f', groundLine: '#323f5e',
          trimBg: '#121626', trimHi: '#42527a', moteA: '#ffd275', moteB: '#9ec4ff'
        },
        war: {
          sky: ['#141526', '#241d33', '#3e2336', '#612d38'],
          far: '#342338', farNear: '#271b2d', mid: '#1e1726', midHi: '#4b2a38',
          mist: '#6b353c', shaft: '#ff9b5e', shaftAlpha: 0.09,
          warmCore: '#fff0c2', warmHi: '#ff9d3b', warmGlow: '#cc4524',
          groundFar: '#332433', groundMid: '#261c29', groundNear: '#1b141f', groundLine: '#4a313c',
          trimBg: '#16111c', trimHi: '#753f44', moteA: '#ff9442', moteB: '#ffd87a'
        },
        day: {
          sky: ['#4d84bf', '#75acd9', '#aad2ea', '#dde8e4'],
          far: '#82a7c4', farNear: '#678aa8', mid: '#4b687f', midHi: '#7d9db0',
          mist: '#d7e4df', shaft: '#fff2c4', shaftAlpha: 0.11,
          warmCore: '#fffbe6', warmHi: '#ffe08a', warmGlow: '#e3b868',
          groundFar: '#7d8c78', groundMid: '#687865', groundNear: '#4d5d4e', groundLine: '#8fa18a',
          trimBg: '#39443e', trimHi: '#9fb09c', moteA: '#fff5cc', moteB: '#d8f0ff'
        },
        dusk: {
          sky: ['#2d3861', '#5c4b70', '#b36b59', '#e0a268'],
          far: '#6b536e', farNear: '#513d59', mid: '#3b2e47', midHi: '#7d5764',
          mist: '#cc8f6e', shaft: '#ffd48a', shaftAlpha: 0.10,
          warmCore: '#fff3cc', warmHi: '#ffb95e', warmGlow: '#cf6f3e',
          groundFar: '#634d56', groundMid: '#4f3d48', groundNear: '#392c38', groundLine: '#7d6266',
          trimBg: '#281f2b', trimHi: '#a37b73', moteA: '#ffcf7d', moteB: '#f2a488'
        }
      },
      standee: {
        heroWood:    { rim: '#2a1b16', side: '#4a2e20', sideHi: '#7a4f34', base: '#593826', baseHi: '#996a46', frameHi: '#f0c46c', frameMid: '#b57b36', frameDark: '#5e3c22', slotTop: '#242038', slotBot: '#191629', rivet: '#fff3cc' },
        allySilver:  { rim: '#1d2438', side: '#3c4863', sideHi: '#7484a6', base: '#4a5773', baseHi: '#98a9c9', frameHi: '#e8f1ff', frameMid: '#8fa4c7', frameDark: '#475675', slotTop: '#202b45', slotBot: '#161e33', rivet: '#ffffff' },
        foeObsidian: { rim: '#1a1424', side: '#2c2238', sideHi: '#55446b', base: '#332842', baseHi: '#6b4861', frameHi: '#d9707c', frameMid: '#853c4c', frameDark: '#422334', slotTop: '#251a30', slotBot: '#171121', rivet: '#ffacb3' }
      }
    }
  },
  classic_mono: {
    name: '黑白版画',
    mode: 'mono',
    K0: '#08090c', K1: '#1e222a', K2: '#6b7280', K3: '#ecefe9',
    RED:    { hi: '#ffd8dc', mid: '#d93848', dark: '#6e1824' },
    GOLD:   { hi: '#fff3c4', mid: '#d9a441', dark: '#734c18' },
    CYAN:   { hi: '#d6f5ff', mid: '#3ab4d6', dark: '#174e66' },
    GREEN:  { hi: '#d6ffe4', mid: '#32b874', dark: '#165736' },
    VIOLET: { hi: '#edd9ff', mid: '#9b6be0', dark: '#462573' }
  },
  warm_ink: {
    name: '暖纸暗墨',
    mode: 'mono',
    K0: '#0d0b09', K1: '#26201a', K2: '#7c7063', K3: '#f2ece1',
    RED:    { hi: '#ffd6d0', mid: '#cf3c3c', dark: '#691b1b' },
    GOLD:   { hi: '#fff0bd', mid: '#d49a35', dark: '#6e4914' },
    CYAN:   { hi: '#d4f1f7', mid: '#3a9eb8', dark: '#184a59' },
    GREEN:  { hi: '#d9f5dc', mid: '#45a665', dark: '#1c4f2e' },
    VIOLET: { hi: '#ebd6f7', mid: '#8e63c9', dark: '#432569' }
  },
  gb_slate: {
    name: '冷灰掌机',
    mode: 'mono',
    K0: '#070a0d', K1: '#1a232b', K2: '#5f707d', K3: '#e4edf0',
    RED:    { hi: '#ffd8de', mid: '#d93d54', dark: '#6b1a29' },
    GOLD:   { hi: '#fff4c7', mid: '#d6a944', dark: '#6e5018' },
    CYAN:   { hi: '#d4f6ff', mid: '#39b8d9', dark: '#165266' },
    GREEN:  { hi: '#d4ffe8', mid: '#2db57c', dark: '#135439' },
    VIOLET: { hi: '#ebd9ff', mid: '#946ce0', dark: '#412770' }
  }
};

const prefs = { paletteId: 'octopath_hd2d', perfTier: 'retro', get fpsTier() { return this.perfTier; }, set fpsTier(v) { this.perfTier = v; }, enableFrameBreak: true, enableInvertFlash: false, tickerStyle: 'tactical', playbackSpeed: 1.0 };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
const easeInQuad = (t) => { const x = clamp(t, 0, 1); return x * x; };
const easeOutQuad = (t) => { const x = clamp(t, 0, 1); return 1 - (1 - x) * (1 - x); };
const easeOutCubic = (t) => { const x = clamp(t, 0, 1); return 1 - Math.pow(1 - x, 3); };
const easeOutExpo = (t) => { const x = clamp(t, 0, 1); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); };

function hash32(str) { let h = 2166136261; const s = String(str || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function makeRng(seed) { let x = (seed >>> 0) || 0x9e3779b9; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
function mixHex(hexA, hexB, t) {
  const p = (h) => { const s = String(h || '').replace('#', ''); return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]; };
  const a = p(hexA), b = p(hexB), k = clamp(t, 0, 1), hex2 = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${hex2(a[0] + (b[0] - a[0]) * k)}${hex2(a[1] + (b[1] - a[1]) * k)}${hex2(a[2] + (b[2] - a[2]) * k)}`;
}
const CUSTOM_PALETTES = new Map();
function isFullColorPal(pal, paletteId) {
  if (pal && pal.mode === 'mono') return false;
  if (pal && (pal.isFullColor || pal.mode === 'hd2d' || Boolean(pal.hd2d))) return true;
  const id = paletteId || prefs.paletteId;
  const base = CUSTOM_PALETTES.get(id) || PALETTES[id];
  return Boolean(base && (base.isFullColor || base.mode === 'hd2d' || base.hd2d));
}
function registerPalette(id, palObj) {
  if (!id || !isObj(palObj)) return false;
  const key = String(id);
  const builtin = PALETTES[key];
  // 保护内置全彩 HD-2D 皮肤不被未携带 hd2d/mode 的旧版前端脚本降级覆盖
  if (builtin && builtin.isFullColor && !palObj.overrideMode && !palObj.hd2d && palObj.mode !== 'mono') {
    CUSTOM_PALETTES.set(key, {
      ...builtin,
      name: palObj.name ? builtin.name : builtin.name,
      hd2d: builtin.hd2d
    });
    return true;
  }
  CUSTOM_PALETTES.set(key, palObj);
  return true;
}
function getPal(overrideId) { const id = overrideId || prefs.paletteId; return CUSTOM_PALETTES.get(id) || PALETTES[id] || PALETTES.octopath_hd2d; }
function getTone(pal, key) { return pal[key] || pal.GOLD; }
function createOffscreen(w, h) {
  if (!_hostDoc) return null;
  const c = _hostDoc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c;
}
function releaseCanvas(c) { if (!c) return; try { c.width = 0; c.height = 0; } catch (_) {} }

const BAYER_4X4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const PAT_CV_CACHE = new Map();
let CTX_PAT_CACHE = new WeakMap();
function clearPatternCache() { for (const cv of PAT_CV_CACHE.values()) releaseCanvas(cv); PAT_CV_CACHE.clear(); CTX_PAT_CACHE = new WeakMap(); releaseCanvas(rimBufA); releaseCanvas(rimBufB); rimBufA = null; rimBufB = null; }
function getPattern(ctx, key, buildCv) {
  let ctxMap = CTX_PAT_CACHE.get(ctx);
  if (ctxMap && ctxMap.has(key)) return ctxMap.get(key);
  let cv = PAT_CV_CACHE.get(key);
  if (!cv) { if (PAT_CV_CACHE.size > 180) clearPatternCache(); cv = buildCv(); if (!cv) return null; PAT_CV_CACHE.set(key, cv); }
  if (!ctxMap) { ctxMap = new Map(); CTX_PAT_CACHE.set(ctx, ctxMap); }
  const pat = ctx.createPattern(cv, 'repeat');
  if (pat) ctxMap.set(key, pat);
  return pat;
}
function fillBayer(ctx, x, y, w, h, level, colorHex) {
  const iw = Math.round(w), ih = Math.round(h);
  if (iw <= 0 || ih <= 0 || level <= 0) return;
  if (level >= 16) { ctx.fillStyle = colorHex; ctx.fillRect(Math.round(x), Math.round(y), iw, ih); return; }
  const lv = clamp(Math.round(level), 1, 15);
  const pat = getPattern(ctx, `b|${lv}|${colorHex}`, () => {
    const cv = createOffscreen(4, 4); if (!cv) return null;
    const p = cv.getContext('2d'); p.fillStyle = colorHex;
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) if (BAYER_4X4[py][px] < lv) p.fillRect(px, py, 1, 1);
    return cv;
  });
  if (pat) { ctx.fillStyle = pat; ctx.fillRect(Math.round(x), Math.round(y), iw, ih); }
}
function fillBayerBand(ctx, x, y, w, h, lvTop, lvBot, colorHex, bands = 5) {
  const ix = Math.round(x), iy = Math.round(y), iw = Math.round(w), ih = Math.round(h);
  if (iw <= 0 || ih <= 0) return;
  const cnt = Math.max(2, bands);
  for (let i = 0; i < cnt; i++) {
    const lv = Math.round(lvTop + (lvBot - lvTop) * (i / (cnt - 1))); if (lv <= 0) continue;
    const y0 = iy + Math.floor((i * ih) / cnt), y1 = iy + Math.floor(((i + 1) * ih) / cnt);
    fillBayer(ctx, ix, y0, iw, Math.max(1, y1 - y0), lv, colorHex);
  }
}
function fillHatch(ctx, x, y, w, h, step, colorHex, reverse = false) {
  const iw = Math.round(w), ih = Math.round(h);
  if (iw <= 0 || ih <= 0) return;
  const st = clamp(Math.round(step), 2, 8);
  const pat = getPattern(ctx, `h|${st}|${reverse ? 1 : 0}|${colorHex}`, () => {
    const cv = createOffscreen(st, st); if (!cv) return null;
    const p = cv.getContext('2d'); p.fillStyle = colorHex;
    for (let i = 0; i < st; i++) p.fillRect(reverse ? i : (st - 1 - i), i, 1, 1);
    return cv;
  });
  if (pat) { ctx.fillStyle = pat; ctx.fillRect(Math.round(x), Math.round(y), iw, ih); }
}

const GRID_POOL = new Map();
function acquireGrid(w, h) {
  const key = `${w}x${h}`; let buf = GRID_POOL.get(key);
  if (!buf) { buf = new Uint8Array(w * h); GRID_POOL.set(key, buf); } else buf.fill(0);
  return buf;
}
function renderGridRLE(vCtx, buf, gw, gh, ox, oy, flipX, lut, pal, opts = {}) {
  const rx = Math.round(ox), ry = Math.round(oy), ditherLv = typeof opts.ditherLv === 'number' ? opts.ditherLv : 16;
  const hitFlash = Boolean(opts.hitFlash), outline = opts.outline !== false;
  if (outline && ditherLv >= 16 && !hitFlash) {
    vCtx.fillStyle = pal.K0;
    for (let y = 0; y < gh; y++) {
      const rowOff = y * gw; let runStart = -1, runLen = 0;
      for (let sx = 0; sx < gw; sx++) {
        const x = flipX ? (gw - 1 - sx) : sx;
        let near = false;
        if (buf[rowOff + x] === 0) near = (y > 0 && buf[rowOff - gw + x] > 0) || (y + 1 < gh && buf[rowOff + gw + x] > 0) || (x > 0 && buf[rowOff + x - 1] > 0) || (x + 1 < gw && buf[rowOff + x + 1] > 0);
        if (near) { if (runLen === 0) runStart = sx; runLen++; }
        else if (runLen > 0) { vCtx.fillRect(rx + runStart, ry + y, runLen, 1); runLen = 0; }
      }
      if (runLen > 0) vCtx.fillRect(rx + runStart, ry + y, runLen, 1);
    }
  }
  for (let y = 0; y < gh; y++) {
    const py = ry + y, rowOff = y * gw, bRow = ditherLv < 16 ? BAYER_4X4[((py % 4) + 4) % 4] : null;
    let runCol = null, runStart = 0, runLen = 0;
    const flush = () => { if (runCol && runLen > 0) { vCtx.fillStyle = runCol; vCtx.fillRect(rx + runStart, py, runLen, 1); } runCol = null; runLen = 0; };
    for (let sx = 0; sx < gw; sx++) {
      const x = flipX ? (gw - 1 - sx) : sx, v = buf[rowOff + x]; let col = null;
      if (v !== 0) {
        if (ditherLv < 16) { if (bRow[((rx + sx) % 4 + 4) % 4] < ditherLv) col = ditherLv > 7 ? pal.K2 : pal.K1; }
        else col = hitFlash ? pal.K3 : (lut[v] || pal.K3);
      }
      if (col === runCol) { if (col) runLen++; } else { flush(); if (col) { runCol = col; runStart = sx; runLen = 1; } }
    }
    flush();
  }
}

function drawPxLine(ctx, x0, y0, x1, y1, colorHex, size = 1) {
  let ix0 = Math.round(x0), iy0 = Math.round(y0), ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0), dy = Math.abs(iy1 - iy0), sx = ix0 < ix1 ? 1 : -1, sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy; ctx.fillStyle = colorHex;
  while (true) {
    ctx.fillRect(ix0, iy0, size, size);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err; if (e2 > -dy) { err -= dy; ix0 += sx; } if (e2 < dx) { err += dx; iy0 += sy; }
  }
}
function drawJaggedLine(ctx, x0, y0, x1, y1, segments, jitter, seed, colorHex, size = 1) {
  const rng = makeRng(seed); let px = x0, py = y0;
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments, off = i === segments ? 0 : (rng() - 0.5) * 2 * jitter;
    const tx = Math.round(x0 + dx * t + nx * off), ty = Math.round(y0 + dy * t + ny * off);
    drawPxLine(ctx, px, py, tx, ty, colorHex, size); px = tx; py = ty;
  }
}
function drawPixelSpark(ctx, cx, cy, r, col, inkHex = null) {
  const x = Math.round(cx), y = Math.round(cy), rad = Math.max(1, Math.round(r));
  if (inkHex) { ctx.fillStyle = inkHex; ctx.fillRect(x - rad - 1, y - 1, rad * 2 + 3, 3); ctx.fillRect(x - 1, y - rad - 1, 3, rad * 2 + 3); }
  ctx.fillStyle = col; ctx.fillRect(x - rad, y, rad * 2 + 1, 1); ctx.fillRect(x, y - rad, 1, rad * 2 + 1);
  if (rad >= 3) ctx.fillRect(x - 1, y - 1, 3, 3);
}
function drawSolidDiamond(ctx, cx, cy, r, pal, hiCol, midCol, coreCol = null) {
  const ix = Math.round(cx), iy = Math.round(cy), rad = Math.max(1, Math.round(r));
  for (let dy = -rad; dy <= rad; dy++) {
    const sp = rad - Math.abs(dy);
    ctx.fillStyle = pal.K0; ctx.fillRect(ix - sp - 1, iy + dy, sp * 2 + 3, 1);
    ctx.fillStyle = (coreCol && Math.abs(dy) < rad * 0.5) ? coreCol : (dy <= 0 ? hiCol : (midCol || hiCol));
    ctx.fillRect(ix - sp, iy + dy, sp * 2 + 1, 1);
  }
}
function drawDitheredCloud(ctx, cx, cy, radius, density, colHi, colMid) {
  const r = Math.max(2, Math.round(radius)), r2 = r * r, icx = Math.round(cx), icy = Math.round(cy), keepLv = clamp(Math.round(density * 15), 0, 15);
  if (keepLv <= 1) return;
  const hiLv = keepLv * 0.45;
  for (let dy = -r; dy <= r; dy++) {
    const py = icy + dy, dy2 = dy * dy, bRow = BAYER_4X4[((py % 4) + 4) % 4];
    let runCol = null, runStart = 0, runLen = 0;
    const flush = () => { if (runCol && runLen > 0) { ctx.fillStyle = runCol; ctx.fillRect(runStart, py, runLen, 1); } runCol = null; runLen = 0; };
    for (let dx = -r; dx <= r; dx++) {
      let col = null;
      if (dx * dx + dy2 <= r2) { const bv = bRow[((icx + dx) % 4 + 4) % 4]; if (bv < keepLv) col = (dy < 0 && bv < hiLv) ? colHi : colMid; }
      if (col === runCol) { if (col) runLen++; } else { flush(); if (col) { runCol = col; runStart = icx + dx; runLen = 1; } }
    }
    flush();
  }
}

// === v7.8-ortho 零臃肿 1px 像素外轮廓亮框合成器（保持精致器型 + 暗底 100% 清晰，零 getImageData） ===
let rimBufA = null, rimBufB = null;
function drawWith1pxRim(vCtx, rimCol, drawFn) {
  const cv = vCtx && vCtx.canvas;
  if (!cv || !cv.width || !cv.height || !_hostDoc) {
    drawFn(vCtx);
    return;
  }
  const w = cv.width, h = cv.height;
  if (!rimBufA || rimBufA.width !== w || rimBufA.height !== h) {
    releaseCanvas(rimBufA); releaseCanvas(rimBufB);
    rimBufA = createOffscreen(w, h);
    rimBufB = createOffscreen(w, h);
  }
  if (!rimBufA || !rimBufB) { drawFn(vCtx); return; }
  const ctxA = rimBufA.getContext('2d'), ctxB = rimBufB.getContext('2d');
  if (!ctxA || !ctxB) { drawFn(vCtx); return; }
  ctxA.clearRect(0, 0, w, h);
  ctxA.imageSmoothingEnabled = false;
  drawFn(ctxA);
  // 生成纯色 1px 剪影亮框
  ctxB.globalCompositeOperation = 'source-over';
  ctxB.clearRect(0, 0, w, h);
  ctxB.imageSmoothingEnabled = false;
  ctxB.drawImage(rimBufA, 0, 0);
  ctxB.globalCompositeOperation = 'source-in';
  ctxB.fillStyle = rimCol;
  ctxB.fillRect(0, 0, w, h);
  ctxB.globalCompositeOperation = 'source-over';
  // 4 邻域 1px 精准扩边 + 居中贴回精致武器原体
  vCtx.drawImage(rimBufB, -1, 0);
  vCtx.drawImage(rimBufB, 1, 0);
  vCtx.drawImage(rimBufB, 0, -1);
  vCtx.drawImage(rimBufB, 0, 1);
  vCtx.drawImage(rimBufA, 0, 0);
}

// 0) 实体像素远程武器原型库（批次 2：支持 弓/弩/枪/杖 各 3 变体剪影）

function drawCenteredPxLine(ctx, x0, y0, x1, y1, colorHex, size = 1) {
  let ix0 = Math.round(x0), iy0 = Math.round(y0), ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0), dy = Math.abs(iy1 - iy0), sx = ix0 < ix1 ? 1 : -1, sy = iy0 < iy1 ? 1 : -1;
  const off = Math.floor(size / 2);
  let err = dx - dy; ctx.fillStyle = colorHex;
  while (true) {
    ctx.fillRect(ix0 - off, iy0 - off, size, size);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err; if (e2 > -dy) { err -= dy; ix0 += sx; } if (e2 < dx) { err += dx; iy0 += sy; }
  }
}

function drawShockRing(vCtx, cx, cy, maxRx, maxRy, prog, pal, tone) {
  if (prog <= 0 || prog >= 1) return;
  const p = easeOutExpo(prog), fade = 1 - prog, rx = Math.max(4, Math.round(maxRx * (0.25 + 0.75 * p))), ry = Math.max(2, Math.round(maxRy * (0.25 + 0.75 * p))), icx = Math.round(cx), icy = Math.round(cy);
  const steps = Math.max(20, Math.round((rx + ry) * 2.2)), bKeep = Math.round(fade * 16);
  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI * 2, px = Math.round(icx + Math.cos(ang) * rx), py = Math.round(icy + Math.sin(ang) * ry);
    if (BAYER_4X4[((py % 4) + 4) % 4][((px % 4) + 4) % 4] >= bKeep) continue;
    const isFront = Math.sin(ang) > 0;
    vCtx.fillStyle = pal.K0; vCtx.fillRect(px, py + 1, 2, 1);
    vCtx.fillStyle = (isFront && prog < 0.55) ? pal.K3 : (isFront ? tone.hi : tone.mid); vCtx.fillRect(px, py, isFront ? 2 : 1, 1);
  }
}

const WEAPON_ICONS_16 = {
  sword: ['............KKK.','...........KWWK.','..........KWHWK.','.........KWHWK..','........KWHWK...','.......KWHWK....','......KWHWK.....','.....KWHWK......','....KWHWK.......','..KKWHWK........','.KAAKKK.........','..KKAAK.........','..KAK.KK........','.KAK............','KHK.............','KK..............'],
  axe: ['................','.......KKKKKK...','......KWWWWWKK..','.....KWHHAAAAWK.','.....KWHAAAAWWK.','......KKKAAWWWK.','........KAKKKK..','.......KAK......','......KAK.......','.....KAK........','....KAK.........','...KAK..........','..KAK...........','.KAK............','KK..............','................'],
  spear: ['............KK..','...........KWWK.','..........KWHWK.','.........KWHWWK.','........KAAWWK..','........KKKAK...','.......KAK......','......KAK.......','.....KAK........','....KAK.........','...KAK..........','..KAK...........','.KAK............','KAK.............','KK..............','................'],
  hammer: ['................','.....KKKKKKKK...','....KWWWWWWWWK..','....KGGHHHHGGK..','....KGGAAAAGGK..','....KKKKKKKKKK..','.......KAK......','.......KAK......','.......KAK......','.......KAK......','.......KAK......','.......KAK......','.......KAK......','.......KHK......','.......KK.......','................'],
  bow: ['.....KKKK.......','....KAAWK.......','...KAK..WK......','..KAK....WK.....','.KAK.....WWK....','.KAK.....K.WK...','KAK......K..WK..','KAK......K..WHK.','KAK......K..WK..','.KAK.....K.WK...','.KAK.....WWK....','..KAK....WK.....','...KAK..WK......','....KAAWK.......','.....KKKK.......','................'],
  crossbow: ['................','......KKKK......','.....KAAWK......','....KAK.K.......','..KKKKKKKKKKKKK.','.KWWWWWWWWWWWHK.','..KKKGGGGKKKKKK.','....KAK.KGGK....','.....KAAWKGK....','......KKKKKK....','................','................','................','................','................','................'],
  gun: ['................','................','................','..KKKKKKKKKKKKK.','.KWWWWWWWWWWWHK.','.KGGGGGGGGGAAAK.','.KKKGGGGKKKKKKK.','...KGGGK.KAK....','..KGGGK..KK.....','..KGGK..........','.KGGK...........','.KAK............','.KK.............','................','................','................'],
  staff: ['.........KKKK...','........KHHHHK..','.......KHWAAWHK.','.......KWAWWAWK.','........KHHHHK..','........KKAAKK..','.......KAK..K...','......KAK.......','.....KAK........','....KAK.........','...KAK..........','..KAK...........','.KAK............','KAK.............','KK..............','................'],
  flask: ['......KKKK......','.....KWWWWK.....','......KGGK......','......KGGK......','.....KGGGGK.....','....KGWAAWGK....','...KGWAHHAWGK...','..KGWAHHHHWWGK..','..KGAAAAAAAAWK..','..KGAAAAAAAAWK..','..KGAAAHHAAAWK..','...KGAAAAAAWK...','....KGGGGGGK....','.....KKKKKK.....','................','................'],
  grenade: ['........KKK.....','.......KHHWK....','......KKAK......','....KKKKKKKK....','...KGGWWWWGGK...','..KGWWAAAAWWGK..','..KGWAHHHHWWGK..','..KGGWAAAAWGGK..','..KGGGGGGGGGGK..','..KGWWAAAAWWGK..','...KGAAAAAAWK...','....KGGGGGGK....','.....KKKKKK.....','................','................','................'],
  trap: ['................','................','................','....KKKKKKKK....','...KGGGGGGGGK...','..KGWWKAAKWWGK..','..KGWKAHHAKWGK..','.KGGWKAHHAKWGGK.','.KGGGGKAAKGGGGK.','.KKKKKKKKKKKKKK.','..KWWK....KWWK..','...KK......KK...','................','................','................','................'],
  shield: ['................','..KKKKKKKKKKKK..','.KWWWWWWWWWWWWK.','.KWAAAAAAAAAWWK.','.KWAHHHHHHHHWWK.','.KWAHWWWWWWHWWK.','.KWAHWAAAWWHWWK.','..KWAHWWWHWWWK..','..KWAHHHHHWWWK..','...KWAHHHWWWK...','....KWAAAWWK....','.....KWAWWK.....','......KWWK......','.......KK.......','................','................'],
  relic: ['.....KKKKKK.....','....KWWWWWWK....','...KWAAAAAAWK...','..KWAHHHHHHAWK..','..KWAHWWWWHAAK..','..KWAHWAAWHAAK..','..KWAHWWWWHAAK..','..KWAHHHHHHAWK..','...KWAAAAAAWK...','....KWWWWWWK....','.....KKAAKK.....','....KAAAAAAK....','...KWWWWWWWWK...','....KKKKKKKK....','................','................']
};
function classifyWeaponIcon(name, desc, mode) {
  const full = `${name || ''} ${desc || ''}`;
  if (mode === 'field_deploy') return /地雷|绊雷|陷阱|捕兽/.test(full) ? 'trap' : 'grenade';
  if (mode === 'self_apply') return /盾|甲/.test(full) ? 'shield' : 'flask';
  if (/弩/.test(full)) return 'crossbow';
  if (/弓|箭/.test(full)) return 'bow';
  if (/手雷|炸弹|燃烧瓶|烟雾|闪光/.test(full)) return 'grenade';
  if (/霰弹|步枪|手枪|左轮|机枪|狙击|火枪|枪管|火器/.test(full)) return 'gun';
  if (/法杖|魔杖|权杖|法典|圣徽/.test(full)) return 'staff';
  if (/长矛|战矛|长枪|骑枪|长戟|标枪|矛|戟/.test(full)) return 'spear';
  if (/战斧|巨斧|斧|镰/.test(full)) return 'axe';
  if (/战锤|重锤|锤|槌|棍|棒/.test(full)) return 'hammer';
  if (/剑|刀|刃|匕首/.test(full)) return 'sword';
  if (/盾/.test(full)) return 'shield';
  return 'relic';
}
function drawMatrix16(ctx, iconKey, x, y, pal, tone, scale = 1) {
  const mat = WEAPON_ICONS_16[iconKey] || WEAPON_ICONS_16.relic;
  const cmap = { K: pal.K0, W: pal.K3, G: pal.K2, A: tone.mid, H: tone.hi };
  const s = Math.max(1, Math.round(scale)), ix = Math.round(x), iy = Math.round(y);
  for (let r = 0; r < mat.length; r++) {
    const row = mat[r];
    for (let c = 0; c < row.length; c++) { const col = cmap[row[c]]; if (col) { ctx.fillStyle = col; ctx.fillRect(ix + c * s, iy + r * s, s, s); } }
  }
}
function drawComicText(ctx, text, x, y, fillCol, outlineCol, align = 'center', font = '800 10px "JetBrains Mono","PingFang SC",monospace', strokePx = 2.6, maxW = null) {
  if (!text) return;
  ctx.save(); ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = outlineCol; ctx.lineWidth = strokePx;
  if (maxW) { ctx.strokeText(text, x, y, maxW); ctx.fillStyle = fillCol; ctx.fillText(text, x, y, maxW); }
  else { ctx.strokeText(text, x, y); ctx.fillStyle = fillCol; ctx.fillText(text, x, y); }
  ctx.restore();
}
function drawCornerBadge(ctx, text, pal, tone, maxW = null) {
  if (!text) return;
  ctx.save(); ctx.font = '800 8.5px "JetBrains Mono",monospace';
  let displayTxt = String(text);
  const hasCap = typeof maxW === 'number' && Number.isFinite(maxW) && maxW >= 24;
  const maxTextW = hasCap ? Math.max(12, Math.floor(maxW - 8)) : null;
  let measuredW = Math.ceil(ctx.measureText(displayTxt).width);
  if (maxTextW !== null && measuredW > maxTextW) {
    let lo = 1, hi = displayTxt.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(displayTxt.slice(0, mid) + '…').width <= maxTextW) lo = mid;
      else hi = mid - 1;
    }
    displayTxt = displayTxt.slice(0, Math.max(1, lo)) + '…';
    measuredW = Math.min(maxTextW, Math.ceil(ctx.measureText(displayTxt).width));
  }
  const tw = hasCap ? Math.min(Math.floor(maxW), measuredW + 8) : (measuredW + 8);
  const fullCol = isFullColorPal(pal);
  if (fullCol) {
    const hw = pal.hd2d && pal.hd2d.standee && pal.hd2d.standee.heroWood;
    const frameCol = (hw && hw.frameMid) || (tone ? tone.mid : pal.GOLD.mid);
    const rivetCol = (hw && hw.rivet) || pal.GOLD.hi;
    ctx.fillStyle = 'rgba(18,16,34,0.86)'; ctx.fillRect(4, 4, tw, 12);
    ctx.fillStyle = tone ? tone.mid : frameCol; ctx.fillRect(4, 4, 2, 12);
    ctx.strokeStyle = frameCol; ctx.lineWidth = 1; ctx.strokeRect(4.5, 4.5, tw - 1, 11);
    ctx.fillStyle = rivetCol;
    ctx.fillRect(4, 4, 1, 1); ctx.fillRect(4 + tw - 1, 4, 1, 1);
    ctx.fillRect(4, 15, 1, 1); ctx.fillRect(4 + tw - 1, 15, 1, 1);
    ctx.fillStyle = pal.K3; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  } else {
    ctx.fillStyle = pal.K0; ctx.fillRect(4, 4, tw, 12);
    ctx.strokeStyle = tone ? tone.mid : pal.K2; ctx.lineWidth = 1; ctx.strokeRect(4.5, 4.5, tw - 1, 11);
    ctx.fillStyle = tone ? tone.hi : pal.K3; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  }
  if (maxTextW !== null) ctx.fillText(displayTxt, 8, 10.5, maxTextW);
  else ctx.fillText(displayTxt, 8, 10.5);
  ctx.restore();
}

// === 原生像素点阵字库（低分 vCtx 绘制，2x 整数放大，零廉价矢量飘字与零 Emoji） ===
const PX_GLYPH_5 = {
  '0':['111','101','101','101','111'], '1':['010','110','010','010','111'],
  '2':['111','001','111','100','111'], '3':['111','001','111','001','111'],
  '4':['101','101','111','001','001'], '5':['111','100','111','001','111'],
  '6':['111','100','111','101','111'], '7':['111','001','001','010','010'],
  '8':['111','101','111','101','111'], '9':['111','101','111','001','111'],
  '-':['000','000','111','000','000'], '+':['000','010','111','010','000'],
  'X':['000','101','010','101','000'], '!':['010','010','010','000','010'],
  'A':['010','101','111','101','101'], 'B':['110','101','110','101','110'],
  'C':['111','100','100','100','111'], 'D':['110','101','101','101','110'],
  'E':['111','100','110','100','111'], 'F':['111','100','110','100','100'],
  'G':['111','100','101','101','111'], 'H':['101','101','111','101','101'],
  'I':['111','010','010','010','111'], 'K':['101','101','110','101','101'],
  'L':['100','100','100','100','111'], 'M':['101','111','111','101','101'],
  'N':['111','101','101','101','101'], 'O':['111','101','101','101','111'],
  'P':['111','101','111','100','100'], 'R':['110','101','110','101','101'],
  'S':['111','100','111','001','111'], 'T':['111','010','010','010','010'],
  'U':['101','101','101','101','111'], 'V':['101','101','101','101','010'],
  'W':['101','101','111','111','101'], ' ':['00','00','00','00','00']
};
const PX_ICON_5 = {
  crit:   ['00100','01110','11111','01110','00100'],
  heal:   ['00100','00100','11111','00100','00100'],
  shield: ['11111','11111','11111','01110','00100'],
  true_d: ['00100','01010','10101','01010','00100'],
  cc:     ['11111','10001','10101','10001','11111'],
  warp:   ['10101','01010','10101','01010','10101'],
  ko:     ['10001','01010','00100','01010','10001']
};
function drawPixelIcon5(vCtx, iconKey, x, y, hiCol, midCol, inkCol) {
  const mat = PX_ICON_5[iconKey]; if (!mat) return;
  const ix = Math.round(x), iy = Math.round(y);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (mat[r][c] === '1') {
    vCtx.fillStyle = inkCol;
    vCtx.fillRect(ix + c - 1, iy + r, 3, 1); vCtx.fillRect(ix + c, iy + r - 1, 1, 3);
  }
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (mat[r][c] === '1') {
    vCtx.fillStyle = r <= 1 ? hiCol : midCol;
    vCtx.fillRect(ix + c, iy + r, 1, 1);
  }
}
function measurePixelText(text, scale = 1) {
  const s = String(text || '').toUpperCase(); let w = 0;
  for (let i = 0; i < s.length; i++) { const g = PX_GLYPH_5[s[i]]; w += (g ? g[0].length : 3) * scale + scale; }
  return Math.max(0, w - scale);
}
function drawPixelText(vCtx, text, cx, cy, hiCol, midCol, inkCol, scale = 1, align = 'center') {
  const s = String(text || '').toUpperCase(), sc = Math.max(1, Math.round(scale));
  const totalW = measurePixelText(s, sc);
  let curX = align === 'left' ? Math.round(cx) : (align === 'right' ? Math.round(cx - totalW) : Math.round(cx - totalW / 2));
  const topY = Math.round(cy - (5 * sc) / 2);
  vCtx.fillStyle = inkCol;
  let ox = curX;
  for (let i = 0; i < s.length; i++) {
    const g = PX_GLYPH_5[s[i]]; if (!g) { ox += 4 * sc; continue; }
    for (let r = 0; r < 5; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') {
      const px = ox + c * sc, py = topY + r * sc;
      vCtx.fillRect(px - 1, py, sc + 2, sc);
      vCtx.fillRect(px, py - 1, sc, sc + 2);
      vCtx.fillRect(px + 1, py + 1, sc, sc);
    }
    ox += (g[0].length + 1) * sc;
  }
  ox = curX;
  for (let i = 0; i < s.length; i++) {
    const g = PX_GLYPH_5[s[i]]; if (!g) { ox += 4 * sc; continue; }
    for (let r = 0; r < 5; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') {
      vCtx.fillStyle = r <= 1 ? hiCol : midCol;
      vCtx.fillRect(ox + c * sc, topY + r * sc, sc, sc);
    }
    ox += (g[0].length + 1) * sc;
  }
}
function drawPixelSeal(vCtx, label, cx, cy, prog, pal, tone) {
  if (prog <= 0) return;
  const p = clamp(prog, 0, 1);
  const tw = measurePixelText(label, 1) + 10, th = 11;
  const bx = Math.round(cx - tw / 2), by = Math.round(cy - th / 2 - (1 - easeOutCubic(Math.min(1, p * 2.5))) * 4);
  vCtx.fillStyle = pal.K0; vCtx.fillRect(bx - 1, by - 1, tw + 2, th + 2);
  vCtx.fillStyle = pal.K1; vCtx.fillRect(bx, by, tw, th);
  vCtx.fillStyle = tone.mid; vCtx.fillRect(bx, by, tw, 1); vCtx.fillRect(bx, by + th - 1, tw, 1);
  vCtx.fillRect(bx, by, 2, th); vCtx.fillRect(bx + tw - 2, by, 2, th);
  vCtx.fillStyle = pal.K0; vCtx.fillRect(bx + 2, by + 1, tw - 4, th - 2);
  drawPixelText(vCtx, label, cx, by + 5.5, pal.K3, tone.hi, pal.K0, 1, 'center');
}

const BG_CACHE = new Map();
const MAX_BG_CACHE = 8;

function getHd2dAtmoSpec(pal, atmo) {
  const map = (pal && pal.hd2d && pal.hd2d.atmo) || PALETTES.octopath_hd2d.hd2d.atmo;
  return map[atmo] || map.night;
}

function resolveHd2dGroundPalette(biome, atmo, indoor, spec) {
  const isDark = atmo === 'night' || atmo === 'war' || indoor;
  if (indoor) {
    return {
      far: '#342c40', mid: '#292233', near: '#1e1928', line: '#453b54',
      accent: '#594b66', trimBg: '#16121f', trimHi: '#635370'
    };
  }
  if (biome === 'mountain') {
    return isDark
      ? { far: '#3c4a6b', mid: '#2f3c59', near: '#232d45', line: '#52648a', accent: '#758ab3', trimBg: '#171e30', trimHi: '#6b7fa8' }
      : { far: '#c4d4de', mid: '#a7bcc9', near: '#849eb0', line: '#dce8ee', accent: '#6b8299', trimBg: '#506478', trimHi: '#c4d6e0' };
  }
  if (biome === 'town' || biome === 'ruins') {
    if (atmo === 'day') {
      return { far: '#9e9784', mid: '#877f6e', near: '#6b6457', line: '#b5ae9a', accent: '#6d8265', trimBg: '#4c463e', trimHi: '#b5ac98' };
    }
    if (atmo === 'dusk') {
      return { far: '#7d6366', mid: '#634d54', near: '#493942', line: '#997a78', accent: '#52404a', trimBg: '#322630', trimHi: '#ad887e' };
    }
    return { far: '#333a52', mid: '#272d42', near: '#1d2233', line: '#454e6b', accent: '#3d4761', trimBg: '#151926', trimHi: '#535f80' };
  }
  if (biome === 'castle') {
    if (atmo === 'day') {
      return { far: '#737c8c', mid: '#5d6678', near: '#474f61', line: '#8e98ab', accent: '#626c7d', trimBg: '#343a4a', trimHi: '#95a0b3' };
    }
    return {
      far: atmo === 'war' ? '#3d2c3a' : '#2b3047',
      mid: atmo === 'war' ? '#2e212e' : '#21263b',
      near: atmo === 'war' ? '#201722' : '#181c2e',
      line: atmo === 'war' ? '#593d4a' : '#3c4463',
      accent: atmo === 'war' ? '#6e3a3f' : '#323a57',
      trimBg: '#141524', trimHi: atmo === 'war' ? '#7d474d' : '#4a557a'
    };
  }
  // forest 默认
  return {
    far: spec.groundFar, mid: spec.groundMid, near: spec.groundNear, line: spec.groundLine,
    accent: isDark ? '#273b42' : '#5b7556', trimBg: spec.trimBg, trimHi: spec.trimHi
  };
}

function hexToRgbaStr(hex, a) {
  const s = String(hex || '#ffffff').replace('#', '');
  const r = parseInt(s.slice(0, 2), 16) || 0;
  const g = parseInt(s.slice(2, 4), 16) || 0;
  const b = parseInt(s.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function drawSoftLightPool(ctx, cx, cy, r, hexCol, alpha) {
  if (!ctx || r <= 1 || alpha <= 0.01) return;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, hexToRgbaStr(hexCol, alpha));
  g.addColorStop(0.55, hexToRgbaStr(hexCol, alpha * 0.42));
  g.addColorStop(1, hexToRgbaStr(hexCol, 0));
  ctx.fillStyle = g;
  ctx.fillRect(Math.floor(cx - r), Math.floor(cy - r), Math.ceil(r * 2), Math.ceil(r * 2));
  ctx.restore();
}

function renderHd2dBg(ctx, vw, vh, biome, atmo, indoor, seed, pal) {
  const rng = makeRng(seed ^ 0x4b1d99);
  const spec = getHd2dAtmoSpec(pal, atmo);
  const gPal = resolveHd2dGroundPalette(biome, atmo, indoor, spec);
  const horizonY = Math.round(vh * 0.43);
  const isWarmLit = atmo === 'night' || atmo === 'war' || indoor;
  const warmPools = [];

  // === L0：天空与天光层（四段柔和渐变 + 4x4 Bayer 细腻像素过渡） ===
  if (indoor) {
    ctx.fillStyle = '#1b1726'; ctx.fillRect(0, 0, vw, horizonY);
    fillBayerBand(ctx, 0, 0, vw, horizonY, 2, 7, '#2c253b', 5);
    ctx.fillStyle = '#252033'; ctx.fillRect(0, 0, vw, 5);
    ctx.fillStyle = '#473e5c'; ctx.fillRect(0, 5, vw, 1);
    ctx.fillStyle = '#181422'; ctx.fillRect(0, 6, vw, 1);
    const colStep = Math.max(30, Math.round(vw / 6));
    for (let cx = 14; cx < vw; cx += colStep) {
      ctx.fillStyle = '#181422'; ctx.fillRect(cx - 5, 6, 10, horizonY - 6);
      ctx.fillStyle = '#332c42'; ctx.fillRect(cx - 4, 6, 8, horizonY - 6);
      ctx.fillStyle = '#4d4463'; ctx.fillRect(cx - 4, 6, 2, horizonY - 6);
      ctx.fillStyle = '#6c6185'; ctx.fillRect(cx - 4, 6, 1, horizonY - 6);
      ctx.fillStyle = '#231d30'; ctx.fillRect(cx + 2, 6, 2, horizonY - 6);
      ctx.fillStyle = '#1b1626'; ctx.fillRect(cx - 5, 11, 10, 1); ctx.fillRect(cx - 5, horizonY - 4, 10, 2);
      ctx.fillStyle = '#5c5273'; ctx.fillRect(cx - 5, horizonY - 5, 10, 1);
      const midX = cx + (colStep >> 1);
      if (midX < vw - 10) {
        // 拱形彩绘/格棂高窗或挂毯壁灯
        const isWin = (cx / colStep) % 2 === 0;
        ctx.fillStyle = '#171321'; ctx.fillRect(midX - 7, 11, 14, horizonY - 11);
        if (isWin && atmo !== 'war') {
          const winGlass = atmo === 'day' ? '#6d8eb5' : (atmo === 'dusk' ? '#9e625c' : '#2d436e');
          const winHi = atmo === 'day' ? '#b8d7f0' : (atmo === 'dusk' ? '#e8a47c' : '#5878ad');
          ctx.fillStyle = winGlass; ctx.fillRect(midX - 5, 13, 10, horizonY - 16);
          ctx.fillStyle = winHi; ctx.fillRect(midX - 4, 14, 3, horizonY - 19);
          ctx.fillStyle = '#252033'; ctx.fillRect(midX - 1, 13, 2, horizonY - 16); ctx.fillRect(midX - 5, 19, 10, 1);
          drawSoftLightPool(ctx, midX, 18, 16, winHi, 0.22);
        } else {
          // 复古丝绒挂毯 + 暖壁灯
          ctx.fillStyle = '#5c2635'; ctx.fillRect(midX - 4, 13, 8, Math.min(14, horizonY - 15));
          ctx.fillStyle = '#c49442'; ctx.fillRect(midX - 4, 13, 8, 1); ctx.fillRect(midX - 1, 15, 2, 7);
        }
        drawSoftLightPool(ctx, midX, 15, 16, spec.warmGlow, 0.36);
        ctx.fillStyle = '#3d3028'; ctx.fillRect(midX - 1, 18, 3, 4);
        ctx.fillStyle = spec.warmGlow; ctx.fillRect(midX - 2, 15, 5, 3);
        ctx.fillStyle = spec.warmHi; ctx.fillRect(midX - 1, 14, 3, 3);
        ctx.fillStyle = spec.warmCore; ctx.fillRect(midX, 15, 1, 2);
        warmPools.push({ x: midX, r: 16 });
      }
    }
  } else {
    const s = spec.sky;
    const b1 = Math.round(horizonY * 0.30);
    const b2 = Math.round(horizonY * 0.62);
    const b3 = Math.round(horizonY * 0.85);
    ctx.fillStyle = s[0]; ctx.fillRect(0, 0, vw, b1 + 2);
    ctx.fillStyle = s[1]; ctx.fillRect(0, b1, vw, b2 - b1 + 2);
    ctx.fillStyle = s[2]; ctx.fillRect(0, b2, vw, b3 - b2 + 2);
    ctx.fillStyle = s[3]; ctx.fillRect(0, b3, vw, horizonY - b3);
    fillBayerBand(ctx, 0, Math.max(0, b1 - 4), vw, 8, 2, 14, s[1], 4);
    fillBayerBand(ctx, 0, Math.max(0, b2 - 4), vw, 8, 2, 14, s[2], 4);
    fillBayerBand(ctx, 0, Math.max(0, b3 - 3), vw, 7, 2, 14, s[3], 4);

    if (atmo === 'night') {
      // 清冽星点与柔晕弯月（平滑径向月晕 + 锐利像素月牙）
      const moonX = Math.round(vw * 0.72), moonY = Math.max(7, Math.round(horizonY * 0.30));
      drawSoftLightPool(ctx, moonX, moonY, 17, '#9ec2ff', 0.30);
      drawSoftLightPool(ctx, moonX, moonY, 8, '#e8f4ff', 0.34);
      ctx.fillStyle = '#e8f1ff'; ctx.fillRect(moonX - 2, moonY - 2, 4, 4);
      ctx.fillStyle = '#fff9e6'; ctx.fillRect(moonX - 1, moonY - 2, 3, 3);
      ctx.fillStyle = s[0]; ctx.fillRect(moonX + 1, moonY - 2, 2, 2);
      const starCnt = Math.min(26, Math.max(12, Math.floor(vw / 11)));
      for (let i = 0; i < starCnt; i++) {
        const sx = (i * 37 + (seed % 53)) % vw;
        const sy = 2 + ((i * 19 + (seed % 17)) % Math.max(5, horizonY - 12));
        if (Math.abs(sx - moonX) < 12 && Math.abs(sy - moonY) < 9) continue;
        ctx.fillStyle = i % 5 === 0 ? '#fff6d6' : (i % 2 === 0 ? '#a8c2f0' : '#586f9e');
        ctx.fillRect(sx, sy, 1, 1);
      }
    } else if (atmo === 'day' || atmo === 'dusk') {
      // 柔和分层像素云海（顶暖白、底冷青灰/藕荷）
      const cloudTop = atmo === 'day' ? '#f7f6ee' : '#ffd8a8';
      const cloudMid = atmo === 'day' ? '#dce8f0' : '#d68f78';
      const cloudBot = atmo === 'day' ? '#9cb9d4' : '#7b5570';
      const cCnt = Math.max(3, Math.floor(vw / 56));
      for (let i = 0; i < cCnt; i++) {
        const cx = Math.round(((i + 0.35 + (rng() - 0.5) * 0.24) / cCnt) * vw);
        const cy = 5 + Math.floor(rng() * Math.max(5, horizonY * 0.38));
        const cw = 18 + Math.floor(rng() * 18);
        fillBayer(ctx, cx - (cw >> 1) - 1, cy + 2, cw + 2, 2, 6, cloudBot);
        ctx.fillStyle = cloudMid; ctx.fillRect(cx - (cw >> 1), cy + 1, cw, 2);
        ctx.fillStyle = cloudTop; ctx.fillRect(cx - (cw >> 1) + 2, cy, Math.max(6, cw - 5), 2);
        ctx.fillRect(cx - Math.floor(cw * 0.25), cy - 1, Math.max(4, Math.floor(cw * 0.45)), 1);
      }
    } else if (atmo === 'war') {
      fillBayerBand(ctx, 0, Math.round(horizonY * 0.45), vw, Math.round(horizonY * 0.55), 1, 6, '#873332', 4);
      for (let i = 0; i < 4; i++) {
        const sx = Math.round(((i + 0.2) / 4) * vw + (rng() - 0.5) * 18);
        fillBayer(ctx, sx - 10, 4 + i * 2, 22, horizonY - 6, 4, '#241b29');
      }
    }

    // === L1：远景空气透视剪影层（双层低对比度远山 / 远林） ===
    for (let x = 0; x < vw; x += 2) {
      const n1 = Math.sin(x * 0.028 + (seed & 15) * 0.7) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.068 + (seed & 31) * 0.4) * 0.5 + 0.5;
      const farH = Math.round(6 + (biome === 'mountain' ? 16 : (biome === 'forest' ? 11 : 12)) * (n1 * 0.62 + n2 * 0.38));
      ctx.fillStyle = spec.far;
      ctx.fillRect(x, horizonY - farH, 2, farH);
      const nearH = Math.round(3 + (biome === 'mountain' ? 10 : 7) * (Math.sin(x * 0.052 + 1.4 + (seed & 7)) * 0.5 + 0.5));
      ctx.fillStyle = spec.farNear;
      ctx.fillRect(x, horizonY - nearH, 2, nearH);
    }

    // === L2：中景八方旅人微缩沙盘地标层（丰富工艺道具，保持低对比度不抢主角） ===
    const cnt = 6 + (seed % 3);
    const ruinCols = [];
    for (let i = 0; i < cnt; i++) {
      const px = Math.round(((i + 0.5) / cnt) * vw + (rng() - 0.5) * 7);
      const ph = 12 + Math.floor(rng() * Math.max(7, horizonY - 14));
      if (biome === 'forest') {
        // 三层深浅松林 + 苔藓灌木 + 雕花木质路灯暖光池
        const trunkCol = isWarmLit ? '#261e29' : '#57463e';
        const leafDark = isWarmLit ? '#132033' : '#2e4d41';
        const leafMid  = isWarmLit ? '#1f334a' : '#446b56';
        const leafHi   = isWarmLit ? '#3a577a' : '#6f9976';
        // 远排暗影小树衬托立体林深
        ctx.fillStyle = leafDark; ctx.fillRect(px - 8, horizonY - 7, 7, 7); ctx.fillRect(px - 6, horizonY - 10, 3, 3);
        ctx.fillStyle = trunkCol; ctx.fillRect(px - 1, horizonY - 8, 3, 8);
        const tiers = 4 + (i % 2);
        for (let t = 0; t < tiers; t++) {
          const tw = Math.max(4, 17 - t * 3), ty = horizonY - 6 - t * 4;
          ctx.fillStyle = leafDark; ctx.fillRect(px - (tw >> 1), ty - 3, tw, 4);
          ctx.fillStyle = leafMid; ctx.fillRect(px - (tw >> 1) + 1, ty - 3, Math.max(2, tw - 3), 2);
          ctx.fillStyle = leafHi; ctx.fillRect(px - (tw >> 1) + 1, ty - 3, Math.max(1, Math.floor(tw * 0.48)), 1);
        }
        // 林底苔藓灌木簇
        ctx.fillStyle = leafMid; ctx.fillRect(px - 6, horizonY - 2, 5, 2); ctx.fillRect(px + 3, horizonY - 2, 4, 2);
        ctx.fillStyle = leafHi; ctx.fillRect(px - 5, horizonY - 2, 2, 1);
        if (i === 1 || i === cnt - 2) {
          const lx = px + (i === 1 ? 10 : -10), ly = horizonY - 10;
          if (isWarmLit) {
            drawSoftLightPool(ctx, lx - 1, ly + 2, 17, spec.warmGlow, 0.44);
            drawSoftLightPool(ctx, lx - 1, ly + 2, 7, spec.warmHi, 0.40);
            warmPools.push({ x: lx - 1, r: 17 });
          }
          ctx.fillStyle = '#382722'; ctx.fillRect(lx, ly, 1, 10); ctx.fillRect(lx - 2, ly, 3, 1);
          ctx.fillStyle = isWarmLit ? spec.warmHi : '#8ca0a8'; ctx.fillRect(lx - 2, ly + 1, 3, 3);
          if (isWarmLit) { ctx.fillStyle = spec.warmCore; ctx.fillRect(lx - 1, ly + 2, 1, 1); }
        }
      } else if (biome === 'town') {
        // 精致欧陆微缩镇屋（双坡陶瓦/石板顶 + 烟囱 + 木骨梁 + 暖窗 + 小三角彩旗 + 街头铁灯）
        const bw = 15 + Math.floor(rng() * 7);
        const hBox = Math.min(horizonY - 9, ph);
        const wallCol = atmo === 'day' ? '#c9bca5' : (atmo === 'dusk' ? '#8f6e6c' : '#262e47');
        const wallShd = atmo === 'day' ? '#968c7d' : (atmo === 'dusk' ? '#634b57' : '#1a2033');
        const beamCol = atmo === 'day' ? '#635147' : (atmo === 'dusk' ? '#4a3542' : '#141929');
        const roofCol = atmo === 'day' ? (i % 2 === 0 ? '#58718c' : '#945b52') : (atmo === 'dusk' ? '#523c54' : '#1f2947');
        const roofHi  = atmo === 'day' ? (i % 2 === 0 ? '#819cb8' : '#bd7d6c') : (atmo === 'dusk' ? '#8c5f68' : '#364873');
        const bx = px - (bw >> 1);
        // 烟囱
        if (i % 2 === 0) {
          ctx.fillStyle = beamCol; ctx.fillRect(bx + bw - 4, horizonY - hBox - 7, 3, 5);
          ctx.fillStyle = wallCol; ctx.fillRect(bx + bw - 4, horizonY - hBox - 7, 1, 4);
        }
        ctx.fillStyle = wallShd; ctx.fillRect(bx, horizonY - hBox, bw, hBox);
        ctx.fillStyle = wallCol; ctx.fillRect(bx, horizonY - hBox, Math.max(4, bw - 3), hBox);
        ctx.fillStyle = beamCol;
        ctx.fillRect(bx, horizonY - hBox, 1, hBox);
        ctx.fillRect(bx + bw - 1, horizonY - hBox, 1, hBox);
        if (hBox > 8) ctx.fillRect(bx, horizonY - Math.round(hBox * 0.5), bw, 1);
        const roofH = 6 + (i % 2);
        for (let r = 0; r < roofH; r++) {
          const rw = Math.max(2, bw + 4 - r * 2);
          ctx.fillStyle = roofCol; ctx.fillRect(px - (rw >> 1), horizonY - hBox - r, rw, 1);
          ctx.fillStyle = roofHi; ctx.fillRect(px - (rw >> 1), horizonY - hBox - r, Math.max(1, rw >> 1), 1);
        }
        ctx.fillStyle = beamCol; ctx.fillRect(bx - 1, horizonY - hBox, bw + 2, 1);
        // 屋顶风向标/小彩旗
        if (i === 1 || i === cnt - 2) {
          const fy = horizonY - hBox - roofH - 3;
          ctx.fillStyle = beamCol; ctx.fillRect(px, fy, 1, 4);
          ctx.fillStyle = i === 1 ? '#c7564a' : '#4a85a8'; ctx.fillRect(px + 1, fy, 4, 2);
        }
        // 拱形门与格窗
        ctx.fillStyle = beamCol; ctx.fillRect(px - 1, horizonY - 4, 3, 4);
        for (let wy = horizonY - hBox + 3; wy < horizonY - 5; wy += 5) {
          const lit = isWarmLit && ((wy + i) % 2 === 0);
          if (lit) {
            drawSoftLightPool(ctx, px - 1, wy + 1, 11, spec.warmGlow, 0.38);
            ctx.fillStyle = spec.warmHi; ctx.fillRect(px - 2, wy, 3, 2);
            ctx.fillStyle = spec.warmCore; ctx.fillRect(px - 1, wy, 1, 2);
            warmPools.push({ x: px - 1, r: 11 });
          } else {
            ctx.fillStyle = atmo === 'day' ? '#4d657d' : '#141929';
            ctx.fillRect(px - 2, wy, 3, 2);
            if (atmo === 'day') { ctx.fillStyle = '#8aa8c2'; ctx.fillRect(px - 2, wy, 1, 1); }
          }
        }
        // 街边铸铁路灯
        if (i === 2 || i === cnt - 1) {
          const lx = bx - 3, ly = horizonY - 9;
          ctx.fillStyle = beamCol; ctx.fillRect(lx, ly, 1, 9); ctx.fillRect(lx - 1, ly, 3, 1);
          if (isWarmLit) {
            drawSoftLightPool(ctx, lx, ly + 1, 13, spec.warmGlow, 0.36);
            ctx.fillStyle = spec.warmCore; ctx.fillRect(lx, ly + 1, 1, 2);
            warmPools.push({ x: lx, r: 13 });
          } else {
            ctx.fillStyle = '#e8d8a8'; ctx.fillRect(lx, ly + 1, 1, 2);
          }
        }
      } else if (biome === 'castle') {
        // 哥特垛口城墙 + 远景尖塔 + 垂挂绯红战旗 + 双层暖焰火盆
        const bw = 16;
        const stDark = isWarmLit ? '#1a1e30' : '#4b5569';
        const stMid  = isWarmLit ? '#2a324d' : '#6c778c';
        const stHi   = isWarmLit ? '#465378' : '#95a0b5';
        const bx = px - 8;
        if (i % 3 === 1) {
          // 远景尖顶堡塔
          ctx.fillStyle = stDark; ctx.fillRect(px - 4, horizonY - ph - 9, 8, 9);
          for (let r = 0; r < 5; r++) {
            ctx.fillStyle = stMid; ctx.fillRect(px - (4 - r), horizonY - ph - 9 - r, Math.max(1, 9 - r * 2), 1);
          }
        }
        ctx.fillStyle = stDark; ctx.fillRect(bx, horizonY - ph, bw, ph);
        ctx.fillStyle = stMid; ctx.fillRect(bx + 1, horizonY - ph + 1, bw - 4, ph - 1);
        ctx.fillStyle = stHi; ctx.fillRect(bx, horizonY - ph, bw, 1);
        for (let c = 0; c < 3; c++) {
          ctx.fillStyle = stMid; ctx.fillRect(bx + c * 6, horizonY - ph - 3, 4, 3);
          ctx.fillStyle = stHi; ctx.fillRect(bx + c * 6, horizonY - ph - 3, 4, 1);
        }
        // 城墙垂挂战旗
        if (i % 2 === 1) {
          ctx.fillStyle = isWarmLit ? '#7a2534' : '#9c3645';
          ctx.fillRect(px - 2, horizonY - ph + 3, 4, Math.min(10, ph - 5));
          ctx.fillStyle = '#d4a348'; ctx.fillRect(px - 2, horizonY - ph + 3, 4, 1); ctx.fillRect(px, horizonY - ph + 5, 1, 5);
        }
        if (isWarmLit && i % 2 === 0) {
          const fy = horizonY - Math.min(ph - 4, 10);
          drawSoftLightPool(ctx, px, fy + 1, 16, spec.warmGlow, 0.44);
          ctx.fillStyle = '#2d2326'; ctx.fillRect(px - 2, fy + 3, 4, 2);
          ctx.fillStyle = spec.warmGlow; ctx.fillRect(px - 2, fy, 4, 3);
          ctx.fillStyle = spec.warmHi; ctx.fillRect(px - 1, fy - 1, 2, 3);
          ctx.fillStyle = spec.warmCore; ctx.fillRect(px, fy, 1, 1);
          warmPools.push({ x: px, r: 16 });
        } else if (i % 2 === 0) {
          ctx.fillStyle = '#121524'; ctx.fillRect(px - 1, horizonY - Math.min(ph - 3, 9), 2, 5);
        }
      } else if (biome === 'plain') {
        // 荒原：风化界碑、孤树/荆棘灌木与营地猎猎旗帜
        const stDark = isWarmLit ? '#222133' : '#635d59';
        const stLit  = isWarmLit ? '#444663' : '#999084';
        if (i % 3 === 0) {
          // 远景孤树/风蚀枯木
          ctx.fillStyle = isWarmLit ? '#211c2b' : '#59483d';
          ctx.fillRect(px, horizonY - ph, 2, ph);
          ctx.fillRect(px - 5, horizonY - ph + 2, 6, 1); ctx.fillRect(px + 2, horizonY - ph + 4, 5, 1);
          ctx.fillStyle = isWarmLit ? '#1a2e38' : '#576e4a';
          ctx.fillRect(px - 7, horizonY - ph - 2, 13, 4);
          ctx.fillStyle = isWarmLit ? '#2f4d57' : '#7b9464';
          ctx.fillRect(px - 5, horizonY - ph - 3, 8, 2);
        } else if (i % 3 === 1) {
          // 古界碑与风中营旗
          ctx.fillStyle = stDark; ctx.fillRect(px - 3, horizonY - 9, 6, 9);
          ctx.fillStyle = stLit; ctx.fillRect(px - 3, horizonY - 9, 2, 9);
          if (i === 1 || i === 4) {
            ctx.fillStyle = '#4a3830'; ctx.fillRect(px + 5, horizonY - 13, 1, 13);
            ctx.fillStyle = atmo === 'dusk' ? '#c96249' : '#b8853d';
            ctx.fillRect(px + 6, horizonY - 12, 6, 3);
            ctx.fillStyle = '#f0c76e'; ctx.fillRect(px + 6, horizonY - 12, 4, 1);
          }
        } else {
          // 荒原岩丘
          ctx.fillStyle = stDark; ctx.fillRect(px - 5, horizonY - 6, 10, 6);
          ctx.fillStyle = stLit; ctx.fillRect(px - 4, horizonY - 7, 5, 3);
        }
      } else if (biome === 'mountain') {
        const snowLit = atmo === 'day' ? '#edf3f5' : (atmo === 'dusk' ? '#f5cba8' : '#7b93bf');
        const snowShd = atmo === 'day' ? '#92aec7' : (atmo === 'dusk' ? '#8c6985' : '#3d4f78');
        const rockLit = atmo === 'day' ? '#7b8a99' : (atmo === 'dusk' ? '#634f63' : '#2d3957');
        const rockShd = atmo === 'day' ? '#566578' : (atmo === 'dusk' ? '#423447' : '#1d253d');
        const peakH = Math.min(horizonY - 3, ph + 5);
        for (let r = 0; r < peakH; r++) {
          const rw = Math.max(2, Math.round((r / peakH) * 28));
          const isSnow = r < peakH * 0.38;
          const half = Math.max(1, rw >> 1);
          ctx.fillStyle = isSnow ? snowLit : rockLit;
          ctx.fillRect(px - half, horizonY - peakH + r, half, 1);
          ctx.fillStyle = isSnow ? snowShd : rockShd;
          ctx.fillRect(px, horizonY - peakH + r, Math.max(1, rw - half), 1);
        }
      } else {
        // ruins 古遗迹：凹槽断柱 + 覆苔垂藤 + 残拱门 + 神秘微光
        const bw = 8 + (i % 4);
        const colLit = atmo === 'day' ? '#c2b69d' : (atmo === 'dusk' ? '#947370' : '#3d4766');
        const colMid = atmo === 'day' ? '#948976' : (atmo === 'dusk' ? '#684f59' : '#2a324a');
        const colShd = atmo === 'day' ? '#6a6258' : (atmo === 'dusk' ? '#473642' : '#1b2033');
        const mossCol = isWarmLit ? '#2c4f4d' : '#5f8256';
        const mossHi  = isWarmLit ? '#45756b' : '#85ab72';
        const bx = px - (bw >> 1);
        ctx.fillStyle = colShd; ctx.fillRect(bx, horizonY - ph, bw, ph);
        ctx.fillStyle = colMid; ctx.fillRect(bx, horizonY - ph, Math.max(3, bw - 2), ph);
        ctx.fillStyle = colLit; ctx.fillRect(bx, horizonY - ph, 2, ph);
        // 柱身凹槽线与柱础
        if (bw >= 8) { ctx.fillStyle = colShd; ctx.fillRect(bx + 3, horizonY - ph + 3, 1, ph - 5); }
        ctx.fillStyle = colLit; ctx.fillRect(bx - 1, horizonY - 2, bw + 2, 2);
        drawPxLine(ctx, bx, horizonY - ph, bx + bw - 1, horizonY - ph + 3, colLit, 1);
        // 覆苔与垂落青藤
        ctx.fillStyle = mossCol;
        ctx.fillRect(bx + 1, horizonY - ph + 2, Math.max(2, bw - 3), 2);
        ctx.fillRect(bx + 2, horizonY - ph + 4, 1, Math.min(7, ph - 5));
        ctx.fillRect(bx + bw - 3, horizonY - ph + 3, 1, Math.min(5, ph - 5));
        ctx.fillStyle = mossHi; ctx.fillRect(bx + 1, horizonY - ph + 2, 2, 1);
        ruinCols.push({ x: px, topY: horizonY - ph, colMid, colLit });
        if (isWarmLit && (i === 2 || i === cnt - 2)) {
          drawSoftLightPool(ctx, px, horizonY - 3, 14, spec.warmGlow, 0.38);
          ctx.fillStyle = spec.warmHi; ctx.fillRect(px - 1, horizonY - 4, 3, 2);
          ctx.fillStyle = spec.warmCore; ctx.fillRect(px, horizonY - 4, 1, 1);
          warmPools.push({ x: px, r: 14 });
        }
      }
    }
    // 古遗迹残破过梁连拱
    if (biome === 'ruins' && ruinCols.length >= 2) {
      const a = ruinCols[0], b = ruinCols[1];
      const ly = Math.max(a.topY, b.topY) + 1;
      if (b.x - a.x < 70 && ly < horizonY - 6) {
        ctx.fillStyle = a.colMid; ctx.fillRect(a.x, ly, b.x - a.x, 3);
        ctx.fillStyle = a.colLit; ctx.fillRect(a.x, ly, b.x - a.x, 1);
      }
    }
  }

  // === L3：微俯视透视地面层（八方箱庭精致地砖/草径纹理，压低对比度衬托前景） ===
  const floorH = vh - horizonY;
  ctx.fillStyle = gPal.far; ctx.fillRect(0, horizonY, vw, floorH);
  fillBayerBand(ctx, 0, horizonY + 2, vw, Math.round(floorH * 0.55), 3, 15, gPal.mid, 5);
  fillBayerBand(ctx, 0, horizonY + Math.round(floorH * 0.45), vw, Math.round(floorH * 0.55), 2, 15, gPal.near, 5);

  const midX = vw * 0.5;
  ctx.save();
  ctx.globalAlpha = atmo === 'day' ? 0.24 : 0.38;
  const rows = [horizonY + 6, horizonY + 14, horizonY + 24, horizonY + 35];
  for (const ly of rows) {
    if (ly < vh - 4) {
      ctx.fillStyle = gPal.line; ctx.fillRect(0, ly, vw, 1);
    }
  }
  if (biome === 'forest') {
    ctx.globalAlpha = 0.65;
    for (let i = 0; i < 20; i++) {
      const gx = Math.round(((i + 0.25) / 20) * vw + (rng() - 0.5) * 11);
      const gy = horizonY + 4 + Math.floor(rng() * Math.max(6, floorH - 10));
      ctx.fillStyle = gPal.accent; ctx.fillRect(gx, gy, 3, 1);
      ctx.fillStyle = gPal.line; ctx.fillRect(gx + 1, gy - 1, 1, 1);
    }
  } else {
    for (let i = -5; i <= 5; i++) {
      drawPxLine(ctx, midX + i * 16, horizonY + 2, midX + i * 38, vh - 4, gPal.line, 1);
    }
    // 散落细腻石板微高光块（增加八方地面材质立体感）
    ctx.globalAlpha = atmo === 'day' ? 0.22 : 0.18;
    for (let i = 0; i < 14; i++) {
      const sx = Math.round(rng() * (vw - 10)) + 4;
      const sy = horizonY + 4 + Math.floor(rng() * Math.max(6, floorH - 11));
      ctx.fillStyle = gPal.accent; ctx.fillRect(sx, sy, 4 + (i % 4), 1);
    }
  }
  ctx.restore();

  // 白天树影/阳光斑与暗夜暖灯漫反射池
  if (atmo === 'day' && !indoor) {
    drawSoftLightPool(ctx, Math.round(vw * 0.28), horizonY + 14, 24, '#fff4cc', 0.16);
    drawSoftLightPool(ctx, Math.round(vw * 0.68), horizonY + 16, 22, '#fff4cc', 0.14);
  }
  for (const wp of warmPools) {
    drawSoftLightPool(ctx, wp.x, horizonY + 6, wp.r, spec.warmGlow, 0.28);
  }

  // 平滑自然地平线薄雾过渡带（零生硬栅格横切线）
  ctx.save();
  const mistG = ctx.createLinearGradient(0, Math.max(0, horizonY - 8), 0, Math.min(vh, horizonY + 7));
  mistG.addColorStop(0, hexToRgbaStr(spec.mist, 0));
  mistG.addColorStop(0.52, hexToRgbaStr(spec.mist, atmo === 'day' ? 0.34 : 0.28));
  mistG.addColorStop(1, hexToRgbaStr(spec.mist, 0));
  ctx.fillStyle = mistG;
  ctx.fillRect(0, Math.max(0, horizonY - 8), vw, 15);
  ctx.restore();

  // 底部稳重景深收边条（托住整个箱庭舞台）
  ctx.fillStyle = gPal.trimBg; ctx.fillRect(0, vh - 3, vw, 3);
  ctx.fillStyle = gPal.trimHi; ctx.fillRect(0, vh - 3, vw, 1);
}

function drawHd2dAtmosphere(vCtx, vw, vh, horizonY, biome, atmo, indoor, tSec, seed, pal, opts = {}) {
  if (!isFullColorPal(pal, opts.paletteId)) return;
  if (prefs.perfTier === 'eco' || opts.perfTier === 'eco') return;
  const spec = getHd2dAtmoSpec(pal, atmo);
  const pulse = 0.80 + 0.20 * Math.sin(tSec * 2.4);

  // 1) 轻盈地平线呼吸薄雾（平滑低透明渐变，零生硬 Bayer 栅格）
  vCtx.save();
  const mG = vCtx.createLinearGradient(0, Math.max(2, horizonY - 6), 0, Math.min(vh, horizonY + 6));
  mG.addColorStop(0, hexToRgbaStr(spec.mist, 0));
  mG.addColorStop(0.5, hexToRgbaStr(spec.mist, (atmo === 'day' ? 0.16 : 0.12) * pulse));
  mG.addColorStop(1, hexToRgbaStr(spec.mist, 0));
  vCtx.fillStyle = mG;
  vCtx.fillRect(0, Math.max(2, horizonY - 6), vw, 12);

  // 2) 斜向丁达尔光束（仅在后景氛围层极低透明叠加，前景实体保持 100% 锐利）
  const beamAlpha = clamp((spec.shaftAlpha || 0.09) * (atmo === 'day' ? 1.15 : pulse), 0.04, 0.14);
  vCtx.fillStyle = spec.shaft;
  vCtx.globalAlpha = beamAlpha;
  const beams = indoor
    ? [{ x: vw * 0.24, w: 14 }, { x: vw * 0.56, w: 16 }, { x: vw * 0.80, w: 12 }]
    : (atmo === 'night'
      ? [{ x: vw * 0.62, w: 16 }, { x: vw * 0.76, w: 11 }]
      : [{ x: vw * 0.14, w: 19 }, { x: vw * 0.46, w: 24 }, { x: vw * 0.76, w: 15 }]);
  const slant = atmo === 'night' ? -18 : 22;
  for (const bm of beams) {
    const x0 = Math.round(bm.x + Math.sin(tSec * 0.6 + bm.x * 0.03) * 1.5);
    vCtx.beginPath();
    vCtx.moveTo(x0, 0);
    vCtx.lineTo(x0 + bm.w, 0);
    vCtx.lineTo(x0 + bm.w + slant, horizonY + Math.round((vh - horizonY) * 0.64));
    vCtx.lineTo(x0 + slant, horizonY + Math.round((vh - horizonY) * 0.64));
    vCtx.closePath();
    vCtx.fill();
  }
  vCtx.restore();

  // 3) 漂浮环境光尘 / 柔和 Bokeh 光斑与余烬微粒（严格位于 Layer 3 后景，绝不糊角色脸）
  const moteCnt = atmo === 'war' ? 11 : (atmo === 'night' ? 10 : 9);
  for (let i = 0; i < moteCnt; i++) {
    const speedX = (i % 2 === 0 ? 4.5 : -3.2);
    const speedY = atmo === 'war' ? 11 : 4.2;
    const rawX = (i * 41 + (seed % 37) + tSec * speedX + Math.sin(tSec * 1.8 + i * 1.7) * 4) % vw;
    const mx = Math.round(rawX < 0 ? rawX + vw : rawX);
    const spanY = Math.max(12, vh - 10);
    const rawY = vh - 6 - ((i * 19 + (seed % 23) + tSec * speedY) % spanY);
    const my = Math.round(rawY);
    const blink = (Math.sin(tSec * 3.8 + i * 2.3) + 1) * 0.5;
    if (blink < 0.25) continue;
    const mCol = (i % 3 === 0) ? spec.moteA : spec.moteB;
    if (i % 4 === 0 && blink > 0.55) {
      drawSoftLightPool(vCtx, mx, my, 3, mCol, atmo === 'day' ? 0.22 : 0.30);
    }
    vCtx.fillStyle = mCol;
    vCtx.fillRect(mx, my, 1, 1);
  }
}

function getBakedBg(vw, vh, biome, atmo, indoor, seed, pal, paletteId) {
  const fullColor = isFullColorPal(pal, paletteId);
  const key = `${paletteId}|${fullColor ? 'hd2d' : 'mono'}|${biome}|${atmo}|${indoor ? 'in' : 'out'}|${seed & 255}|${vw}x${vh}`;
  if (BG_CACHE.has(key)) {
    const hit = BG_CACHE.get(key);
    BG_CACHE.delete(key);
    BG_CACHE.set(key, hit);
    return hit;
  }
  const cv = createOffscreen(vw, vh);
  if (!cv) return null;
  const ctx = cv.getContext('2d', { alpha: false });
  if (!ctx) return null;
  if (fullColor) {
    renderHd2dBg(ctx, vw, vh, biome, atmo, indoor, seed, pal);
  } else {
    const rng = makeRng(seed ^ 0x4b1d99), horizonY = Math.round(vh * 0.40);
    ctx.fillStyle = pal.K0; ctx.fillRect(0, 0, vw, vh);
    if (indoor) {
      fillBayerBand(ctx, 0, 0, vw, horizonY, 2, 5, pal.K1, 4);
      ctx.fillStyle = pal.K1; ctx.fillRect(0, 0, vw, 4);
      ctx.fillStyle = pal.K2; ctx.fillRect(0, 4, vw, 1);
      const colStep = 34;
      for (let cx = 14; cx < vw; cx += colStep) {
        ctx.fillStyle = pal.K0; ctx.fillRect(cx - 5, 4, 10, horizonY - 4);
        ctx.fillStyle = pal.K1; ctx.fillRect(cx - 4, 5, 8, horizonY - 5);
        ctx.fillStyle = pal.K2; ctx.fillRect(cx - 4, 5, 1, horizonY - 5);
        ctx.fillStyle = pal.K0; ctx.fillRect(cx - 5, 10, 10, 1); ctx.fillRect(cx - 5, horizonY - 4, 10, 1);
        const midX = cx + (colStep >> 1);
        if (midX < vw - 10) {
          ctx.fillStyle = pal.K0; ctx.fillRect(midX - 6, 11, 12, horizonY - 11);
          fillBayer(ctx, midX - 5, 12, 10, horizonY - 13, 3, pal.K1);
          ctx.fillStyle = pal.GOLD.dark; ctx.fillRect(midX - 2, 14, 5, 5);
          ctx.fillStyle = pal.GOLD.mid; ctx.fillRect(midX - 1, 15, 3, 3);
          ctx.fillStyle = pal.K3; ctx.fillRect(midX, 15, 1, 1);
        }
      }
    } else if (atmo === 'day') {
      fillBayerBand(ctx, 0, 0, vw, horizonY, 4, 10, pal.K1, 5);
    } else if (atmo === 'dusk') {
      fillBayerBand(ctx, 0, 0, vw, horizonY, 2, 7, pal.K1, 4);
      fillBayerBand(ctx, 0, Math.round(horizonY * 0.45), vw, Math.round(horizonY * 0.55), 1, 6, pal.GOLD.dark, 3);
    } else if (atmo === 'war') {
      fillBayerBand(ctx, 0, 0, vw, horizonY, 2, 6, pal.K1, 4);
      fillBayerBand(ctx, 0, Math.round(horizonY * 0.38), vw, Math.round(horizonY * 0.62), 1, 7, pal.RED.dark, 3);
    } else {
      fillBayerBand(ctx, 0, 0, vw, horizonY, 1, 4, pal.K1, 4);
      for (let s = 0; s < 14; s++) {
        const sx = (s * 37 + (seed % 53)) % vw, sy = 2 + ((s * 17 + (seed % 19)) % Math.max(4, horizonY - 6));
        ctx.fillStyle = s % 4 === 0 ? pal.K3 : pal.K2; ctx.fillRect(sx, sy, 1, 1);
      }
    }
    const cnt = indoor ? 0 : (6 + (seed % 4));
    for (let i = 0; i < cnt; i++) {
      const px = Math.round(((i + 0.5) / cnt) * vw + (rng() - 0.5) * 14), ph = 9 + Math.floor(rng() * Math.max(8, horizonY - 8));
      if (biome === 'town') {
        const bw = 11 + Math.floor(rng() * 8); ctx.fillStyle = pal.K0; ctx.fillRect(px - (bw >> 1), horizonY - ph, bw, ph);
        // 尖顶石砌屋檐
        for (let r = 0; r < 5; r++) { const rw = Math.max(2, bw - r * 2); ctx.fillStyle = pal.K1; ctx.fillRect(px - (rw >> 1), horizonY - ph - r, rw, 1); }
        for (let wy = horizonY - ph + 3; wy < horizonY - 2; wy += 4) { ctx.fillStyle = ((wy + i) % 8 === 0) ? pal.GOLD.dark : pal.K1; ctx.fillRect(px - 2, wy, 2, 2); }
      } else if (biome === 'mountain') {
        for (let r = 0; r < ph; r++) { const rw = Math.max(2, Math.round((r / ph) * 26)); ctx.fillStyle = r < ph * 0.28 ? pal.K2 : pal.K1; ctx.fillRect(px - (rw >> 1), horizonY - ph + r, rw, 1); }
      } else if (biome === 'forest') {
        ctx.fillStyle = pal.K1; ctx.fillRect(px - 1, horizonY - 6, 3, 6);
        for (let t = 0; t < 3; t++) { const tw = 14 - t * 4, ty = horizonY - 5 - t * 4; ctx.fillStyle = pal.K0; ctx.fillRect(px - (tw >> 1), ty - 4, tw, 4); fillBayer(ctx, px - (tw >> 1) + 1, ty - 4, tw - 2, 3, 5, pal.K1); }
      } else if (biome === 'castle') {
        const bw = 15; ctx.fillStyle = pal.K0; ctx.fillRect(px - 7, horizonY - ph, bw, ph);
        fillHatch(ctx, px - 6, horizonY - ph + 2, bw - 2, ph - 2, 4, pal.K1, false);
        ctx.fillStyle = pal.K2; ctx.fillRect(px - 7, horizonY - ph, bw, 1);
        ctx.fillRect(px - 7, horizonY - ph - 3, 3, 3); ctx.fillRect(px - 1, horizonY - ph - 3, 3, 3); ctx.fillRect(px + 5, horizonY - ph - 3, 3, 3);
      } else {
        const bw = 7 + (i % 4); ctx.fillStyle = pal.K0; ctx.fillRect(px - (bw >> 1), horizonY - ph, bw, ph);
        fillHatch(ctx, px - (bw >> 1) + 1, horizonY - ph + 2, bw - 2, ph - 2, 3, pal.K1, true);
        drawPxLine(ctx, px - (bw >> 1), horizonY - ph, px + (bw >> 1), horizonY - ph + 3, pal.K2, 1);
      }
    }
    const floorH = vh - horizonY;
    ctx.fillStyle = pal.K0; ctx.fillRect(0, horizonY, vw, floorH);
    fillBayerBand(ctx, 0, horizonY + 1, vw, floorH - 3, 7, 2, pal.K1, 4);
    for (const ly of [horizonY + 6, horizonY + 14, horizonY + 24, horizonY + 34]) if (ly < vh - 3) { ctx.fillStyle = pal.K1; ctx.fillRect(0, ly, vw, 1); }
    const midX = vw * 0.5;
    for (let i = -5; i <= 5; i++) drawPxLine(ctx, midX + i * 14, horizonY + 2, midX + i * 32, vh - 3, pal.K1, 1);
    ctx.fillStyle = pal.K1; ctx.fillRect(0, vh - 3, vw, 3); ctx.fillStyle = pal.K2; ctx.fillRect(0, vh - 3, vw, 1);
  }
  if (BG_CACHE.size >= MAX_BG_CACHE) {
    const oldestKey = BG_CACHE.keys().next().value;
    releaseCanvas(BG_CACHE.get(oldestKey));
    BG_CACHE.delete(oldestKey);
  }
  BG_CACHE.set(key, cv); return cv;
}


function drawWeather(vCtx, vw, vh, weather, tSec, seed, pal, perfTier) {
  if (prefs.perfTier === 'eco' || perfTier === 'eco') return;
  const hd = isFullColorPal(pal);
  if (weather === 'rain') {
    const colA = hd ? '#bfe6ff' : pal.K3, colB = hd ? '#6d98c4' : pal.K2;
    for (let i = 0; i < 15; i++) { const rx = (((i * 23 + (seed % 37) - Math.floor(tSec * 48)) % (vw + 12)) + (vw + 12)) % (vw + 12) - 6, ry = (i * 11 + Math.floor(tSec * 92)) % (vh - 6); drawPxLine(vCtx, rx, ry, rx - 3, ry + 5, i % 3 === 0 ? colA : colB, 1); }
  }
  else if (weather === 'snow') {
    const colA = hd ? '#f5fbff' : pal.K3, colB = hd ? '#b9d6ee' : pal.K2;
    for (let i = 0; i < 14; i++) { const sx = Math.round((i * 29 + (seed % 31) + Math.sin(tSec * 3.5 + i) * 5) % vw); vCtx.fillStyle = i % 3 === 0 ? colA : colB; vCtx.fillRect(sx < 0 ? sx + vw : sx, Math.round((i * 9 + tSec * 16) % vh), 1, 1); }
  }
  else if (weather === 'embers') {
    const colA = hd ? pal.GOLD.hi : pal.GOLD.mid, colB = hd ? pal.RED.hi : pal.K2;
    for (let i = 0; i < 12; i++) { const ex = Math.round((i * 31 + (seed % 29) + Math.sin(tSec * 4 + i) * 5) % vw); vCtx.fillStyle = i % 3 === 0 ? colA : colB; vCtx.fillRect(ex < 0 ? ex + vw : ex, Math.round(vh - ((i * 11 + tSec * 22) % vh)), 1, 1); }
  }
  else if (weather === 'fog') { fillBayer(vCtx, 0, vh - 16, vw, 13, 3, hd ? '#8aa2bd' : pal.K2); }
  else {
    const col = hd ? '#e8dfa8' : pal.K2;
    for (let i = 0; i < 8; i++) { vCtx.fillStyle = col; vCtx.fillRect(Math.round((i * 37 + tSec * 8) % vw), Math.round(vh - ((i * 13 + tSec * 9) % vh)), 1, 1); }
  }
}


function drawPortrait20(vCtx, pGenes, ox, oy, flipX, pal, tone, opts, archetype = 'human') {
  const g = acquireGrid(20, 20);
  const put = (x, y, v) => { const ix = Math.round(x), iy = Math.round(y); if (ix >= 1 && ix <= 18 && iy >= 1 && iy <= 18) g[iy * 20 + ix] = v; };
  const fill = (x, y, w, h, v) => { for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) put(x + dx, y + dy, v); };
  const hatch = (x, y, w, h, v) => { for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (((dx + dy) & 1) === 0) put(x + dx, y + dy, v); };
  const lut = [null, pal.K3, pal.K2, pal.K0, tone.mid, opts.glintPulse ? pal.K3 : tone.hi, pal.K1];

  if (archetype === 'slime') {
    const sq = opts.breath ? 1 : 0;
    fill(3, 14 + sq, 14, 4 - sq, 6); fill(4, 10 + sq, 12, 7 - sq, 2); fill(5, 7 + sq, 10, 8 - sq, 2);
    fill(7, 5 + sq, 6, 3, 1); fill(5, 8 + sq, 9, 4, 1); hatch(4, 12 + sq, 12, 5 - sq, 6);
    fill(6, 7 + sq, 2, 2, 5); fill(9, 10 + sq, 4, 4, 4); fill(10, 11 + sq, 2, 2, 5);
    put(13, 10 + sq, 3); put(14, 10 + sq, 5);
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: opts.ditherLv, hitFlash: opts.hitFlash, outline: true }); return;
  }
  if (archetype === 'spirit') {
    const fl = opts.breath ? -1 : 0;
    fill(6, 4 + fl, 8, 9, 6); hatch(6, 4 + fl, 8, 9, 2); fill(7, 3 + fl, 6, 2, 2); fill(5, 12 + fl, 10, 4, 6);
    fill(5, 15, 2, 3, 2); fill(9, 15, 2, 4, 4); fill(13, 15, 2, 3, 2);
    fill(7, 7 + fl, 6, 4, 3); put(8, 8 + fl, 5); put(11, 8 + fl, 5); put(10, 6 + fl, 4);
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: opts.ditherLv, hitFlash: opts.hitFlash, outline: true }); return;
  }
  if (archetype === 'beast') {
    const ear = pGenes.head % 4, snout = pGenes.shoulder % 4, crest = pGenes.prop % 4, eye = pGenes.glint % 4;
    fill(3, 12, 12, 6, 6); hatch(3, 12, 7, 6, 2); fill(4, 6, 10, 8, 2); fill(8, 6, 7, 6, 1);
    if (ear === 0) { fill(4, 2, 3, 4, 1); fill(11, 3, 3, 3, 1); }
    else if (ear === 1) { fill(3, 1, 2, 5, 4); put(2, 1, 5); fill(12, 2, 2, 4, 4); }
    else if (ear === 2) { fill(3, 5, 3, 2, 1); fill(12, 5, 3, 2, 1); }
    else { fill(5, 2, 2, 4, 2); fill(9, 1, 2, 5, 1); fill(13, 2, 2, 4, 2); }
    if (snout === 0) { fill(13, 8, 5, 5, 1); fill(12, 11, 6, 1, 3); put(14, 12, 1); put(16, 12, 1); }
    else if (snout === 1) { fill(13, 7, 5, 4, 2); fill(14, 10, 4, 2, 4); put(17, 11, 5); }
    else if (snout === 2) { fill(12, 9, 6, 4, 1); fill(13, 11, 5, 1, 3); put(15, 10, 5); put(17, 12, 1); }
    else { fill(13, 8, 4, 5, 2); fill(16, 9, 2, 3, 4); }
    if (crest === 0) { put(3, 8, 1); put(2, 10, 2); put(3, 12, 1); }
    else if (crest === 1) { fill(2, 7, 3, 6, 6); put(2, 8, 4); put(2, 11, 4); }
    else if (crest === 2) { for (let y = 7; y <= 13; y += 2) { put(3, y, 1); put(4, y, 4); } }
    else { fill(3, 10, 4, 4, 2); }
    fill(10, 8, 3, 2, 3);
    if (eye === 0) { put(11, 8, 4); put(12, 8, 5); }
    else if (eye === 1) { put(10, 8, 5); put(12, 8, 5); }
    else if (eye === 2) { fill(10, 8, 3, 1, 4); put(12, 8, 5); }
    else { put(11, 8, 5); put(11, 9, 4); }
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: opts.ditherLv, hitFlash: opts.hitFlash, outline: true }); return;
  }
  if (archetype === 'mech') {
    const chassis = pGenes.shoulder % 4, visor = pGenes.glint % 4, ant = pGenes.head % 4, core = pGenes.prop % 4;
    fill(3, 12, 14, 6, 6); fill(4, 12, 12, 4, 2);
    if (chassis === 0) { fill(5, 4, 10, 8, 2); fill(8, 4, 7, 6, 1); }
    else if (chassis === 1) { fill(4, 5, 12, 7, 2); fill(2, 10, 3, 6, 1); fill(15, 10, 3, 6, 1); }
    else if (chassis === 2) { fill(6, 3, 8, 9, 2); fill(4, 8, 12, 4, 1); }
    else { fill(4, 4, 12, 8, 6); hatch(4, 4, 12, 8, 2); }
    if (ant === 0) { fill(6, 1, 1, 3, 1); put(6, 1, 5); }
    else if (ant === 1) { fill(5, 1, 1, 3, 1); fill(14, 1, 1, 3, 1); put(14, 1, 5); }
    else if (ant === 2) { fill(8, 1, 4, 3, 2); put(10, 1, 4); }
    else { fill(13, 2, 4, 2, 1); put(16, 2, 5); }
    fill(6, 6, 9, 3, 3);
    if (visor === 0) { fill(8, 7, 6, 1, 4); put(11, 7, 5); }
    else if (visor === 1) { put(8, 7, 5); put(12, 7, 5); }
    else if (visor === 2) { fill(7, 7, 7, 1, 5); }
    else { fill(9, 6, 3, 3, 4); put(10, 7, 5); }
    if (core === 0) { fill(9, 14, 3, 3, 3); put(10, 15, 5); }
    else if (core === 1) { fill(7, 14, 6, 2, 4); }
    else if (core === 2) { put(8, 15, 5); put(11, 15, 5); }
    else { fill(8, 13, 4, 4, 3); fill(9, 14, 2, 2, 4); }
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: opts.ditherLv, hitFlash: opts.hitFlash, outline: true }); return;
  }

  const sh = pGenes.shoulder, hd = pGenes.head, gl = pGenes.glint, pr = pGenes.prop;
  fill(3, 13, 14, 6, 6); hatch(3, 13, 8, 6, 2); fill(8, 13, 7, 5, 2); fill(11, 13, 4, 3, 1); fill(8, 11, 4, 3, 2);
  if (sh === 0) { fill(1, 12, 5, 6, 2); fill(14, 12, 5, 6, 2); put(10, 14, 4); }
  else if (sh === 1) { fill(5, 10, 2, 5, 1); fill(13, 10, 2, 5, 1); fill(9, 14, 2, 5, 4); }
  else if (sh === 2) { fill(3, 12, 14, 7, 6); fill(6, 12, 8, 7, 2); fill(9, 13, 2, 6, 4); }
  else if (sh === 3) { fill(4, 13, 12, 2, 1); put(9, 15, 4); }
  else if (sh === 4) { fill(2, 13, 16, 5, 2); fill(9, 14, 2, 2, 4); }
  else if (sh === 5) { fill(2, 11, 16, 7, 6); for (let bx = 2; bx <= 16; bx += 3) fill(bx, 11, 2, 3, 1); }
  else if (sh === 6) { fill(5, 13, 10, 3, 6); fill(10, 16, 3, 3, 1); }
  else { fill(6, 13, 8, 6, 2); fill(7, 15, 6, 1, 3); }

  fill(6, 4, 8, 8, 2); fill(10, 4, 4, 7, 1); fill(6, 4, 3, 8, 6); fill(7, 11, 6, 1, 3);
  if (hd === 0) { fill(5, 4, 10, 8, 6); fill(6, 6, 8, 4, 3); fill(3, 3, 3, 2, 1); fill(14, 3, 3, 2, 1); }
  else if (hd === 1) { fill(2, 5, 16, 2, 3); fill(5, 2, 10, 3, 6); fill(5, 4, 10, 1, 4); }
  else if (hd === 2) { fill(4, 2, 12, 10, 6); fill(6, 5, 8, 6, 3); }
  else if (hd === 3) { fill(5, 3, 10, 9, 2); fill(6, 7, 9, 2, 3); fill(9, 2, 2, 3, 4); }
  else if (hd === 4) { fill(5, 3, 10, 4, 2); fill(5, 7, 10, 2, 4); fill(8, 7, 6, 1, 5); }
  else if (hd === 5) { fill(5, 3, 10, 2, 4); put(10, 1, 5); }
  else if (hd === 6) { fill(5, 3, 10, 3, 6); fill(1, 5, 3, 5, 6); }
  else if (hd === 7) { fill(4, 3, 3, 11, 6); fill(13, 3, 3, 10, 2); fill(5, 2, 10, 3, 6); }
  else if (hd === 8) { fill(5, 3, 10, 3, 6); put(9, 1, 2); }
  else if (hd === 9) { fill(4, 2, 2, 3, 1); fill(14, 2, 2, 3, 1); fill(4, 5, 12, 7, 2); }
  else if (hd === 10) { fill(6, 1, 8, 1, 4); fill(4, 3, 12, 9, 6); }
  else { fill(5, 3, 10, 9, 2); fill(7, 6, 7, 3, 3); fill(9, 7, 3, 1, 4); }

  if (hd !== 4 && hd !== 11) {
    if (gl === 0) { put(8, 7, 4); put(12, 7, 5); }
    else if (gl === 1) { fill(11, 7, 2, 1, 5); }
    else if (gl === 2) { fill(7, 7, 3, 2, 3); fill(11, 7, 3, 2, 3); put(8, 7, 5); put(12, 7, 5); }
    else if (gl === 3) { fill(11, 6, 3, 3, 3); put(12, 7, 5); }
    else if (gl === 4) { fill(7, 7, 7, 1, 4); put(10 + (opts.glintPulse ? 2 : 0), 7, 5); }
    else if (gl === 5) { put(8, 7, 4); put(12, 7, 4); put(10, 5, 5); }
    else { fill(7, 7, 6, 1, 3); put(9, 7, 5); }
  }
  if (pr === 0) { put(16, 11, 2); put(17, 9, 1); put(18, 7, 5); }
  else if (pr === 1) { fill(15, 11, 4, 2, 2); put(18, 11, 5); }
  else if (pr === 2) { fill(16, 9, 1, 6, 2); fill(15, 7, 3, 3, 4); }
  else if (pr === 3) { fill(15, 12, 3, 4, 3); fill(16, 13, 1, 2, 5); }
  else if (pr === 4) { fill(16, 11, 3, 6, 1); fill(17, 12, 1, 4, 4); }
  else { put(16, 8, 5); fill(17, 10, 2, 1, 4); }

  renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: opts.ditherLv, hitFlash: opts.hitFlash, outline: true });
}


// === 通用非战斗 & 全模块复用像素组件（供 02_character / 03_check / 04_loot_lvup / 05_vignette / 01_combat 共享） ===
function drawBeveledCard(vCtx, x, y, w, h, pal, tone, opts = {}) {
  const ix = Math.round(x), iy = Math.round(y), iw = Math.max(8, Math.round(w)), ih = Math.max(8, Math.round(h));
  const t = tone || pal.GOLD;
  const bevel = opts.bevel !== false;
  vCtx.fillStyle = pal.K0;
  vCtx.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);
  vCtx.fillStyle = opts.bgHex || pal.K1;
  vCtx.fillRect(ix, iy, iw, ih);
  if (opts.hatch !== false) fillHatch(vCtx, ix + 1, iy + 1, iw - 2, ih - 2, 4, pal.K0, Boolean(opts.reverseHatch));
  vCtx.fillStyle = opts.active ? t.hi : pal.K3;
  vCtx.fillRect(ix, iy, iw, 1);
  vCtx.fillRect(ix, iy, 1, ih);
  vCtx.fillStyle = opts.active ? t.mid : pal.K2;
  vCtx.fillRect(ix + iw - 1, iy, 1, ih);
  vCtx.fillRect(ix, iy + ih - 1, iw, 1);
  if (bevel) {
    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(ix, iy, 1, 1); vCtx.fillRect(ix + iw - 1, iy, 1, 1);
    vCtx.fillRect(ix, iy + ih - 1, 1, 1); vCtx.fillRect(ix + iw - 1, iy + ih - 1, 1, 1);
  }
}

function drawSegmentedBar(vCtx, x, y, w, h, pct, pal, opts = {}) {
  const ix = Math.round(x), iy = Math.round(y), iw = Math.max(8, Math.round(w)), ih = Math.max(4, Math.round(h));
  const segs = Math.max(2, Math.min(12, opts.segs || Math.floor((iw - 2) / 4)));
  const lit = Math.ceil(clamp(pct, 0, 1) * segs);
  const segW = Math.max(2, Math.floor((iw - 2 - (segs - 1)) / segs));
  const hiCol = opts.hiCol || pal.K3, midCol = opts.midCol || pal.K2;
  vCtx.fillStyle = pal.K0; vCtx.fillRect(ix, iy, iw, ih);
  for (let s = 0; s < segs; s++) {
    const sx = ix + 1 + s * (segW + 1);
    if (sx + segW > ix + iw - 1) break;
    vCtx.fillStyle = s < lit ? hiCol : pal.K1;
    vCtx.fillRect(sx, iy + 1, segW, 1);
    vCtx.fillStyle = s < lit ? midCol : pal.K1;
    vCtx.fillRect(sx, iy + 2, segW, Math.max(1, ih - 3));
  }
}

function drawPixelDie(vCtx, cx, cy, sides, value, pal, tone, opts = {}) {
  const ix = Math.round(cx), iy = Math.round(cy), r = Math.max(7, Math.round(opts.radius || 10));
  const t = tone || pal.GOLD;
  // 实心切角多面像素骰体（适配 d20 / d100 / d6，03_check 检定复用）
  for (let dy = -r; dy <= r; dy++) {
    const cut = sides === 6 ? (Math.abs(dy) >= r - 1 ? 1 : 0) : Math.floor(Math.abs(dy) * 0.62);
    const hw = Math.max(2, r - cut);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(ix - hw - 1, iy + dy, hw * 2 + 3, 1);
    vCtx.fillStyle = dy < 0 ? pal.K2 : pal.K1; vCtx.fillRect(ix - hw, iy + dy, hw * 2 + 1, 1);
    if (dy === -r || dy === r) { vCtx.fillStyle = t.hi; vCtx.fillRect(ix - hw, iy + dy, hw * 2 + 1, 1); }
    else {
      vCtx.fillStyle = t.mid; vCtx.fillRect(ix - hw, iy + dy, 1, 1); vCtx.fillRect(ix + hw, iy + dy, 1, 1);
    }
  }
  const label = value !== null && value !== undefined ? String(value) : `D${sides || 20}`;
  drawPixelText(vCtx, label, ix, iy, pal.K3, opts.isCrit ? pal.GOLD.hi : (opts.isFumble ? pal.RED.hi : t.hi), pal.K0, 1, 'center');
}



// === 统一舞台时间轴控制器（REDLINE-5 完整热卸载 + theaterAutoPlay + 慢帧降级熔断 + 面板热重绘） ===
const controllers = new Set(), ctrlByCanvas = new WeakMap();
let stageIO = null;
let _visBoundDoc = null;

function _onVisibilityChange() {
  if (!_hostDoc) return;
  for (const c of controllers) {
    if (_hostDoc.hidden) c.pause();
    else if (c.visible && c.wantPlay && !c.finished) c.start();
  }
}

function _ensureLifecycleHooks() {
  if (_hostDoc && _visBoundDoc !== _hostDoc) {
    if (_visBoundDoc) _visBoundDoc.removeEventListener('visibilitychange', _onVisibilityChange);
    _hostDoc.addEventListener('visibilitychange', _onVisibilityChange);
    _visBoundDoc = _hostDoc;
  }
  if (!stageIO && typeof _hostWin?.IntersectionObserver === 'function') {
    stageIO = new _hostWin.IntersectionObserver((entries) => {
      for (const e of entries) {
        const c = ctrlByCanvas.get(e.target); if (!c) continue;
        c.visible = e.isIntersecting;
        if (!c.visible) c.pause();
        else {
          if (!c.hasPainted) c.drawFrame(false);
          if (c.wantPlay && !c.finished && !_hostDoc?.hidden) c.start();
        }
      }
    }, { threshold: 0.05 });
  }
  return stageIO;
}

function repaintAllActiveStages() {
  for (const c of controllers) {
    if (c.visible) c.drawFrame(false);
    else c.hasPainted = false;
  }
}

function clearBackdropCache() {
  for (const cv of BG_CACHE.values()) releaseCanvas(cv);
  BG_CACHE.clear();
}

function destroyKernel() {
  for (const c of Array.from(controllers)) c.destroy();
  controllers.clear();
  if (stageIO) { try { stageIO.disconnect(); } catch (_) {} stageIO = null; }
  if (_visBoundDoc) {
    try { _visBoundDoc.removeEventListener('visibilitychange', _onVisibilityChange); } catch (_) {}
    _visBoundDoc = null;
  }
  clearPatternCache();
  clearBackdropCache();
}

// === 移动端与多视口统一安全区度量与夹紧原语（L1 Zero UI） ===
function computeStageMetrics(w, h, vw, vh) {
  const sw = Math.max(1, Math.round(Number(w) || 320));
  const sh = Math.max(1, Math.round(Number(h) || 96));
  const vW = Math.max(1, Math.round(Number(vw) || Math.max(80, Math.floor(sw / 2))));
  const vH = Math.max(1, Math.round(Number(vh) || Math.max(40, Math.floor(sh / 2))));
  const scaleX = clamp(vW / 240, 0.56, 1.0);
  const scaleY = clamp(vH / 56, 0.76, 1.0);
  const scale = Math.min(scaleX, scaleY);
  const tier = sw < 340 ? 'compact' : (sw < 460 ? 'mobile' : 'wide');
  const isNarrow = sw < 430;
  const isCompact = tier === 'compact';
  const padX = clamp(Math.round(vW * 0.06), 6, 16);
  const padTop = clamp(Math.round(vH * 0.10), 4, 8);
  const padBot = clamp(Math.round(vH * 0.07), 3, 6);
  const safeW = Math.max(16, vW - padX * 2);
  const safeH = Math.max(16, vH - padTop - padBot);
  const safeBox = {
    x0: padX,
    x1: Math.min(vW, padX + safeW),
    y0: padTop,
    y1: Math.min(vH, padTop + safeH),
    w: safeW,
    h: safeH
  };
  return {
    w: sw, h: sh, vw: vW, vh: vH,
    scaleX, scaleY, scale,
    pxScale: Math.min(sw / vW, sh / vH),
    tier, isNarrow, isCompact,
    padX, padTop, padBot, safeBox
  };
}

function clampToSafeBox(cx, cy, halfW, halfH, safeBox) {
  const box = isObj(safeBox) ? safeBox : {};
  const x0 = Number.isFinite(Number(box.x0)) ? Number(box.x0) : 0;
  const x1 = Number.isFinite(Number(box.x1)) ? Number(box.x1) : (Number.isFinite(Number(box.vw)) ? Number(box.vw) : 240);
  const y0 = Number.isFinite(Number(box.y0)) ? Number(box.y0) : 0;
  const y1 = Number.isFinite(Number(box.y1)) ? Number(box.y1) : (Number.isFinite(Number(box.vh)) ? Number(box.vh) : 56);
  const hw = Math.max(0, Number(halfW) || 0);
  const hh = Math.max(0, Number(halfH) || 0);
  const spanW = Math.max(1, x1 - x0);
  const spanH = Math.max(1, y1 - y0);
  let x, fitScaleX = 1;
  if (hw * 2 >= spanW) {
    x = (x0 + x1) * 0.5;
    fitScaleX = spanW / Math.max(1, hw * 2);
  } else {
    x = clamp(Number(cx) || 0, x0 + hw, x1 - hw);
  }
  let y, fitScaleY = 1;
  if (hh * 2 >= spanH) {
    y = (y0 + y1) * 0.5;
    fitScaleY = spanH / Math.max(1, hh * 2);
  } else {
    y = clamp(Number(cy) || 0, y0 + hh, y1 - hh);
  }
  return {
    x, y,
    fitScale: Math.min(fitScaleX, fitScaleY),
    clampedX: x !== cx,
    clampedY: y !== cy
  };
}

function createStageController(stageEl, heightPx, mod, getStageData, onTickInfo, onStateChange, opts = {}) {
  if (!_hostDoc || !stageEl) return null;
  const canvas = _hostDoc.createElement('canvas'); canvas.className = 'pixel-stage-canvas';
  const badge = _hostDoc.createElement('span'); badge.className = 'pixel-stage-badge'; badge.textContent = 'PAUSE';
  stageEl.replaceChildren(canvas, badge);
  let vCanvas = null;
  let resizeObserver = null;
  let resizeTimer = null;
  let resizeFallbackBound = false;
  let lastObsW = 0, lastObsH = 0;
  const io = _ensureLifecycleHooks();
  const autoPlay = opts.autoPlay !== undefined ? Boolean(opts.autoPlay) : true;
  const emitState = (st) => { if (typeof onStateChange === 'function') onStateChange(st); };
  const raf = (fn) => (_hostWin?.requestAnimationFrame || requestAnimationFrame)(fn);
  const caf = (id) => (_hostWin?.cancelAnimationFrame || cancelAnimationFrame)(id);
  const setT = (fn, ms) => (_hostWin?.setTimeout || setTimeout)(fn, ms);
  const clrT = (id) => (_hostWin?.clearTimeout || clearTimeout)(id);

  const resolveTargetH = (wPx) => {
    if (typeof opts.resolveHeightPx === 'function') {
      try {
        const v = Math.round(Number(opts.resolveHeightPx(wPx)));
        if (Number.isFinite(v) && v >= 64) return v;
      } catch (_) {}
    }
    return heightPx;
  };

  const ctrl = {
    canvas, visible: !io, hasPainted: false, wantPlay: autoPlay, finished: !autoPlay,
    simMs: 0, hitStopMs: 0, invertMs: 0, invertKind: 'invert', triggered: new Set(),
    rafId: null, lastTick: 0, lastDraw: 0, slowFrames: 0, lastMetrics: null,
    drawFrame(allowInvert = false) {
      const data = getStageData(); if (!data) return;
      const t0 = _hostWin?.performance?.now ? _hostWin.performance.now() : Date.now();
      const rect = stageEl.getBoundingClientRect();
      const rawW = Math.round(rect.width || stageEl.clientWidth || 320);
      const targetH = resolveTargetH(rawW);
      try {
        if (typeof opts.resolveHeightPx === 'function' && stageEl.style && stageEl.style.height !== targetH + 'px') {
          stageEl.style.height = targetH + 'px';
        }
      } catch (_) {}
      const rawH = Math.round(rect.height || stageEl.clientHeight || targetH);
      const w = Math.max(160, rawW);
      const h = typeof opts.resolveHeightPx === 'function' ? targetH : Math.max(targetH, rawH);
      lastObsW = w; lastObsH = h;
      const dpr = Math.min(_hostWin?.devicePixelRatio || 1, 2), bw = Math.round(w * dpr), bh = Math.round(h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
      const vw = Math.max(80, Math.floor(w / 2)), vh = Math.max(40, Math.floor(h / 2));
      if (!vCanvas || vCanvas.width !== vw || vCanvas.height !== vh) { releaseCanvas(vCanvas); vCanvas = createOffscreen(vw, vh); }
      const ctx = canvas.getContext('2d', { alpha: false }); if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const durMs = mod.getDurationMs(data);
      const metrics = computeStageMetrics(w, h, vw, vh);
      ctrl.lastMetrics = metrics;
      const info = mod.renderFrame(ctx, vCanvas, { w, h }, ctrl.simMs, durMs, data, {
        invertNow: allowInvert && ctrl.invertMs > 0 && prefs.enableInvertFlash,
        invertKind: ctrl.invertKind || 'invert',
        pal: getPal(), paletteId: prefs.paletteId, tickerStyle: prefs.tickerStyle,
        metrics
      });
      ctrl.hasPainted = true;
      const elapsed = (_hostWin?.performance?.now ? _hostWin.performance.now() : Date.now()) - t0;
      if (elapsed > 28) {
        ctrl.slowFrames++;
        if (ctrl.slowFrames >= 6 && prefs.perfTier !== 'eco') {
          prefs.perfTier = prefs.perfTier === 'high' ? 'retro' : 'eco';
          ctrl.slowFrames = 0;
        }
      } else {
        ctrl.slowFrames = 0;
      }
      if (typeof onTickInfo === 'function' && info) onTickInfo(info);
    },
    start() {
      if (ctrl.rafId || _hostDoc?.hidden || !ctrl.visible) return;
      const data = getStageData(); if (!data) return;
      ctrl.wantPlay = true; ctrl.finished = false; ctrl.lastTick = 0; ctrl.lastDraw = 0; badge.textContent = 'PAUSE';
      emitState('play');
      const durMs = mod.getDurationMs(data), triggers = mod.getTriggers(data, Boolean(opts.isStudio));
      const step = (now) => {
        if (_hostDoc?.hidden || !ctrl.visible) { ctrl.pause(); return; }
        const rawDt = ctrl.lastTick > 0 ? Math.min(80, Math.max(0, now - ctrl.lastTick)) : 0;
        const spd = clamp(Number(prefs.playbackSpeed) || 1.0, 0.25, 2.5);
        const dt = rawDt * spd;
        ctrl.lastTick = now;
        if (ctrl.invertMs > 0) ctrl.invertMs = Math.max(0, ctrl.invertMs - rawDt);
        if (ctrl.hitStopMs > 0) ctrl.hitStopMs = Math.max(0, ctrl.hitStopMs - dt);
        else {
          const prev = ctrl.simMs; ctrl.simMs += dt;
          for (const tr of triggers) {
            if (!ctrl.triggered.has(tr.id) && prev < tr.atMs && ctrl.simMs >= tr.atMs) {
              ctrl.triggered.add(tr.id);
              if (tr.stopMs > 0) { ctrl.simMs = tr.atMs; ctrl.hitStopMs = tr.stopMs; ctrl.lastDraw = 0; }
              if (tr.invMs > 0) { ctrl.invertMs = tr.invMs; ctrl.invertKind = tr.invKind || 'invert'; ctrl.lastDraw = 0; }
              break;
            }
          }
        }
        if (ctrl.simMs >= durMs) {
          ctrl.simMs = durMs - 1; ctrl.invertMs = 0; ctrl.drawFrame(false);
          ctrl.finished = true; ctrl.wantPlay = false; ctrl.rafId = null; badge.textContent = 'REPLAY';
          emitState('finished');
          return;
        }
        const interval = prefs.perfTier === 'high' ? 32 : (prefs.perfTier === 'eco' ? 125 : 66);
        if (!ctrl.lastDraw || (now - ctrl.lastDraw) >= interval) { ctrl.lastDraw = now; ctrl.drawFrame(true); }
        ctrl.rafId = raf(step);
      };
      ctrl.rafId = raf(step);
    },
    pause() { if (ctrl.rafId) { caf(ctrl.rafId); ctrl.rafId = null; } if (!ctrl.finished) { badge.textContent = 'PLAY'; emitState('pause'); } },
    replay(startMs = 0) {
      ctrl.pause(); ctrl.simMs = Math.max(0, startMs); ctrl.hitStopMs = 0; ctrl.invertMs = 0; ctrl.invertKind = 'invert';
      ctrl.triggered.clear();
      const data = getStageData();
      if (data && startMs > 0) {
        for (const tr of mod.getTriggers(data, Boolean(opts.isStudio))) {
          if (tr.atMs < startMs) ctrl.triggered.add(tr.id);
        }
      }
      ctrl.finished = false; ctrl.wantPlay = true; ctrl.visible = true;
      ctrl.drawFrame(false);
      ctrl.start();
    },
    showPreview(targetBeatIdx = null) {
      ctrl.pause(); const data = getStageData(); if (!data) return;
      const durMs = mod.getDurationMs(data);
      if (typeof targetBeatIdx === 'number' && data.timeline?.events?.[targetBeatIdx]) {
        const ev = data.timeline.events[targetBeatIdx], bMs = data.timeline.beatMs;
        const hc = ev.recipe?.cadence?.hitCut || 0.40;
        ctrl.simMs = Math.min(targetBeatIdx * bMs + Math.round(bMs * Math.min(0.84, hc + 0.08)), durMs - 40);
      } else {
        ctrl.simMs = mod.getPreviewMs(data, durMs);
      }
      ctrl.hitStopMs = 0; ctrl.invertMs = 0; ctrl.triggered.clear(); ctrl.finished = true; ctrl.wantPlay = false; ctrl.visible = true;
      ctrl.drawFrame(false); badge.textContent = 'PLAY';
      emitState('preview');
    },
    destroy() {
      ctrl.pause();
      if (resizeTimer) { try { clrT(resizeTimer); } catch (_) {} resizeTimer = null; }
      if (resizeObserver) { try { resizeObserver.disconnect(); } catch (_) {} resizeObserver = null; }
      if (resizeFallbackBound && _hostWin && typeof _hostWin.removeEventListener === 'function') {
        try { _hostWin.removeEventListener('resize', scheduleResizeRepaint); } catch (_) {}
        resizeFallbackBound = false;
      }
      stageEl.removeEventListener('click', onClickStage);
      if (io) try { io.unobserve(canvas); } catch (_) {}
      controllers.delete(ctrl); ctrlByCanvas.delete(canvas);
      releaseCanvas(vCanvas); vCanvas = null; releaseCanvas(canvas);
      stageEl.style.height = '';
      stageEl.style.display = '';
    }
  };
  const scheduleResizeRepaint = () => {
    if (resizeTimer) { try { clrT(resizeTimer); } catch (_) {} }
    resizeTimer = setT(() => {
      resizeTimer = null;
      if (!controllers.has(ctrl)) return;
      const rect = stageEl.getBoundingClientRect();
      const nw = Math.max(160, Math.round(rect.width || stageEl.clientWidth || 320));
      const targetH = resolveTargetH(nw);
      const nh = typeof opts.resolveHeightPx === 'function' ? targetH : Math.max(targetH, Math.round(rect.height || stageEl.clientHeight || targetH));
      if (Math.abs(nw - lastObsW) < 2 && Math.abs(nh - lastObsH) < 2) return;
      if (ctrl.visible && !_hostDoc?.hidden) ctrl.drawFrame(false);
      else ctrl.hasPainted = false;
    }, 120);
  };
  const onClickStage = () => {
    if (ctrl.rafId) { ctrl.wantPlay = false; ctrl.pause(); }
    else if (!ctrl.finished && ctrl.simMs > 0) { ctrl.visible = true; ctrl.start(); }
    else ctrl.replay();
  };
  stageEl.addEventListener('click', onClickStage);
  controllers.add(ctrl); ctrlByCanvas.set(canvas, ctrl); if (io) io.observe(canvas);
  const RO = _hostWin?.ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
  if (typeof RO === 'function') {
    try {
      resizeObserver = new RO(() => scheduleResizeRepaint());
      resizeObserver.observe(stageEl);
    } catch (_) {
      resizeObserver = null;
    }
  }
  if (!resizeObserver && _hostWin && typeof _hostWin.addEventListener === 'function') {
    try {
      _hostWin.addEventListener('resize', scheduleResizeRepaint);
      resizeFallbackBound = true;
    } catch (_) {}
  }
  if (!autoPlay) {
    const initData = getStageData();
    if (initData) ctrl.simMs = mod.getPreviewMs(initData, mod.getDurationMs(initData));
    ctrl.finished = true; ctrl.wantPlay = false; badge.textContent = 'PLAY';
    if (ctrl.visible || opts.eagerPaint) ctrl.drawFrame(false);
  }
  return ctrl;
}


  return {
    KERNEL_VER, PALETTES, prefs, BAYER_4X4, isObj,
    setHostWindow, registerPalette, isFullColorPal,
    clamp, lerp, easeInQuad, easeOutQuad, easeOutCubic, easeOutExpo,
    hash32, makeRng, mixHex, getPal, getTone,
    createOffscreen, releaseCanvas, clearPatternCache, clearBackdropCache,
    repaintAllActiveStages, destroyKernel,
    fillBayer, fillBayerBand, fillHatch, acquireGrid, renderGridRLE,
    drawPxLine, drawCenteredPxLine, drawJaggedLine, drawPixelSpark, drawSolidDiamond, drawDitheredCloud,
    drawShockRing, drawWith1pxRim,
    drawBeveledCard, drawSegmentedBar, drawPixelDie,
    getBakedBg, drawHd2dAtmosphere, drawWeather, drawPortrait20,
    WEAPON_ICONS_16, classifyWeaponIcon, drawMatrix16,
    PX_GLYPH_5, PX_ICON_5,
    drawPixelIcon5, measurePixelText, drawPixelText, drawPixelSeal, drawComicText, drawCornerBadge,
    computeStageMetrics, clampToSafeBox,
    createStageController
  };
})();


/* ==================== ATOMIC_UTILS (全模块共享纯函数原子基础库 · Zero DOM) ==================== */
const ATOMIC_UTILS = ((K) => {
  const safeInt = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : fb; };
  const stripItemName = (raw) => String(raw || '').replace(/【[^】]*】/g, '').replace(/[（(][^）)]*[）)]/g, '').trim();

  const QUALITY_RULES = [
    { tier: 4, label: '传说', re: /传说|至臻|绝世|神话|LEGENDARY/i },
    { tier: 3, label: '史诗', re: /史诗|特装|军规|圣遗|EPIC/i },
    { tier: 2, label: '稀有', re: /稀有|唯一|特制|定制|军用|精铸|RARE|UNIQUE/i },
    { tier: 1, label: '精良', re: /精良|优秀|强化|改良|战术|UNCOMMON|FINE/i },
    { tier: 0, label: '普通', re: /普通|制式|破损|劣质|COMMON/i }
  ];

  function parseQualityTier(text) {
    const s = String(text || '');
    for (const q of QUALITY_RULES) if (q.re.test(s)) return { tier: q.tier, label: q.label };
    return { tier: 0, label: '普通' };
  }

  function classifyWeaponWeight(text) {
    const s = String(text || '');
    if (/[重巨阔大]|双手|重型|巨型/.test(s)) return 'heavy';
    if (/[轻短细匕]|双持|速|疾|迅/.test(s)) return 'light';
    return 'std';
  }

  // Ruleset v8.1.0 闭合三轴正交标签表（供 01_combat / 03_check / 04_loot_lvup 共享）
  const ORTHO_AXES = {
    form: ['斩击', '穿刺', '钝击', '射击', '弹幕', '护盾', '治疗', '召唤', '控制', '异变'],
    elem: ['无', '火', '冰', '雷', '毒', '光', '暗', '精神'],
    mech: ['单体', 'AOE', '连击', 'DOT', '穿盾真伤']
  };
  const ORTHO_FORM_SYNONYM = {
    '斩击': '斩击', '劈砍': '斩击', '挥砍': '斩击', '剑气': '斩击',
    '穿刺': '穿刺', '突刺': '穿刺', '贯通': '穿刺',
    '钝击': '钝击', '重砸': '钝击', '震击': '钝击', '格斗': '钝击',
    '射击': '射击', '箭射': '射击', '弩射': '射击', '枪击': '射击', '狙击': '射击', '霰弹': '射击',
    '弹幕': '弹幕', '齐射': '弹幕', '扫射': '弹幕', '箭雨': '弹幕', '投掷': '弹幕',
    '召唤': '召唤', '唤灵': '召唤', '招唤': '召唤',
    '护盾': '护盾', '护罩': '护盾', '屏障': '护盾', '结界': '护盾',
    '治疗': '治疗', '治愈': '治疗', '回血': '治疗', '急救': '治疗',
    '控制': '控制', '定身': '控制', '束缚': '控制', '压制': '控制', '禁锢': '控制', '眩晕': '控制',
    '异变': '异变', '弹反': '异变', '诅咒': '异变', '改写': '异变'
  };
  const ORTHO_ELEM_SYNONYM = {
    '无': '无', '物理': '无',
    '火': '火', '焰': '火', '炎': '火', '爆燃': '火',
    '冰': '冰', '霜': '冰', '寒': '冰',
    '雷': '雷', '电': '雷', '雷霆': '雷',
    '毒': '毒', '酸': '毒', '蚀': '毒', '腐蚀': '毒',
    '光': '光', '圣': '光', '圣光': '光', '圣辉': '光',
    '暗': '暗', '暗影': '暗', '幽影': '暗', '亡灵': '暗',
    '精神': '精神', '心灵': '精神', '恐惧': '精神'
  };
  const ORTHO_MECH_SYNONYM = {
    '单体': '单体',
    'AOE': 'AOE', 'aoe': 'AOE', '群体': 'AOE', '范围': 'AOE',
    '连击': '连击', '多段': '连击', '连射': '连击',
    'DOT': 'DOT', 'dot': 'DOT', '持续': 'DOT', '灼烧': 'DOT', '中毒': 'DOT', '流血': 'DOT',
    '穿盾真伤': '穿盾真伤', '真伤': '穿盾真伤', '无视护盾': '穿盾真伤'
  };

  function extractOrthoTags(text) {
    const s = String(text || '');
    let form = null, elem = null, mech = null;
    const rawTags = [];
    const bracketRe = /[\[【]([^\]】]{1,36})[\]】]/g;
    let m;
    while ((m = bracketRe.exec(s)) !== null) {
      const inner = m[1].trim();
      if (!inner) continue;
      const tokens = inner.split(/[\/|,，、\s+]+/).map(t => t.trim()).filter(Boolean);
      let matchedAny = false;
      for (const tok of tokens) {
        if (!form && ORTHO_FORM_SYNONYM[tok]) { form = ORTHO_FORM_SYNONYM[tok]; matchedAny = true; }
        else if (!elem && ORTHO_ELEM_SYNONYM[tok]) { elem = ORTHO_ELEM_SYNONYM[tok]; matchedAny = true; }
        else if (!mech && ORTHO_MECH_SYNONYM[tok]) { mech = ORTHO_MECH_SYNONYM[tok]; matchedAny = true; }
      }
      if (matchedAny) rawTags.push(`[${inner}]`);
    }
    return { form, elem, mech, explicit: Boolean(form || elem || mech), rawTag: rawTags.join(' ') };
  }

  // 多规则检定解析器（d20 / d100 / 2d6 / 骰池 / 自动生效；01_combat 与 03_check 共享）
  function parseRollFormula(formulaStr, resultStr) {
    const f = String(formulaStr || '').trim(), r = String(resultStr || '').trim(), combined = `${f} ${r}`;
    const isAuto = /免掷骰|自动生效|自动命中|必中|持续结算|部署生效|DOT|触发/.test(combined) && !/\d*d\d+|成功/i.test(f);
    let system = 'd20', dieSides = 20, naturalRoll = null, isNat20 = false, isNat1 = false, total = null, vsType = 'NONE', targetVal = null, margin = null;

    const d100M = f.match(/d100\s*[（(]\s*(\d+)\s*[）)]/i);
    const d6PairM = f.match(/2d6\s*[（(]\s*(\d+)\s*[,，+]\s*(\d+)\s*[）)]/i);
    const poolM = f.match(/(\d+)\s*成功\s*(?:vs\s*(\d+))?/i);
    const dieM = f.match(/(\d*)d(\d+)\s*[（(]\s*(\d+)\s*[）)]/i);

    if (d100M) {
      system = 'd100'; dieSides = 100; naturalRoll = safeInt(d100M[1], null); total = naturalRoll;
      const leM = f.match(/(?:<=|≤|vs)\s*(\d+)/i);
      if (leM) { vsType = 'SKILL'; targetVal = safeInt(leM[1], null); margin = targetVal - naturalRoll; }
      isNat20 = (naturalRoll !== null && naturalRoll <= 5) || /大成功|极难|暴击/i.test(combined);
      isNat1 = (naturalRoll !== null && naturalRoll >= 96) || /大失败|失手/i.test(combined);
    } else if (d6PairM) {
      system = '2d6'; dieSides = 6; naturalRoll = safeInt(d6PairM[1], 0) + safeInt(d6PairM[2], 0);
      const eqM = f.match(/=\s*(-?\d+)/); total = eqM ? safeInt(eqM[1], naturalRoll) : naturalRoll;
      vsType = 'PBTA'; targetVal = 7; margin = total - 7;
      isNat20 = (total >= 10) || /完全成功|大成功|暴击/i.test(combined);
      isNat1 = (total <= 6) || /失手|大失败/i.test(combined);
    } else if (poolM) {
      system = 'pool'; dieSides = 10; total = safeInt(poolM[1], 0);
      if (poolM[2]) { vsType = 'CONTEST'; targetVal = safeInt(poolM[2], 0); margin = total - targetVal; }
      isNat20 = (margin !== null && margin >= 3) || /大成功|暴击/i.test(combined);
      isNat1 = (total === 0 && /大失败|失手/i.test(combined));
    } else {
      if (dieM) { dieSides = safeInt(dieM[2], 20); naturalRoll = safeInt(dieM[3], null); }
      isNat20 = (dieSides === 20 && naturalRoll === 20) || /自然\s*20|大成功|暴击|NAT\s*20/i.test(combined);
      isNat1 = (dieSides === 20 && naturalRoll === 1) || /自然\s*1|大失败|失手|NAT\s*1|FUMBLE/i.test(combined);
      const eqM = f.match(/=\s*(-?\d+)/); total = eqM ? safeInt(eqM[1], null) : null;
      const vsAcM = f.match(/vs\s*(?:护甲(?:等级)?|AC)\s*[:：]?\s*(\d+)/i);
      const vsDcM = f.match(/vs\s*(?:异常\s*)?DC\s*[:：]?\s*(\d+)/i);
      const vsContestM = f.match(/vs\s*(?:对抗|敌方|目标)?\s*(\d+)/i);
      if (vsAcM) { vsType = 'AC'; targetVal = safeInt(vsAcM[1], null); }
      else if (vsDcM) { vsType = 'DC'; targetVal = safeInt(vsDcM[1], null); }
      else if (vsContestM) { vsType = 'CONTEST'; targetVal = safeInt(vsContestM[1], null); }
      if (total !== null && targetVal !== null) margin = total - targetVal;
    }

    let outcome = 'hit';
    if (isAuto) outcome = 'auto';
    else if (isNat1) outcome = 'fumble';
    else if (isNat20) outcome = 'crit';
    else if (/闪避|未命中|落空|失败|格挡|抵挡|弹开|招架|偏斜|免疫|MISS|DODGE|BLOCK/i.test(r)) outcome = 'miss';
    else if (/命中|成功|生效|击中|击破|击杀|部署|恢复|施加|触发|弹反|HIT/i.test(r)) outcome = 'hit';
    else if (margin !== null) outcome = margin >= 0 ? 'hit' : 'miss';

    const advNumM = combined.match(/(?:\+\s*优(?:势)?\s*(\d+)|优(?:势)?\s*\+\s*(\d+))/);
    const disNumM = combined.match(/(?:-\s*劣(?:势)?\s*(\d+)|劣(?:势)?\s*-\s*(\d+))/);
    const advantageDelta = advNumM
      ? Math.max(1, safeInt(advNumM[1] || advNumM[2], 1))
      : (disNumM
        ? -Math.max(1, safeInt(disNumM[1] || disNumM[2], 1))
        : (/优势|双骰取高|\bADV\b/i.test(combined) ? 1 : (/劣势|双骰取低|\bDIS\b/i.test(combined) ? -1 : 0)));
    return { raw: f, system, isAuto, dieSides, naturalRoll, isNat20, isNat1, advantageDelta, total, rollTotal: total, vsType, targetVal, margin, outcome };
  }

  function parseDamageBreakdown(dmgRaw) {
    const s = String(dmgRaw ?? '').trim();
    const isPlusSign = /^\s*\+/.test(s);
    const isSelfReflect = /敌自伤|反伤|自伤/.test(s);
    const matches = [...s.matchAll(/([+-])?\s*(\d+)\s*([一-龥A-Za-z]{0,4})/g)];
    if (!matches.length) return { total: 0, isPlusSign, isSelfReflect, parts: [] };
    let sum = 0;
    const parts = [];
    for (const m of matches) {
      const v = safeInt(m[2], 0);
      if (v > 0) { sum += v; parts.push({ val: v, tag: (m[3] || '').trim() }); }
    }
    return { total: sum, isPlusSign, isSelfReflect, parts };
  }

  function parseBuffPool(buffObj) {
    const out = { shieldPoints: 0, vehiclePoints: 0, acBonus: 0, dcBonus: 0, debuffs: [] };
    if (!K.isObj(buffObj)) return out;
    for (const [k, rawV] of Object.entries(buffObj)) {
      if (rawV === null || rawV === undefined || rawV === '') continue;
      const v = String(rawV).trim(), full = `${k} ${v}`;
      if (/[（(]\s*护盾\s*[）)]/.test(full)) { const m = v.match(/(\d+)/); if (m) out.shieldPoints += safeInt(m[1], 0); }
      if (/[（(]\s*载具\s*[）)]/.test(full)) { const m = v.match(/(\d+)/); if (m) out.vehiclePoints += safeInt(m[1], 0); }
      const acM = v.match(/AC\s*([+-]\s*\d+)/i); if (acM) out.acBonus += safeInt(acM[1].replace(/\s+/g, ''), 0);
      const dcM = v.match(/DC\s*([+-]\s*\d+)/i); if (dcM) out.dcBonus += safeInt(dcM[1].replace(/\s+/g, ''), 0);
      if (/[（(]\s*负面\s*[）)]/.test(full)) { const dotM = v.match(/(-?\d+)\s*(?:HP|生命)\s*\/\s*(?:轮|回合)/i); out.debuffs.push({ name: k, dotPerTurn: dotM ? Math.abs(safeInt(dotM[1], 0)) : 0 }); }
    }
    return out;
  }

  function parseUnitStatusString(statusText) {
    const raw = String(statusText || '').trim();
    if (!raw) return { swarmState: 'none', tags: [] };
    let swarmState = 'none';
    if (/围攻|列阵|齐射阵/.test(raw)) swarmState = 'siege';
    else if (/崩溃|溃散|溃退/.test(raw)) swarmState = 'collapsed';
    const parts = raw.split(/[·•,，、;；]+/).map(s => s.trim()).filter(Boolean);
    const tags = parts.map((p) => {
      const dotM = p.match(/(-?\d+)\s*(?:HP|生命)?\s*\/\s*(?:轮|回合)/i);
      let kind = 'stance';
      if (dotM || /灼烧|燃烧|流血|中毒|剧毒|酸蚀|腐蚀|侵蚀/.test(p)) kind = 'dot';
      else if (/眩晕|麻痹|冻结|定身|束缚|倒地|濒死|昏迷|恐惧|混乱|缴械/.test(p)) kind = 'cc';
      else if (/围攻|列阵|强化|狂暴|充能|隐身|蓄力|护盾|援护|铁壁|专注|增益/.test(p)) kind = 'buff';
      else if (/崩溃|溃散|虚弱|破甲|易伤|减速|重伤/.test(p)) kind = 'debuff';
      const element = /毒|酸/.test(p) ? '毒' : (/冰|冻/.test(p) ? '冰' : (/雷|电/.test(p) ? '雷' : (/暗|诅咒|恐/.test(p) ? '暗' : (/火|灼|燃/.test(p) ? '火' : '无'))));
      const toneKey = element === '毒' ? 'GREEN' : (element === '冰' || element === '雷' ? 'CYAN' : (element === '暗' ? 'VIOLET' : 'RED'));
      return { raw: p, kind, dotDmg: dotM ? Math.abs(safeInt(dotM[1], 0)) : 0, element, toneKey };
    });
    return { swarmState, tags };
  }

  function classifyArchetype(text, hasVehicle) {
    const full = String(text || '');
    if (/史莱姆|软泥|黏液|胶质/.test(full)) return 'slime';
    if (/幽灵|亡灵|怨灵|死灵|巫妖|幽影|恶魔/.test(full)) return 'spirit';
    if (hasVehicle || /装甲车|载具|炮台|魔像|构造|蒸汽|发条|齿轮|机关/.test(full)) return 'mech';
    if (/首领|BOSS|头目|统帅|巨龙|巨兽|霸主|魔王|领主/i.test(full)) return 'boss';
    if (/狼|虎|熊|犬|狮|虫|蛛|蛇|野兽|猎犬|鹰|禽|兽|哥布林|兽人/.test(full)) return 'beast';
    if (/重甲|板甲|铠甲|骑士|圣骑|铁壁|防爆|铁卫|重装|盾卫/.test(full)) return 'armored';
    if (/法|术|牧|祭司|巫|学者|弓手|游侠|斥候|刺客/.test(full)) return 'agile';
    return 'human';
  }

  function inferBiomeAndAtmo(loc, locSummary, time, scene = {}) {
    const locProbe = `${loc || ''} ${locSummary || ''}`.trim();
    const indoor = typeof scene.indoor === 'boolean'
      ? scene.indoor
      : /(?:Site|Area|Sector|Zone|Lab|Wing|Facility)[-\s]?\w+|地牢|密室|大厅|酒馆|矿洞|教堂|营帐|室内|洞窟|遗迹深处|宫殿|长廊|房间|仓库|地下|塔内|堡内|收容|实验室|机房/i.test(locProbe);
    let atmo = scene.atmo || '';
    if (!atmo && time) {
      if (/夜|亥|子|丑|深夜|午夜|凌晨/i.test(time)) atmo = 'night';
      else if (/黄昏|傍晚|暮|夕阳|酉/i.test(time)) atmo = 'dusk';
      else if (/白昼|正午|清晨|上午|午后|巳|午/i.test(time)) atmo = 'day';
    }
    const cleanProp = scene.propStyle === 'ruin' ? 'ruins' : (scene.propStyle === 'metro' ? 'town' : (scene.propStyle || ''));
    let biome = cleanProp;
    if (!biome && locProbe) {
      if (/堡|城墙|王座|要塞|圣殿|教堂|宫殿|地牢|黑曜|塔/.test(locProbe)) biome = 'castle';
      else if (/林|森|树|荒野|丛林|沼泽|哨卡|营地/.test(locProbe)) biome = 'forest';
      else if (/山|雪|峰|峡谷|岩|崖|矿洞|洞窟|石阶|冰/.test(locProbe)) biome = 'mountain';
      else if (/(?:Site|Area|Sector|Lab|Wing|Facility)|镇|街|巷|酒馆|市集|关卡|广场|码|桥|村|城|收容/i.test(locProbe)) biome = 'town';
      else if (/遗迹|废墟|祭坛|古墓|神庙|残垣|石碑/.test(locProbe)) biome = 'ruins';
    }
    const weather = scene.weather === 'glitch' ? 'dust' : (scene.weather || '');
    return { indoor, atmo: atmo || 'auto', biome: biome || 'auto', weather: weather || 'auto', propStyle: cleanProp };
  }

  // CH4 顶部时间条解析器（时间 | 地点 | 环境氛围，供全模块共享）
  function parseTimebarText(text) {
    const raw = String(text || '').trim();
    if (!raw) return { time: '', loc: '', weatherHint: '', raw: '' };
    const segs = raw.split(/[|｜]/).map(s => s.trim()).filter(Boolean);
    return { time: segs[0] || '', loc: segs[1] || '', weatherHint: segs[2] || '', raw };
  }

  // Ruleset v8.1.0 第三态 <fight>类型: 结算</fight> 通用识别器（含 hasTurnDelta 去重标记）
  // 仅清洗尾部明确阵营括号（如 "艾琳娜 (友方)" -> "艾琳娜"），保留形态/兵种后缀（如 "艾琳娜 (黑化)"、"哥布林 (弓手)"）
  const CAMP_SUFFIX_RE = /\s*[（(]\s*(?:友方|敌方|我方|中立|同伴|队友|主角方|敌军|敌人|怪物|首领|npc|ally|allies|foe|enemy|neutral|companion|player|boss)\s*[）)]\s*$/i;
  function stripCampSuffix(name) {
    return String(name || '').replace(CAMP_SUFFIX_RE, '').trim();
  }

  // 跨模块 worldDomain 统一归一化器（对齐 Schema / WORLD_ADAPTERS / 02_character）
  function normalizeWorldDomain(raw, target = 'canonical') {
    const s = String(raw || '').trim().toLowerCase();
    let canonical = 'arcane';
    if (s === 'scifi' || s === 'sci-fi' || s === 'cyber') canonical = 'scifi';
    else if (s === 'realistic' || s === 'grounded' || s === 'low_magic') canonical = 'grounded';
    else if (s === 'mythic' || s === 'legendary') canonical = 'mythic';
    else if (s === 'fantasy' || s === 'arcane' || s === 'magic') canonical = 'arcane';
    if (target === 'pack') return (canonical === 'grounded' || canonical === 'scifi') ? 'realistic' : 'fantasy';
    if (target === 'character') return (canonical === 'grounded' || canonical === 'scifi') ? 'grounded' : 'arcane';
    return canonical;
  }

  // Axis 4: 兼容 Render v7.8.40 原生 isSettlement 字段与 v7.8.39 rawLines[0] 的双版本结算检测
  function detectSettlement(parsed, hostWin = null, floorId = -1) {
    const p = K.isObj(parsed) ? parsed : {};
    const rawLines = Array.isArray(p.rawLines) ? p.rawLines : [];
    const hasNativeFlag = Boolean(p.isSettlement);
    const hasRawHeader = rawLines.length > 0 && /^类型[:：]\s*结算/.test(String(rawLines[0] || '').trim());
    if (!hasNativeFlag && !hasRawHeader) return null;

    const rows = [];
    let topic = String(p.topic || '').trim();
    for (const line of rawLines) {
      for (const seg of String(line || '').split(/[|｜]/).map(s => s.trim()).filter(Boolean)) {
        const idx = seg.search(/[:：]/);
        if (idx <= 0) continue;
        const k = seg.slice(0, idx).trim(), v = seg.slice(idx + 1).trim();
        if (k === '类型') continue;
        if (k === '项目' && !topic) { topic = v; continue; }
        rows.push({ k, v });
      }
    }
    const changes = Array.isArray(p.changes) ? p.changes.map(x => String(x || '').trim()).filter(Boolean) : [];
    const rules = Array.isArray(p.rules) ? p.rules.map(x => String(x || '').trim()).filter(Boolean) : [];
    const settlement = String(p.settlement || '').trim();
    if (rows.length === 0) {
      for (const ch of changes) rows.push({ k: '变动', v: ch });
      for (const rl of rules) rows.push({ k: '规则', v: rl });
      if (p.effect) rows.push({ k: '效果', v: String(p.effect).trim() });
      if (settlement) rows.push({ k: '结算', v: settlement });
    }
    const floorVars = (hostWin && typeof floorId === 'number' && floorId >= 0) ? readFloorVarsSync(hostWin, floorId) : null;
    const hasTurnDelta = Boolean(floorVars?.__mvu_turn_delta);
    return { isSettlement: true, topic: topic || '事件结算', rows, rawLines, changes, rules, settlement, hasTurnDelta };
  }

  // Axis 4: 战利品与升级归一化器（供 04_loot_lvup 与 L0 共享）
  function normalizeTurnDelta(parsed, floorVars = null) {
    const src = (K.isObj(parsed) && (parsed.mode || parsed.expDelta !== undefined || parsed.goldDelta !== undefined || parsed.levelUp || parsed.itemsGained))
      ? parsed
      : (K.isObj(floorVars?.__mvu_turn_delta) ? floorVars.__mvu_turn_delta : {});
    const levelUp = K.isObj(src.levelUp) ? {
      fromLvl: safeInt(src.levelUp.fromLvl, 1),
      toLvl: safeInt(src.levelUp.toLvl, 2),
      pb: safeInt(src.levelUp.pb, 2),
      hpGain: safeInt(src.levelUp.hpGain, 0),
      mpGain: safeInt(src.levelUp.mpGain, 0),
      grantedItems: Array.isArray(src.levelUp.grantedItems) ? src.levelUp.grantedItems : []
    } : null;
    const mode = (src.mode === 'lvup' || Boolean(levelUp)) ? 'lvup' : 'loot';
    const itemsGained = Array.isArray(src.itemsGained) ? src.itemsGained.map(it => ({ name: String(it?.name || '').trim(), delta: safeInt(it?.delta, 1) })).filter(it => it.name) : [];
    const itemsLost = Array.isArray(src.itemsLost) ? src.itemsLost.map(it => ({ name: String(it?.name || '').trim(), delta: safeInt(it?.delta, -1) })).filter(it => it.name) : [];
    return {
      mode,
      title: String(src.title || (mode === 'lvup' ? '等级提升' : '战利品结算')).trim(),
      expDelta: safeInt(src.expDelta, 0),
      goldDelta: safeInt(src.goldDelta, 0),
      itemsGained,
      itemsLost,
      levelUp,
      curExp: safeInt(src.curExp, 0),
      curGold: safeInt(src.curGold, 0),
      lvl: safeInt(src.lvl, levelUp?.toLvl || 1)
    };
  }

  // Axis 4: 4 级优先级微过场差分检测器（crisis > rest > quest > location，供 05_vignette 共享）
  function detectVignetteDiff(curStat, prevStat, opts = {}) {
    const isBaselineLost = Boolean(opts.isBaselineLost);
    const hasMainTheater = Boolean(opts.hasMainTheater);
    const empty = { isBaselineLost, hasMainTheater, kind: null, crisisDiff: null, restDiff: null, questDiff: null, locDiff: null };
    if (isBaselineLost || !K.isObj(curStat) || !K.isObj(prevStat)) return empty;

    const curHero = K.isObj(curStat['主角']) ? curStat['主角'] : {};
    const prevHero = K.isObj(prevStat['主角']) ? prevStat['主角'] : {};
    let crisisDiff = null;
    // Priority 1: 底线指标或 HP 新跌破 <=30%
    for (const [k, v] of Object.entries(curHero)) {
      if (!/底线/.test(k)) continue;
      const cm = String(v ?? '').match(/(-?\d+)\s*\/\s*(\d+)/);
      const pm = String(prevHero[k] ?? '').match(/(-?\d+)\s*\/\s*(\d+)/);
      if (!cm) continue;
      const cur = safeInt(cm[1], 0), max = Math.max(1, safeInt(cm[2], 1));
      const prev = pm ? safeInt(pm[1], cur) : max;
      if ((cur / max) <= 0.30 && (prev / max) > 0.30) {
        crisisDiff = { base: k.replace(/[（(]底线[）)]/g, '').trim() || k, cur, max, prev };
        break;
      }
    }
    if (!crisisDiff && typeof curHero['生命值'] === 'number' && typeof prevHero['生命值'] === 'number') {
      const maxHp = Math.max(1, safeInt(curHero['最大生命值'], 20));
      const curHp = safeInt(curHero['生命值'], maxHp), prevHp = safeInt(prevHero['生命值'], curHp);
      if ((curHp / maxHp) <= 0.30 && (prevHp / maxHp) > 0.30) {
        crisisDiff = { base: '生命值', cur: curHp, max: maxHp, prev: prevHp };
      }
    }
    if (crisisDiff) return { ...empty, kind: 'crisis', crisisDiff };
    if (hasMainTheater) return empty;

    // Priority 2: 休整恢复（HP/MP 显著回升或清除负面状态）
    const hpUp = (typeof curHero['生命值'] === 'number' && typeof prevHero['生命值'] === 'number') ? Math.max(0, safeInt(curHero['生命值']) - safeInt(prevHero['生命值'])) : 0;
    const mpUp = (typeof curHero['魔力值'] === 'number' && typeof prevHero['魔力值'] === 'number') ? Math.max(0, safeInt(curHero['魔力值']) - safeInt(prevHero['魔力值'])) : 0;
    const prevDebuffs = parseBuffPool(prevStat['状态Buff']).debuffs.length;
    const curDebuffs = parseBuffPool(curStat['状态Buff']).debuffs.length;
    const clearedDebuff = Math.max(0, prevDebuffs - curDebuffs);
    if (hpUp >= 4 || mpUp >= 4 || clearedDebuff > 0) {
      const allies = K.isObj(curStat['角色']) ? Object.keys(curStat['角色']).slice(0, 3) : [];
      return { ...empty, kind: 'rest', restDiff: { hpUp, mpUp, clearedDebuff, allies } };
    }

    // Priority 3: 任务里程碑变化
    const curQ = K.isObj(curStat['任务']) ? curStat['任务'] : {};
    const prevQ = K.isObj(prevStat['任务']) ? prevStat['任务'] : {};
    for (const [title, val] of Object.entries(curQ)) {
      const sVal = String(val ?? '').trim(), pVal = prevQ[title] !== undefined ? String(prevQ[title] ?? '').trim() : null;
      if (pVal === null) return { ...empty, kind: 'quest', questDiff: { op: 'add', title, sub: sVal, stamp: 'NEW' } };
      if (pVal !== sVal) {
        const done = /完成|达成|结束|已交付/.test(sVal);
        const fail = /失败|放弃|中止/.test(sVal);
        return { ...empty, kind: 'quest', questDiff: { op: done ? 'done' : (fail ? 'fail' : 'update'), title, sub: sVal, stamp: done ? 'DONE' : (fail ? 'FAIL' : 'STEP') } };
      }
    }

    // Priority 4: 场景切换
    const curEnv = K.isObj(curStat['环境']) ? curStat['环境'] : {};
    const prevEnv = K.isObj(prevStat['环境']) ? prevStat['环境'] : {};
    const curLoc = String(curEnv['地点'] || '').trim(), prevLoc = String(prevEnv['地点'] || '').trim();
    if (curLoc && prevLoc && curLoc !== prevLoc) {
      return { ...empty, kind: 'location', locDiff: { curLoc, prevLoc, locSummary: String(curEnv['地点简记'] || curEnv['场景简记'] || '').trim() } };
    }
    return empty;
  }

  // Axis 2C: 人物登场切入归一化器（供 02_character 共享）
  function normalizeCharacterProfile(parsed, scene = {}) {
    const p = K.isObj(parsed) ? parsed : {};
    const meta = K.isObj(scene?.meta) ? scene.meta : {};
    const target = String(p.target || meta.name || '未知角色').trim();
    const coreName = stripCampSuffix(p.coreName || target.split(/[·•(（]/)[0] || target) || target;
    const camp = String(p.camp || meta.camp || '').trim();
    const role = String(p.role || meta.role || '').trim();
    const panel = String(p.panel || '').trim();
    const keywords = Array.isArray(p.keywords) ? p.keywords.map(x => String(x || '').trim()).filter(Boolean) : [];
    const details = Array.isArray(p.details) ? p.details.map(d => ({ k: String(d?.k || '').trim(), v: String(d?.v || '').trim() })).filter(d => d.k) : [];
    const isEnemy = Boolean(meta.isEnemy || /敌|反派|首领|魔王|仇敌|威胁/.test(`${camp} ${role}`));
    const probe = `${target} ${camp} ${role} ${panel} ${keywords.join(' ')} ${details.map(d => d.v).join(' ')}`;
    let variant = 'heroic';
    if (/首领|BOSS|魔王|领主|霸主|统帅/i.test(probe)) variant = 'boss';
    else if (/暗影|刺客|盗贼|黑市|谍报|潜行|幽影/.test(probe)) variant = 'shadow';
    else if (/赛博|义体|机甲|收容|Site-|科技|黑客/i.test(probe)) variant = 'cyber';
    else if (/诡秘|邪神|巫妖|亡灵|诅咒|秘教|深渊|占卜/.test(probe)) variant = 'occult';
    else if (/侦探|警长|佣兵|酒馆|荒野|灰衣|冷峻/.test(probe)) variant = 'noir';
    return { target, coreName, camp, role, panel, keywords, details, isEnemy, variant };
  }

  // Host 同步只读快照读取器 + __mvu_pruned 截断保护（供 01_combat / 04_loot_lvup / 05_vignette 共享）
  function readFloorVarsSync(hostWin, floorId) {
    if (!hostWin || typeof floorId !== 'number' || floorId < 0) return null;
    try {
      const chat = hostWin.SillyTavern?.getContext?.()?.chat;
      const msg = Array.isArray(chat) ? chat[floorId] : null;
      if (!msg || !Array.isArray(msg.variables)) return null;
      return msg.variables[msg.swipe_id ?? 0] || null;
    } catch (_) { return null; }
  }

  function findPrevAiFloorVars(hostWin, floorId) {
    if (!hostWin || typeof floorId !== 'number' || floorId <= 0) return { prevVars: null, isBaselineLost: false };
    try {
      const chat = hostWin.SillyTavern?.getContext?.()?.chat;
      if (!Array.isArray(chat)) return { prevVars: null, isBaselineLost: false };
      for (let i = floorId - 1; i >= 0; i--) {
        const msg = chat[i];
        if (!msg || (i > 0 && msg.is_user)) continue;
        const vars = Array.isArray(msg.variables) ? (msg.variables[msg.swipe_id ?? 0] || null) : null;
        if (vars?.__mvu_pruned === true) return { prevVars: null, isBaselineLost: true };
        if (vars?.stat_data) return { prevVars: vars, isBaselineLost: false };
      }
    } catch (_) {}
    return { prevVars: null, isBaselineLost: false };
  }

  function resolveHostWin(preferredWin) {
    if (preferredWin && typeof preferredWin === 'object') {
      try { if (preferredWin.top && preferredWin.top.localStorage) return preferredWin.top; } catch (_) {}
      return preferredWin;
    }
    try {
      if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top;
    } catch (_) {}
    try {
      if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top;
    } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }

  return {
    safeInt, stripItemName, QUALITY_RULES, parseQualityTier, classifyWeaponWeight,
    ORTHO_AXES, extractOrthoTags, parseRollFormula, parseDamageBreakdown,
    parseBuffPool, parseUnitStatusString, classifyArchetype, inferBiomeAndAtmo,
    parseTimebarText, stripCampSuffix, normalizeWorldDomain, detectSettlement, normalizeTurnDelta, detectVignetteDiff, normalizeCharacterProfile,
    readFloorVarsSync, findPrevAiFloorVars, resolveHostWin
  };
})(MONO_KERNEL);


/* ==================== WORLD_ADAPTERS (v2.2 可拼装世界包注册表 · 级联卸载 + 资产槽位) ==================== */
const WORLD_ADAPTERS = (() => {
  const registry = new Map();
  const enabledPacks = new Set(['realistic', 'fantasy']);
  const customTrajectories = new Map();
  const customMaterials = new Map();

  const BUILTIN_PACKS = {
    realistic: {
      id: 'realistic',
      label: '纯写实',
      description: '冷兵器、弓弩、近代火器与纯动能格斗基准包',
      allowedWindups: ['stance_brace', 'reticle_lock', 'converge', 'pulse_charge', 'aura_ring'],
      allowedTrajectories: ['close_slash', 'cross_slash', 'linear_thrust', 'rapier_thrust', 'point_burst', 'hammer_smash', 'arrow_shot', 'crossbow_bolt', 'ballistic_scatter', 'arrow_volley', 'arc_lob', 'sky_drop', 'tether_lash', 'wrap_shield', 'support_beam', 'status_seal'],
      allowedMaterials: ['steel', 'kinetic_shock', 'thermal_smoke', 'caustic_mist'],
      allowedImpacts: ['cross_star', 'shock_ring', 'flame_spire', 'toxic_bloom', 'none'],
      allowedAftermaths: ['sparks_chips', 'dust_debris', 'embers_smoke', 'shock_motes', 'acid_drip'],
      semanticRules: [],
      palettePatch: null
    },
    fantasy: {
      id: 'fantasy',
      label: '原生西幻',
      description: '剑与魔法、元素法杖、棱面晶盾与圣光暗影拓展包',
      allowedWindups: ['converge', 'sky_rift', 'pulse_charge', 'aura_ring', 'stance_brace'],
      allowedTrajectories: ['arcane_bolt', 'multi_beam', 'chain_zigzag', 'shadow_rend', 'close_slash', 'linear_thrust', 'hammer_smash', 'arrow_shot', 'wrap_shield', 'support_beam', 'status_seal'],
      allowedMaterials: ['steel', 'thermal_flame', 'cryo_shard', 'voltaic_arc', 'caustic_mist', 'holy_light', 'shadow_void'],
      allowedImpacts: ['cross_star', 'shock_ring', 'flame_spire', 'prism_shatter', 'arc_web', 'toxic_bloom', 'shadow_rift', 'none'],
      allowedAftermaths: ['sparks_chips', 'dust_debris', 'embers_smoke', 'crystal_shards', 'acid_drip', 'shock_motes'],
      semanticRules: [],
      palettePatch: null
    },
    alchemy_ext: {
      id: 'alchemy_ext',
      label: '炼金火器',
      description: '可插拔示范拓展包：强化链锤、炼金爆瓶与酸雾轰击规则',
      allowedWindups: ['reticle_lock', 'converge', 'pulse_charge'],
      allowedTrajectories: ['arc_lob', 'ballistic_scatter', 'tether_lash', 'hammer_smash', 'wrap_shield'],
      allowedMaterials: ['steel', 'thermal_smoke', 'caustic_mist', 'thermal_flame'],
      allowedImpacts: ['flame_spire', 'toxic_bloom', 'shock_ring'],
      allowedAftermaths: ['embers_smoke', 'acid_drip', 'sparks_chips'],
      semanticRules: [
        { id: 'ext_alch_bomb', re: /炼金弹|炼金瓶|炼金炸弹|火药瓶/, form: '弹幕', weaponKey: 'barrage_thrown', trajectory: 'arc_lob', material: 'caustic_mist', cadence: 'delayed_burst', toneKey: 'GREEN', topology: 'attack' },
        { id: 'ext_flail', re: /链锤|流星锤|铁链重锤/, form: '控制', weaponKey: 'ctrl_tether', trajectory: 'tether_lash', material: 'steel', cadence: 'standard', toneKey: 'GOLD', topology: 'attack' }
      ],
      palettePatch: null
    }
  };
  Object.values(BUILTIN_PACKS).forEach(p => registry.set(p.id, p));

  function purgeOwnedHooks(packId) {
    for (const [k, v] of customTrajectories.entries()) {
      if (v && v.ownerPackId === packId) customTrajectories.delete(k);
    }
    for (const [k, v] of customMaterials.entries()) {
      if (v && v.ownerPackId === packId) customMaterials.delete(k);
    }
  }

  function register(id, pack) {
    const key = String(id || '').trim();
    if (!key || !pack || typeof pack !== 'object') return false;
    const prev = registry.get(key);
    if (prev && typeof prev.onUnload === 'function') {
      try { prev.onUnload(); } catch (_) {}
    }
    purgeOwnedHooks(key);
    registry.set(key, {
      ...pack,
      id: key,
      label: String(pack.label || key),
      isCustomAssetPack: Boolean(pack.isCustomAssetPack),
      allowedWindups: Array.isArray(pack.allowedWindups) ? [...pack.allowedWindups] : null,
      allowedTrajectories: Array.isArray(pack.allowedTrajectories) ? [...pack.allowedTrajectories] : null,
      allowedMaterials: Array.isArray(pack.allowedMaterials) ? [...pack.allowedMaterials] : null,
      allowedImpacts: Array.isArray(pack.allowedImpacts) ? [...pack.allowedImpacts] : null,
      allowedAftermaths: Array.isArray(pack.allowedAftermaths) ? [...pack.allowedAftermaths] : null,
      semanticRules: Array.isArray(pack.semanticRules) ? [...pack.semanticRules] : [],
      items: Array.isArray(pack.items) ? [...pack.items] : [],
      weaponVariants: Array.isArray(pack.weaponVariants) ? [...pack.weaponVariants] : [],
      vfx: Array.isArray(pack.vfx) ? [...pack.vfx] : []
    });
    return true;
  }

  function unregister(id) {
    const key = String(id || '').trim();
    if (!key || key === 'realistic') return false;
    const prev = registry.get(key);
    if (prev && typeof prev.onUnload === 'function') {
      try { prev.onUnload(); } catch (_) {}
    }
    purgeOwnedHooks(key);
    enabledPacks.delete(key);
    if (!enabledPacks.size) enabledPacks.add('realistic');
    return registry.delete(key);
  }

  function setEnabledPacks(ids) {
    const list = (Array.isArray(ids) ? ids : [ids]).map(x => String(x || '').trim()).filter(k => registry.has(k));
    enabledPacks.clear();
    (list.length ? list : ['realistic']).forEach(k => enabledPacks.add(k));
    return getEnabledPackIds();
  }

  function enablePack(id) {
    const key = String(id || '').trim();
    if (registry.has(key)) enabledPacks.add(key);
    return getEnabledPackIds();
  }

  function disablePack(id) {
    const key = String(id || '').trim();
    if (enabledPacks.has(key) && enabledPacks.size > 1) enabledPacks.delete(key);
    return getEnabledPackIds();
  }

  function togglePack(id) {
    const key = String(id || '').trim();
    if (!registry.has(key)) return getEnabledPackIds();
    if (enabledPacks.has(key)) {
      if (enabledPacks.size > 1) enabledPacks.delete(key);
    } else {
      enabledPacks.add(key);
    }
    return getEnabledPackIds();
  }

  function getEnabledPackIds() { return Array.from(enabledPacks); }
  function getEnabledPacks(overrideIds) {
    const ids = Array.isArray(overrideIds) && overrideIds.length
      ? overrideIds.filter(k => registry.has(k))
      : getEnabledPackIds();
    const finalIds = ids.length ? ids : ['realistic'];
    return finalIds.map(k => registry.get(k)).filter(Boolean);
  }

  function composeEnvelope(overrideIds) {
    const packs = getEnabledPacks(overrideIds);
    const union = (prop) => {
      const set = new Set();
      for (const p of packs) if (Array.isArray(p[prop])) p[prop].forEach(v => set.add(v));
      return set.size ? Array.from(set) : null;
    };
    const semanticRules = [];
    for (const p of packs) if (Array.isArray(p.semanticRules)) semanticRules.push(...p.semanticRules);
    return {
      packIds: packs.map(p => p.id),
      labels: packs.map(p => p.label),
      labelText: packs.map(p => p.label).join(' + '),
      windup: union('allowedWindups'),
      trajectory: union('allowedTrajectories'),
      material: union('allowedMaterials'),
      impact: union('allowedImpacts'),
      aftermath: union('allowedAftermaths'),
      semanticRules,
      hasFantasy: packs.some(p => p.id === 'fantasy' || (Array.isArray(p.allowedMaterials) && p.allowedMaterials.some(m => ['thermal_flame', 'cryo_shard', 'voltaic_arc', 'holy_light', 'shadow_void'].includes(m))))
    };
  }

  function setActive(id) { return setEnabledPacks([id])[0]; }
  function getActive() {
    const env = composeEnvelope();
    return {
      id: env.packIds.join('+'),
      label: env.labelText,
      allowedMaterials: env.material,
      semanticRules: env.semanticRules,
      palettePatch: getEnabledPacks().reduce((acc, p) => (p.palettePatch ? { ...(acc || {}), ...p.palettePatch } : acc), null)
    };
  }
  function list() {
    return Array.from(registry.values()).map(a => ({
      id: a.id, label: a.label, description: a.description || '',
      enabled: enabledPacks.has(a.id), isCustomAssetPack: Boolean(a.isCustomAssetPack)
    }));
  }
  function getEffectivePalette(basePal) {
    let pal = basePal;
    for (const p of getEnabledPacks()) {
      if (p.palettePatch && MONO_KERNEL.isObj(p.palettePatch)) pal = { ...pal, ...p.palettePatch };
      if (typeof p.paletteOverride === 'function') {
        try { const patch = p.paletteOverride(pal); if (patch && MONO_KERNEL.isObj(patch)) pal = { ...pal, ...patch }; } catch (_) {}
      }
    }
    return pal;
  }
  function invoke(hookName, ...args) {
    for (const p of getEnabledPacks()) {
      if (typeof p[hookName] === 'function') {
        try { const res = p[hookName](...args); if (res !== undefined) return res; } catch (_) {}
      }
    }
    return undefined;
  }

  function registerTrajectory(id, label, drawFn, ownerPackId = null) {
    const k = String(id || '').trim();
    if (!k || typeof drawFn !== 'function') return false;
    customTrajectories.set(k, { id: k, label: String(label || k), draw: drawFn, ownerPackId: ownerPackId ? String(ownerPackId) : null });
    return true;
  }
  function unregisterTrajectory(id) {
    return customTrajectories.delete(String(id || '').trim());
  }
  function registerMaterial(id, label, toneKey, overlayFn, ownerPackId = null) {
    const k = String(id || '').trim();
    if (!k) return false;
    customMaterials.set(k, {
      id: k, label: String(label || k), toneKey: String(toneKey || 'GOLD'),
      overlay: typeof overlayFn === 'function' ? overlayFn : null,
      ownerPackId: ownerPackId ? String(ownerPackId) : null
    });
    return true;
  }
  function unregisterMaterial(id) {
    return customMaterials.delete(String(id || '').trim());
  }
  function getCustomTrajectory(id) { return customTrajectories.get(id) || null; }
  function getCustomMaterial(id) { return customMaterials.get(id) || null; }
  function listCustomTrajectories() { return Array.from(customTrajectories.values()); }
  function listCustomMaterials() { return Array.from(customMaterials.values()); }

  // 战斗块只读资产槽位查询（严格仅扫描当前已启用的世界观包，删包/禁用瞬间归零）
  function getActiveWeaponVariants(parentWeaponKey = null, overrideIds = null) {
    const out = [];
    for (const p of getEnabledPacks(overrideIds)) {
      if (!Array.isArray(p.weaponVariants)) continue;
      for (const wv of p.weaponVariants) {
        if (!wv || !wv.id) continue;
        if (!parentWeaponKey || wv.parentWeaponKey === parentWeaponKey) {
          out.push({ ...wv, packId: p.id });
        }
      }
    }
    return out;
  }
  function findActiveWeaponVariant(variantId, overrideIds = null) {
    const target = String(variantId || '').trim();
    if (!target) return null;
    for (const p of getEnabledPacks(overrideIds)) {
      if (!Array.isArray(p.weaponVariants)) continue;
      const hit = p.weaponVariants.find(wv => wv && wv.id === target);
      if (hit) return { ...hit, packId: p.id };
    }
    return null;
  }
  function getActiveItems(overrideIds = null) {
    const out = [];
    for (const p of getEnabledPacks(overrideIds)) {
      if (!Array.isArray(p.items)) continue;
      for (const it of p.items) if (it && it.id) out.push({ ...it, packId: p.id });
    }
    return out;
  }
  function getActiveVfx(role = null, overrideIds = null) {
    const out = [];
    for (const p of getEnabledPacks(overrideIds)) {
      if (!Array.isArray(p.vfx)) continue;
      for (const fx of p.vfx) {
        if (!fx || !fx.id) continue;
        if (!role || fx.role === role) out.push({ ...fx, packId: p.id });
      }
    }
    return out;
  }
  function findActiveVfx(vfxId, overrideIds = null) {
    const target = String(vfxId || '').trim();
    if (!target) return null;
    for (const p of getEnabledPacks(overrideIds)) {
      if (!Array.isArray(p.vfx)) continue;
      const hit = p.vfx.find(fx => fx && fx.id === target);
      if (hit) return { ...hit, packId: p.id };
    }
    return null;
  }

  return {
    register, unregister, setEnabledPacks, enablePack, disablePack, togglePack,
    getEnabledPackIds, getEnabledPacks, composeEnvelope,
    setActive, getActive, list, getEffectivePalette, invoke,
    registerTrajectory, unregisterTrajectory, registerMaterial, unregisterMaterial,
    getCustomTrajectory, getCustomMaterial, listCustomTrajectories, listCustomMaterials,
    getActiveWeaponVariants, findActiveWeaponVariant, getActiveItems, getActiveVfx, findActiveVfx
  };
})();


/* ==================== MVU_ASSET_BRIDGE (v1.0.0 · 木牌 & 世界观资产包持久化/增量更新/自动卸载桥) ==================== */
/* 绝对解耦桥梁：绘画前端只产出纯 JSON 资产，本桥负责持久化、增量 Upsert、原子重编译挂载与跨模块事件广播 */
const MVU_ASSET_BRIDGE = ((K, A, WA) => {
  const BRIDGE_VER = '1.1.0-asset-bridge';
  const STORAGE_KEY_PACKS = 'MVU_ASSET_WORLD_PACKS_V2';
  const STORAGE_KEY_SPRITES = 'MVU_ASSET_SPRITE_BANK_V2';
  const EVENT_PACK_CHANGED = 'mvu:world-pack-changed';
  const EVENT_SPRITE_CHANGED = 'mvu:sprite-bank-changed';
  const EVENT_CORE_READY = 'mvu:core-ready';
  const VALID_SLOTS = new Set(['items', 'weaponVariants', 'vfx']);

  let _hostWin = A.resolveHostWin();
  let _storageBoundWin = null;
  let _coreReadyBoundWin = null;
  let _backupRegisteredCore = null;
  let _wantBackupRegister = false;
  const _packStore = new Map();   // packId -> MVU_WORLD_PACK_V2 pure JSON
  const _spriteStore = new Map(); // cleanName -> { schema, name, rig, dna, meta, updatedAt }
  const _listeners = { pack: new Set(), sprite: new Set() };

  function cloneJson(v) { return JSON.parse(JSON.stringify(v)); }

  const REGEX_META_RE = /[.*+?^${}()|[\]\\]/g;
  const REDOS_RISK_RE = /\([^)]*[+*][^)]*\)[+*?{]|[+*]{2,}|(?:\.\*){3,}|\{\s*\d{3,}/;
  function compileSafeRegex(pattern) {
    const s = String(pattern || '').trim();
    if (!s) return null;
    const capped = s.length > 160 ? s.slice(0, 160) : s;
    const buildLiteralAlt = (raw) => {
      const alts = raw.split('|').map(t => t.trim()).filter(Boolean).slice(0, 24)
        .map(t => t.replace(REGEX_META_RE, '\\$&'));
      if (!alts.length) return null;
      try { return new RegExp(alts.join('|'), 'i'); } catch (_) { return null; }
    };
    if (REDOS_RISK_RE.test(capped)) return buildLiteralAlt(capped);
    try { return new RegExp(capped, 'i'); } catch (_) { return buildLiteralAlt(capped); }
  }

  function readStorageItem(key) {
    const ls = getStorage();
    if (!ls || !key) return null;
    try { return ls.getItem(String(key)); } catch (_) { return null; }
  }

  function writeStorageItem(key, val) {
    const ls = getStorage();
    if (!ls || !key) return false;
    try { ls.setItem(String(key), String(val)); return true; } catch (_) { return false; }
  }

  function getStorage() {
    try {
      if (_hostWin && _hostWin.localStorage) return _hostWin.localStorage;
    } catch (_) {}
    return null;
  }

  function emitEvent(evName, detail) {
    const set = evName === EVENT_PACK_CHANGED ? _listeners.pack : _listeners.sprite;
    for (const fn of set) { try { fn(detail); } catch (_) {} }
    try {
      if (_hostWin && typeof _hostWin.dispatchEvent === 'function' && typeof _hostWin.CustomEvent === 'function') {
        _hostWin.dispatchEvent(new _hostWin.CustomEvent(evName, { detail }));
      }
    } catch (_) {}
  }

  function onPackChanged(fn) {
    if (typeof fn !== 'function') return () => {};
    _listeners.pack.add(fn);
    return () => _listeners.pack.delete(fn);
  }

  function onSpriteChanged(fn) {
    if (typeof fn !== 'function') return () => {};
    _listeners.sprite.add(fn);
    return () => _listeners.sprite.delete(fn);
  }

  function persistPacks() {
    const ls = getStorage();
    if (!ls) return;
    try {
      const obj = {};
      for (const [k, v] of _packStore.entries()) obj[k] = v;
      ls.setItem(STORAGE_KEY_PACKS, JSON.stringify(obj));
    } catch (_) {}
  }

  function persistSprites() {
    const ls = getStorage();
    if (!ls) return;
    try {
      const obj = {};
      for (const [k, v] of _spriteStore.entries()) obj[k] = v;
      ls.setItem(STORAGE_KEY_SPRITES, JSON.stringify(obj));
    } catch (_) {}
  }

  // --- 标准化纯 JSON 世界观资产包 ---
  function normalizeWorldPack(raw) {
    const src = K.isObj(raw) ? raw : {};
    const packId = String(src.packId || src.id || ('pack_' + Date.now())).trim();
    const toDict = (val) => {
      const out = {};
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && item.id) out[String(item.id)] = cloneJson(item);
        }
      } else if (K.isObj(val)) {
        for (const [k, v] of Object.entries(val)) {
          if (K.isObj(v)) out[String(v.id || k)] = { ...cloneJson(v), id: String(v.id || k) };
        }
      }
      return out;
    };
    return {
      schema: 'MVU_WORLD_PACK_V2',
      packId,
      label: String(src.label || src.name || packId).trim(),
      description: String(src.description || '').trim(),
      enabled: src.enabled !== false,
      updatedAt: Number(src.updatedAt) || Date.now(),
      palettePatch: K.isObj(src.palettePatch) ? cloneJson(src.palettePatch) : null,
      items: toDict(src.items),
      weaponVariants: toDict(src.weaponVariants),
      vfx: toDict(src.vfx)
    };
  }

  // --- 将纯 JSON 世界观包原子编译并挂载到 WORLD_ADAPTERS ---
  function compileAndMountPack(pack) {
    const itemsArr = Object.values(pack.items || {});
    const variantsArr = Object.values(pack.weaponVariants || {});
    const vfxArr = Object.values(pack.vfx || {});

    const compiledItems = itemsArr.map(it => ({
      ...it,
      re: compileSafeRegex(it.matchRegex || it.name)
    }));
    const compiledVariants = variantsArr.map(wv => ({
      ...wv,
      parentWeaponKey: String(wv.parentWeaponKey || 'blade_sword'),
      motionPreset: String(wv.motionPreset || 'melee_sweep'),
      re: compileSafeRegex(wv.matchRegex || wv.label)
    }));
    const compiledVfx = vfxArr.map(fx => ({
      ...fx,
      role: String(fx.role || 'trajectory'),
      anchor: String(fx.anchor || 'target'),
      re: compileSafeRegex(fx.matchRegex || fx.label)
    }));

    const semanticRules = [];
    const allowedTrajectories = [];
    const allowedMaterials = [];

    for (const fx of compiledVfx) {
      const trajKey = fx.role === 'trajectory' ? ('vfx_' + fx.id) : null;
      const matKey = fx.role === 'material_overlay' ? ('mat_' + fx.id) : null;
      if (trajKey) allowedTrajectories.push(trajKey);
      if (matKey) allowedMaterials.push(matKey);
      if (fx.re) {
        semanticRules.push({
          id: 'pack_vfx_' + fx.id,
          re: fx.re,
          form: fx.form || '斩击',
          elem: fx.elem || '无',
          mech: fx.mech || null,
          topology: fx.topology || 'attack',
          weaponKey: fx.weaponKey || 'blade_sword',
          trajectory: trajKey || fx.fallbackTrajectory || 'close_slash',
          material: matKey || fx.fallbackMaterial || 'steel',
          cadence: fx.cadence || 'standard',
          toneKey: fx.toneKey || 'GOLD',
          customVfxId: fx.id
        });
      }
    }

    for (const wv of compiledVariants) {
      if (wv.autoRoute && wv.re) {
        semanticRules.push({
          id: 'pack_wep_' + wv.id,
          re: wv.re,
          form: wv.form || '斩击',
          elem: wv.elem || '无',
          topology: wv.topology || 'attack',
          weaponKey: wv.parentWeaponKey,
          weaponVariant: wv.id,
          trajectory: wv.trajectory || 'close_slash',
          material: wv.material || 'steel',
          cadence: wv.cadence || 'standard',
          toneKey: wv.toneKey || 'GOLD'
        });
      }
    }

    const adapterPack = {
      id: pack.packId,
      label: pack.label,
      description: pack.description || ('自定义世界观包 · ' + itemsArr.length + '道具 / ' + variantsArr.length + '武器 / ' + vfxArr.length + '特效'),
      isCustomAssetPack: true,
      allowedWindups: null,
      allowedTrajectories: allowedTrajectories.length ? allowedTrajectories : null,
      allowedMaterials: allowedMaterials.length ? allowedMaterials : null,
      allowedImpacts: null,
      allowedAftermaths: null,
      semanticRules,
      palettePatch: pack.palettePatch || null,
      items: compiledItems,
      weaponVariants: compiledVariants,
      vfx: compiledVfx,
      resolveItemAction(profile, combined) {
        if (!compiledItems.length) return undefined;
        const text = String(combined || '');
        for (const it of compiledItems) {
          if (it.re && it.re.test(text)) {
            return {
              mode: it.mode || profile.mode,
              customIconId: it.id,
              customIconRig: it.rig || null,
              customPackId: pack.packId
            };
          }
        }
        return undefined;
      }
    };

    WA.register(pack.packId, adapterPack);

    // 注册归属于该 packId 的自定义轨迹/材质占位（供高分队列与低分回退共同识别，删包时自动级联清理）
    for (const fx of compiledVfx) {
      if (fx.role === 'trajectory') {
        WA.registerTrajectory('vfx_' + fx.id, fx.label || fx.id, (vCtx, ctxObj) => {
          if (ctxObj && Array.isArray(ctxObj.vfxOverlays)) {
            ctxObj.vfxOverlays.push({ vfx: fx, fxCoord: ctxObj.fx, actP: ctxObj.actP, preP: ctxObj.preP, beat: ctxObj.beat, pal: ctxObj.pal, tone: ctxObj.tone, sc: ctxObj.sc });
          }
        }, pack.packId);
      } else if (fx.role === 'material_overlay') {
        WA.registerMaterial('mat_' + fx.id, fx.label || fx.id, fx.toneKey || 'GOLD', (vCtx, ctxObj) => {
          if (ctxObj && Array.isArray(ctxObj.vfxOverlays)) {
            ctxObj.vfxOverlays.push({ vfx: fx, fxCoord: ctxObj.fx, actP: ctxObj.actP, beat: ctxObj.beat, pal: ctxObj.pal, tone: ctxObj.tone, sc: ctxObj.sc });
          }
        }, pack.packId);
      }
    }

    if (pack.enabled) WA.enablePack(pack.packId);
    else WA.disablePack(pack.packId);
  }

  function createWorldPack(packId, meta = {}) {
    const norm = normalizeWorldPack({ ...meta, packId });
    _packStore.set(norm.packId, norm);
    compileAndMountPack(norm);
    persistPacks();
    emitEvent(EVENT_PACK_CHANGED, { action: 'upsert', packId: norm.packId, slotType: null, entryId: null });
    return cloneJson(norm);
  }

  function upsertPackEntry(packId, slotType, entry) {
    const pid = String(packId || '').trim();
    if (!pid || !VALID_SLOTS.has(slotType) || !K.isObj(entry)) return null;
    let pack = _packStore.get(pid);
    if (!pack) {
      pack = normalizeWorldPack({ packId: pid, label: pid });
      _packStore.set(pid, pack);
    }
    const eid = String(entry.id || (slotType + '_' + Date.now())).trim();
    pack[slotType][eid] = { ...cloneJson(entry), id: eid, updatedAt: Date.now() };
    pack.updatedAt = Date.now();
    compileAndMountPack(pack);
    persistPacks();
    emitEvent(EVENT_PACK_CHANGED, { action: 'upsert', packId: pid, slotType, entryId: eid });
    return cloneJson(pack);
  }

  function removePackEntry(packId, slotType, entryId) {
    const pid = String(packId || '').trim();
    const eid = String(entryId || '').trim();
    const pack = _packStore.get(pid);
    if (!pack || !VALID_SLOTS.has(slotType) || !pack[slotType][eid]) return false;
    delete pack[slotType][eid];
    pack.updatedAt = Date.now();
    compileAndMountPack(pack);
    persistPacks();
    emitEvent(EVENT_PACK_CHANGED, { action: 'upsert', packId: pid, slotType, entryId: eid, removed: true });
    return true;
  }

  function deleteWorldPack(packId) {
    const pid = String(packId || '').trim();
    if (!pid) return false;
    const existed = _packStore.delete(pid);
    WA.unregister(pid);
    persistPacks();
    emitEvent(EVENT_PACK_CHANGED, { action: 'delete', packId: pid, slotType: null, entryId: null });
    return existed;
  }

  function setWorldPackEnabled(packId, enabled) {
    const pid = String(packId || '').trim();
    const pack = _packStore.get(pid);
    if (!pack) return false;
    pack.enabled = Boolean(enabled);
    if (pack.enabled) WA.enablePack(pid);
    else WA.disablePack(pid);
    persistPacks();
    emitEvent(EVENT_PACK_CHANGED, { action: 'upsert', packId: pid, slotType: null, entryId: null });
    return true;
  }

  function listWorldPacks() {
    return Array.from(_packStore.values()).map(p => ({
      packId: p.packId,
      label: p.label,
      description: p.description,
      enabled: Boolean(p.enabled),
      updatedAt: p.updatedAt,
      counts: {
        items: Object.keys(p.items || {}).length,
        weaponVariants: Object.keys(p.weaponVariants || {}).length,
        vfx: Object.keys(p.vfx || {}).length
      }
    }));
  }

  function getWorldPack(packId) {
    const p = _packStore.get(String(packId || '').trim());
    return p ? cloneJson(p) : null;
  }

  function exportWorldPack(packId) {
    return getWorldPack(packId);
  }

  function importWorldPack(packJson, opts = {}) {
    const incoming = normalizeWorldPack(packJson);
    const mergeMode = opts.mergeMode === 'replace' ? 'replace' : 'merge';
    const existing = _packStore.get(incoming.packId);
    let finalPack = incoming;
    if (existing && mergeMode === 'merge') {
      finalPack = {
        ...existing,
        label: incoming.label || existing.label,
        description: incoming.description || existing.description,
        palettePatch: incoming.palettePatch || existing.palettePatch,
        enabled: opts.autoEnable !== undefined ? Boolean(opts.autoEnable) : existing.enabled,
        updatedAt: Date.now(),
        items: { ...existing.items, ...incoming.items },
        weaponVariants: { ...existing.weaponVariants, ...incoming.weaponVariants },
        vfx: { ...existing.vfx, ...incoming.vfx }
      };
    } else if (opts.autoEnable !== undefined) {
      finalPack.enabled = Boolean(opts.autoEnable);
    }
    _packStore.set(finalPack.packId, finalPack);
    compileAndMountPack(finalPack);
    persistPacks();
    emitEvent(EVENT_PACK_CHANGED, { action: 'import', packId: finalPack.packId, mergeMode });
    return cloneJson(finalPack);
  }

  // --- 木牌银行 (__MVU_SPRITE_BANK__ V2 · 支持 scopeId 作用域隔离与精确 aliases 别名索引) ---
  function normScopeId(scopeId) {
    const s = String(scopeId || '').trim();
    return (!s || s === 'global' || s === '*') ? '' : s;
  }

  function makeSpriteKey(name, scopeId) {
    const sc = normScopeId(scopeId);
    return sc ? `${sc}::${name}` : name;
  }

  function normAliases(rawAliases, canonicalName) {
    if (!Array.isArray(rawAliases)) return [];
    const seen = new Set([canonicalName]);
    const out = [];
    for (const a of rawAliases) {
      const clean = A.stripCampSuffix(a);
      if (clean && !seen.has(clean)) { seen.add(clean); out.push(clean); }
    }
    return out;
  }

  function resolveSpriteToken(rawName, opts = {}) {
    const bank = getGlobalSpriteBank();
    if (!bank || typeof bank.get !== 'function') return null;
    const raw = String(rawName || '').trim();
    if (!raw) return null;
    const clean = A.stripCampSuffix(raw);
    const scopeId = normScopeId(opts.scopeId);
    const allowGlobal = opts.allowGlobalFallback !== false;

    const pickValid = (entry) => (entry && entry.schema === 'MVU_CHAR_TOKEN_V2' && typeof entry.drawSprite === 'function') ? entry : null;
    const lookupInScope = (sc) => {
      const kRaw = makeSpriteKey(raw, sc);
      const hitRaw = pickValid(bank.get(kRaw));
      if (hitRaw) return hitRaw;
      if (clean && clean !== raw) {
        const hitClean = pickValid(bank.get(makeSpriteKey(clean, sc)));
        if (hitClean) return hitClean;
      }
      // Scoped/global exact alias map
      const aliasMap = bank.__aliases;
      if (aliasMap && typeof aliasMap.get === 'function') {
        const targetKey = aliasMap.get(kRaw) || (clean && aliasMap.get(makeSpriteKey(clean, sc))) || '';
        if (targetKey) {
          const hitAlias = pickValid(bank.get(targetKey));
          if (hitAlias) return hitAlias;
        }
      }
      return null;
    };

    if (scopeId) {
      const scopedHit = lookupInScope(scopeId);
      if (scopedHit) return scopedHit;
    }
    if (allowGlobal) {
      // Never allow generic unnamed fallback placeholder '主角' to pull a scoped card character; global bank only holds unscoped entries
      return lookupInScope('');
    }
    return null;
  }

  function getGlobalSpriteBank() {
    const root = _hostWin || globalThis;
    if (!root.__MVU_SPRITE_BANK__) root.__MVU_SPRITE_BANK__ = new Map();
    const bank = root.__MVU_SPRITE_BANK__;
    if (!bank.__aliases) bank.__aliases = new Map();
    if (typeof bank.resolve !== 'function') {
      bank.resolve = (rawName, opts) => resolveSpriteToken(rawName, opts);
    }
    return bank;
  }

  let _bridgeScratchCv = null;
  let _bridgeScratchImgData = null;
  let _bridgeScratchW = 0;
  let _bridgeScratchH = 0;

  function buildRuntimeDrawSprite(record) {
    return (mainCtx, centerX, groundY, palIn, toneIn, frameState, opts = {}) => {
      const Engine = (_hostWin && _hostWin.CQPixelEngine) || (typeof globalThis !== 'undefined' && globalThis.CQPixelEngine) || null;
      if (!Engine || !record.rig || !mainCtx) return null;
      const renderer = buildRuntimeDrawSprite._r || (buildRuntimeDrawSprite._r = Engine.createRenderer());
      const phase = frameState?.clip || frameState?.phase || 'idle';
      let posed = record.rig;
      if (typeof Engine.sampleAnimation === 'function' && (phase === 'attack' || phase === 'hit' || phase === 'dash' || phase === 'downed' || (record.rig.clips && record.rig.clips[phase]))) {
        const prog = typeof frameState?.progress === 'number'
          ? frameState.progress
          : (phase === 'downed' ? 1 : (typeof frameState?.strikeKick === 'number' ? frameState.strikeKick : 0.4));
        posed = Engine.sampleAnimation(record.rig, phase, prog);
      } else if (typeof Engine.samplePose === 'function') {
        posed = Engine.samplePose(record.rig, frameState?.tSec || 0, phase === 'none' ? 'none' : (phase === 'float' ? 'float' : 'idle'));
      }
      if (frameState?.springState && typeof Engine.stepSpringPose === 'function') {
        posed = Engine.stepSpringPose(posed, frameState.springState, frameState?.dtSec || (1 / 60), { vx: frameState?.vx || 0, vy: frameState?.vy || 0 });
      }
      const renderP = opts.renderP || 4;
      let finalOverride = opts.paletteOverride || null;
      if (opts.hitFlash) {
        finalOverride = {};
        for (const k of Object.keys(posed.palette || {})) finalOverride[k] = (palIn && palIn.K3) || '#ecefe9';
      }
      const outlineMode = opts.outlineMode || posed.outlineMode || 'cq02';
      const outlineRatio = opts.outlineRatio || posed.outlineRatio || 0.2;
      const baseKey = typeof Engine.computeFrameCacheKey === 'function'
        ? Engine.computeFrameCacheKey(posed, {
            pixelScale: renderP,
            outlineMode,
            outlineRatio,
            paletteOverride: finalOverride,
            progress: frameState?.progress,
            timeSec: frameState?.tSec
          })
        : '';
      const cacheKey = baseKey
        ? `${record.scopeId || 'global'}|${record.name || ''}|${record.updatedAt || 0}|${baseKey}`
        : undefined;
      const res = renderer.renderToBuffer(posed, {
        pixelScale: renderP,
        paletteOverride: finalOverride,
        outlineMode,
        outlineRatio,
        progress: frameState?.progress,
        timeSec: frameState?.tSec,
        cacheKey
      });
      if (!res || !res.width || !res.height) return null;
      if (!_bridgeScratchCv) _bridgeScratchCv = K.createOffscreen(res.width, res.height);
      if (!_bridgeScratchCv) return null;
      if (_bridgeScratchCv.width !== res.width || _bridgeScratchCv.height !== res.height) {
        _bridgeScratchCv.width = res.width;
        _bridgeScratchCv.height = res.height;
      }
      const sCtx = _bridgeScratchCv.getContext('2d');
      if (!sCtx) return null;
      if (!_bridgeScratchImgData || _bridgeScratchW !== res.width || _bridgeScratchH !== res.height) {
        _bridgeScratchImgData = sCtx.createImageData(res.width, res.height);
        _bridgeScratchW = res.width;
        _bridgeScratchH = res.height;
      }
      _bridgeScratchImgData.data.set(res.data);
      sCtx.putImageData(_bridgeScratchImgData, 0, 0);
      const maxBoxW = opts.maxDrawW || 40, maxBoxH = opts.maxDrawH || 40;
      const rawScale = Math.min(maxBoxW / (posed.stageW || 32), maxBoxH / (posed.stageH || 32));
      const scale = (opts.integerSnap && rawScale >= 1) ? Math.max(1, Math.floor(rawScale)) : rawScale;
      const drawW = Math.round((res.width / renderP) * scale);
      const drawH = Math.round((res.height / renderP) * scale);
      const hasPx = Boolean(res.bbox && res.bbox.maxY >= res.bbox.minY);
      const botRatio = hasPx ? ((res.bbox.maxY + 1) / res.height) : 0.92;
      const ctrRatio = hasPx ? (((res.bbox.minX + res.bbox.maxX) * 0.5) / res.width) : 0.5;
      let dx = Math.round(centerX - drawW * ctrRatio);
      let dy = Math.round(groundY - drawH * botRatio);
      if (opts.safeRect && K.isObj(opts.safeRect)) {
        const sr = opts.safeRect;
        const sx0 = Number.isFinite(Number(sr.x0)) ? Number(sr.x0) : 0;
        const sy0 = Number.isFinite(Number(sr.y0)) ? Number(sr.y0) : 0;
        const sx1 = Number.isFinite(Number(sr.x1)) ? Number(sr.x1) : (sx0 + drawW);
        const sy1 = Number.isFinite(Number(sr.y1)) ? Number(sr.y1) : (sy0 + drawH);
        dx = (sx1 - sx0) >= drawW ? K.clamp(dx, sx0, sx1 - drawW) : Math.round((sx0 + sx1 - drawW) * 0.5);
        dy = (sy1 - sy0) >= drawH ? K.clamp(dy, sy0, sy1 - drawH) : Math.round((sy0 + sy1 - drawH) * 0.5);
      }
      mainCtx.save();
      mainCtx.imageSmoothingEnabled = false;
      if (opts.flipX) {
        mainCtx.translate(dx + drawW, dy);
        mainCtx.scale(-1, 1);
        mainCtx.drawImage(_bridgeScratchCv, 0, 0, res.width, res.height, 0, 0, drawW, drawH);
      } else {
        mainCtx.drawImage(_bridgeScratchCv, 0, 0, res.width, res.height, dx, dy, drawW, drawH);
      }
      mainCtx.restore();
      return { width: drawW, height: drawH, dx, dy, hasPixels: hasPx };
    };
  }

  function unmountSpriteKey(key) {
    const bank = getGlobalSpriteBank();
    bank.delete(key);
    if (bank.__aliases) {
      for (const [ak, target] of Array.from(bank.__aliases.entries())) {
        if (target === key) bank.__aliases.delete(ak);
      }
    }
  }

  function mountSpriteRecord(record, customDrawSprite, customDrawPlaque) {
    const bank = getGlobalSpriteBank();
    const scopeId = normScopeId(record.scopeId);
    const key = makeSpriteKey(record.name, scopeId);
    unmountSpriteKey(key);
    const aliases = normAliases(record.aliases, record.name);
    bank.set(key, {
      schema: 'MVU_CHAR_TOKEN_V2',
      engineVersion: record.engineVersion || '2.4.0',
      name: record.name,
      scopeId: scopeId || 'global',
      aliases,
      dna: record.dna || {},
      rig: record.rig,
      meta: record.meta || {},
      drawSprite: typeof customDrawSprite === 'function' ? customDrawSprite : buildRuntimeDrawSprite(record),
      drawPlaque: typeof customDrawPlaque === 'function' ? customDrawPlaque : null
    });
    if (bank.__aliases) {
      for (const al of aliases) {
        const aKey = makeSpriteKey(al, scopeId);
        if (!bank.has(aKey)) bank.__aliases.set(aKey, key);
      }
    }
  }

  function saveSpriteToken(rawName, payload = {}) {
    const name = A.stripCampSuffix(rawName);
    if (!name || !K.isObj(payload.rig)) return null;
    const scopeId = normScopeId(payload.scopeId || payload.meta?.scopeId);
    const key = makeSpriteKey(name, scopeId);
    const aliases = normAliases(payload.aliases || payload.meta?.aliases, name);
    const record = {
      schema: 'MVU_CHAR_TOKEN_V2',
      engineVersion: payload.engineVersion || '2.4.0',
      name,
      scopeId: scopeId || 'global',
      aliases,
      rig: cloneJson(payload.rig),
      dna: K.isObj(payload.dna) ? cloneJson(payload.dna) : {},
      meta: K.isObj(payload.meta) ? cloneJson(payload.meta) : {},
      updatedAt: Date.now()
    };
    _spriteStore.set(key, record);
    mountSpriteRecord(record, payload.drawSprite, payload.drawPlaque);
    if (buildRuntimeDrawSprite._r && typeof buildRuntimeDrawSprite._r.clearCache === 'function') {
      buildRuntimeDrawSprite._r.clearCache();
    }
    persistSprites();
    emitEvent(EVENT_SPRITE_CHANGED, { action: 'upsert', name, scopeId: record.scopeId, key });
    return cloneJson(record);
  }

  function removeSpriteToken(rawName, scopeId = '') {
    const name = A.stripCampSuffix(rawName);
    if (!name) return false;
    const key = makeSpriteKey(name, scopeId);
    const existed = _spriteStore.delete(key);
    unmountSpriteKey(key);
    if (buildRuntimeDrawSprite._r && typeof buildRuntimeDrawSprite._r.clearCache === 'function') {
      buildRuntimeDrawSprite._r.clearCache();
    }
    persistSprites();
    emitEvent(EVENT_SPRITE_CHANGED, { action: 'delete', name, scopeId: normScopeId(scopeId) || 'global', key });
    return existed;
  }

  function listSpriteTokens(scopeIdFilter) {
    const filterSc = scopeIdFilter !== undefined ? (normScopeId(scopeIdFilter) || 'global') : null;
    return Array.from(_spriteStore.values())
      .filter(r => !filterSc || (normScopeId(r.scopeId) || 'global') === filterSc)
      .map(r => ({
        name: r.name, scopeId: normScopeId(r.scopeId) || 'global', aliases: Array.isArray(r.aliases) ? r.aliases.slice() : [],
        schema: r.schema, engineVersion: r.engineVersion,
        role: r.meta?.role || '', camp: r.meta?.camp || '', updatedAt: r.updatedAt
      }));
  }

  function _onStorageEvent(e) {
    if (!e || (e.key !== STORAGE_KEY_PACKS && e.key !== STORAGE_KEY_SPRITES)) return;
    hydrate(_hostWin, { registerBackup: false, bindStorage: false });
  }

  function _onSuiteConfigImported(e) {
    const keys = e && e.detail && Array.isArray(e.detail.keys) ? e.detail.keys : null;
    if (keys && keys.length > 0 && !keys.includes(STORAGE_KEY_PACKS) && !keys.includes(STORAGE_KEY_SPRITES)) return;
    hydrate(_hostWin, { registerBackup: false, bindStorage: false });
  }

  function tryRegisterBackupKeys() {
    try {
      const Core = _hostWin?.__MVU_CORE__;
      if (!Core || typeof Core.registerBackupKey !== 'function') return false;
      if (_backupRegisteredCore === Core) return true;
      Core.registerBackupKey(STORAGE_KEY_PACKS);
      Core.registerBackupKey(STORAGE_KEY_SPRITES);
      Core.registerBackupKey('MVU_CUSTOM_PROC_PARTS_V2');
      _backupRegisteredCore = Core;
      return true;
    } catch (_) {
      return false;
    }
  }

  function _onCoreReady() {
    if (!_wantBackupRegister) return;
    tryRegisterBackupKeys();
  }

  function hydrate(hostWin, opts = {}) {
    if (hostWin) _hostWin = hostWin;
    else if (!_hostWin) _hostWin = A.resolveHostWin();
    const ls = getStorage();
    if (ls) {
      // 1) 水合世界观资产包（同时卸载已被其他页删除的旧自定义包）
      try {
        const rawPacks = ls.getItem(STORAGE_KEY_PACKS);
        const parsed = rawPacks ? JSON.parse(rawPacks) : {};
        const nextIds = new Set(K.isObj(parsed) ? Object.keys(parsed) : []);
        for (const oldId of Array.from(_packStore.keys())) {
          if (!nextIds.has(oldId)) {
            _packStore.delete(oldId);
            WA.unregister(oldId);
          }
        }
        if (K.isObj(parsed)) {
          for (const v of Object.values(parsed)) {
            const norm = normalizeWorldPack(v);
            _packStore.set(norm.packId, norm);
            compileAndMountPack(norm);
          }
        }
      } catch (_) {}

      // 2) 水合木牌银行（同时清理已被其他页删除的旧木牌）
      try {
        const rawSprites = ls.getItem(STORAGE_KEY_SPRITES);
        const parsed = rawSprites ? JSON.parse(rawSprites) : {};
        const nextKeys = new Set(K.isObj(parsed) ? Object.keys(parsed) : []);
        for (const oldKey of Array.from(_spriteStore.keys())) {
          if (!nextKeys.has(oldKey)) {
            _spriteStore.delete(oldKey);
            unmountSpriteKey(oldKey);
          }
        }
        if (K.isObj(parsed)) {
          for (const [storedKey, rec] of Object.entries(parsed)) {
            if (rec && rec.name && rec.rig) {
              const key = makeSpriteKey(rec.name, rec.scopeId);
              _spriteStore.set(key || storedKey, rec);
              mountSpriteRecord(rec);
            }
          }
        }
      } catch (_) {}
    }

    if (opts.bindStorage !== false && _hostWin && _storageBoundWin !== _hostWin && typeof _hostWin.addEventListener === 'function') {
      if (_storageBoundWin && typeof _storageBoundWin.removeEventListener === 'function') {
        try { _storageBoundWin.removeEventListener('storage', _onStorageEvent); } catch (_) {}
        try { _storageBoundWin.removeEventListener('mvu:suite-config-imported', _onSuiteConfigImported); } catch (_) {}
      }
      _hostWin.addEventListener('storage', _onStorageEvent);
      _hostWin.addEventListener('mvu:suite-config-imported', _onSuiteConfigImported);
      _storageBoundWin = _hostWin;
    }

    if (opts.registerBackup !== false) {
      _wantBackupRegister = true;
      tryRegisterBackupKeys();
      if (_hostWin && _coreReadyBoundWin !== _hostWin && typeof _hostWin.addEventListener === 'function') {
        if (_coreReadyBoundWin && typeof _coreReadyBoundWin.removeEventListener === 'function') {
          try { _coreReadyBoundWin.removeEventListener(EVENT_CORE_READY, _onCoreReady); } catch (_) {}
        }
        _hostWin.addEventListener(EVENT_CORE_READY, _onCoreReady);
        _coreReadyBoundWin = _hostWin;
      }
    }

    emitEvent(EVENT_PACK_CHANGED, { action: 'hydrate' });
    emitEvent(EVENT_SPRITE_CHANGED, { action: 'hydrate' });
    return { packCount: _packStore.size, spriteCount: _spriteStore.size };
  }

  function destroy() {
    if (_storageBoundWin && typeof _storageBoundWin.removeEventListener === 'function') {
      try { _storageBoundWin.removeEventListener('storage', _onStorageEvent); } catch (_) {}
      try { _storageBoundWin.removeEventListener('mvu:suite-config-imported', _onSuiteConfigImported); } catch (_) {}
    }
    _storageBoundWin = null;
    if (_coreReadyBoundWin && typeof _coreReadyBoundWin.removeEventListener === 'function') {
      try { _coreReadyBoundWin.removeEventListener(EVENT_CORE_READY, _onCoreReady); } catch (_) {}
    }
    _coreReadyBoundWin = null;
    _backupRegisteredCore = null;
    _wantBackupRegister = false;
    _listeners.pack.clear();
    _listeners.sprite.clear();
    K.releaseCanvas(_bridgeScratchCv);
    _bridgeScratchCv = null;
    _bridgeScratchImgData = null;
    _bridgeScratchW = 0;
    _bridgeScratchH = 0;
    if (buildRuntimeDrawSprite._r) {
      try { if (typeof buildRuntimeDrawSprite._r.dispose === 'function') buildRuntimeDrawSprite._r.dispose(); } catch (_) {}
      buildRuntimeDrawSprite._r = null;
    }
  }

  return {
    BRIDGE_VER, STORAGE_KEY_PACKS, STORAGE_KEY_SPRITES, EVENT_PACK_CHANGED, EVENT_SPRITE_CHANGED,
    compileSafeRegex, readStorageItem, writeStorageItem,
    normalizeWorldPack, createWorldPack, upsertPackEntry, removePackEntry, deleteWorldPack, setWorldPackEnabled,
    listWorldPacks, getWorldPack, exportWorldPack, importWorldPack,
    saveSpriteToken, removeSpriteToken, listSpriteTokens, resolveSpriteToken,
    onPackChanged, onSpriteChanged, hydrate, destroy
  };
})(MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS);