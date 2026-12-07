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

const LEGACY_MONO_IDS = new Set(['classic_mono', 'warm_ink', 'gb_slate']);

function buildHd2dPalette(spec) {
  const s = spec || {};
  return {
    name: s.name || 'HD-2D 全彩',
    mode: 'hd2d_fullcolor',
    // 向后兼容键（零 #000000 死黑，K0 为高纯度极暗冷紫收边）
    K0: s.K0 || '#181425',
    K1: s.K1 || '#2c2540',
    K2: s.K2 || '#8c83a3',
    K3: s.K3 || '#f7f1e1',
    RED:    s.RED    || { hi: '#ffd4cc', mid: '#e24a53', dark: '#802336', outline: '#3b1523' },
    GOLD:   s.GOLD   || { hi: '#fff4c4', mid: '#e6b245', dark: '#8c5a20', outline: '#3f2614' },
    CYAN:   s.CYAN   || { hi: '#d6f8ff', mid: '#48b8dc', dark: '#1f5a7a', outline: '#152a42' },
    GREEN:  s.GREEN  || { hi: '#d8ffdf', mid: '#48bd78', dark: '#206244', outline: '#142f26' },
    VIOLET: s.VIOLET || { hi: '#f0d8ff', mid: '#a86ee8', dark: '#542d85', outline: '#271742' },
    // 非纯黑材质收边色集
    OUTLINE: s.OUTLINE || {
      ink:   '#1e162b',
      warm:  '#36201a',
      cool:  '#17223a',
      moss:  '#1b2d22',
      stone: '#252436'
    },
    // MVU v8.1.0 属性轴 4 阶 Hue-Shifting 色带
    ELEM_RAMPS: s.ELEM_RAMPS || {
      fire:      { core: '#fff7d6', hi: '#ffb347', mid: '#e64935', dark: '#7a1f32', outline: '#381220' },
      ice:       { core: '#f0fcff', hi: '#9cebff', mid: '#48a4db', dark: '#234a80', outline: '#162344' },
      lightning: { core: '#f7fbff', hi: '#ffe96b', mid: '#569ef2', dark: '#30438a', outline: '#1a204a' },
      poison:    { core: '#f0ffba', hi: '#8be04e', mid: '#38995a', dark: '#254a42', outline: '#172928' },
      holy:      { core: '#fffdf2', hi: '#ffe57f', mid: '#e0a238', dark: '#8a5223', outline: '#3d2415' },
      void:      { core: '#f7deff', hi: '#d678f2', mid: '#8638ba', dark: '#3f1c66', outline: '#1e1036' },
      steel:     { core: '#f5f8ff', hi: '#c9d7e8', mid: '#7d8fa8', dark: '#414b66', outline: '#1f2336' }
    },
    // 桌游雕花立牌受光工艺材质（供 M2 消费）
    STAND_MATS: s.STAND_MATS || {
      hero_walnut:  { body: '#4a2e23', shade: '#2f1c18', bevel: '#7a4f38', trim: '#c99342', trimHi: '#ffe599', slot: '#21151c', outline: '#241418' },
      ally_ivory:   { body: '#5a5669', shade: '#393647', bevel: '#8b879e', trim: '#b8cde0', trimHi: '#eff7ff', slot: '#242233', outline: '#1e1b2e' },
      foe_obsidian: { body: '#2e2b3d', shade: '#1c1a29', bevel: '#4b4761', trim: '#787b94', trimHi: '#b4bad4', slot: '#161421', outline: '#151221' },
      boss_crimson: { body: '#36202c', shade: '#20131d', bevel: '#5c3142', trim: '#b83d4b', trimHi: '#ff969e', slot: '#1a1019', outline: '#1f101a' }
    },
    // 八方旅人 HD-2D 四层微缩箱庭场景调色表（按 atmo × biome 自动映射，控制背景明度与饱和度不抢前景）
    DIORAMA: s.DIORAMA || {
      atmo: {
        day:   { skyTop: '#3e6d9c', skyMid: '#689bc2', skyLow: '#b5cfe0', skyGlow: '#f2e4c2', cloudHi: '#f7f1e3', cloudLo: '#b9c9db', far1: '#6e87a8', far2: '#506788', farRim: '#c9dae6', haze: '#c4d6e0', beam: 'rgba(255,244,205,0.13)', light: '#ffda78', lightCore: '#fff6d1', groundTint: '#3e5446', vigTint: '#253147' },
        dusk:  { skyTop: '#302b54', skyMid: '#6b4768', skyLow: '#c2705d', skyGlow: '#f0b26c', cloudHi: '#f5cfa0', cloudLo: '#8c5368', far1: '#594263', far2: '#3f2e4d', farRim: '#d99873', haze: '#b8766c', beam: 'rgba(255,196,120,0.14)', light: '#ffbd59', lightCore: '#fff0bd', groundTint: '#3d333b', vigTint: '#24182e' },
        night: { skyTop: '#121830', skyMid: '#1d284a', skyLow: '#2d3b61', skyGlow: '#43537d', cloudHi: '#5b6c94', cloudLo: '#222d4d', far1: '#263254', far2: '#1b2440', farRim: '#6276a6', haze: '#2f3e66', beam: 'rgba(154,196,255,0.11)', light: '#ffaa44', lightCore: '#fff0b8', groundTint: '#1f283b', vigTint: '#101426' },
        war:   { skyTop: '#241a26', skyMid: '#4a262f', skyLow: '#8a3936', skyGlow: '#d16b43', cloudHi: '#b56352', cloudLo: '#3d222b', far1: '#422630', far2: '#2e1b24', farRim: '#c46a4d', haze: '#6e3636', beam: 'rgba(255,134,76,0.13)', light: '#ff8a3d', lightCore: '#ffe29e', groundTint: '#2e2226', vigTint: '#1d1218' }
      },
      biomes: {
        ruins:    { midDark: '#363b4d', midBase: '#565d70', midHi: '#8a91a3', accent: '#4d7a5c', accentHi: '#7da87e', groundA: '#4a4d5c', groundB: '#3a3d4d', groundLine: '#292b3b', groundHi: '#6b7082' },
        forest:   { midDark: '#1f3636', midBase: '#2f544a', midHi: '#537d62', accent: '#614334', accentHi: '#8f674b', groundA: '#3b4f41', groundB: '#4d4137', groundLine: '#27362e', groundHi: '#647858' },
        town:     { midDark: '#3d3442', midBase: '#695b66', midHi: '#9e8f94', accent: '#8f4641', accentHi: '#bd6c5e', groundA: '#54505e', groundB: '#444150', groundLine: '#2f2c3b', groundHi: '#787385' },
        mountain: { midDark: '#333d54', midBase: '#52617d', midHi: '#889bb5', accent: '#d2e0eb', accentHi: '#f2f7fa', groundA: '#556075', groundB: '#434d63', groundLine: '#2c3447', groundHi: '#b8c9db' },
        castle:   { midDark: '#262436', midBase: '#3f3d54', midHi: '#6c6a85', accent: '#8f2c3c', accentHi: '#c44b57', groundA: '#3d3c4f', groundB: '#2f2e40', groundLine: '#201f2e', groundHi: '#5c5b73' }
      },
      toneShift: s.toneShift || 0
    }
  };
}

const PALETTES = {
  octopath_hd2d: buildHd2dPalette({
    name: 'HD-2D 全彩'
  }),
  octopath_cinematic: buildHd2dPalette({
    name: 'HD-2D 深影',
    K0: '#141122', K1: '#251f38', K2: '#827a9c', K3: '#f5ecd9',
    DIORAMA: {
      atmo: {
        day:   { skyTop: '#315882', skyMid: '#5582ab', skyLow: '#9bb6cc', skyGlow: '#e6d3ad', cloudHi: '#ebe2cf', cloudLo: '#9eb0c4', far1: '#5a7291', far2: '#3f5473', farRim: '#b0c4d4', haze: '#a6bac9', beam: 'rgba(255,236,184,0.14)', light: '#ffd066', lightCore: '#fff2c4', groundTint: '#33453b', vigTint: '#1a2336' },
        dusk:  { skyTop: '#241f42', skyMid: '#593757', skyLow: '#a85a4c', skyGlow: '#e09d58', cloudHi: '#e8bd8e', cloudLo: '#734154', far1: '#483354', far2: '#31223d', farRim: '#c78361', haze: '#9c5f58', beam: 'rgba(255,184,105,0.15)', light: '#ffb347', lightCore: '#ffebb3', groundTint: '#302730', vigTint: '#1a1124' },
        night: { skyTop: '#0d1226', skyMid: '#17203d', skyLow: '#253152', skyGlow: '#394870', cloudHi: '#4d5d85', cloudLo: '#1b2440', far1: '#1e2847', far2: '#151c36', farRim: '#546896', haze: '#263357', beam: 'rgba(140,185,255,0.12)', light: '#ff9f38', lightCore: '#ffebad', groundTint: '#181f30', vigTint: '#0b0e1c' },
        war:   { skyTop: '#1c141f', skyMid: '#3d1e26', skyLow: '#782e2c', skyGlow: '#bd5a35', cloudHi: '#a15343', cloudLo: '#301a22', far1: '#361e26', far2: '#24141c', farRim: '#b35b40', haze: '#5c2b2b', beam: 'rgba(255,120,66,0.14)', light: '#ff7d30', lightCore: '#ffd98c', groundTint: '#241a1e', vigTint: '#140c12' }
      },
      biomes: {
        ruins:    { midDark: '#2c3040', midBase: '#495063', midHi: '#7b8294', accent: '#40694f', accentHi: '#6b946c', groundA: '#3e414f', groundB: '#303342', groundLine: '#212330', groundHi: '#5d6275' },
        forest:   { midDark: '#182b2c', midBase: '#26453e', midHi: '#446b54', accent: '#52372a', accentHi: '#7d5940', groundA: '#304237', groundB: '#40362e', groundLine: '#1f2b25', groundHi: '#54664a' },
        town:     { midDark: '#332b38', midBase: '#594d57', midHi: '#8c7e84', accent: '#7d3b37', accentHi: '#ab5e52', groundA: '#474352', groundB: '#383545', groundLine: '#262330', groundHi: '#696475' },
        mountain: { midDark: '#293247', midBase: '#45536e', midHi: '#788ba6', accent: '#c0d0de', accentHi: '#e6eff5', groundA: '#485266', groundB: '#374054', groundLine: '#232a3b', groundHi: '#a4b7cc' },
        castle:   { midDark: '#1e1c2c', midBase: '#343247', midHi: '#5c5a75', accent: '#7d2433', accentHi: '#b3404c', groundA: '#323142', groundB: '#262536', groundLine: '#191826', groundHi: '#4e4d63' }
      },
      toneShift: -0.08
    }
  }),
  octopath_dawn: buildHd2dPalette({
    name: 'HD-2D 晨光',
    K0: '#1c182c', K1: '#352e4a', K2: '#9a91b0', K3: '#faf5e8',
    DIORAMA: {
      atmo: {
        day:   { skyTop: '#4c80b0', skyMid: '#7cb0d4', skyLow: '#c6dfeb', skyGlow: '#faf0d2', cloudHi: '#fffaf0', cloudLo: '#c7d7e6', far1: '#7e99b8', far2: '#607a9c', farRim: '#dbe8f2', haze: '#d5e4eb', beam: 'rgba(255,248,214,0.15)', light: '#ffe182', lightCore: '#fff9de', groundTint: '#4b6352', vigTint: '#2f3d54' },
        dusk:  { skyTop: '#3c3666', skyMid: '#7d567a', skyLow: '#d4846e', skyGlow: '#fac282', cloudHi: '#fce0b8', cloudLo: '#9e6478', far1: '#6a5275', far2: '#4e3c5e', farRim: '#ebac88', haze: '#c98b81', beam: 'rgba(255,210,140,0.15)', light: '#ffc86e', lightCore: '#fff4c9', groundTint: '#4a3f48', vigTint: '#2e203b' },
        night: { skyTop: '#182140', skyMid: '#26355e', skyLow: '#3a4c78', skyGlow: '#526594', cloudHi: '#6c7fab', cloudLo: '#2d3b61', far1: '#324169', far2: '#243052', farRim: '#758bbf', haze: '#3b4e7d', beam: 'rgba(170,210,255,0.12)', light: '#ffb857', lightCore: '#fff3c4', groundTint: '#27324a', vigTint: '#161c33' },
        war:   { skyTop: '#302333', skyMid: '#5c323d', skyLow: '#9e4744', skyGlow: '#e37e54', cloudHi: '#c77563', cloudLo: '#4d2d38', far1: '#52323e', far2: '#3b2430', farRim: '#d67d60', haze: '#804444', beam: 'rgba(255,148,92,0.14)', light: '#ff994d', lightCore: '#ffe8ad', groundTint: '#3b2d32', vigTint: '#261820' }
      },
      biomes: {
        ruins:    { midDark: '#42485c', midBase: '#666e82', midHi: '#9ba2b5', accent: '#5c8c6c', accentHi: '#8fba90', groundA: '#575b6b', groundB: '#464a5c', groundLine: '#343747', groundHi: '#7c8194' },
        forest:   { midDark: '#284544', midBase: '#3b665a', midHi: '#649174', accent: '#735140', accentHi: '#a3785b', groundA: '#485e4e', groundB: '#5c4e43', groundLine: '#32453b', groundHi: '#758c68' },
        town:     { midDark: '#4b4152', midBase: '#7a6b78', midHi: '#b0a0a6', accent: '#a3544e', accentHi: '#d17e70', groundA: '#635f6e', groundB: '#524f61', groundLine: '#3c394a', groundHi: '#8a8599' },
        mountain: { midDark: '#3f4b66', midBase: '#627391', midHi: '#9badc7', accent: '#e0ecf5', accentHi: '#f7fbff', groundA: '#647187', groundB: '#505c75', groundLine: '#384259', groundHi: '#c9d9eb' },
        castle:   { midDark: '#312f45', midBase: '#4d4b66', midHi: '#7c7a96', accent: '#a33748', accentHi: '#d65a66', groundA: '#4b4a5e', groundB: '#3b3a4f', groundLine: '#2a293b', groundHi: '#6c6b85' }
      },
      toneShift: 0.08
    }
  })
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
function normalizePaletteId(id) {
  const key = String(id || '').trim();
  if (!key || LEGACY_MONO_IDS.has(key)) return 'octopath_hd2d';
  if (CUSTOM_PALETTES.has(key) || PALETTES[key]) return key;
  return 'octopath_hd2d';
}
function registerPalette(id, palObj) { if (id && isObj(palObj)) { CUSTOM_PALETTES.set(String(id), palObj); return true; } return false; }
function getPal(overrideId) { const id = normalizePaletteId(overrideId || prefs.paletteId); return CUSTOM_PALETTES.get(id) || PALETTES[id] || PALETTES.octopath_hd2d; }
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
  const outlineCol = opts.outlineHex || (pal.OUTLINE && pal.OUTLINE.ink) || pal.K0;
  if (outline && ditherLv >= 16 && !hitFlash) {
    vCtx.fillStyle = outlineCol;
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
        if (ditherLv < 16) {
          if (bRow[((rx + sx) % 4 + 4) % 4] < ditherLv) {
            const baseCol = lut[v] || pal.K2;
            col = ditherLv > 7 ? baseCol : mixHex(baseCol, pal.K1, 0.48);
          }
        } else {
          col = hitFlash ? (opts.flashHex || pal.K3) : (lut[v] || pal.K3);
        }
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
  ctx.fillStyle = pal.K0; ctx.fillRect(4, 4, tw, 12);
  ctx.strokeStyle = tone ? tone.mid : pal.K2; ctx.lineWidth = 1; ctx.strokeRect(4.5, 4.5, tw - 1, 11);
  ctx.fillStyle = tone ? tone.hi : pal.K3; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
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

function resolveDioramaTheme(pal, biome, atmo) {
  const base = (pal && pal.DIORAMA) || PALETTES.octopath_hd2d.DIORAMA;
  const atmoKey = (atmo === 'day' || atmo === 'dusk' || atmo === 'night' || atmo === 'war') ? atmo : 'night';
  const biomeKey = (biome && base.biomes && base.biomes[biome]) ? biome : 'ruins';
  const a = (base.atmo && base.atmo[atmoKey]) || PALETTES.octopath_hd2d.DIORAMA.atmo.night;
  const b = (base.biomes && base.biomes[biomeKey]) || PALETTES.octopath_hd2d.DIORAMA.biomes.ruins;
  // 按昼/暮/夜/战色温对生态中景与地面做统一受光调制，防止“白天素材贴夜空”
  const tintWeight = atmoKey === 'night' ? 0.46 : (atmoKey === 'war' ? 0.34 : (atmoKey === 'dusk' ? 0.24 : 0.08));
  const tintTarget = atmoKey === 'night' ? a.skyMid : (atmoKey === 'war' ? a.skyMid : (atmoKey === 'dusk' ? a.skyLow : a.skyGlow));
  const gTintTarget = a.groundTint || a.skyMid;
  const gWeight = atmoKey === 'night' ? 0.48 : (atmoKey === 'war' ? 0.36 : (atmoKey === 'dusk' ? 0.24 : 0.12));
  const litAccent = atmoKey === 'night' ? 0.26 : (atmoKey === 'war' ? 0.20 : 0.08);
  return {
    atmoKey, biomeKey, a,
    midDark: mixHex(b.midDark, tintTarget, tintWeight),
    midBase: mixHex(b.midBase, tintTarget, tintWeight),
    midHi: mixHex(b.midHi, atmoKey === 'day' ? a.skyGlow : tintTarget, atmoKey === 'day' ? 0.14 : tintWeight * 0.85),
    accent: mixHex(b.accent, tintTarget, litAccent),
    accentHi: mixHex(b.accentHi, a.skyGlow, atmoKey === 'night' ? 0.16 : 0.22),
    groundA: mixHex(b.groundA, gTintTarget, gWeight),
    groundB: mixHex(b.groundB, gTintTarget, gWeight),
    groundLine: mixHex(b.groundLine, a.vigTint || pal.K0, atmoKey === 'night' ? 0.55 : 0.35),
    groundHi: mixHex(b.groundHi, atmoKey === 'day' ? a.skyGlow : tintTarget, atmoKey === 'day' ? 0.22 : gWeight * 0.7)
  };
}

function hexToRgbaStr(hex, alpha) {
  const s = String(hex || '#181425').replace('#', '');
  const r = parseInt(s.slice(0, 2), 16) || 24;
  const g = parseInt(s.slice(2, 4), 16) || 20;
  const b = parseInt(s.slice(4, 6), 16) || 37;
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

function drawSoftEllipseGlow(ctx, cx, cy, rx, ry, hex, maxAlpha) {
  if (rx < 2 || ry < 2 || maxAlpha <= 0) return;
  const layers = [
    [1.00, maxAlpha * 0.28],
    [0.72, maxAlpha * 0.48],
    [0.44, maxAlpha * 0.78]
  ];
  ctx.save();
  for (const [scale, al] of layers) {
    const arx = Math.max(2, Math.round(rx * scale));
    const ary = Math.max(1, Math.round(ry * scale));
    ctx.fillStyle = hexToRgbaStr(hex, al);
    for (let dy = -ary; dy <= ary; dy++) {
      const ny = dy / Math.max(1, ary);
      const span = Math.round(arx * Math.sqrt(Math.max(0, 1 - ny * ny)));
      if (span > 0) ctx.fillRect(Math.round(cx) - span, Math.round(cy) + dy, span * 2, 1);
    }
  }
  ctx.restore();
}

function getBakedBg(vw, vh, biome, atmo, indoor, seed, pal, paletteId) {
  const normPalId = normalizePaletteId(paletteId || prefs.paletteId);
  const key = `${normPalId}|${biome}|${atmo}|${indoor ? 'in' : 'out'}|${seed & 255}|${vw}x${vh}`;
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
  ctx.imageSmoothingEnabled = false;

  const rng = makeRng(seed ^ 0x4b1d99);
  const theme = resolveDioramaTheme(pal, biome, atmo);
  const { atmoKey, biomeKey, a } = theme;
  const horizonY = Math.round(vh * 0.44);
  const inkCol = (pal.OUTLINE && pal.OUTLINE.ink) || pal.K0;
  const warmLights = [];
  const isWarmLitAtmo = atmoKey === 'night' || atmoKey === 'dusk' || atmoKey === 'war';
  let moonX = Math.round(vw * 0.74);

  // === L0 · 天空与天光层（或室内拱顶石厅） ===
  if (indoor) {
    const wallTop = mixHex(theme.midDark, a.vigTint || inkCol, 0.48);
    const wallBot = mixHex(theme.midBase, a.vigTint || inkCol, 0.36);
    ctx.fillStyle = wallTop; ctx.fillRect(0, 0, vw, horizonY);
    fillBayerBand(ctx, 0, 4, vw, horizonY - 4, 2, 12, wallBot, 5);
    // 顶部石檐梁
    ctx.fillStyle = inkCol; ctx.fillRect(0, 0, vw, 5);
    ctx.fillStyle = theme.midBase; ctx.fillRect(0, 1, vw, 3);
    ctx.fillStyle = theme.midHi; ctx.fillRect(0, 4, vw, 1);
    const colStep = Math.max(30, Math.round(vw / Math.max(4, Math.round(vw / 40))));
    for (let cx = Math.round(colStep * 0.45); cx < vw; cx += colStep) {
      // 拱间彩窗与暖光壁炬
      const midX = cx + (colStep >> 1);
      if (midX < vw - 8) {
        const winH = Math.max(10, Math.round(horizonY * 0.56));
        const winY = Math.max(7, horizonY - winH - 3);
        ctx.fillStyle = inkCol; ctx.fillRect(midX - 6, winY - 1, 12, winH + 2);
        ctx.fillStyle = mixHex(a.skyMid, a.skyGlow, 0.35); ctx.fillRect(midX - 5, winY + 1, 10, winH - 1);
        ctx.fillStyle = a.skyGlow; ctx.fillRect(midX - 4, winY + 2, 8, Math.max(2, Math.round(winH * 0.35)));
        ctx.fillStyle = theme.midDark; ctx.fillRect(midX, winY, 1, winH);
        ctx.fillRect(midX - 5, winY + Math.round(winH * 0.48), 10, 1);
        // 壁炬暖火（柔和圆晕）
        const ty = Math.min(horizonY - 6, winY + winH - 3);
        drawSoftEllipseGlow(ctx, midX, ty, 10, 7, a.light, 0.24);
        ctx.fillStyle = inkCol; ctx.fillRect(midX - 1, ty + 2, 3, 4);
        ctx.fillStyle = a.light; ctx.fillRect(midX - 2, ty - 1, 5, 3);
        ctx.fillStyle = a.lightCore; ctx.fillRect(midX - 1, ty - 2, 3, 2);
        warmLights.push({ x: midX, rx: 15, ry: 6, alpha: 0.22 });
      }
      // 立体受光石柱
      ctx.fillStyle = inkCol; ctx.fillRect(cx - 5, 4, 10, horizonY - 4);
      ctx.fillStyle = theme.midDark; ctx.fillRect(cx - 4, 5, 8, horizonY - 5);
      ctx.fillStyle = theme.midBase; ctx.fillRect(cx - 3, 5, 5, horizonY - 5);
      ctx.fillStyle = theme.midHi; ctx.fillRect(cx - 3, 5, 2, horizonY - 5);
      ctx.fillStyle = theme.midHi; ctx.fillRect(cx - 5, 6, 10, 2);
      ctx.fillStyle = theme.midBase; ctx.fillRect(cx - 5, horizonY - 4, 10, 3);
    }
  } else {
    // 室外多段天光渐变 + 细腻过渡
    const band1 = Math.max(4, Math.round(horizonY * 0.36));
    const band2 = Math.max(4, Math.round(horizonY * 0.72));
    ctx.fillStyle = a.skyTop; ctx.fillRect(0, 0, vw, horizonY);
    fillBayerBand(ctx, 0, Math.max(0, band1 - 4), vw, Math.max(6, band2 - band1 + 6), 2, 15, a.skyMid, 6);
    ctx.fillStyle = a.skyMid; ctx.fillRect(0, band2, vw, Math.max(1, horizonY - band2));
    fillBayerBand(ctx, 0, Math.max(2, band2 - 5), vw, Math.max(6, horizonY - band2 + 5), 2, 15, a.skyLow, 6);
    fillBayerBand(ctx, 0, Math.max(4, horizonY - Math.round(horizonY * 0.34)), vw, Math.max(4, Math.round(horizonY * 0.34)), 1, 10, a.skyGlow, 5);

    if (atmoKey === 'night') {
      // 层次星点
      const starCount = Math.max(14, Math.round(vw * 0.09));
      for (let s = 0; s < starCount; s++) {
        const sx = (s * 41 + (seed % 53) * 3) % vw;
        const sy = 2 + ((s * 17 + (seed % 19) * 5) % Math.max(4, horizonY - 10));
        ctx.fillStyle = s % 5 === 0 ? a.lightCore : (s % 2 === 0 ? a.farRim : a.cloudHi);
        ctx.fillRect(sx, sy, 1, 1);
      }
      // 柔和弯月 + 椭圆月晕
      moonX = Math.round(vw * (0.74 + ((seed % 11) - 5) * 0.015));
      const my = Math.max(6, Math.round(horizonY * 0.28));
      drawSoftEllipseGlow(ctx, moonX, my, 12, 9, a.farRim, 0.22);
      ctx.fillStyle = a.lightCore; ctx.fillRect(moonX - 2, my - 3, 5, 6); ctx.fillRect(moonX - 3, my - 2, 7, 4);
      ctx.fillStyle = a.skyTop; ctx.fillRect(moonX, my - 3, 4, 5); ctx.fillRect(moonX + 1, my - 2, 3, 3);
    } else if (atmoKey === 'day' || atmoKey === 'dusk') {
      // 天空蓬松像素云带（顶暖亮、底冷阴影）
      const cloudCnt = Math.max(3, Math.round(vw / 68));
      for (let c = 0; c < cloudCnt; c++) {
        const cx = Math.round(((c + 0.35 + rng() * 0.3) / cloudCnt) * vw);
        const cy = Math.max(4, Math.round(horizonY * (0.20 + rng() * 0.34)));
        const cw = 16 + Math.floor(rng() * 16);
        const ch = 4 + Math.floor(rng() * 3);
        ctx.fillStyle = a.cloudLo;
        ctx.fillRect(cx - (cw >> 1), cy + 1, cw, ch);
        ctx.fillStyle = a.cloudHi;
        ctx.fillRect(cx - (cw >> 1) + 2, cy, cw - 4, Math.max(2, ch - 1));
        ctx.fillRect(cx - (cw >> 2), cy - 2, Math.max(6, cw >> 1), 3);
      }
      if (atmoKey === 'dusk') {
        const sx = Math.round(vw * 0.72), sy = Math.max(8, horizonY - 8);
        drawSoftEllipseGlow(ctx, sx, sy, 18, 9, a.skyGlow, 0.26);
        ctx.fillStyle = a.lightCore; ctx.fillRect(sx - 4, sy - 3, 8, 5);
      }
    } else if (atmoKey === 'war') {
      for (let c = 0; c < 4; c++) {
        const cx = Math.round(((c + 0.25) / 4) * vw + (rng() - 0.5) * 14);
        const cy = Math.max(5, Math.round(horizonY * (0.24 + rng() * 0.34)));
        const cw = 20 + Math.floor(rng() * 14);
        drawSoftEllipseGlow(ctx, cx, cy + 3, cw >> 1, 5, a.cloudLo, 0.42);
        drawSoftEllipseGlow(ctx, cx + 2, cy + 5, (cw >> 1) - 3, 3, a.cloudHi, 0.25);
      }
    }

    // === L1 · 远景剪影层（双层空气透视远山，低对比不抢前景） ===
    const p1 = (seed % 17) * 0.37, p2 = (seed % 23) * 0.29;
    const far1Max = Math.max(7, Math.round(horizonY * 0.48));
    const far2Max = Math.max(5, Math.round(horizonY * 0.32));
    for (let x = 0; x < vw; x++) {
      const nx = x / Math.max(1, vw);
      const ridge1 = Math.sin(nx * 6.2 + p1) * 0.45 + Math.sin(nx * 14.5 + p1 * 1.7) * 0.32 + Math.cos(nx * 23.0 + p2) * 0.16;
      const h1 = Math.max(3, Math.round((0.48 + ridge1 * 0.42) * far1Max));
      const y1 = horizonY - h1;
      ctx.fillStyle = a.far1; ctx.fillRect(x, y1, 1, h1);
      if ((x & 1) === 0 && h1 > 5) { ctx.fillStyle = a.farRim; ctx.fillRect(x, y1, 1, 1); }

      const ridge2 = Math.sin(nx * 8.4 + p2 + 1.2) * 0.45 + Math.cos(nx * 19.0 + p1) * 0.35;
      const h2 = Math.max(2, Math.round((0.44 + ridge2 * 0.44) * far2Max));
      const y2 = horizonY - h2;
      ctx.fillStyle = a.far2; ctx.fillRect(x, y2, 1, h2);
    }
    // 远景底部柔和空气薄雾（平滑低透明带，杜绝粗糙棋盘条）
    ctx.fillStyle = hexToRgbaStr(a.haze, 0.14); ctx.fillRect(0, Math.max(0, horizonY - 8), vw, 8);
    ctx.fillStyle = hexToRgbaStr(a.haze, 0.20); ctx.fillRect(0, Math.max(0, horizonY - 4), vw, 4);

    // === L2 · 中景生态地标层（5 大生态高辨识箱庭像素景物） ===
    const propCnt = biomeKey === 'forest'
      ? Math.max(9, Math.min(16, Math.round(vw / 18)))
      : Math.max(5, Math.min(10, Math.round(vw / 28)));
    if (biomeKey === 'forest') {
      // 林缘连续深绿远灌木带，杜绝树间发空
      for (let x = 0; x < vw; x += 4) {
        const bh = 4 + ((x * 7 + seed) % 5);
        ctx.fillStyle = theme.midDark; ctx.fillRect(x, horizonY - bh, 5, bh);
        ctx.fillStyle = theme.midBase; ctx.fillRect(x, horizonY - bh, 3, Math.max(2, bh - 2));
      }
    }
    for (let i = 0; i < propCnt; i++) {
      const px = Math.round(((i + 0.5) / propCnt) * vw + (rng() - 0.5) * (biomeKey === 'forest' ? 7 : 10));
      const ph = Math.max(10, Math.round(horizonY * (biomeKey === 'forest' ? (0.44 + rng() * 0.38) : (0.34 + rng() * 0.40))));
      if (biomeKey === 'town') {
        const bw = 13 + Math.floor(rng() * 8);
        const x0 = px - (bw >> 1), y0 = horizonY - ph;
        ctx.fillStyle = theme.midDark; ctx.fillRect(x0 - 1, y0, bw + 2, ph);
        ctx.fillStyle = theme.midBase; ctx.fillRect(x0, y0, bw, ph);
        ctx.fillStyle = theme.midHi; ctx.fillRect(x0, y0, Math.max(2, Math.round(bw * 0.35)), ph);
        ctx.fillStyle = theme.midDark;
        ctx.fillRect(x0, y0 + Math.round(ph * 0.48), bw, 1);
        ctx.fillRect(x0 + (bw >> 1), y0, 1, ph);
        const roofH = Math.min(7, Math.max(4, Math.round(bw * 0.38)));
        for (let r = 0; r < roofH; r++) {
          const rw = Math.max(2, bw + 2 - r * 2);
          ctx.fillStyle = r < roofH - 1 ? theme.accent : theme.accentHi;
          ctx.fillRect(px - (rw >> 1), y0 - r, rw, 1);
          if (rw > 4) { ctx.fillStyle = theme.accentHi; ctx.fillRect(px - (rw >> 1), y0 - r, Math.max(2, rw >> 2), 1); }
        }
        for (let wy = y0 + 3; wy < horizonY - 3; wy += 5) {
          for (const wxOff of [-3, 2]) {
            const wx = px + wxOff;
            if (wx <= x0 || wx + 2 >= x0 + bw) continue;
            const lit = isWarmLitAtmo && (((i + wy) & 1) === 0);
            ctx.fillStyle = theme.midDark; ctx.fillRect(wx - 1, wy - 1, 4, 4);
            ctx.fillStyle = lit ? a.light : a.far2; ctx.fillRect(wx, wy, 2, 2);
            if (lit) { ctx.fillStyle = a.lightCore; ctx.fillRect(wx, wy, 1, 1); }
          }
        }
        if (i % 2 === 0) {
          const lx = x0 + bw + 2;
          if (lx < vw - 4) {
            ctx.fillStyle = inkCol; ctx.fillRect(lx, horizonY - 10, 1, 10);
            ctx.fillStyle = theme.midHi; ctx.fillRect(lx, horizonY - 10, 2, 1);
            if (isWarmLitAtmo) {
              drawSoftEllipseGlow(ctx, lx + 1, horizonY - 8, 9, 6, a.light, 0.25);
              ctx.fillStyle = a.light; ctx.fillRect(lx, horizonY - 9, 2, 2);
              ctx.fillStyle = a.lightCore; ctx.fillRect(lx, horizonY - 9, 1, 1);
              warmLights.push({ x: lx + 1, rx: 14, ry: 6, alpha: 0.22 });
            } else {
              ctx.fillStyle = a.light; ctx.fillRect(lx, horizonY - 9, 2, 2);
            }
          }
        }
      } else if (biomeKey === 'forest') {
        // 高低错落密林杉树 + 温暖营火圆晕
        const trunkH = Math.max(5, Math.round(ph * 0.28));
        const tiers = ph > 20 ? 5 : 4;
        ctx.fillStyle = theme.accent; ctx.fillRect(px - 1, horizonY - trunkH, 3, trunkH);
        ctx.fillStyle = theme.accentHi; ctx.fillRect(px - 1, horizonY - trunkH, 1, trunkH);
        for (let t = 0; t < tiers; t++) {
          const tw = Math.max(4, Math.round(18 - t * 3.1) + (i % 2) * 2);
          const ty = horizonY - trunkH - t * 4;
          const x0 = px - (tw >> 1);
          ctx.fillStyle = theme.midDark; ctx.fillRect(x0, ty - 3, tw, 4);
          ctx.fillStyle = theme.midBase; ctx.fillRect(x0 + 1, ty - 4, Math.max(2, tw - 2), 3);
          ctx.fillStyle = theme.midHi; ctx.fillRect(x0 + 1, ty - 4, Math.max(2, Math.round(tw * 0.44)), 2);
        }
        if (isWarmLitAtmo && (i === 2 || i === propCnt - 3)) {
          const fx = px + 4;
          if (fx > 10 && fx < vw - 10) {
            drawSoftEllipseGlow(ctx, fx, horizonY - 3, 13, 8, a.light, 0.28);
            ctx.fillStyle = theme.accent; ctx.fillRect(fx - 2, horizonY - 1, 5, 2);
            ctx.fillStyle = a.light; ctx.fillRect(fx - 2, horizonY - 4, 4, 3);
            ctx.fillStyle = a.lightCore; ctx.fillRect(fx - 1, horizonY - 5, 2, 3);
            warmLights.push({ x: fx, rx: 18, ry: 7, alpha: 0.26 });
          }
        }
      } else if (biomeKey === 'mountain') {
        const halfBase = 10 + Math.floor(rng() * 8);
        for (let r = 0; r < ph; r++) {
          const frac = r / Math.max(1, ph);
          const rw = Math.max(2, Math.round(frac * halfBase * 2));
          const x0 = px - (rw >> 1);
          ctx.fillStyle = theme.midDark; ctx.fillRect(x0, horizonY - ph + r, rw, 1);
          const litW = Math.max(1, Math.round(rw * 0.48));
          ctx.fillStyle = frac < 0.38 ? theme.accentHi : theme.midBase;
          ctx.fillRect(x0, horizonY - ph + r, litW, 1);
          if (frac < 0.32 && rw > 3) {
            ctx.fillStyle = theme.accent;
            ctx.fillRect(x0 + litW, horizonY - ph + r, Math.max(1, Math.round(rw * 0.22)), 1);
          }
        }
        if (i % 2 === 1) {
          ctx.fillStyle = theme.midDark; ctx.fillRect(px - 5, horizonY - 4, 1, 4); ctx.fillRect(px + 4, horizonY - 4, 1, 4);
          ctx.fillStyle = theme.midHi; ctx.fillRect(px - 6, horizonY - 3, 12, 1);
        }
        if (isWarmLitAtmo && i === Math.floor(propCnt / 2)) {
          drawSoftEllipseGlow(ctx, px, horizonY - 3, 11, 7, a.light, 0.24);
          ctx.fillStyle = a.light; ctx.fillRect(px - 1, horizonY - 3, 3, 2);
          ctx.fillStyle = a.lightCore; ctx.fillRect(px, horizonY - 4, 1, 2);
          warmLights.push({ x: px, rx: 15, ry: 6, alpha: 0.22 });
        }
      } else if (biomeKey === 'castle') {
        const bw = 16 + (i % 2) * 4, x0 = px - (bw >> 1), y0 = horizonY - ph;
        ctx.fillStyle = theme.midDark; ctx.fillRect(x0 - 1, y0, bw + 2, ph);
        ctx.fillStyle = theme.midBase; ctx.fillRect(x0, y0, bw, ph);
        ctx.fillStyle = theme.midHi; ctx.fillRect(x0, y0, 3, ph); ctx.fillRect(x0, y0, bw, 1);
        ctx.fillStyle = theme.midDark;
        for (let by = y0 + 4; by < horizonY - 1; by += 4) ctx.fillRect(x0, by, bw, 1);
        for (let mx = x0; mx < x0 + bw - 2; mx += 5) {
          ctx.fillStyle = theme.midBase; ctx.fillRect(mx, y0 - 3, 3, 3);
          ctx.fillStyle = theme.midHi; ctx.fillRect(mx, y0 - 3, 3, 1);
        }
        if (i % 2 === 0) {
          ctx.fillStyle = theme.accent; ctx.fillRect(px - 2, y0 + 3, 5, Math.min(9, ph - 4));
          ctx.fillStyle = theme.accentHi; ctx.fillRect(px - 1, y0 + 3, 2, Math.min(7, ph - 6));
        } else {
          const by = y0 - 3;
          ctx.fillStyle = inkCol; ctx.fillRect(px - 2, by, 5, 3);
          drawSoftEllipseGlow(ctx, px, by - 2, 11, 7, a.light, isWarmLitAtmo ? 0.28 : 0.14);
          ctx.fillStyle = a.light; ctx.fillRect(px - 1, by - 2, 3, 2);
          ctx.fillStyle = a.lightCore; ctx.fillRect(px, by - 3, 1, 2);
          warmLights.push({ x: px, rx: 16, ry: 6, alpha: isWarmLitAtmo ? 0.24 : 0.10 });
        }
      } else {
        const bw = 7 + (i % 3) * 2, x0 = px - (bw >> 1), y0 = horizonY - ph;
        ctx.fillStyle = theme.midDark; ctx.fillRect(x0 - 1, y0, bw + 2, ph);
        ctx.fillStyle = theme.midBase; ctx.fillRect(x0, y0, bw, ph);
        ctx.fillStyle = theme.midHi; ctx.fillRect(x0, y0, 2, ph);
        ctx.fillStyle = a.skyLow; ctx.fillRect(x0 + bw - 2, y0, 3, 2);
        ctx.fillStyle = theme.accent; ctx.fillRect(x0, y0 + 1, bw - 1, 2); ctx.fillRect(x0 + 1, y0 + 3, 2, Math.min(7, ph - 4));
        ctx.fillStyle = theme.accentHi; ctx.fillRect(x0, y0 + 1, Math.max(2, bw - 3), 1);
        ctx.fillStyle = theme.midHi; ctx.fillRect(x0 - 1, horizonY - 2, bw + 2, 2);
        if (isWarmLitAtmo && i % 3 === 1) {
          drawSoftEllipseGlow(ctx, px, horizonY - 4, 10, 6, a.light, 0.24);
          ctx.fillStyle = a.light; ctx.fillRect(px - 1, horizonY - 4, 2, 2);
          ctx.fillStyle = a.lightCore; ctx.fillRect(px, horizonY - 4, 1, 1);
          warmLights.push({ x: px, rx: 14, ry: 5, alpha: 0.20 });
        }
      }
    }
  }

  // === L3 · 透视地面层（微俯视纹理 + 柔和地平线薄雾 + 椭圆暖光落斑） ===
  const floorH = vh - horizonY;
  ctx.fillStyle = theme.groundA; ctx.fillRect(0, horizonY, vw, floorH);
  fillBayerBand(ctx, 0, horizonY + Math.round(floorH * 0.48), vw, Math.max(4, Math.round(floorH * 0.52)), 2, 10, theme.groundB, 5);

  if (biomeKey === 'forest' && !indoor) {
    // 森林林间泥土小径 + 两侧柔软草坡与零星草簇/石子
    const pathTopW = Math.round(vw * 0.42), pathBotW = Math.round(vw * 0.72);
    const dirtCol = mixHex(theme.groundB, theme.accent, 0.22);
    const dirtEdge = mixHex(theme.groundA, theme.groundLine, 0.35);
    for (let dy = 1; dy < floorH - 2; dy++) {
      const t = dy / Math.max(1, floorH);
      const halfW = Math.round(lerp(pathTopW, pathBotW, t) * 0.5);
      const sway = Math.round(Math.sin(t * 2.8 + (seed & 7)) * 3);
      const px0 = Math.round(vw * 0.5 + sway - halfW);
      ctx.fillStyle = dirtEdge; ctx.fillRect(px0 - 1, horizonY + dy, halfW * 2 + 2, 1);
      ctx.fillStyle = dirtCol; ctx.fillRect(px0, horizonY + dy, halfW * 2, 1);
      if (dy % 4 === 0) {
        ctx.fillStyle = theme.groundHi;
        const gxL = Math.max(2, px0 - 8 - (dy % 7)), gxR = Math.min(vw - 6, px0 + halfW * 2 + 3 + (dy % 6));
        ctx.fillRect(gxL, horizonY + dy, 3, 1); ctx.fillRect(gxL + 1, horizonY + dy - 1, 1, 1);
        ctx.fillRect(gxR, horizonY + dy, 3, 1); ctx.fillRect(gxR + 1, horizonY + dy - 1, 1, 1);
      }
      if (dy % 6 === 2) {
        ctx.fillStyle = theme.groundLine;
        const rx = Math.round(px0 + ((dy * 19 + seed) % Math.max(8, halfW * 2 - 4)));
        ctx.fillRect(rx, horizonY + dy, 2, 1);
      }
    }
  } else if (biomeKey === 'mountain' && !indoor) {
    for (let row = 0, ly = horizonY + 4; ly < vh - 3; row++, ly += 4 + row * 2) {
      ctx.fillStyle = theme.groundLine; ctx.fillRect(0, ly, vw, 1);
      for (let sx = (row * 13 + (seed % 11)) % 24; sx < vw; sx += 26) {
        ctx.fillStyle = hexToRgbaStr(theme.groundHi, 0.36);
        ctx.fillRect(sx, ly + 1, 11, Math.min(2, vh - ly - 3));
        ctx.fillStyle = hexToRgbaStr(theme.groundHi, 0.52);
        ctx.fillRect(sx + 2, ly + 1, 6, 1);
      }
    }
  } else {
    let step = 4;
    let rowIdx = 0;
    for (let ly = horizonY + 4; ly < vh - 3; ly += step) {
      const nextStep = Math.min(11, step + (rowIdx < 3 ? 2 : 1));
      ctx.fillStyle = theme.groundLine; ctx.fillRect(0, ly, vw, 1);
      if (ly + 1 < vh - 3) {
        ctx.fillStyle = hexToRgbaStr(theme.groundHi, 0.24);
        ctx.fillRect(0, ly + 1, vw, 1);
      }
      const brickW = 14 + rowIdx * 5;
      const offset = (rowIdx & 1) ? (brickW >> 1) : 0;
      const bandH = Math.min(nextStep - 1, vh - 3 - ly);
      for (let bx = offset; bx < vw; bx += brickW) {
        ctx.fillStyle = theme.groundLine; ctx.fillRect(bx, ly + 1, 1, Math.max(1, bandH));
        if (((bx + rowIdx * 7 + seed) % 5) === 0 && bandH > 1) {
          ctx.fillStyle = hexToRgbaStr(theme.groundHi, 0.16);
          ctx.fillRect(bx + 2, ly + 1, Math.min(brickW - 3, vw - bx - 2), Math.max(1, bandH - 1));
        }
      }
      step = nextStep;
      rowIdx++;
    }
  }

  // 地平线柔和空气雾过渡带（零硬格子，自然衔接天地）
  ctx.fillStyle = hexToRgbaStr(a.haze, 0.22); ctx.fillRect(0, horizonY, vw, 2);
  ctx.fillStyle = hexToRgbaStr(a.haze, 0.11); ctx.fillRect(0, horizonY + 2, vw, 3);

  // 柔和椭圆暖光落斑（彻底替代方框网点，呈现箱庭地面打光）
  for (const wl of warmLights) {
    drawSoftEllipseGlow(ctx, wl.x, horizonY + 5, wl.rx || 15, wl.ry || 6, a.light, wl.alpha || 0.22);
    drawSoftEllipseGlow(ctx, wl.x, horizonY + 4, Math.max(4, Math.round((wl.rx || 15) * 0.45)), Math.max(2, Math.round((wl.ry || 6) * 0.45)), a.lightCore, (wl.alpha || 0.22) * 0.85);
  }

  // 垂直渐隐双层软边斜向丁达尔光束（上淡入、中透、下消隐，绝不拉成硬边框条）
  if (!indoor && a.beam) {
    ctx.save();
    const beamHex = atmoKey === 'night' ? a.farRim : (atmoKey === 'war' ? a.light : a.skyGlow);
    const beamTopA = atmoKey === 'day' ? 0.11 : (atmoKey === 'dusk' ? 0.11 : 0.08);
    const beamSpecs = atmoKey === 'night'
      ? [{ x: moonX - 6, w: Math.max(12, Math.round(vw * 0.09)) }]
      : (atmoKey === 'day'
        ? [{ x: Math.round(vw * 0.26), w: Math.max(11, Math.round(vw * 0.085)) }, { x: Math.round(vw * 0.64), w: Math.max(12, Math.round(vw * 0.095)) }]
        : [{ x: Math.round(vw * 0.62), w: Math.max(12, Math.round(vw * 0.10)) }]);
    for (const bs of beamSpecs) {
      const grad = ctx.createLinearGradient(0, 0, 0, vh - 4);
      grad.addColorStop(0, hexToRgbaStr(beamHex, beamTopA * 0.65));
      grad.addColorStop(0.45, hexToRgbaStr(beamHex, beamTopA));
      grad.addColorStop(1, hexToRgbaStr(beamHex, 0));
      const slant = Math.round(vh * 0.34);
      // 外软层
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bs.x - 3, 0);
      ctx.lineTo(bs.x + bs.w + 3, 0);
      ctx.lineTo(bs.x + bs.w + 3 - slant, vh - 4);
      ctx.lineTo(bs.x - 3 - slant, vh - 4);
      ctx.closePath();
      ctx.fill();
      // 内核轻亮层
      const gradCore = ctx.createLinearGradient(0, 0, 0, vh - 6);
      gradCore.addColorStop(0, hexToRgbaStr(beamHex, beamTopA * 0.55));
      gradCore.addColorStop(0.40, hexToRgbaStr(beamHex, beamTopA * 0.75));
      gradCore.addColorStop(1, hexToRgbaStr(beamHex, 0));
      ctx.fillStyle = gradCore;
      ctx.beginPath();
      ctx.moveTo(bs.x + 2, 0);
      ctx.lineTo(bs.x + bs.w - 2, 0);
      ctx.lineTo(bs.x + bs.w - 2 - slant, vh - 6);
      ctx.lineTo(bs.x + 2 - slant, vh - 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 前景底部深冷景深压边
  ctx.fillStyle = theme.groundLine; ctx.fillRect(0, vh - 3, vw, 3);
  ctx.fillStyle = mixHex(theme.groundHi, theme.groundA, 0.5); ctx.fillRect(0, vh - 3, vw, 1);

  if (BG_CACHE.size >= MAX_BG_CACHE) {
    const oldestKey = BG_CACHE.keys().next().value;
    releaseCanvas(BG_CACHE.get(oldestKey));
    BG_CACHE.delete(oldestKey);
  }
  BG_CACHE.set(key, cv); return cv;
}


function drawWeather(vCtx, vw, vh, weather, tSec, seed, pal, perfTier) {
  if (prefs.perfTier === 'eco' || perfTier === 'eco') return;
  const ramps = (pal && pal.ELEM_RAMPS) || PALETTES.octopath_hd2d.ELEM_RAMPS;
  if (weather === 'rain') {
    for (let i = 0; i < 16; i++) {
      const rx = (((i * 23 + (seed % 37) - Math.floor(tSec * 48)) % (vw + 12)) + (vw + 12)) % (vw + 12) - 6;
      const ry = (i * 11 + Math.floor(tSec * 92)) % (vh - 6);
      drawPxLine(vCtx, rx, ry, rx - 3, ry + 5, i % 3 === 0 ? ramps.ice.hi : ramps.ice.mid, 1);
    }
  } else if (weather === 'snow') {
    for (let i = 0; i < 16; i++) {
      const sx = Math.round((i * 29 + (seed % 31) + Math.sin(tSec * 3.0 + i) * 5) % vw);
      const sy = Math.round((i * 9 + tSec * 14) % (vh - 4));
      vCtx.fillStyle = i % 3 === 0 ? ramps.ice.core : ramps.ice.hi;
      vCtx.fillRect(sx < 0 ? sx + vw : sx, sy, 1, 1);
    }
  } else if (weather === 'embers') {
    for (let i = 0; i < 14; i++) {
      const ex = Math.round((i * 31 + (seed % 29) + Math.sin(tSec * 3.8 + i) * 5) % vw);
      const ey = Math.round(vh - 3 - ((i * 11 + tSec * 20) % (vh - 4)));
      const rx = ex < 0 ? ex + vw : ex;
      vCtx.fillStyle = i % 3 === 0 ? ramps.fire.core : (i % 2 === 0 ? ramps.fire.hi : ramps.fire.mid);
      vCtx.fillRect(rx, ey, 1, 1);
    }
  } else if (weather === 'fog') {
    fillBayer(vCtx, 0, Math.round(vh * 0.42) - 4, vw, 10, 3, pal.K2);
    fillBayer(vCtx, 0, vh - 16, vw, 13, 3, pal.K2);
  } else {
    // 空气漂浮微粒（暖金晨尘 / 柔光微尘）
    for (let i = 0; i < 10; i++) {
      const mx = Math.round((i * 37 + (seed % 19) + Math.sin(tSec * 1.4 + i) * 4 + tSec * 5) % vw);
      const my = Math.round(vh - 5 - ((i * 13 + tSec * 7) % Math.max(8, vh - 8)));
      vCtx.fillStyle = i % 3 === 0 ? ramps.holy.hi : pal.K3;
      vCtx.fillRect(mx < 0 ? mx + vw : mx, my, 1, 1);
    }
  }
}


const PORTRAIT_HAIR_RAMPS = [
  { hi: '#f2c97d', mid: '#c48a3b', dark: '#784926', out: '#3b2117' }, // 暖金
  { hi: '#c98863', mid: '#8c4f38', dark: '#542a24', out: '#2e1618' }, // 栗棕
  { hi: '#f07b6e', mid: '#c23f48', dark: '#702033', out: '#361321' }, // 绯红
  { hi: '#7fa8e8', mid: '#4266b0', dark: '#26386e', out: '#161e3d' }, // 靛蓝
  { hi: '#f2f5fa', mid: '#bcc7d9', dark: '#75829e', out: '#32384f' }, // 银白
  { hi: '#8cd487', mid: '#459460', dark: '#235942', out: '#152e27' }, // 森绿
  { hi: '#d49bf5', mid: '#8d53bd', dark: '#4f2878', out: '#271540' }, // 绛紫
  { hi: '#8c94b3', mid: '#505675', dark: '#2d304a', out: '#19192b' }  // 曜蓝黑发
];
const PORTRAIT_SKIN_RAMPS = [
  { hi: '#fff1e0', mid: '#f5c79e', dark: '#c98867', out: '#78463a', blush: '#f29b9b' }, // 亮暖肤
  { hi: '#fbe4ca', mid: '#e8b387', dark: '#b87654', out: '#6b3c31', blush: '#e88b8b' }, // 自然暖肤
  { hi: '#e6c29c', mid: '#c99368', dark: '#945d42', out: '#573128', blush: '#d67c7c' }, // 小麦肤
  { hi: '#f5ebec', mid: '#d9ccd4', dark: '#9e8fa3', out: '#574a63', blush: '#cf9cb8' }  // 苍白精灵/亡灵肤
];
const PORTRAIT_BEAST_RAMPS = [
  { hi: '#d9a473', mid: '#9e643c', dark: '#5e3628', out: '#301a18' }, // 棕熊/野狼
  { hi: '#c9d1de', mid: '#828da3', dark: '#4b526b', out: '#242738' }, // 灰狼
  { hi: '#eb8967', mid: '#b8483c', dark: '#6e2329', out: '#36131c' }, // 赤鬃炎兽
  { hi: '#f2f7fc', mid: '#bcd0e3', dark: '#728ba8', out: '#33415c' }  // 霜白雪兽
];

function drawPortrait20(vCtx, pGenes, ox, oy, flipX, pal, tone, opts, archetype = 'human') {
  const g = acquireGrid(20, 20);
  const put = (x, y, v) => { const ix = Math.round(x), iy = Math.round(y); if (ix >= 1 && ix <= 18 && iy >= 1 && iy <= 18) g[iy * 20 + ix] = v; };
  const fill = (x, y, w, h, v) => { for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) put(x + dx, y + dy, v); };
  const hatch = (x, y, w, h, v) => { for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (((dx + dy) & 1) === 0) put(x + dx, y + dy, v); };
  const genes = pGenes || { shoulder: 0, head: 0, glint: 0, prop: 0 };
  const o = opts || {};
  const t = tone || pal.GOLD;
  const ramps = (pal && pal.ELEM_RAMPS) || PALETTES.octopath_hd2d.ELEM_RAMPS;
  const outSet = (pal && pal.OUTLINE) || { ink: '#1e162b', warm: '#36201a', cool: '#17223a', moss: '#1b2d22', stone: '#252436' };
  const eyeInk = '#251a36';
  const glintHi = o.glintPulse ? '#fffdf5' : (t.hi || pal.K3);
  const gHash = ((genes.shoulder || 0) * 13 + (genes.head || 0) * 7 + (genes.glint || 0) * 5 + (genes.prop || 0) * 3) >>> 0;

  // 1) SLIME · 水润 4 阶果冻渐变 + 内部辉光晶核（纯 Cluster 色块，零网格噪点）
  if (archetype === 'slime') {
    const sq = o.breath ? 1 : 0;
    const slimeRamp = (gHash % 3 === 0) ? ramps.poison : ((gHash % 3 === 1) ? ramps.ice : ramps.void);
    const lut = [null, slimeRamp.hi, slimeRamp.mid, slimeRamp.dark, slimeRamp.outline, slimeRamp.core, t.mid, t.hi, eyeInk];
    fill(3, 14 + sq, 14, 4 - sq, 3);
    fill(4, 10 + sq, 12, 7 - sq, 2);
    fill(5, 7 + sq, 10, 8 - sq, 2);
    fill(7, 5 + sq, 6, 3, 1);
    fill(5, 8 + sq, 9, 4, 1);
    // 柔润底部背光弧带（左暗右微透）
    fill(4, 15 + sq, 12, 2 - Math.min(1, sq), 3);
    fill(4, 12 + sq, 3, 4 - sq, 3);
    // 顶部水珠高光 + 内部晶核 + 干净萌眼
    fill(6, 7 + sq, 2, 2, 5); put(8, 6 + sq, 5);
    fill(9, 10 + sq, 4, 4, 6); fill(10, 11 + sq, 2, 2, 7);
    fill(13, 10 + sq, 1, 2, 8); put(13, 10 + sq, 5);
    fill(15, 10 + sq, 1, 2, 8);
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: o.ditherLv, hitFlash: o.hitFlash, outline: true, outlineHex: slimeRamp.outline || outSet.moss });
    return;
  }

  // 2) SPIRIT · 灵能 4 阶飘逸幽影 + 发光魂瞳（纯 Cluster 色带过渡）
  if (archetype === 'spirit') {
    const fl = o.breath ? -1 : 0;
    const spRamp = (gHash % 3 === 0) ? ramps.void : ((gHash % 3 === 1) ? ramps.ice : ramps.holy);
    const lut = [null, spRamp.hi, spRamp.mid, spRamp.dark, eyeInk, spRamp.core, t.hi, t.mid];
    fill(6, 4 + fl, 8, 9, 3);
    fill(7, 3 + fl, 6, 3, 1);
    fill(6, 5 + fl, 8, 6, 2);
    fill(10, 4 + fl, 4, 5, 1);
    fill(5, 11 + fl, 10, 5, 3);
    fill(7, 11 + fl, 7, 4, 2);
    fill(10, 12 + fl, 4, 2, 1);
    fill(5, 15, 2, 3, 2); fill(9, 15, 2, 4, 1); fill(13, 15, 2, 3, 2);
    fill(7, 7 + fl, 6, 4, 4);
    put(8, 8 + fl, 5); put(9, 8 + fl, 6);
    put(11, 8 + fl, 5); put(12, 8 + fl, 6);
    put(10, 6 + fl, 7);
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: o.ditherLv, hitFlash: o.hitFlash, outline: true, outlineHex: spRamp.outline || outSet.ink });
    return;
  }

  // 3) BEAST · 4 阶冷暖毛皮/鳞甲 + 暖骨尖牙 + 凛冽兽瞳
  if (archetype === 'beast') {
    const ear = (genes.head || 0) % 4, snout = (genes.shoulder || 0) % 4, crest = (genes.prop || 0) % 4, eye = (genes.glint || 0) % 4;
    const fur = PORTRAIT_BEAST_RAMPS[gHash % PORTRAIT_BEAST_RAMPS.length];
    const lut = [null, fur.hi, fur.mid, fur.dark, eyeInk, t.mid, glintHi, '#fff5e4', '#e07a68'];
    fill(3, 12, 12, 6, 3); fill(5, 12, 9, 5, 2);
    fill(4, 6, 10, 8, 2); fill(8, 6, 7, 6, 1); fill(4, 9, 3, 5, 3);
    if (ear === 0) { fill(4, 2, 3, 4, 1); put(5, 3, 8); fill(11, 3, 3, 3, 1); }
    else if (ear === 1) { fill(3, 1, 2, 5, 5); put(2, 1, 7); fill(12, 2, 2, 4, 5); put(12, 2, 7); }
    else if (ear === 2) { fill(3, 5, 3, 2, 1); fill(12, 5, 3, 2, 1); }
    else { fill(5, 2, 2, 4, 2); fill(9, 1, 2, 5, 1); fill(13, 2, 2, 4, 2); }
    if (snout === 0) { fill(13, 8, 5, 5, 1); fill(12, 11, 6, 1, 4); put(14, 12, 7); put(16, 12, 7); }
    else if (snout === 1) { fill(13, 7, 5, 4, 2); fill(14, 10, 4, 2, 5); put(17, 11, 7); }
    else if (snout === 2) { fill(12, 9, 6, 4, 1); fill(13, 11, 5, 1, 4); put(15, 10, 6); put(17, 12, 7); }
    else { fill(13, 8, 4, 5, 2); fill(16, 9, 2, 3, 5); }
    if (crest === 0) { put(3, 8, 1); put(2, 10, 2); put(3, 12, 1); }
    else if (crest === 1) { fill(2, 7, 3, 6, 3); put(2, 8, 5); put(2, 11, 5); }
    else if (crest === 2) { for (let y = 7; y <= 13; y += 2) { put(3, y, 1); put(4, y, 5); } }
    else { fill(3, 10, 4, 4, 2); }
    fill(10, 8, 3, 2, 4);
    if (eye === 0) { put(11, 8, 5); put(12, 8, 6); }
    else if (eye === 1) { put(10, 8, 6); put(12, 8, 6); }
    else if (eye === 2) { fill(10, 8, 3, 1, 5); put(12, 8, 6); }
    else { put(11, 8, 6); put(11, 9, 5); }
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: o.ditherLv, hitFlash: o.hitFlash, outline: true, outlineHex: fur.out || outSet.warm });
    return;
  }

  // 4) MECH · 4 阶冷钢蓝灰金属装甲 + 发光目镜与能量炉
  if (archetype === 'mech') {
    const chassis = (genes.shoulder || 0) % 4, visor = (genes.glint || 0) % 4, ant = (genes.head || 0) % 4, core = (genes.prop || 0) % 4;
    const st = ramps.steel;
    const lut = [null, st.hi, st.mid, st.dark, eyeInk, t.mid, glintHi, st.core];
    fill(3, 12, 14, 6, 3); fill(4, 12, 12, 4, 2); fill(5, 12, 9, 1, 1);
    if (chassis === 0) { fill(5, 4, 10, 8, 2); fill(8, 4, 7, 6, 1); fill(10, 4, 4, 2, 7); }
    else if (chassis === 1) { fill(4, 5, 12, 7, 2); fill(2, 10, 3, 6, 1); fill(15, 10, 3, 6, 1); fill(7, 5, 7, 2, 7); }
    else if (chassis === 2) { fill(6, 3, 8, 9, 2); fill(4, 8, 12, 4, 1); fill(8, 3, 4, 2, 7); }
    else { fill(4, 4, 12, 8, 3); fill(6, 4, 9, 6, 2); fill(9, 4, 5, 2, 1); }
    if (ant === 0) { fill(6, 1, 1, 3, 1); put(6, 1, 6); }
    else if (ant === 1) { fill(5, 1, 1, 3, 1); fill(14, 1, 1, 3, 1); put(14, 1, 6); }
    else if (ant === 2) { fill(8, 1, 4, 3, 2); put(10, 1, 5); }
    else { fill(13, 2, 4, 2, 1); put(16, 2, 6); }
    fill(6, 6, 9, 3, 4);
    if (visor === 0) { fill(8, 7, 6, 1, 5); put(11, 7, 6); }
    else if (visor === 1) { put(8, 7, 6); put(12, 7, 6); }
    else if (visor === 2) { fill(7, 7, 7, 1, 6); }
    else { fill(9, 6, 3, 3, 5); put(10, 7, 6); }
    if (core === 0) { fill(9, 14, 3, 3, 4); put(10, 15, 6); }
    else if (core === 1) { fill(7, 14, 6, 2, 5); put(10, 14, 6); }
    else if (core === 2) { put(8, 15, 6); put(11, 15, 6); }
    else { fill(8, 13, 4, 4, 4); fill(9, 14, 2, 2, 5); put(10, 14, 6); }
    renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: o.ditherLv, hitFlash: o.hitFlash, outline: true, outlineHex: st.outline || outSet.cool });
    return;
  }

  // 5) HUMAN · CQ 洁净 4 阶暖肤 + 腮红 + 8 色冷暖发色 + 阵营服饰/甲胄 + 亮刃道具
  const sh = genes.shoulder || 0, hd = genes.head || 0, gl = genes.glint || 0, pr = genes.prop || 0;
  const skin = PORTRAIT_SKIN_RAMPS[(o.isFoe && (gHash % 4 === 3)) ? 3 : (gHash % 3)];
  const hair = PORTRAIT_HAIR_RAMPS[(gHash + hd * 3) % PORTRAIT_HAIR_RAMPS.length];
  const garbHi = t.hi || pal.GOLD.hi;
  const garbMid = t.mid || pal.GOLD.mid;
  const garbDark = t.dark || pal.GOLD.dark;
  const metalHi = ramps.steel.core;
  const metalMid = ramps.steel.hi;
  // LUT 槽位：1~4 肤色4阶 | 5~8 发色4阶 | 9~11 服饰阵营3阶 | 12 金属高光 | 13 眼神/宝石高光 | 14 暖粉腮红 | 15 深瞳/暗槽 | 16 金属中调
  const lut = [
    null,
    skin.hi, skin.mid, skin.dark, skin.out,
    hair.hi, hair.mid, hair.dark, hair.out,
    garbHi, garbMid, garbDark,
    metalHi, glintHi, skin.blush, eyeInk, metalMid
  ];

  // 肩甲与胸衣（阵营色 9/10/11 + 金属饰带 12/16）
  fill(3, 13, 14, 6, 11); fill(5, 13, 10, 5, 10); fill(10, 13, 5, 3, 9); fill(8, 11, 4, 3, 2);
  if (sh === 0) { fill(1, 12, 5, 6, 10); fill(2, 12, 3, 2, 16); fill(14, 12, 5, 6, 10); fill(15, 12, 3, 2, 12); put(10, 14, 13); }
  else if (sh === 1) { fill(5, 10, 2, 5, 9); fill(13, 10, 2, 5, 9); fill(9, 14, 2, 5, 13); }
  else if (sh === 2) { fill(3, 12, 14, 7, 11); fill(6, 12, 8, 7, 10); fill(9, 13, 2, 6, 9); put(10, 14, 13); }
  else if (sh === 3) { fill(4, 13, 12, 2, 12); put(9, 15, 13); }
  else if (sh === 4) { fill(2, 13, 16, 5, 10); fill(3, 13, 14, 1, 9); fill(9, 14, 2, 2, 13); }
  else if (sh === 5) { fill(2, 11, 16, 7, 11); for (let bx = 2; bx <= 16; bx += 3) fill(bx, 11, 2, 3, 16); }
  else if (sh === 6) { fill(5, 13, 10, 3, 11); fill(10, 16, 3, 3, 9); }
  else { fill(6, 13, 8, 6, 10); fill(7, 15, 6, 1, 15); }

  // 头部暖肤 4 阶体积（左背光柔影 3 → 主肤 2 → 右迎光亮颊 1 + 下颌接触影 4 + 柔和腮红 14）
  fill(6, 4, 8, 8, 2); fill(10, 4, 4, 7, 1); fill(6, 4, 2, 8, 3); fill(7, 11, 6, 1, 4);
  put(7, 9, 14); put(13, 9, 14);

  // 12 种头饰/发型（区分自然发色 5/6/7 与头盔金属 12/16 及阵营饰带 9/10）
  if (hd === 0) { fill(5, 4, 10, 8, 11); fill(6, 4, 8, 2, 16); fill(6, 6, 8, 4, 15); fill(3, 3, 3, 2, 12); fill(14, 3, 3, 2, 12); }
  else if (hd === 1) { fill(2, 5, 16, 2, 8); fill(5, 2, 10, 3, 7); fill(7, 2, 6, 1, 5); fill(5, 4, 10, 1, 10); }
  else if (hd === 2) { fill(4, 2, 12, 10, 11); fill(5, 2, 10, 2, 10); fill(6, 5, 8, 6, 15); }
  else if (hd === 3) { fill(5, 3, 10, 9, 16); fill(8, 3, 6, 3, 12); fill(6, 7, 9, 2, 15); fill(9, 2, 2, 3, 10); }
  else if (hd === 4) { fill(5, 3, 10, 4, 16); fill(8, 3, 5, 2, 12); fill(5, 7, 10, 2, 10); fill(8, 7, 6, 1, 13); }
  else if (hd === 5) { fill(5, 3, 10, 2, 6); fill(7, 3, 6, 1, 5); fill(6, 2, 8, 1, 10); put(10, 1, 13); }
  else if (hd === 6) { fill(5, 3, 10, 3, 6); fill(8, 3, 6, 1, 5); fill(1, 5, 4, 5, 7); fill(2, 5, 2, 2, 6); }
  else if (hd === 7) { fill(4, 3, 3, 11, 7); fill(13, 3, 3, 10, 6); fill(5, 2, 10, 3, 6); fill(8, 2, 6, 2, 5); }
  else if (hd === 8) { fill(5, 3, 10, 3, 6); fill(7, 3, 6, 1, 5); put(9, 1, 5); put(10, 2, 5); }
  else if (hd === 9) { fill(4, 2, 2, 3, 12); fill(14, 2, 2, 3, 12); fill(4, 5, 12, 2, 6); fill(6, 5, 8, 1, 5); }
  else if (hd === 10) { fill(6, 1, 8, 1, 13); fill(4, 3, 12, 3, 7); fill(6, 3, 8, 2, 6); fill(4, 5, 2, 6, 7); fill(14, 5, 2, 6, 6); }
  else { fill(5, 3, 10, 9, 16); fill(8, 3, 6, 3, 12); fill(7, 6, 7, 3, 15); fill(9, 7, 3, 1, 13); }

  // 洁净 CQ 眼神（暗槽兜帽/全盔确保双眼微亮可辨，露脸保持 1×2 深瞳 + 瞳光）
  const isDarkMask = hd === 0 || hd === 2 || hd === 3;
  if (hd !== 4 && hd !== 11) {
    if (isDarkMask) {
      put(8, 7, 10); put(8, 8, 13); put(12, 7, 13); put(12, 8, 10);
    } else if (gl === 0) { put(8, 7, 15); put(8, 8, 10); put(12, 7, 15); put(12, 8, 13); }
    else if (gl === 1) { put(8, 7, 15); fill(11, 7, 2, 1, 15); put(12, 7, 13); }
    else if (gl === 2) { fill(7, 7, 3, 2, 15); fill(11, 7, 3, 2, 15); put(8, 7, 13); put(12, 7, 13); }
    else if (gl === 3) { put(8, 7, 15); fill(11, 6, 3, 3, 15); put(12, 7, 13); }
    else if (gl === 4) { fill(7, 7, 7, 1, 10); put(10 + (o.glintPulse ? 2 : 0), 7, 13); }
    else if (gl === 5) { put(8, 7, 15); put(12, 7, 15); put(10, 5, 13); }
    else { fill(7, 7, 2, 2, 15); put(8, 7, 13); fill(11, 7, 2, 2, 15); put(12, 7, 13); }
  }

  // 标志性斜举小道具/武器（冷钢刃锋 12/16 + 阵营/宝石微芒 10/13）
  if (pr === 0) { put(16, 11, 16); put(17, 9, 12); put(18, 7, 13); }
  else if (pr === 1) { fill(15, 11, 4, 2, 16); put(18, 11, 13); }
  else if (pr === 2) { fill(16, 9, 1, 6, 7); fill(15, 7, 3, 3, 10); put(16, 8, 13); }
  else if (pr === 3) { fill(15, 12, 3, 4, 11); fill(16, 13, 1, 2, 13); }
  else if (pr === 4) { fill(16, 11, 3, 6, 16); fill(17, 12, 1, 4, 10); put(17, 11, 12); }
  else { put(16, 8, 13); fill(17, 10, 2, 1, 10); }

  renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, pal, { ditherLv: o.ditherLv, hitFlash: o.hitFlash, outline: true, outlineHex: outSet.ink });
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
  const scaleY = clamp(vH / 72, 0.72, 1.0);
  const scale = Math.min(scaleX, scaleY);
  const tier = sw < 340 ? 'compact' : (sw < 460 ? 'mobile' : 'wide');
  const isNarrow = sw < 430;
  const isCompact = tier === 'compact';
  const padX = clamp(Math.round(vW * 0.06), 6, 16);
  const padTop = clamp(Math.round(vH * 0.11), 5, 10);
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
  const resolveTargetHeight = (widthPx) => {
    if (typeof opts.resolveHeightPx === 'function') {
      try {
        const nextH = Math.round(Number(opts.resolveHeightPx(widthPx, stageEl)));
        if (Number.isFinite(nextH) && nextH >= 64) return nextH;
      } catch (_) {}
    }
    return heightPx;
  };
  const emitState = (st) => { if (typeof onStateChange === 'function') onStateChange(st); };
  const raf = (fn) => (_hostWin?.requestAnimationFrame || requestAnimationFrame)(fn);
  const caf = (id) => (_hostWin?.cancelAnimationFrame || cancelAnimationFrame)(id);
  const setT = (fn, ms) => (_hostWin?.setTimeout || setTimeout)(fn, ms);
  const clrT = (id) => (_hostWin?.clearTimeout || clearTimeout)(id);

  const ctrl = {
    canvas, visible: !io, hasPainted: false, wantPlay: autoPlay, finished: !autoPlay,
    simMs: 0, hitStopMs: 0, invertMs: 0, invertKind: 'invert', triggered: new Set(),
    rafId: null, lastTick: 0, lastDraw: 0, slowFrames: 0, lastMetrics: null,
    drawFrame(allowInvert = false) {
      const data = getStageData(); if (!data) return;
      const t0 = _hostWin?.performance?.now ? _hostWin.performance.now() : Date.now();
      const rect = stageEl.getBoundingClientRect();
      const rawW = Math.round(rect.width || stageEl.clientWidth || 320);
      const w = Math.max(160, rawW);
      const targetH = resolveTargetHeight(w);
      if (typeof opts.resolveHeightPx === 'function' && stageEl.style) {
        const cssH = targetH + 'px';
        if (stageEl.style.height !== cssH) stageEl.style.height = cssH;
      }
      const rawH = Math.round(rect.height || stageEl.clientHeight || targetH);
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
        pal: getPal(), paletteId: normalizePaletteId(prefs.paletteId), tickerStyle: prefs.tickerStyle,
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
      const targetH = resolveTargetHeight(nw);
      const nh = typeof opts.resolveHeightPx === 'function' ? targetH : Math.max(targetH, Math.round(rect.height || stageEl.clientHeight || targetH));
      if (Math.abs(nw - lastObsW) < 2 && Math.abs(nh - lastObsH) < 2) return;
      if (typeof opts.resolveHeightPx === 'function' && stageEl.style) {
        const cssH = targetH + 'px';
        if (stageEl.style.height !== cssH) stageEl.style.height = cssH;
      }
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
    setHostWindow, registerPalette, normalizePaletteId,
    clamp, lerp, easeInQuad, easeOutQuad, easeOutCubic, easeOutExpo,
    hash32, makeRng, mixHex, getPal, getTone,
    createOffscreen, releaseCanvas, clearPatternCache, clearBackdropCache,
    repaintAllActiveStages, destroyKernel,
    fillBayer, fillBayerBand, fillHatch, acquireGrid, renderGridRLE,
    drawPxLine, drawCenteredPxLine, drawJaggedLine, drawPixelSpark, drawSolidDiamond, drawDitheredCloud,
    drawShockRing, drawWith1pxRim,
    drawBeveledCard, drawSegmentedBar, drawPixelDie,
    getBakedBg, drawWeather, drawPortrait20,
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