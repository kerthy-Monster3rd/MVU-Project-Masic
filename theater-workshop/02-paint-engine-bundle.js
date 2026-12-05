// =========================================================================
// 02 Paint Engine Bundle.js — 纯净 L1.5 绘画引擎包 (零正文演出 / 零前端 UI)
// 包含: CQPixelEngine v2.8.1, MVU_SEMANTIC_CODEC, MVU_PART_LIB,
//       MVU_CHARACTER_RIG_LIB, MVU_CHAR_COMPILER, MVU_CARD_ADAPTER,
//       MVU_IMAGE_TO_RIG, MVU_SUBAPI_PAINTER
// 前置依赖 (L1): 00 Shared Atomic Kernel (1).js (MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS, MVU_ASSET_BRIDGE)
// 说明: 角色登场演出 (MVU_CHARACTER_PARSER / CHARACTER_MODULE) 已剥离至 03 Non Combat Theater Bundle.js
// =========================================================================
/* ===== MODULE: 01-l15-cq-pixel-engine.js ===== */
/**
 * CQPixelEngine v2.5.0 — Decoupled Fixed-Foundation Pixel, Skeletal, Semantic-Color & Vector-DSL Rendering Engine
 * Zero DOM / UI / Scene dependencies. Compatible with UMD, CommonJS, ESM wrappers, Workers, OffscreenCanvas, and Canvas 2D.
 * 100% backward-compatible with CQPixelEngine v2.1.0 .. v2.4.x Rigs.
 * v2.5.0 Additions: per-layer paletteOverride (incl. direct #hex remap), CQ hue-shifted color ramps & semantic recoloring,
 * affine-exact computeRigBounds & autoFitRigStage, vector primitive DSL rasterizer (rasterizePrimitivesToGrid), & computeFrameCacheKey.
 *
 * Core Capabilities:
 *   - Exact 2D affine skeletal hierarchy (parentId with cycle guard, pivotX/pivotY, x, y, angle, scaleX/Y, flipX/Y, opacity)
 *   - Named bone attachment sockets (`layer.sockets` + `child.attachSocket`) with `resolveSocketWorldPos()`
 *   - Dynamic per-layer / per-keyframe `zIndex` ordering (zero-overhead fast path when unused)
 *   - Declarative Animation Clips (`sampleAnimation` + built-in `idle / attack / hit / dash / downed` presets + `rig.clips`)
 *   - Secondary follow-through spring physics (`createSpringState` + `stepSpringPose`) for capes, hair, ribbons & ornaments
 *   - Unified analytical inverse-matrix rasterizer & hitTest/mapToCell (0-pixel drift) + optional `rotQuality: 'smooth2x'` crisp rotation
 *   - True Porter-Duff source-over ('normal') + luminous 'add' (additive) & 'screen' blend modes per layer
 *   - Multi-frame flipbook animation per layer via optional frames[] (progress 0..1 / frameIndex / timeSec)
 *   - Dual grid formats: compact string[] (1-char keys) AND string[][] (unlimited keys or direct #hex colors) with auto-upgrade on setPixel
 *   - 5 outline shaders: 'none' | 'cq02' | 'px1' | 'selout' (with optional cool hue-shift) | 'rim', accurate outline bbox & optional padOutline
 *   - Zero-GC reusable renderer pool via createRenderer() with dispose(), ImageData/LUT caching, LRU frame cache, & injectable createCanvas
 *   - Pure-math editing & accessory extraction primitives: setPixel, drawLine, drawRect, drawEllipse, floodFill, shiftGrid, flipGrid,
 *     trimGrid, mergeLayers, bakeRigToGrid, extractConnectedComponent, extractMaskToLayer, splitByComponents
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CQPixelEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '2.8.1';
  const EMPTY_TOKENS = new Set(['', '.', null, undefined]);
  const VALID_OUTLINES = new Set(['none', 'cq02', 'px1', 'selout', 'rim']);
  const VALID_BLENDS = new Set(['normal', 'add', 'screen']);
  const VALID_BONE_ROLES = new Set(['head', 'body', 'wing_l', 'wing_r', 'arm', 'weapon', 'leg', 'prop', 'cape', 'hair', 'accessory', 'static']);

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function finiteNum(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(val, lo, hi) {
    return val < lo ? lo : (val > hi ? hi : val);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function releaseCanvas(c) {
    if (!c) return;
    try {
      c.width = 0;
      c.height = 0;
    } catch (_) {}
  }

  function makeCanvas(w, h, factoryFn, preferOffscreen) {
    if (typeof factoryFn === 'function') {
      const c = factoryFn(w, h);
      if (c) return c;
    }
    if (preferOffscreen && typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    return null;
  }

  function evalEase(easeName, t) {
    const x = clamp(t, 0, 1);
    if (easeName === 'easeInQuad') return x * x;
    if (easeName === 'easeOutQuad') return 1 - (1 - x) * (1 - x);
    if (easeName === 'easeInOutQuad') return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    if (easeName === 'easeOutCubic') return 1 - Math.pow(1 - x, 3);
    if (easeName === 'easeOutExpo') return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
    if (easeName === 'sinPulse') return Math.sin(x * Math.PI);
    return x;
  }

  /**
   * Parse #RGB, #RGBA, #RRGGBB, #RRGGBBAA into [r, g, b, a] (0..255)
   */
  function hexToRGBA(hex) {
    if (typeof hex !== 'string') return [0, 0, 0, 255];
    const h = hex.trim().replace(/^#/, '');
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) : 255;
      return [isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b, isNaN(a) ? 255 : a];
    }
    if (h.length === 6 || h.length === 8) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
      return [isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b, isNaN(a) ? 255 : a];
    }
    return [0, 0, 0, 255];
  }

  function rgbaToHex(r, g, b, a) {
    const h2 = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    const alpha = a == null ? 255 : clamp(Math.round(a), 0, 255);
    return alpha >= 255
      ? ('#' + h2(r) + h2(g) + h2(b))
      : ('#' + h2(r) + h2(g) + h2(b) + h2(alpha));
  }

  function buildColorLUT(palette, overrideMap) {
    const lut = Object.create(null);
    if (palette && typeof palette === 'object') {
      for (const [k, v] of Object.entries(palette)) {
        const baseHex = typeof v === 'string' ? v : (v && typeof v.hex === 'string' ? v.hex : null);
        if (!baseHex) continue;
        const hx = (overrideMap && overrideMap[k]) ? overrideMap[k] : baseHex;
        lut[k] = hexToRGBA(hx);
      }
    }
    // v2.5.0: allow overrideMap to also remap direct #hex tokens (e.g., baked multi-character parts)
    if (overrideMap && typeof overrideMap === 'object') {
      for (const [k, v] of Object.entries(overrideMap)) {
        if (lut[k] || typeof v !== 'string') continue;
        const rgba = hexToRGBA(v);
        lut[k] = rgba;
        if (k.charCodeAt(0) === 35) lut[k.toLowerCase()] = rgba;
      }
    }
    return lut;
  }

  function paletteFingerprint(palette, overrideMap) {
    let fp = '';
    const seen = Object.create(null);
    if (palette && typeof palette === 'object') {
      const keys = Object.keys(palette);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        seen[k] = 1;
        const v = palette[k];
        const baseHex = typeof v === 'string' ? v : (v && typeof v.hex === 'string' ? v.hex : '');
        const hx = (overrideMap && overrideMap[k]) ? overrideMap[k] : baseHex;
        fp += k + ':' + hx + ';';
      }
    }
    if (overrideMap && typeof overrideMap === 'object') {
      const oKeys = Object.keys(overrideMap);
      for (let i = 0; i < oKeys.length; i++) {
        const k = oKeys[i];
        if (!seen[k]) fp += k + ':' + overrideMap[k] + ';';
      }
    }
    return fp;
  }

  function resolveCellColor(token, lut, directCache) {
    if (token === '.' || token === '' || token == null) return null;
    const hit = lut[token];
    if (hit) return hit;
    if (typeof token === 'string' && token.charCodeAt(0) === 35) { // '#'
      const lower = token.toLowerCase();
      if (lut[lower]) return lut[lower];
      let cached = directCache[token];
      if (!cached) {
        cached = hexToRGBA(token);
        directCache[token] = cached;
      }
      return cached;
    }
    return null;
  }

  function isMatrixGrid(grid) {
    return Array.isArray(grid) && grid.length > 0 && Array.isArray(grid[0]);
  }

  function getGridDims(grid) {
    if (!Array.isArray(grid) || grid.length === 0) return { gw: 0, gh: 0 };
    let gw = 0;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      const len = row ? row.length : 0;
      if (len > gw) gw = len;
    }
    return { gw, gh: grid.length };
  }

  function getCellToken(grid, r, c) {
    const row = grid[r];
    if (!row || c < 0 || c >= row.length) return '.';
    const v = row[c];
    return (v == null || v === '') ? '.' : v;
  }

  function normalizeSingleGrid(rawGrid) {
    const src = Array.isArray(rawGrid) ? rawGrid : [];
    const { gw, gh } = getGridDims(src);
    const matrixMode = isMatrixGrid(src);
    const normGrid = [];
    for (let r = 0; r < gh; r++) {
      const row = src[r];
      if (matrixMode) {
        const arr = new Array(gw);
        for (let c = 0; c < gw; c++) {
          const v = Array.isArray(row) ? row[c] : '.';
          arr[c] = EMPTY_TOKENS.has(v) ? '.' : String(v);
        }
        normGrid.push(arr);
      } else {
        const str = typeof row === 'string' ? row : '';
        normGrid.push(str.length >= gw ? str.slice(0, gw) : str + '.'.repeat(gw - str.length));
      }
    }
    return normGrid;
  }

  function normalizeSockets(rawSockets) {
    if (!rawSockets || typeof rawSockets !== 'object') return null;
    const out = {};
    let count = 0;
    for (const [k, v] of Object.entries(rawSockets)) {
      const name = String(k || '').trim();
      if (!name || !v) continue;
      if (Array.isArray(v) && v.length >= 2) {
        out[name] = { x: finiteNum(v[0], 0), y: finiteNum(v[1], 0) };
        count++;
      } else if (typeof v === 'object') {
        out[name] = { x: finiteNum(v.x, 0), y: finiteNum(v.y, 0) };
        count++;
      }
    }
    return count > 0 ? out : null;
  }

  function normalizeSpring(rawSpring) {
    if (!rawSpring) return null;
    if (rawSpring === true) {
      return { stiffness: 18, damping: 0.78, maxAngle: 18, maxOffset: 1.5, gainAngle: 4.5, gainOffset: 0.25 };
    }
    if (typeof rawSpring !== 'object') return null;
    return {
      stiffness: clamp(finiteNum(rawSpring.stiffness, 18), 1, 120),
      damping: clamp(finiteNum(rawSpring.damping, 0.78), 0.1, 0.98),
      maxAngle: clamp(finiteNum(rawSpring.maxAngle, 18), 0, 90),
      maxOffset: clamp(finiteNum(rawSpring.maxOffset, 1.5), 0, 12),
      gainAngle: finiteNum(rawSpring.gainAngle, 4.5),
      gainOffset: finiteNum(rawSpring.gainOffset, 0.25)
    };
  }

  /**
   * Resolve active grid for a layer supporting optional flipbook frames[].
   * Priority: opts.frameIndex -> opts.progress (0..1) -> opts.timeSec * layer.fps -> layer.grid
   */
  function resolveLayerGrid(layer, opts) {
    const frames = layer && Array.isArray(layer.frames) && layer.frames.length > 0 ? layer.frames : null;
    if (!frames) return layer ? layer.grid : [];
    const o = opts || {};
    const count = frames.length;
    let idx = 0;
    if (typeof o.frameIndex === 'number' && Number.isFinite(o.frameIndex)) {
      idx = layer.loop !== false
        ? (((Math.floor(o.frameIndex) % count) + count) % count)
        : clamp(Math.floor(o.frameIndex), 0, count - 1);
    } else if (typeof o.progress === 'number' && Number.isFinite(o.progress)) {
      const p = clamp(o.progress, 0, 0.999999);
      idx = Math.floor(p * count);
    } else if (typeof o.timeSec === 'number' && Number.isFinite(o.timeSec)) {
      const fps = Math.max(1, finiteNum(layer.fps, 8));
      const rawIdx = Math.floor(Math.max(0, o.timeSec) * fps);
      idx = layer.loop !== false ? (rawIdx % count) : clamp(rawIdx, 0, count - 1);
    }
    return frames[idx] || layer.grid || [];
  }

  function findBrightestKey(palette) {
    let bestKey = null, bestLum = -1;
    if (palette && typeof palette === 'object') {
      for (const [k, v] of Object.entries(palette)) {
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (!hx) continue;
        const [r, g, b] = hexToRGBA(hx);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > bestLum) { bestLum = lum; bestKey = k; }
      }
    }
    return bestKey;
  }

  /**
   * Procedural Auto-Frame Synthesizer:
   * Generates 2~8 crisp pixel animation frames deterministically from a single base grid (F1).
   */
  function synthesizeFrames(layer, preset = 'flicker', opts = {}) {
    if (!layer || !Array.isArray(layer.grid) || !layer.grid.length) return [];
    const base = normalizeSingleGrid(layer.baseGrid || layer.grid);
    const { gw, gh } = getGridDims(base);
    if (!gw || !gh) return [];
    const matrixMode = isMatrixGrid(base);
    const count = clamp(Math.round(finiteNum(opts.frameCount, 4)), 2, 8);
    const hiKey = opts.highlightKey || findBrightestKey(opts.palette) || (matrixMode ? '#ffffff' : null);

    const makeEmpty = () => Array.from({ length: gh }, () => new Array(gw).fill('.'));
    const finalize = (mat) => matrixMode ? mat : mat.map(r => r.join(''));
    const getTok = (r, c) => (r >= 0 && r < gh && c >= 0 && c < gw) ? getCellToken(base, r, c) : '.';

    const frames = [];
    for (let f = 0; f < count; f++) {
      if (f === 0) {
        frames.push(clone(base));
        continue;
      }
      const out = makeEmpty();
      if (preset === 'sheen_sweep') {
        const diagSpan = gw + gh;
        const bandPos = Math.round(((f - 1) / Math.max(1, count - 2)) * (diagSpan - 1));
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            const tok = getTok(r, c);
            if (tok === '.') continue;
            const d = (c + (gh - 1 - r)) - bandPos;
            out[r][c] = (hiKey && Math.abs(d) <= 1) ? hiKey : tok;
          }
        }
      } else if (preset === 'flicker') {
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            const tok = getTok(r, c);
            if (tok === '.') continue;
            const isTopHalf = r < Math.ceil(gh * 0.55);
            const wave = Math.round(Math.sin(c * 1.45 + f * 1.85));
            const lift = (isTopHalf && wave > 0) ? 1 : 0;
            const nr = clamp(r - lift, 0, gh - 1);
            out[nr][c] = (f % 2 === 1 && isTopHalf && hiKey && ((c + f) % 4 === 0)) ? hiKey : tok;
          }
        }
      } else if (preset === 'pulse_expand') {
        const scales = count === 4 ? [1.0, 1.08, 1.15, 1.05] : Array.from({ length: count }, (_, i) => 1.0 + 0.16 * Math.sin((i / Math.max(1, count - 1)) * Math.PI));
        const sc = scales[f] || 1;
        const cx = (gw - 1) * 0.5, cy = (gh - 1) * 0.5;
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            const sr = Math.round(cy + (r - cy) / sc);
            const scCol = Math.round(cx + (c - cx) / sc);
            const tok = getTok(sr, scCol);
            if (tok === '.') continue;
            out[r][c] = (f === 2 && hiKey && Math.abs(r - cy) <= 1 && Math.abs(c - cx) <= 1) ? hiKey : tok;
          }
        }
      } else if (preset === 'jitter_arc') {
        for (let r = 0; r < gh; r++) {
          const shift = ((r + f) % 3 === 0) ? (f % 2 === 0 ? 1 : -1) : 0;
          for (let c = 0; c < gw; c++) {
            const tok = getTok(r, c);
            if (tok === '.') continue;
            const nc = clamp(c + shift, 0, gw - 1);
            out[r][nc] = (f === 2 && hiKey && ((r + c) % 4 === 0)) ? hiKey : tok;
          }
        }
      } else if (preset === 'spin_slash') {
        const ang = (f / count) * Math.PI * 2;
        const cosA = Math.cos(ang), sinA = Math.sin(ang);
        const cx = (gw - 1) * 0.5, cy = (gh - 1) * 0.5;
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            const dx = c - cx, dy = r - cy;
            const scCol = Math.round(cx + dx * cosA + dy * sinA);
            const sr = Math.round(cy - dx * sinA + dy * cosA);
            const tok = getTok(sr, scCol);
            if (tok !== '.') out[r][c] = tok;
          }
        }
      } else {
        for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) out[r][c] = getTok(r, c);
      }
      frames.push(finalize(out));
    }
    return frames;
  }

  function restoreBaseGrid(layer) {
    if (!layer) return false;
    const orig = (Array.isArray(layer.baseGrid) && layer.baseGrid.length)
      ? layer.baseGrid
      : (Array.isArray(layer.frames) && layer.frames.length ? layer.frames[0] : layer.grid);
    if (!Array.isArray(orig) || !orig.length) return false;
    layer.grid = clone(orig);
    delete layer.frames;
    delete layer.autoAnim;
    delete layer.baseGrid;
    return true;
  }

  /**
   * Validate a rig schema without mutating it (v2.1..v2.4).
   */
  function validateRig(rig) {
    const errors = [];
    const warnings = [];
    if (!rig || typeof rig !== 'object') {
      return { ok: false, errors: ['rig must be a non-null object'], warnings };
    }
    if (!Number.isFinite(Number(rig.stageW)) || Number(rig.stageW) <= 0) errors.push('stageW must be a positive number');
    if (!Number.isFinite(Number(rig.stageH)) || Number(rig.stageH) <= 0) errors.push('stageH must be a positive number');
    if (!Array.isArray(rig.layers)) {
      errors.push('layers must be an array');
    } else {
      const ids = new Set();
      for (let i = 0; i < rig.layers.length; i++) {
        const L = rig.layers[i];
        if (!L || typeof L !== 'object') { errors.push(`layers[${i}] must be an object`); continue; }
        if (!L.id) warnings.push(`layers[${i}] missing id`);
        else if (ids.has(L.id)) warnings.push(`duplicate layer id: ${L.id}`);
        else ids.add(L.id);

        const hasGrid = Array.isArray(L.grid);
        const hasFrames = Array.isArray(L.frames) && L.frames.length > 0;
        if (!hasGrid && !hasFrames) {
          errors.push(`layers[${i}] (${L.id || i}) missing grid or frames array`);
        } else {
          if (hasGrid && L.grid.length > 0) {
            const w0 = L.grid[0] ? L.grid[0].length : 0;
            for (let r = 1; r < L.grid.length; r++) {
              if (!L.grid[r] || L.grid[r].length !== w0) {
                warnings.push(`layers[${i}] (${L.id || i}) has jagged row length at row ${r}`);
                break;
              }
            }
          }
          if (hasFrames) {
            for (let fi = 0; fi < L.frames.length; fi++) {
              if (!Array.isArray(L.frames[fi])) {
                errors.push(`layers[${i}] (${L.id || i}) frames[${fi}] must be a grid array`);
                break;
              }
            }
          }
        }
        if (L.blendMode && !VALID_BLENDS.has(L.blendMode)) {
          warnings.push(`layers[${i}] (${L.id || i}) has unknown blendMode: ${L.blendMode}`);
        }
        if (L.boneRole && !VALID_BONE_ROLES.has(L.boneRole)) {
          warnings.push(`layers[${i}] (${L.id || i}) has unknown boneRole: ${L.boneRole}`);
        }
      }
      const byId = new Map(rig.layers.filter(l => l && l.id).map(l => [l.id, l]));
      for (const L of rig.layers) {
        if (!L || !L.parentId) continue;
        if (!byId.has(L.parentId)) {
          warnings.push(`layer ${L.id} references missing parentId: ${L.parentId}`);
          continue;
        }
        const parent = byId.get(L.parentId);
        if (L.attachSocket && (!parent.sockets || !parent.sockets[L.attachSocket])) {
          warnings.push(`layer ${L.id} references missing socket "${L.attachSocket}" on parent ${L.parentId}`);
        }
        const seen = new Set([L.id]);
        let cur = parent;
        while (cur && cur.parentId) {
          if (seen.has(cur.id)) { errors.push(`cyclic parentId chain detected involving ${L.id}`); break; }
          seen.add(cur.id);
          cur = byId.get(cur.parentId);
        }
      }
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  /**
   * Return a clean, normalized deep copy of a rig (preserves sockets, attachSocket, zIndex, boneRole, rigAnim, spring, clips).
   */
  function normalizeRig(rig) {
    const src = (rig && typeof rig === 'object') ? rig : {};
    const out = {
      id: src.id || 'rig',
      name: src.name || 'Untitled Rig',
      stageW: clamp(finiteNum(src.stageW, 32), 1, 256),
      stageH: clamp(finiteNum(src.stageH, 32), 1, 256),
      outlineMode: VALID_OUTLINES.has(src.outlineMode) ? src.outlineMode : 'none',
      outlineRatio: clamp(finiteNum(src.outlineRatio, 0.2), 0.02, 1.0),
      palette: (src.palette && typeof src.palette === 'object') ? clone(src.palette) : {},
      layers: []
    };
    if (src.mvuPalette && typeof src.mvuPalette === 'object') out.mvuPalette = clone(src.mvuPalette);
    if (src.anim && typeof src.anim === 'object') out.anim = clone(src.anim);
    if (src.clips && typeof src.clips === 'object') out.clips = clone(src.clips);

    const rawLayers = Array.isArray(src.layers) ? src.layers : [];
    const usedIds = new Set();
    for (let i = 0; i < rawLayers.length; i++) {
      const L = rawLayers[i] || {};
      let id = (typeof L.id === 'string' && L.id.trim()) ? L.id.trim() : `layer_${i}`;
      while (usedIds.has(id)) id = `${id}_${i}`;
      usedIds.add(id);

      const normFrames = (Array.isArray(L.frames) && L.frames.length > 0)
        ? L.frames.map(f => normalizeSingleGrid(f))
        : null;
      const normGrid = Array.isArray(L.grid) && L.grid.length > 0
        ? normalizeSingleGrid(L.grid)
        : (normFrames ? clone(normFrames[0]) : []);

      const blendMode = VALID_BLENDS.has(L.blendMode) ? L.blendMode : 'normal';
      const layerObj = {
        id,
        name: typeof L.name === 'string' ? L.name : id,
        parentId: (typeof L.parentId === 'string' && L.parentId.trim() && L.parentId !== id) ? L.parentId.trim() : null,
        x: finiteNum(L.x, 0),
        y: finiteNum(L.y, 0),
        angle: finiteNum(L.angle, 0),
        scaleX: finiteNum(L.scaleX, 1),
        scaleY: finiteNum(L.scaleY, 1),
        pivotX: clamp(finiteNum(L.pivotX, 0.5), 0, 1),
        pivotY: clamp(finiteNum(L.pivotY, 0.5), 0, 1),
        flipX: !!L.flipX,
        flipY: !!L.flipY,
        opacity: clamp(finiteNum(L.opacity, 1), 0, 1),
        visible: L.visible !== false,
        locked: !!L.locked,
        blendMode,
        skipOutline: typeof L.skipOutline === 'boolean' ? L.skipOutline : (blendMode === 'add'),
        grid: normGrid
      };
      if (typeof L.zIndex === 'number' && Number.isFinite(L.zIndex)) layerObj.zIndex = L.zIndex;
      if (typeof L.boneRole === 'string' && VALID_BONE_ROLES.has(L.boneRole.trim())) {
        layerObj.boneRole = L.boneRole.trim();
      }
      if (typeof L.attachSocket === 'string' && L.attachSocket.trim()) {
        layerObj.attachSocket = L.attachSocket.trim();
      }
      const normSockets = normalizeSockets(L.sockets);
      if (normSockets) layerObj.sockets = normSockets;
      const normSpring = normalizeSpring(L.spring);
      if (normSpring) layerObj.spring = normSpring;
      if (L.rigAnim && typeof L.rigAnim === 'object') layerObj.rigAnim = clone(L.rigAnim);

      const autoAnim = typeof L.autoAnim === 'string' && L.autoAnim.trim() ? L.autoAnim.trim() : '';
      if (autoAnim) layerObj.autoAnim = autoAnim;
      if (normFrames) {
        layerObj.frames = normFrames;
        layerObj.fps = clamp(finiteNum(L.fps, 8), 1, 60);
        layerObj.loop = L.loop !== false;
      } else if (autoAnim && autoAnim !== 'none' && normGrid.length > 0) {
        layerObj.baseGrid = clone(normGrid);
        const synth = synthesizeFrames({ grid: normGrid, baseGrid: normGrid }, autoAnim, { frameCount: finiteNum(L.autoAnimFrames, 4), palette: out.palette });
        if (synth.length > 0) {
          layerObj.frames = synth;
          layerObj.fps = clamp(finiteNum(L.fps, 8), 1, 60);
          layerObj.loop = L.loop !== false;
        }
      }
      if (L.anim && typeof L.anim === 'object') layerObj.anim = clone(L.anim);
      if (L.paletteOverride && typeof L.paletteOverride === 'object') layerObj.paletteOverride = clone(L.paletteOverride);
      if (L.coverFace === true) layerObj.coverFace = true;
      if (typeof L.rimStyle === 'string' && L.rimStyle) layerObj.rimStyle = L.rimStyle;
      out.layers.push(layerObj);
    }

    const byId = new Map(out.layers.map(l => [l.id, l]));
    for (const L of out.layers) {
      if (!L.parentId || !byId.has(L.parentId)) { L.parentId = null; continue; }
      const seen = new Set([L.id]);
      let cur = byId.get(L.parentId);
      while (cur) {
        if (seen.has(cur.id)) { L.parentId = null; break; }
        seen.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : null;
      }
    }
    return out;
  }

  // --- 2D Affine Matrix Helpers: [a, b, c, d, tx, ty] ---
  function mulMat(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
    ];
  }

  function invertMat(m) {
    const det = m[0] * m[3] - m[1] * m[2];
    if (Math.abs(det) < 1e-10) return null;
    const inv = 1 / det;
    return [
      m[3] * inv,
      -m[1] * inv,
      -m[2] * inv,
      m[0] * inv,
      (m[2] * m[5] - m[3] * m[4]) * inv,
      (m[1] * m[4] - m[0] * m[5]) * inv
    ];
  }

  function applyMatToPoint(m, x, y) {
    return {
      x: m[0] * x + m[2] * y + m[4],
      y: m[1] * x + m[3] * y + m[5]
    };
  }

  function getSocketCoords(parentLayer, socketName) {
    if (!parentLayer || !socketName || !parentLayer.sockets) return null;
    const s = parentLayer.sockets[socketName];
    if (!s) return null;
    if (Array.isArray(s)) return { x: finiteNum(s[0], 0), y: finiteNum(s[1], 0) };
    if (typeof s === 'object') return { x: finiteNum(s.x, 0), y: finiteNum(s.y, 0) };
    return null;
  }

  function computeLocalMatrix(L, gridOverride, socketAnchor) {
    const { gw, gh } = getGridDims(gridOverride || L.grid);
    const px = gw * (L.pivotX == null ? 0.5 : finiteNum(L.pivotX, 0.5));
    const py = gh * (L.pivotY == null ? 0.5 : finiteNum(L.pivotY, 0.5));
    // If attached to a parent socket, child pivot snaps directly to socketAnchor + fine offset (L.x, L.y)
    const tx = socketAnchor ? (socketAnchor.x + finiteNum(L.x, 0)) : (finiteNum(L.x, 0) + px);
    const ty = socketAnchor ? (socketAnchor.y + finiteNum(L.y, 0)) : (finiteNum(L.y, 0) + py);
    const rad = (finiteNum(L.angle, 0) * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const sx = finiteNum(L.scaleX, 1);
    const sy = finiteNum(L.scaleY, 1);

    const a = cosA * sx;
    const b = sinA * sx;
    const c = -sinA * sy;
    const d = cosA * sy;
    return [
      a, b, c, d,
      tx - (a * px + c * py),
      ty - (b * px + d * py)
    ];
  }

  /**
   * Resolve world-space 2D affine matrices (and inverses) for every layer in rig,
   * supporting parentId bone hierarchies, named sockets, and cycle protection.
   */
  function resolveWorldTransforms(rig, opts) {
    const layers = Array.isArray(rig.layers) ? rig.layers : [];
    const byId = new Map();
    for (const L of layers) { if (L && L.id) byId.set(L.id, L); }

    const worldMap = new Map();
    const visiting = new Set();

    function getWorld(L) {
      if (worldMap.has(L.id)) return worldMap.get(L.id);
      const activeGrid = resolveLayerGrid(L, opts);
      const parent = (L.parentId && byId.has(L.parentId) && !visiting.has(L.id)) ? byId.get(L.parentId) : null;
      const socketAnchor = (parent && L.attachSocket) ? getSocketCoords(parent, L.attachSocket) : null;
      const local = computeLocalMatrix(L, activeGrid, socketAnchor);
      if (!parent) {
        const entry = { mat: local, inv: invertMat(local), opacity: clamp(finiteNum(L.opacity, 1), 0, 1) };
        worldMap.set(L.id, entry);
        return entry;
      }
      visiting.add(L.id);
      const parentEntry = getWorld(parent);
      visiting.delete(L.id);
      const mat = mulMat(parentEntry.mat, local);
      const entry = {
        mat,
        inv: invertMat(mat),
        opacity: parentEntry.opacity * clamp(finiteNum(L.opacity, 1), 0, 1)
      };
      worldMap.set(L.id, entry);
      return entry;
    }

    for (const L of layers) { if (L) getWorld(L); }
    return worldMap;
  }

  /**
   * Query the exact world-space cell coordinate (and optional pixel coordinate if opts.pixelScale is given)
   * of a named socket on a layer.
   */
  function resolveSocketWorldPos(rig, layerId, socketName, opts) {
    if (!rig || !Array.isArray(rig.layers)) return null;
    const L = rig.layers.find(l => l && l.id === layerId);
    if (!L) return null;
    const sock = getSocketCoords(L, socketName);
    if (!sock) return null;
    const wm = resolveWorldTransforms(rig, opts);
    const entry = wm.get(L.id);
    if (!entry) return null;
    const pt = applyMatToPoint(entry.mat, sock.x, sock.y);
    const P = opts && opts.pixelScale ? finiteNum(opts.pixelScale, 1) : 1;
    return { cellX: pt.x, cellY: pt.y, px: pt.x * P, py: pt.y * P };
  }

  /**
   * Sort layers stably by effective zIndex (fast path returns original order when no layer overrides zIndex).
   */
  function getOrderedLayers(layers, limit) {
    const count = limit != null ? Math.min(limit, layers.length) : layers.length;
    let hasCustomZ = false;
    for (let i = 0; i < count; i++) {
      const L = layers[i];
      if (L && typeof L.zIndex === 'number' && Number.isFinite(L.zIndex)) {
        hasCustomZ = true;
        break;
      }
    }
    if (!hasCustomZ) return layers.slice(0, count);
    const indexed = [];
    for (let i = 0; i < count; i++) {
      const L = layers[i];
      if (!L) continue;
      const z = (typeof L.zIndex === 'number' && Number.isFinite(L.zIndex)) ? L.zIndex : i;
      indexed.push({ layer: L, z, orig: i });
    }
    indexed.sort((a, b) => (a.z !== b.z ? a.z - b.z : a.orig - b.orig));
    return indexed.map(item => item.layer);
  }

  /**
   * True Porter-Duff source-over ('normal'), additive ('add'), and screen ('screen') compositing.
   */
  function blendPixel(buf, idx, r, g, b, srcA, blendMode) {
    if (srcA <= 0) return;
    if (blendMode === 'add') {
      const dstA = buf[idx + 3] / 255;
      const nr = buf[idx] + r * srcA;
      const ng = buf[idx + 1] + g * srcA;
      const nb = buf[idx + 2] + b * srcA;
      const outA = Math.min(1, dstA + srcA * (1 - dstA));
      buf[idx] = nr > 255 ? 255 : Math.round(nr);
      buf[idx + 1] = ng > 255 ? 255 : Math.round(ng);
      buf[idx + 2] = nb > 255 ? 255 : Math.round(nb);
      buf[idx + 3] = Math.round(outA * 255);
      return;
    }
    if (blendMode === 'screen') {
      const dstA = buf[idx + 3] / 255;
      if (dstA <= 0) {
        buf[idx] = r; buf[idx + 1] = g; buf[idx + 2] = b; buf[idx + 3] = Math.round(srcA * 255);
        return;
      }
      const sr = 255 - ((255 - buf[idx]) * (255 - r)) / 255;
      const sg = 255 - ((255 - buf[idx + 1]) * (255 - g)) / 255;
      const sb = 255 - ((255 - buf[idx + 2]) * (255 - b)) / 255;
      const outA = srcA + dstA * (1 - srcA);
      buf[idx] = Math.round(buf[idx] + (sr - buf[idx]) * srcA);
      buf[idx + 1] = Math.round(buf[idx + 1] + (sg - buf[idx + 1]) * srcA);
      buf[idx + 2] = Math.round(buf[idx + 2] + (sb - buf[idx + 2]) * srcA);
      buf[idx + 3] = Math.round(outA * 255);
      return;
    }

    const dstA = buf[idx + 3] / 255;
    if (srcA >= 0.999 || dstA <= 0) {
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = Math.round(srcA * 255);
      return;
    }
    const invSrc = 1 - srcA;
    const outA = srcA + dstA * invSrc;
    const invOut = 1 / outA;
    buf[idx] = Math.round((r * srcA + buf[idx] * dstA * invSrc) * invOut);
    buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * invSrc) * invOut);
    buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * invSrc) * invOut);
    buf[idx + 3] = Math.round(outA * 255);
  }

  /**
   * Pure Point-Sampled Inverse-Affine Layer Rasterizer (supports frames[], blendMode, padPx, & optional smooth2x rotation).
   */
  function rasterizeLayer(buf, cw, ch, layer, P, lut, opts) {
    const o = opts || {};
    const grid = resolveLayerGrid(layer, o);
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh) return;

    const forceFlat = !!o.forceFlat;
    const flipX = !forceFlat && !!layer.flipX;
    const flipY = !forceFlat && !!layer.flipY;
    const directCache = o.directCache || Object.create(null);
    const bbox = o.bbox || null;
    const blendMode = VALID_BLENDS.has(layer.blendMode) ? layer.blendMode : 'normal';
    const padPx = finiteNum(o.padPx, 0);
    const smooth2x = o.rotQuality === 'smooth2x';

    let mat, inv, effOpacity;
    if (forceFlat) {
      const ox = ((o.offsetX || 0) + padPx) / P;
      const oy = ((o.offsetY || 0) + padPx) / P;
      mat = [1, 0, 0, 1, ox, oy];
      inv = [1, 0, 0, 1, -ox, -oy];
      effOpacity = clamp(finiteNum(layer.opacity, 1), 0, 1);
    } else if (o.worldTransform) {
      if (padPx !== 0) {
        const padCells = padPx / P;
        const wm = o.worldTransform.mat;
        mat = [wm[0], wm[1], wm[2], wm[3], wm[4] + padCells, wm[5] + padCells];
        inv = invertMat(mat);
      } else {
        mat = o.worldTransform.mat;
        inv = o.worldTransform.inv;
      }
      effOpacity = o.worldTransform.opacity;
    } else {
      const lm = computeLocalMatrix(layer, grid);
      if (padPx !== 0) {
        const padCells = padPx / P;
        mat = [lm[0], lm[1], lm[2], lm[3], lm[4] + padCells, lm[5] + padCells];
      } else {
        mat = lm;
      }
      inv = invertMat(mat);
      effOpacity = clamp(finiteNum(layer.opacity, 1), 0, 1);
    }

    if (!inv || effOpacity <= 0) return;

    if (o.snapToPixelGrid) {
      const snappedTx = Math.round(mat[4]);
      const snappedTy = Math.round(mat[5]);
      if (snappedTx !== mat[4] || snappedTy !== mat[5]) {
        mat = [mat[0], mat[1], mat[2], mat[3], snappedTx, snappedTy];
        inv = invertMat(mat);
        if (!inv) return;
      }
    }

    const isPureTranslate =
      Math.abs(mat[0] - 1) <= 1e-6 && Math.abs(mat[1]) <= 1e-6 &&
      Math.abs(mat[2]) <= 1e-6 && Math.abs(mat[3] - 1) <= 1e-6;

    if (isPureTranslate) {
      const txPx = mat[4] * P;
      const tyPx = mat[5] * P;
      for (let r = 0; r < gh; r++) {
        const srcR = flipY ? (gh - 1 - r) : r;
        const py0 = Math.max(0, Math.ceil(tyPx + r * P - 0.5));
        const py1 = Math.min(ch, Math.ceil(tyPx + (r + 1) * P - 0.5));
        if (py1 <= py0) continue;
        for (let c = 0; c < gw; c++) {
          const srcC = flipX ? (gw - 1 - c) : c;
          const col = resolveCellColor(getCellToken(grid, srcR, srcC), lut, directCache);
          if (!col) continue;
          const srcA = (col[3] / 255) * effOpacity;
          if (srcA <= 0) continue;
          const px0 = Math.max(0, Math.ceil(txPx + c * P - 0.5));
          const px1 = Math.min(cw, Math.ceil(txPx + (c + 1) * P - 0.5));
          if (px1 <= px0) continue;
          if (bbox) {
            if (px0 < bbox.minX) bbox.minX = px0;
            if (px1 - 1 > bbox.maxX) bbox.maxX = px1 - 1;
            if (py0 < bbox.minY) bbox.minY = py0;
            if (py1 - 1 > bbox.maxY) bbox.maxY = py1 - 1;
          }
          for (let y = py0; y < py1; y++) {
            let idx = (y * cw + px0) * 4;
            for (let x = px0; x < px1; x++) {
              blendPixel(buf, idx, col[0], col[1], col[2], srcA, blendMode);
              idx += 4;
            }
          }
        }
      }
      return;
    }

    const x0 = mat[4] * P, y0 = mat[5] * P;
    const x1 = (mat[0] * gw + mat[4]) * P, y1 = (mat[1] * gw + mat[5]) * P;
    const x2 = (mat[2] * gh + mat[4]) * P, y2 = (mat[3] * gh + mat[5]) * P;
    const x3 = (mat[0] * gw + mat[2] * gh + mat[4]) * P, y3 = (mat[1] * gw + mat[3] * gh + mat[5]) * P;

    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2, x3)));
    const maxX = Math.min(cw - 1, Math.ceil(Math.max(x0, x1, x2, x3)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2, y3)));
    const maxY = Math.min(ch - 1, Math.ceil(Math.max(y0, y1, y2, y3)));

    const invP = 1 / P;
    const ia = inv[0] * invP, ib = inv[1] * invP;
    const ic = inv[2] * invP, id = inv[3] * invP;
    const itx = inv[4], ity = inv[5];

    if (smooth2x) {
      // Crisp 2x2 majority-vote supersampling (simplified RotSprite) to prevent diagonal pixel breakup
      const subOff = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]];
      for (let y = minY; y <= maxY; y++) {
        let idx = (y * cw + minX) * 4;
        for (let x = minX; x <= maxX; x++) {
          let bestCol = null;
          let hits = 0;
          const sampled = [];
          for (let s = 0; s < 4; s++) {
            const px = x + 0.5 + subOff[s][0];
            const py = y + 0.5 + subOff[s][1];
            const lx = ia * px + ic * py + itx;
            const ly = ib * px + id * py + ity;
            if (lx >= 0 && ly >= 0 && lx < gw && ly < gh) {
              let c = lx | 0;
              let r = ly | 0;
              if (flipX) c = gw - 1 - c;
              if (flipY) r = gh - 1 - r;
              const col = resolveCellColor(getCellToken(grid, r, c), lut, directCache);
              if (col && col[3] > 0) {
                sampled.push(col);
                hits++;
              }
            }
          }
          if (hits >= 2) {
            // Pick majority color (crisp pixel art: never muddies palette by averaging)
            bestCol = sampled[0];
            let bestCount = 1;
            for (let i = 0; i < sampled.length; i++) {
              let cnt = 1;
              for (let j = i + 1; j < sampled.length; j++) {
                if (sampled[i] === sampled[j]) cnt++;
              }
              if (cnt > bestCount) { bestCount = cnt; bestCol = sampled[i]; }
            }
            const srcA = (bestCol[3] / 255) * effOpacity;
            if (srcA > 0) {
              blendPixel(buf, idx, bestCol[0], bestCol[1], bestCol[2], srcA, blendMode);
              if (bbox) {
                if (x < bbox.minX) bbox.minX = x;
                if (x > bbox.maxX) bbox.maxX = x;
                if (y < bbox.minY) bbox.minY = y;
                if (y > bbox.maxY) bbox.maxY = y;
              }
            }
          }
          idx += 4;
        }
      }
      return;
    }

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      const baseLx = ic * py + itx;
      const baseLy = id * py + ity;
      let idx = (y * cw + minX) * 4;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const lx = ia * px + baseLx;
        const ly = ib * px + baseLy;
        if (lx >= 0 && ly >= 0 && lx < gw && ly < gh) {
          let c = lx | 0;
          let r = ly | 0;
          if (flipX) c = gw - 1 - c;
          if (flipY) r = gh - 1 - r;
          const col = resolveCellColor(getCellToken(grid, r, c), lut, directCache);
          if (col) {
            const srcA = (col[3] / 255) * effOpacity;
            if (srcA > 0) {
              blendPixel(buf, idx, col[0], col[1], col[2], srcA, blendMode);
              if (bbox) {
                if (x < bbox.minX) bbox.minX = x;
                if (x > bbox.maxX) bbox.maxX = x;
                if (y < bbox.minY) bbox.minY = y;
                if (y > bbox.maxY) bbox.maxY = y;
              }
            }
          }
        }
        idx += 4;
      }
    }
  }

  function dilateBoxMaskROI(alpha, w, h, r, x0, x1, y0, y1, tmp, out) {
    if (r <= 0) return alpha;
    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      let count = 0;
      const startScan = Math.max(0, x0 - r);
      const endInit = Math.min(w - 1, x0 + r);
      for (let x = startScan; x <= endInit; x++) count += alpha[row + x];
      for (let x = x0; x <= x1; x++) {
        tmp[row + x] = count > 0 ? 1 : 0;
        const addX = x + r + 1;
        const remX = x - r;
        if (addX < w) count += alpha[row + addX];
        if (remX >= 0) count -= alpha[row + remX];
      }
    }
    for (let x = x0; x <= x1; x++) {
      let count = 0;
      const startScan = Math.max(0, y0 - r);
      const endInit = Math.min(h - 1, y0 + r);
      for (let y = startScan; y <= endInit; y++) count += tmp[y * w + x];
      for (let y = y0; y <= y1; y++) {
        out[y * w + x] = count > 0 ? 1 : 0;
        const addY = y + r + 1;
        const remY = y - r;
        if (addY < h) count += tmp[addY * w + x];
        if (remY >= 0) count -= tmp[remY * w + x];
      }
    }
    return out;
  }

  function computeOutlineRadius(mode, P, ratio) {
    if (!mode || mode === 'none') return 0;
    const r = clamp(finiteNum(ratio, 0.2), 0.02, 1.0);
    if (mode === 'cq02' || mode === 'selout') return Math.max(1, Math.round(P * r));
    if (mode === 'px1') return Math.max(1, Math.round(P));
    if (mode === 'rim') return Math.max(1, Math.round(P * 0.35));
    return 1;
  }

  function applyOutline(buf, cw, ch, P, opts, scratch) {
    const o = opts || {};
    const mode = o.outlineMode || 'none';
    if (mode === 'none') return;

    const ratio = clamp(finiteNum(o.outlineRatio, 0.2), 0.02, 1.0);
    const radius = computeOutlineRadius(mode, P, ratio);
    let outlineRGB = o.outlineColor ? hexToRGBA(o.outlineColor) : [10, 10, 14, 255];
    if (mode === 'rim' && !o.outlineColor) outlineRGB = [236, 239, 233, 255];

    const bbox = o.bbox;
    if (bbox && bbox.minX > bbox.maxX) return;
    const x0 = bbox ? Math.max(0, bbox.minX - radius) : 0;
    const x1 = bbox ? Math.min(cw - 1, bbox.maxX + radius) : cw - 1;
    const y0 = bbox ? Math.max(0, bbox.minY - radius) : 0;
    const y1 = bbox ? Math.min(ch - 1, bbox.maxY + radius) : ch - 1;

    const n = cw * ch;
    const alpha = scratch ? scratch.alpha : new Uint8Array(n);
    const tmp = scratch ? scratch.tmp : new Uint8Array(n);
    const dil = scratch ? scratch.dil : new Uint8Array(n);

    // Little-endian RGBA 32-bit packing
    const u32 = new Uint32Array(buf.buffer, buf.byteOffset, n);
    const ax0 = Math.max(0, x0 - radius), ax1 = Math.min(cw - 1, x1 + radius);
    const ay0 = Math.max(0, y0 - radius), ay1 = Math.min(ch - 1, y1 + radius);
    for (let y = ay0; y <= ay1; y++) {
      const row = y * cw;
      for (let x = ax0; x <= ax1; x++) {
        const p = row + x;
        alpha[p] = (u32[p] >>> 24) > 128 ? 1 : 0;
        tmp[p] = 0;
      }
    }

    dilateBoxMaskROI(alpha, cw, ch, radius, x0, x1, y0, y1, tmp, dil);

    let outMinX = cw, outMaxX = -1, outMinY = ch, outMaxY = -1;

    if (mode === 'selout') {
      const hueShift = clamp(finiteNum(o.seloutHueShift, 0), 0, 1);
      const rMul = 0.42 - hueShift * 0.10;
      const gMul = 0.42 - hueShift * 0.05;
      const bMul = 0.45 + hueShift * 0.14;
      const bLift = Math.round(hueShift * 14);
      const dirs = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [1, 1], [-1, 1], [1, -1], [-1, -1]
      ];
      for (let y = y0; y <= y1; y++) {
        const row = y * cw;
        for (let x = x0; x <= x1; x++) {
          const p = row + x;
          if (!dil[p] || alpha[p]) continue;
          let sr = 0, sg = 0, sb = 0, found = 0;
          for (let d = 0; d < 8; d++) {
            const nx = x + dirs[d][0] * radius;
            const ny = y + dirs[d][1] * radius;
            if (nx >= 0 && nx < cw && ny >= 0 && ny < ch) {
              const np = ny * cw + nx;
              if (alpha[np]) {
                sr += buf[np * 4]; sg += buf[np * 4 + 1]; sb += buf[np * 4 + 2]; found++;
              }
            }
          }
          if (found === 0) {
            const halfR = Math.max(1, radius >> 1);
            for (let d = 0; d < 8; d++) {
              const nx = x + dirs[d][0] * halfR;
              const ny = y + dirs[d][1] * halfR;
              if (nx >= 0 && nx < cw && ny >= 0 && ny < ch) {
                const np = ny * cw + nx;
                if (alpha[np]) {
                  sr += buf[np * 4]; sg += buf[np * 4 + 1]; sb += buf[np * 4 + 2]; found++;
                }
              }
            }
          }
          if (found > 0) {
            buf[p * 4] = clamp(Math.round((sr / found) * rMul), 0, 255);
            buf[p * 4 + 1] = clamp(Math.round((sg / found) * gMul), 0, 255);
            buf[p * 4 + 2] = clamp(Math.round((sb / found) * bMul) + bLift, 0, 255);
            buf[p * 4 + 3] = 255;
          } else {
            buf[p * 4] = 16; buf[p * 4 + 1] = 16; buf[p * 4 + 2] = 22; buf[p * 4 + 3] = 255;
          }
          if (x < outMinX) outMinX = x;
          if (x > outMaxX) outMaxX = x;
          if (y < outMinY) outMinY = y;
          if (y > outMaxY) outMaxY = y;
        }
      }
      if (bbox && outMinX <= outMaxX) {
        if (outMinX < bbox.minX) bbox.minX = outMinX;
        if (outMaxX > bbox.maxX) bbox.maxX = outMaxX;
        if (outMinY < bbox.minY) bbox.minY = outMinY;
        if (outMaxY > bbox.maxY) bbox.maxY = outMaxY;
      }
      return;
    }

    const packed = ((outlineRGB[3] << 24) | (outlineRGB[2] << 16) | (outlineRGB[1] << 8) | outlineRGB[0]) >>> 0;
    for (let y = y0; y <= y1; y++) {
      const row = y * cw;
      for (let x = x0; x <= x1; x++) {
        const p = row + x;
        if (dil[p] && !alpha[p]) {
          u32[p] = packed;
          if (x < outMinX) outMinX = x;
          if (x > outMaxX) outMaxX = x;
          if (y < outMinY) outMinY = y;
          if (y > outMaxY) outMaxY = y;
        }
      }
    }
    if (bbox && outMinX <= outMaxX) {
      if (outMinX < bbox.minX) bbox.minX = outMinX;
      if (outMaxX > bbox.maxX) bbox.maxX = outMaxX;
      if (outMinY < bbox.minY) bbox.minY = outMinY;
      if (outMaxY > bbox.maxY) bbox.maxY = outMaxY;
    }
  }

  /**
   * Resolve a layer's procedural bone role (explicit boneRole -> English ID fallback).
   */
  function resolveBoneRole(layer) {
    if (layer && typeof layer.boneRole === 'string' && VALID_BONE_ROLES.has(layer.boneRole)) {
      return layer.boneRole;
    }
    const id = ((layer && layer.id) || '').toLowerCase();
    if (id.includes('head')) return 'head';
    if (id.includes('left_wing')) return 'wing_l';
    if (id.includes('right_wing')) return 'wing_r';
    if (id.includes('weapon') || id.includes('blade') || id.includes('staff')) return 'weapon';
    if (id.includes('arm')) return 'arm';
    if (id.includes('leg') || id.includes('thigh')) return 'leg';
    if (id.includes('cape') || id.includes('cloak')) return 'cape';
    if (id.includes('hair') || id.includes('ponytail')) return 'hair';
    if (id.includes('acc') || id.includes('hat') || id.includes('crown') || id.includes('ornament')) return 'accessory';
    return 'body';
  }

  /**
   * Built-in universal skeletal animation clips keyed by boneRole.
   */
  const BUILTIN_CLIPS = {
    attack: {
      name: 'attack', duration: 0.48, loop: false,
      tracks: [
        { target: 'body', keys: [{ t: 0, dx: 0, dAngle: 0 }, { t: 0.25, dx: -1.2, dAngle: -6, ease: 'easeOutQuad' }, { t: 0.55, dx: 2.2, dAngle: 8, ease: 'easeOutExpo' }, { t: 1, dx: 0, dAngle: 0, ease: 'easeOutQuad' }] },
        { target: 'head', keys: [{ t: 0, dAngle: 0 }, { t: 0.25, dAngle: -5 }, { t: 0.55, dAngle: 6, ease: 'easeOutExpo' }, { t: 1, dAngle: 0 }] },
        { target: 'arm', keys: [{ t: 0, dAngle: 0 }, { t: 0.25, dAngle: -32, dy: -0.6 }, { t: 0.55, dAngle: 38, dx: 1.2, ease: 'easeOutExpo' }, { t: 1, dAngle: 0, dx: 0, dy: 0 }] },
        { target: 'weapon', keys: [{ t: 0, dAngle: 0 }, { t: 0.25, dAngle: -48, dy: -1.0 }, { t: 0.55, dAngle: 62, dx: 1.5, ease: 'easeOutExpo' }, { t: 1, dAngle: 0, dx: 0, dy: 0 }] },
        { target: 'cape', keys: [{ t: 0, dAngle: 0 }, { t: 0.3, dAngle: 8 }, { t: 0.65, dAngle: -16, ease: 'easeOutCubic' }, { t: 1, dAngle: 0 }] }
      ]
    },
    hit: {
      name: 'hit', duration: 0.36, loop: false,
      tracks: [
        { target: 'body', keys: [{ t: 0, dx: 0, dAngle: 0 }, { t: 0.22, dx: -2.0, dy: -0.5, dAngle: -14, ease: 'easeOutExpo' }, { t: 1, dx: 0, dy: 0, dAngle: 0, ease: 'easeOutQuad' }] },
        { target: 'head', keys: [{ t: 0, dAngle: 0 }, { t: 0.25, dAngle: -18, dy: -0.4, ease: 'easeOutExpo' }, { t: 1, dAngle: 0, dy: 0 }] },
        { target: 'arm', keys: [{ t: 0, dAngle: 0 }, { t: 0.25, dAngle: -22 }, { t: 1, dAngle: 0 }] },
        { target: 'weapon', keys: [{ t: 0, dAngle: 0 }, { t: 0.25, dAngle: -25 }, { t: 1, dAngle: 0 }] }
      ]
    },
    dash: {
      name: 'dash', duration: 0.35, loop: false,
      tracks: [
        { target: 'body', keys: [{ t: 0, dx: 0, dAngle: 0, scaleX: 1, scaleY: 1 }, { t: 0.3, dx: 2.0, dAngle: 12, scaleX: 1.08, scaleY: 0.94, ease: 'easeOutExpo' }, { t: 1, dx: 0, dAngle: 0, scaleX: 1, scaleY: 1, ease: 'easeOutQuad' }] },
        { target: 'wing_l', keys: [{ t: 0, dAngle: 0 }, { t: 0.35, dAngle: -20 }, { t: 1, dAngle: 0 }] },
        { target: 'wing_r', keys: [{ t: 0, dAngle: 0 }, { t: 0.35, dAngle: 20 }, { t: 1, dAngle: 0 }] },
        { target: 'cape', keys: [{ t: 0, dAngle: 0 }, { t: 0.4, dAngle: -22 }, { t: 1, dAngle: 0 }] }
      ]
    },
    downed: {
      name: 'downed', duration: 0.5, loop: false,
      tracks: [
        { target: 'body', keys: [{ t: 0, dy: 0, dAngle: 0 }, { t: 0.7, dy: 3.5, dAngle: -78, ease: 'easeOutCubic' }, { t: 1, dy: 3.5, dAngle: -82 }] },
        { target: 'head', keys: [{ t: 0, dAngle: 0 }, { t: 1, dAngle: -10 }] },
        { target: 'arm', keys: [{ t: 0, dAngle: 0 }, { t: 1, dAngle: 24 }] }
      ]
    }
  };

  function sampleTrackKeys(keys, p) {
    if (!Array.isArray(keys) || keys.length === 0) return null;
    if (keys.length === 1 || p <= finiteNum(keys[0].t, 0)) return keys[0];
    const last = keys[keys.length - 1];
    if (p >= finiteNum(last.t, 1)) return last;
    let k0 = keys[0], k1 = last;
    for (let i = 0; i < keys.length - 1; i++) {
      const t0 = finiteNum(keys[i].t, 0);
      const t1 = finiteNum(keys[i + 1].t, 1);
      if (p >= t0 && p <= t1) {
        k0 = keys[i];
        k1 = keys[i + 1];
        const span = Math.max(1e-6, t1 - t0);
        const u = evalEase(k1.ease || k0.ease || 'linear', (p - t0) / span);
        const out = {};
        if (k0.dx != null || k1.dx != null) out.dx = lerp(finiteNum(k0.dx, 0), finiteNum(k1.dx, 0), u);
        if (k0.dy != null || k1.dy != null) out.dy = lerp(finiteNum(k0.dy, 0), finiteNum(k1.dy, 0), u);
        if (k0.dAngle != null || k1.dAngle != null) out.dAngle = lerp(finiteNum(k0.dAngle, 0), finiteNum(k1.dAngle, 0), u);
        if (k0.scaleX != null || k1.scaleX != null) out.scaleX = lerp(finiteNum(k0.scaleX, 1), finiteNum(k1.scaleX, 1), u);
        if (k0.scaleY != null || k1.scaleY != null) out.scaleY = lerp(finiteNum(k0.scaleY, 1), finiteNum(k1.scaleY, 1), u);
        if (k0.opacity != null || k1.opacity != null) out.opacity = lerp(finiteNum(k0.opacity, 1), finiteNum(k1.opacity, 1), u);
        // zIndex steps discretely at keyframe boundary
        if (u < 0.5 && k0.zIndex != null) out.zIndex = k0.zIndex;
        else if (k1.zIndex != null) out.zIndex = k1.zIndex;
        else if (k0.zIndex != null) out.zIndex = k0.zIndex;
        return out;
      }
    }
    return last;
  }

  /**
   * Declarative Skeletal Animation Clip Sampler:
   * Evaluates custom clip objects, `rig.clips[name]`, or built-in clips ('attack' | 'hit' | 'dash' | 'downed' | 'idle' | 'float').
   * Accepts normalized progress ∈ [0, 1] (default) or { timeSec } in opts.
   */
  function sampleAnimation(rig, clipOrName, progressOrTime, opts) {
    if (!rig || !Array.isArray(rig.layers) || !clipOrName || clipOrName === 'none') return rig;
    if (typeof clipOrName === 'string' && (clipOrName === 'idle' || clipOrName === 'float')) {
      return samplePose(rig, finiteNum(progressOrTime, 0), clipOrName);
    }
    const clip = (typeof clipOrName === 'object')
      ? clipOrName
      : ((rig.clips && rig.clips[clipOrName]) || BUILTIN_CLIPS[clipOrName] || null);
    if (!clip || !Array.isArray(clip.tracks)) return rig;

    const o = opts || {};
    const weight = clamp(finiteNum(o.weight, 1), 0, 1);
    let p;
    if (o.useTimeSec) {
      const dur = Math.max(0.01, finiteNum(clip.duration, 0.5));
      const rawP = finiteNum(progressOrTime, 0) / dur;
      p = clip.loop ? (((rawP % 1) + 1) % 1) : clamp(rawP, 0, 1);
    } else {
      const rawP = finiteNum(progressOrTime, 0);
      p = clip.loop ? (((rawP % 1) + 1) % 1) : clamp(rawP, 0, 1);
    }

    const posedLayers = rig.layers.map((L) => {
      if (!L) return L;
      const role = resolveBoneRole(L);
      let copy = null;
      for (let ti = 0; ti < clip.tracks.length; ti++) {
        const tr = clip.tracks[ti];
        if (!tr || !tr.target) continue;
        if (tr.target !== L.id && tr.target !== role) continue;
        const val = sampleTrackKeys(tr.keys, p);
        if (!val) continue;
        if (!copy) copy = Object.assign({}, L);
        if (val.dx != null) copy.x = finiteNum(copy.x, 0) + val.dx * weight;
        if (val.dy != null) copy.y = finiteNum(copy.y, 0) + val.dy * weight;
        if (val.dAngle != null) copy.angle = finiteNum(copy.angle, 0) + val.dAngle * weight;
        if (val.scaleX != null) copy.scaleX = finiteNum(copy.scaleX, 1) * lerp(1, val.scaleX, weight);
        if (val.scaleY != null) copy.scaleY = finiteNum(copy.scaleY, 1) * lerp(1, val.scaleY, weight);
        if (val.opacity != null) copy.opacity = clamp(finiteNum(copy.opacity, 1) * lerp(1, val.opacity, weight), 0, 1);
        if (val.zIndex != null && weight >= 0.5) copy.zIndex = val.zIndex;
      }
      return copy || L;
    });
    return Object.assign({}, rig, { layers: posedLayers });
  }

  /**
   * Procedural non-destructive pose sampler (supports declarative layer.rigAnim, layer.boneRole, and legacy ID matching).
   */
  function samplePose(rig, timeSec, animPreset) {
    if (!animPreset || animPreset === 'none') return rig;
    const t = timeSec || 0;
    const bob = Math.sin(t * 3.4);
    const sway = Math.sin(t * 1.7);
    const posedLayers = rig.layers.map((L) => {
      const copy = Object.assign({}, L);
      if (L.rigAnim && typeof L.rigAnim === 'object') {
        const ra = L.rigAnim;
        const phase = finiteNum(ra.phase, 0);
        if (ra.bobY) copy.y = finiteNum(L.y, 0) + Math.sin(t * finiteNum(ra.bobFreq, 3.4) + phase) * finiteNum(ra.bobY, 0);
        if (ra.bobX) copy.x = finiteNum(L.x, 0) + Math.sin(t * finiteNum(ra.bobXFreq, 1.7) + phase) * finiteNum(ra.bobX, 0);
        if (ra.swayAngle) copy.angle = finiteNum(L.angle, 0) + Math.sin(t * finiteNum(ra.swayFreq, 1.7) + phase) * finiteNum(ra.swayAngle, 0);
        if (ra.scalePulse) {
          const s = 1 + Math.sin(t * finiteNum(ra.pulseFreq, 3.4) + phase) * finiteNum(ra.scalePulse, 0);
          copy.scaleX = finiteNum(L.scaleX, 1) * s;
          copy.scaleY = finiteNum(L.scaleY, 1) * s;
        }
        return copy;
      }

      const role = resolveBoneRole(L);
      if (role === 'static') return copy;

      if (animPreset === 'idle') {
        if (role === 'head') {
          copy.y = finiteNum(L.y, 0) + bob * 0.14;
          copy.angle = finiteNum(L.angle, 0) + sway * 1.6;
        } else if (role === 'wing_l') {
          copy.angle = finiteNum(L.angle, 0) + bob * 2.4;
          copy.y = finiteNum(L.y, 0) + bob * 0.1;
        } else if (role === 'wing_r') {
          copy.angle = finiteNum(L.angle, 0) - bob * 2.4;
          copy.y = finiteNum(L.y, 0) + bob * 0.1;
        } else if (role === 'arm' || role === 'weapon') {
          copy.y = finiteNum(L.y, 0) + bob * 0.12;
          copy.angle = finiteNum(L.angle, 0) + sway * 2.2;
        } else if (role === 'cape' || role === 'hair' || role === 'accessory') {
          copy.angle = finiteNum(L.angle, 0) + Math.sin(t * 2.4 - 0.6) * 2.8;
          copy.y = finiteNum(L.y, 0) + bob * 0.1;
        } else if (role === 'prop') {
          copy.y = finiteNum(L.y, 0) + bob * 0.16;
        } else if (role !== 'leg') {
          copy.y = finiteNum(L.y, 0) + bob * 0.08;
        }
      } else if (animPreset === 'float') {
        copy.y = finiteNum(L.y, 0) + bob * 0.45;
        if (role === 'head') copy.angle = finiteNum(L.angle, 0) + sway * 2.0;
        else if (role === 'cape' || role === 'hair') copy.angle = finiteNum(L.angle, 0) + Math.sin(t * 3.4 - 0.8) * 4.0;
      }
      return copy;
    });
    return Object.assign({}, rig, { layers: posedLayers });
  }

  /**
   * Secondary Follow-Through Spring Physics for capes, hair, ribbons, and hanging accessories.
   * Keep one state object per live character instance via createSpringState().
   */
  function createSpringState() {
    return { bones: Object.create(null) };
  }

  function stepSpringPose(rig, springState, dtSec, opts) {
    if (!rig || !Array.isArray(rig.layers) || !springState || !springState.bones) return rig;
    const dt = clamp(finiteNum(dtSec, 1 / 60), 0.001, 0.1);
    const extVx = finiteNum(opts && opts.vx, 0);
    const extVy = finiteNum(opts && opts.vy, 0);
    const worldMap = resolveWorldTransforms(rig, opts);

    const posedLayers = rig.layers.map((L) => {
      if (!L || !L.spring) return L;
      const cfg = normalizeSpring(L.spring);
      if (!cfg) return L;
      const w = worldMap.get(L.id);
      const wx = (w ? w.mat[4] : finiteNum(L.x, 0)) + extVx * dt;
      const wy = (w ? w.mat[5] : finiteNum(L.y, 0)) + extVy * dt;

      let st = springState.bones[L.id];
      if (!st) {
        st = { prevX: wx, prevY: wy, angle: 0, vAngle: 0, ox: 0, oy: 0, vx: 0, vy: 0 };
        springState.bones[L.id] = st;
        return L;
      }

      const instVx = (wx - st.prevX) / dt + extVx;
      const instVy = (wy - st.prevY) / dt + extVy;
      st.prevX = wx;
      st.prevY = wy;

      // Target trailing lag opposite to motion velocity
      const targetAngle = clamp(-instVx * cfg.gainAngle, -cfg.maxAngle, cfg.maxAngle);
      const targetOx = clamp(-instVx * cfg.gainOffset, -cfg.maxOffset, cfg.maxOffset);
      const targetOy = clamp(-instVy * cfg.gainOffset, -cfg.maxOffset, cfg.maxOffset);

      const damp = Math.pow(cfg.damping, dt * 60);
      st.vAngle = (st.vAngle + (targetAngle - st.angle) * cfg.stiffness * dt) * damp;
      st.angle = clamp(st.angle + st.vAngle * dt, -cfg.maxAngle, cfg.maxAngle);

      st.vx = (st.vx + (targetOx - st.ox) * cfg.stiffness * dt) * damp;
      st.vy = (st.vy + (targetOy - st.oy) * cfg.stiffness * dt) * damp;
      st.ox = clamp(st.ox + st.vx * dt, -cfg.maxOffset, cfg.maxOffset);
      st.oy = clamp(st.oy + st.vy * dt, -cfg.maxOffset, cfg.maxOffset);

      const copy = Object.assign({}, L);
      copy.angle = finiteNum(L.angle, 0) + st.angle;
      copy.x = finiteNum(L.x, 0) + st.ox;
      copy.y = finiteNum(L.y, 0) + st.oy;
      return copy;
    });
    return Object.assign({}, rig, { layers: posedLayers });
  }

  /**
   * VFX / Weapon Track Evaluator over progress ∈ [0, 1].
   */
  function sampleEffectTracks(rig, progress) {
    if (!rig || !Array.isArray(rig.layers)) return rig;
    const p = clamp(finiteNum(progress, 0), 0, 1);
    const rigAnim = (rig.anim && typeof rig.anim === 'object') ? rig.anim : null;
    const posedLayers = rig.layers.map((L) => {
      const a = (L && L.anim && typeof L.anim === 'object') ? L.anim : (!L.parentId ? rigAnim : null);
      if (!a) return L;
      const e = evalEase(a.ease || 'easeOutCubic', p);
      const copy = Object.assign({}, L);
      if (a.dx != null) copy.x = finiteNum(L.x, 0) + finiteNum(a.dx, 0) * e;
      if (a.dy != null) copy.y = finiteNum(L.y, 0) + finiteNum(a.dy, 0) * e;
      if (a.angleFrom != null || a.angleTo != null) {
        const a0 = finiteNum(a.angleFrom, finiteNum(L.angle, 0));
        const a1 = finiteNum(a.angleTo, a0);
        copy.angle = a0 + (a1 - a0) * e;
      }
      if (a.scaleFrom != null || a.scaleTo != null) {
        const s0 = finiteNum(a.scaleFrom, 1);
        const s1 = finiteNum(a.scaleTo, s0);
        const s = s0 + (s1 - s0) * e;
        copy.scaleX = finiteNum(L.scaleX, 1) * s;
        copy.scaleY = finiteNum(L.scaleY, 1) * s;
      }
      let alpha = finiteNum(L.opacity, 1);
      if (a.alphaFrom != null || a.alphaTo != null) {
        const al0 = finiteNum(a.alphaFrom, 1);
        const al1 = finiteNum(a.alphaTo, al0);
        alpha *= (al0 + (al1 - al0) * e);
      }
      if (typeof a.fadeOutAfter === 'number' && p > a.fadeOutAfter && a.fadeOutAfter < 1) {
        alpha *= clamp(1 - (p - a.fadeOutAfter) / (1 - a.fadeOutAfter), 0, 1);
      }
      copy.opacity = clamp(alpha, 0, 1);
      return copy;
    });
    return Object.assign({}, rig, { layers: posedLayers });
  }

  /**
   * Zero-GC Reusable Renderer Pool.
   */
  function createRenderer(rendererOpts) {
    const rOpts = rendererOpts || {};
    const maxCacheEntries = Math.max(0, Math.round(finiteNum(rOpts.maxCacheEntries, 24)));
    const lutCacheLimit = Math.max(0, Math.round(finiteNum(rOpts.lutCacheLimit, 32)));
    let capPixels = 0;
    let buf = null;
    let alpha = null;
    let tmp = null;
    let dil = null;
    let ownedCanvas = null;
    let cachedImgData = null;
    let cachedImgW = 0;
    let cachedImgH = 0;
    const frameCache = new Map();
    const lutCache = new Map();

    function ensureCapacity(n) {
      if (n <= capPixels && buf) return;
      capPixels = n;
      buf = new Uint8ClampedArray(n * 4);
      alpha = new Uint8Array(n);
      tmp = new Uint8Array(n);
      dil = new Uint8Array(n);
    }

    function getCachedLUT(palette, overrideMap) {
      if (lutCacheLimit <= 0) return buildColorLUT(palette, overrideMap);
      const fp = paletteFingerprint(palette, overrideMap);
      const hit = lutCache.get(fp);
      if (hit) {
        lutCache.delete(fp);
        lutCache.set(fp, hit);
        return hit;
      }
      const lut = buildColorLUT(palette, overrideMap);
      lutCache.set(fp, lut);
      if (lutCache.size > lutCacheLimit) {
        const oldest = lutCache.keys().next().value;
        lutCache.delete(oldest);
      }
      return lut;
    }

    function renderToBuffer(rig, opts) {
      const o = opts || {};
      const cacheKey = (typeof o.cacheKey === 'string' && o.cacheKey && maxCacheEntries > 0) ? o.cacheKey : null;
      if (cacheKey && frameCache.has(cacheKey)) {
        const hit = frameCache.get(cacheKey);
        frameCache.delete(cacheKey);
        frameCache.set(cacheKey, hit);
        return {
          width: hit.width,
          height: hit.height,
          data: hit.data,
          bbox: { minX: hit.bbox.minX, maxX: hit.bbox.maxX, minY: hit.bbox.minY, maxY: hit.bbox.maxY },
          padPx: hit.padPx,
          cached: true
        };
      }

      const P = Math.max(1, Math.round(finiteNum(o.pixelScale, 30)));
      const isolatedLayer = o.isolatedLayer || null;
      const effSnap = o.snapToPixelGrid !== undefined ? !!o.snapToPixelGrid : ((o.outlineMode || rig.outlineMode) === 'none');
      const frameOpts = { frameIndex: o.frameIndex, progress: o.progress, timeSec: o.timeSec, snapToPixelGrid: effSnap };
      const outlineMode = o.outlineMode != null ? o.outlineMode : rig.outlineMode;
      const outlineRatio = o.outlineRatio != null ? o.outlineRatio : rig.outlineRatio;

      let padPx = 0;
      if (o.padOutline === true) {
        padPx = computeOutlineRadius(outlineMode, P, outlineRatio);
      } else if (typeof o.padOutline === 'number' && o.padOutline > 0) {
        padPx = Math.round(o.padOutline * P);
      }

      let cw, ch;
      if (isolatedLayer) {
        const { gw, gh } = getGridDims(resolveLayerGrid(isolatedLayer, frameOpts));
        cw = Math.max(1, (gw + 2) * P + padPx * 2);
        ch = Math.max(1, (gh + 2) * P + padPx * 2);
      } else {
        cw = Math.max(1, Math.round(finiteNum(rig.stageW, 32) * P) + padPx * 2);
        ch = Math.max(1, Math.round(finiteNum(rig.stageH, 32) * P) + padPx * 2);
      }

      const n = cw * ch;
      ensureCapacity(n);
      const view = buf.subarray(0, n * 4);
      view.fill(0);

      const lut = getCachedLUT(rig.palette, o.paletteOverride);
      const directCache = Object.create(null);
      const bbox = { minX: cw, maxX: -1, minY: ch, maxY: -1 };
      const postOutlineLayers = [];

      const resolveLayerLUT = (L) => {
        if (!L || !L.paletteOverride || typeof L.paletteOverride !== 'object') return lut;
        const merged = o.paletteOverride ? Object.assign({}, L.paletteOverride, o.paletteOverride) : L.paletteOverride;
        return getCachedLUT(rig.palette, merged);
      };

      if (isolatedLayer) {
        rasterizeLayer(view, cw, ch, isolatedLayer, P, resolveLayerLUT(isolatedLayer), {
          forceFlat: true, offsetX: P, offsetY: P, padPx, rotQuality: o.rotQuality, snapToPixelGrid: effSnap, directCache, bbox, ...frameOpts
        });
      } else {
        const worldMap = resolveWorldTransforms(rig, frameOpts);
        const rawLayers = Array.isArray(rig.layers) ? rig.layers : [];
        const ordered = getOrderedLayers(rawLayers, o.layerLimit);
        for (let i = 0; i < ordered.length; i++) {
          const L = ordered[i];
          if (!L || L.visible === false) continue;
          const isPostGlow = (L.skipOutline === true) || (L.skipOutline !== false && L.blendMode === 'add');
          if (isPostGlow) {
            postOutlineLayers.push({ layer: L, worldTransform: worldMap.get(L.id) });
            continue;
          }
          rasterizeLayer(view, cw, ch, L, P, resolveLayerLUT(L), {
            worldTransform: worldMap.get(L.id), padPx, rotQuality: o.rotQuality, snapToPixelGrid: effSnap, directCache, bbox, ...frameOpts
          });
        }
      }

      applyOutline(view, cw, ch, P, {
        outlineMode,
        outlineRatio,
        outlineColor: o.outlineColor,
        seloutHueShift: o.seloutHueShift,
        bbox
      }, { alpha, tmp, dil });

      for (let i = 0; i < postOutlineLayers.length; i++) {
        const item = postOutlineLayers[i];
        rasterizeLayer(view, cw, ch, item.layer, P, resolveLayerLUT(item.layer), {
          worldTransform: item.worldTransform, padPx, rotQuality: o.rotQuality, snapToPixelGrid: effSnap, directCache, bbox, ...frameOpts
        });
      }

      if (cacheKey) {
        const snap = {
          width: cw,
          height: ch,
          data: new Uint8ClampedArray(view),
          bbox: { minX: bbox.minX, maxX: bbox.maxX, minY: bbox.minY, maxY: bbox.maxY },
          padPx
        };
        frameCache.set(cacheKey, snap);
        if (frameCache.size > maxCacheEntries) {
          const oldest = frameCache.keys().next().value;
          frameCache.delete(oldest);
        }
      }

      return { width: cw, height: ch, data: view, bbox, padPx };
    }

    function renderToCanvas(rig, opts) {
      const o = opts || {};
      const res = renderToBuffer(rig, o);
      let c = o.canvas || null;
      if (!c) {
        if (o.reuseCanvas) {
          if (!ownedCanvas) {
            ownedCanvas = makeCanvas(res.width, res.height, o.createCanvas || rOpts.createCanvas, !!o.preferOffscreen);
          }
          c = ownedCanvas;
        } else {
          c = makeCanvas(res.width, res.height, o.createCanvas || rOpts.createCanvas, !!o.preferOffscreen);
        }
      }
      if (!c) return null;
      if (c.width !== res.width || c.height !== res.height) {
        c.width = res.width;
        c.height = res.height;
      }
      const ctx = c.getContext('2d');
      if (!ctx) return c;
      if (!cachedImgData || cachedImgW !== res.width || cachedImgH !== res.height) {
        cachedImgData = ctx.createImageData(res.width, res.height);
        cachedImgW = res.width;
        cachedImgH = res.height;
      }
      cachedImgData.data.set(res.data);
      ctx.putImageData(cachedImgData, 0, 0);
      return c;
    }

    function clearCache() {
      frameCache.clear();
      lutCache.clear();
    }

    function dispose() {
      capPixels = 0;
      buf = null;
      alpha = null;
      tmp = null;
      dil = null;
      cachedImgData = null;
      cachedImgW = 0;
      cachedImgH = 0;
      frameCache.clear();
      lutCache.clear();
      releaseCanvas(ownedCanvas);
      ownedCanvas = null;
    }

    return { renderToBuffer, renderToCanvas, clearCache, dispose };
  }

  let _defaultRenderer = null;
  function getDefaultRenderer() {
    if (!_defaultRenderer) _defaultRenderer = createRenderer();
    return _defaultRenderer;
  }

  function disposeDefaultRenderer() {
    if (_defaultRenderer) {
      _defaultRenderer.dispose();
      _defaultRenderer = null;
    }
  }

  function renderToBuffer(rig, opts) {
    const out = getDefaultRenderer().renderToBuffer(rig, opts);
    return {
      width: out.width,
      height: out.height,
      data: new Uint8ClampedArray(out.data),
      bbox: out.bbox,
      padPx: out.padPx
    };
  }

  function renderToCanvas(rig, opts) {
    return getDefaultRenderer().renderToCanvas(rig, opts);
  }

  function mapToCell(layer, mx, my, P, isIsolated, rigOrWorldTransform, frameOpts) {
    const activeGrid = resolveLayerGrid(layer, frameOpts);
    const { gw, gh } = getGridDims(activeGrid);
    if (!gw || !gh) return null;
    if (isIsolated) {
      const c = Math.floor((mx - P) / P);
      const r = Math.floor((my - P) / P);
      return (c >= 0 && c < gw && r >= 0 && r < gh) ? { c, r } : null;
    }
    const snap = !!(frameOpts && frameOpts.snapToPixelGrid);
    let mat = null;
    let inv = null;
    if (rigOrWorldTransform && rigOrWorldTransform.mat) {
      mat = rigOrWorldTransform.mat;
      inv = rigOrWorldTransform.inv;
    } else if (rigOrWorldTransform && Array.isArray(rigOrWorldTransform.layers)) {
      const wm = resolveWorldTransforms(rigOrWorldTransform, frameOpts);
      const entry = wm.get(layer.id);
      mat = entry ? entry.mat : null;
      inv = entry ? entry.inv : null;
    } else {
      mat = computeLocalMatrix(layer, activeGrid);
      inv = invertMat(mat);
    }
    if (snap && mat) {
      const stx = Math.round(mat[4]), sty = Math.round(mat[5]);
      if (stx !== mat[4] || sty !== mat[5]) {
        inv = invertMat([mat[0], mat[1], mat[2], mat[3], stx, sty]);
      }
    }
    if (!inv) return null;

    const wx = mx / P;
    const wy = my / P;
    const lx = inv[0] * wx + inv[2] * wy + inv[4];
    const ly = inv[1] * wx + inv[3] * wy + inv[5];
    if (lx < 0 || ly < 0 || lx >= gw || ly >= gh) return null;
    let c = lx | 0;
    let r = ly | 0;
    if (layer.flipX) c = gw - 1 - c;
    if (layer.flipY) r = gh - 1 - r;
    return { c, r };
  }

  function hitTest(rig, mx, my, P, opts) {
    const o = opts || {};
    const effSnap = o.snapToPixelGrid !== undefined ? !!o.snapToPixelGrid : ((o.outlineMode || (rig && rig.outlineMode)) === 'none');
    const frameOpts = { frameIndex: o.frameIndex, progress: o.progress, timeSec: o.timeSec, snapToPixelGrid: effSnap };
    let padPx = 0;
    if (typeof o.padPx === 'number' && o.padPx > 0) {
      padPx = o.padPx;
    } else if (o.padOutline === true) {
      const om = o.outlineMode != null ? o.outlineMode : (rig && rig.outlineMode);
      const orat = o.outlineRatio != null ? o.outlineRatio : (rig && rig.outlineRatio);
      padPx = computeOutlineRadius(om, P, orat);
    } else if (typeof o.padOutline === 'number' && o.padOutline > 0) {
      padPx = Math.round(o.padOutline * P);
    }
    const adjX = mx - padPx;
    const adjY = my - padPx;
    if (o.isolatedLayer) {
      const cell = mapToCell(o.isolatedLayer, adjX, adjY, P, true, null, frameOpts);
      if (!cell) return null;
      const g = resolveLayerGrid(o.isolatedLayer, frameOpts);
      return { layer: o.isolatedLayer, c: cell.c, r: cell.r, ch: getCellToken(g, cell.r, cell.c) };
    }
    const worldMap = resolveWorldTransforms(rig, frameOpts);
    const rawLayers = Array.isArray(rig.layers) ? rig.layers : [];
    const ordered = getOrderedLayers(rawLayers, o.layerLimit);
    for (let i = ordered.length - 1; i >= 0; i--) {
      const L = ordered[i];
      if (!L || L.visible === false) continue;
      const cell = mapToCell(L, adjX, adjY, P, false, worldMap.get(L.id), frameOpts);
      if (cell) {
        const g = resolveLayerGrid(L, frameOpts);
        const ch = getCellToken(g, cell.r, cell.c);
        if (ch !== '.') return { layer: L, c: cell.c, r: cell.r, ch };
      }
    }
    return null;
  }

  // --- Pure-Math Editing, Composition & Accessory Extraction Primitives ---
  function getEditableGrid(layer, frameIndex) {
    if (typeof frameIndex === 'number' && Array.isArray(layer.frames) && layer.frames[frameIndex]) {
      return layer.frames[frameIndex];
    }
    return layer.grid;
  }

  function convertLayerGridToMatrix(layer) {
    const toMat = (g) => {
      if (isMatrixGrid(g)) return g;
      const { gw, gh } = getGridDims(g);
      const next = [];
      for (let r = 0; r < gh; r++) {
        const arr = new Array(gw);
        for (let c = 0; c < gw; c++) arr[c] = getCellToken(g, r, c);
        next.push(arr);
      }
      return next;
    };
    layer.grid = toMat(layer.grid || []);
    if (Array.isArray(layer.frames) && layer.frames.length > 0) {
      layer.frames = layer.frames.map(toMat);
    }
  }

  function setPixel(layer, c, r, token, frameIndex, opts) {
    let grid = getEditableGrid(layer, frameIndex);
    if (!Array.isArray(grid) || r < 0 || r >= grid.length) return false;
    let row = grid[r];
    if (!row || c < 0 || c >= row.length) return false;
    const val = EMPTY_TOKENS.has(token) ? '.' : String(token);
    const autoUpgrade = !(opts && opts.autoUpgrade === false);

    if (!Array.isArray(row) && val.length > 1) {
      if (!autoUpgrade) return false;
      convertLayerGridToMatrix(layer);
      grid = getEditableGrid(layer, frameIndex);
      row = grid[r];
    }

    let changed = false;
    if (Array.isArray(row)) {
      if (row[c] === val) return false;
      row[c] = val;
      changed = true;
    } else {
      const ch = val.length === 1 ? val : '.';
      if (row[c] === ch) return false;
      grid[r] = row.slice(0, c) + ch + row.slice(c + 1);
      changed = true;
    }
    if (changed && frameIndex === 0 && Array.isArray(layer.frames)) {
      layer.grid = layer.frames[0];
    }
    return changed;
  }

  function drawLine(layer, c0, r0, c1, r1, token, frameIndex) {
    let changed = false;
    let x0 = Math.round(c0), y0 = Math.round(r0);
    const x1 = Math.round(c1), y1 = Math.round(r1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let guard = 0;
    while (guard++ < 4096) {
      if (setPixel(layer, x0, y0, token, frameIndex)) changed = true;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return changed;
  }

  function drawRect(layer, c0, r0, c1, r1, token, opts) {
    const o = opts || {};
    const frameIndex = o.frameIndex;
    const grid = getEditableGrid(layer, frameIndex);
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh) return false;
    const filled = o.filled !== false;
    const rawMinC = Math.round(Math.min(c0, c1));
    const rawMaxC = Math.round(Math.max(c0, c1));
    const rawMinR = Math.round(Math.min(r0, r1));
    const rawMaxR = Math.round(Math.max(r0, r1));
    const minC = Math.max(0, rawMinC), maxC = Math.min(gw - 1, rawMaxC);
    const minR = Math.max(0, rawMinR), maxR = Math.min(gh - 1, rawMaxR);
    if (minC > maxC || minR > maxR) return false;
    let changed = false;
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (!filled && r > rawMinR && r < rawMaxR && c > rawMinC && c < rawMaxC) continue;
        if (setPixel(layer, c, r, token, frameIndex, o)) changed = true;
      }
    }
    return changed;
  }

  function drawEllipse(layer, cx, cy, rx, ry, token, opts) {
    const o = opts || {};
    const frameIndex = o.frameIndex;
    const grid = getEditableGrid(layer, frameIndex);
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh) return false;
    const filled = o.filled !== false;
    const maxDim = Math.max(gw, gh) * 2;
    const arx = clamp(Math.abs(finiteNum(rx, 1)), 0.5, maxDim);
    const ary = clamp(Math.abs(finiteNum(ry, 1)), 0.5, maxDim);
    const minC = Math.max(0, Math.floor(cx - arx));
    const maxC = Math.min(gw - 1, Math.ceil(cx + arx));
    const minR = Math.max(0, Math.floor(cy - ary));
    const maxR = Math.min(gh - 1, Math.ceil(cy + ary));
    if (minC > maxC || minR > maxR) return false;
    const invRx2 = 1 / (arx * arx);
    const invRy2 = 1 / (ary * ary);
    const innerRx = Math.max(0, arx - 1);
    const innerRy = Math.max(0, ary - 1);
    const invIRx2 = innerRx > 0 ? 1 / (innerRx * innerRx) : 0;
    const invIRy2 = innerRy > 0 ? 1 / (innerRy * innerRy) : 0;
    let changed = false;
    for (let r = minR; r <= maxR; r++) {
      const dy = r - cy;
      for (let c = minC; c <= maxC; c++) {
        const dx = c - cx;
        const dOut = dx * dx * invRx2 + dy * dy * invRy2;
        if (dOut > 1.0 + 1e-6) continue;
        if (!filled && innerRx > 0 && innerRy > 0) {
          const dIn = dx * dx * invIRx2 + dy * dy * invIRy2;
          if (dIn < 1.0 - 1e-6) continue;
        }
        if (setPixel(layer, c, r, token, frameIndex, o)) changed = true;
      }
    }
    return changed;
  }

  function floodFill(layer, sc, sr, newToken, frameIndex) {
    let grid = getEditableGrid(layer, frameIndex);
    const { gw, gh } = getGridDims(grid);
    if (sc < 0 || sc >= gw || sr < 0 || sr >= gh) return false;
    const oldTok = getCellToken(grid, sr, sc);
    const targetTok = EMPTY_TOKENS.has(newToken) ? '.' : String(newToken);
    if (oldTok === targetTok) return false;
    const stack = [[sc, sr]];
    const seen = new Uint8Array(gw * gh);
    let changed = false;
    while (stack.length) {
      const [c, r] = stack.pop();
      const idx = r * gw + c;
      if (seen[idx]) continue;
      seen[idx] = 1;
      grid = getEditableGrid(layer, frameIndex);
      if (getCellToken(grid, r, c) !== oldTok) continue;
      if (setPixel(layer, c, r, targetTok, frameIndex)) changed = true;
      if (c > 0) stack.push([c - 1, r]);
      if (c + 1 < gw) stack.push([c + 1, r]);
      if (r > 0) stack.push([c, r - 1]);
      if (r + 1 < gh) stack.push([c, r + 1]);
    }
    return changed;
  }

  function shiftGrid(layer, dx, dy, opts) {
    const o = opts || {};
    const wrap = !!o.wrap;
    const sx = Math.round(finiteNum(dx, 0));
    const sy = Math.round(finiteNum(dy, 0));
    if (!sx && !sy) return false;
    const shiftOne = (g) => {
      const { gw, gh } = getGridDims(g);
      if (!gw || !gh) return g;
      const matrixMode = isMatrixGrid(g);
      const next = [];
      for (let r = 0; r < gh; r++) {
        const sr = wrap ? (((r - sy) % gh) + gh) % gh : (r - sy);
        const arr = new Array(gw);
        for (let c = 0; c < gw; c++) {
          const sc = wrap ? (((c - sx) % gw) + gw) % gw : (c - sx);
          arr[c] = (sr >= 0 && sr < gh && sc >= 0 && sc < gw) ? getCellToken(g, sr, sc) : '.';
        }
        next.push(matrixMode ? arr : arr.join(''));
      }
      return next;
    };
    if (typeof o.frameIndex === 'number' && Array.isArray(layer.frames) && layer.frames[o.frameIndex]) {
      layer.frames[o.frameIndex] = shiftOne(layer.frames[o.frameIndex]);
      if (o.frameIndex === 0) layer.grid = layer.frames[0];
    } else {
      layer.grid = shiftOne(layer.grid || []);
      if (Array.isArray(layer.frames) && layer.frames.length > 0 && o.allFrames !== false) {
        layer.frames = layer.frames.map(shiftOne);
      }
    }
    return true;
  }

  function flipGrid(layer, axis = 'x', frameIndex) {
    const isY = String(axis).toLowerCase() === 'y';
    const flipOne = (g) => {
      const { gw, gh } = getGridDims(g);
      if (!gw || !gh) return g;
      const matrixMode = isMatrixGrid(g);
      const next = [];
      for (let r = 0; r < gh; r++) {
        const sr = isY ? (gh - 1 - r) : r;
        const arr = new Array(gw);
        for (let c = 0; c < gw; c++) {
          const sc = isY ? c : (gw - 1 - c);
          arr[c] = getCellToken(g, sr, sc);
        }
        next.push(matrixMode ? arr : arr.join(''));
      }
      return next;
    };
    if (typeof frameIndex === 'number' && Array.isArray(layer.frames) && layer.frames[frameIndex]) {
      layer.frames[frameIndex] = flipOne(layer.frames[frameIndex]);
      if (frameIndex === 0) layer.grid = layer.frames[0];
    } else {
      layer.grid = flipOne(layer.grid || []);
      if (Array.isArray(layer.frames) && layer.frames.length > 0) {
        layer.frames = layer.frames.map(flipOne);
      }
    }
    return true;
  }

  function trimGrid(rawGrid, opts) {
    const o = opts || {};
    const pad = Math.max(0, Math.round(finiteNum(o.pad, 0)));
    const grid = normalizeSingleGrid(rawGrid);
    const { gw, gh } = getGridDims(grid);
    const matrixMode = isMatrixGrid(grid);
    let minX = gw, maxX = -1, minY = gh, maxY = -1;
    for (let r = 0; r < gh; r++) {
      for (let c = 0; c < gw; c++) {
        if (getCellToken(grid, r, c) !== '.') {
          if (c < minX) minX = c;
          if (c > maxX) maxX = c;
          if (r < minY) minY = r;
          if (r > maxY) maxY = r;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      return { grid: matrixMode ? [['.']] : ['.'], offsetX: 0, offsetY: 0, width: 1, height: 1, empty: true };
    }
    const outW = (maxX - minX + 1) + pad * 2;
    const outH = (maxY - minY + 1) + pad * 2;
    const out = [];
    for (let r = 0; r < outH; r++) {
      const sr = minY + (r - pad);
      const arr = new Array(outW);
      for (let c = 0; c < outW; c++) {
        const sc = minX + (c - pad);
        arr[c] = (sr >= minY && sr <= maxY && sc >= minX && sc <= maxX) ? getCellToken(grid, sr, sc) : '.';
      }
      out.push(matrixMode ? arr : arr.join(''));
    }
    return { grid: out, offsetX: minX - pad, offsetY: minY - pad, width: outW, height: outH, empty: false };
  }

  /**
   * Flood-select a connected region (magic wand / island selector) on a layer grid.
   * mode: 'nonEmpty' (whole connected island) | 'sameToken' (same color/token region)
   */
  function extractConnectedComponent(layer, startC, startR, opts) {
    const o = opts || {};
    const grid = getEditableGrid(layer, o.frameIndex);
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh || startC < 0 || startC >= gw || startR < 0 || startR >= gh) {
      return { coords: [], mask: new Uint8Array(0), width: gw, height: gh, bounds: null };
    }
    const seedTok = getCellToken(grid, startR, startC);
    if (seedTok === '.') {
      return { coords: [], mask: new Uint8Array(gw * gh), width: gw, height: gh, bounds: null };
    }
    const mode = o.mode === 'sameToken' ? 'sameToken' : 'nonEmpty';
    const dirs = o.connectivity === 8
      ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
      : [[1, 0], [-1, 0], [0, 1], [0, -1]];

    const mask = new Uint8Array(gw * gh);
    const coords = [];
    const stack = [[startC, startR]];
    let minX = gw, maxX = -1, minY = gh, maxY = -1;

    while (stack.length) {
      const [c, r] = stack.pop();
      const idx = r * gw + c;
      if (mask[idx]) continue;
      const tok = getCellToken(grid, r, c);
      if (tok === '.') continue;
      if (mode === 'sameToken' && tok !== seedTok) continue;
      mask[idx] = 1;
      coords.push([c, r]);
      if (c < minX) minX = c;
      if (c > maxX) maxX = c;
      if (r < minY) minY = r;
      if (r > maxY) maxY = r;
      for (let d = 0; d < dirs.length; d++) {
        const nc = c + dirs[d][0], nr = r + dirs[d][1];
        if (nc >= 0 && nc < gw && nr >= 0 && nr < gh && !mask[nr * gw + nc]) {
          stack.push([nc, nr]);
        }
      }
    }
    return {
      coords,
      mask,
      width: gw,
      height: gh,
      bounds: maxX >= minX ? { minX, maxX, minY, maxY } : null
    };
  }

  /**
   * Lift selected pixels (coords array [[c,r],...] or Uint8Array mask) out of a layer into a trimmed child layer
   * with exact parent-relative coordinates (0-pixel drift).
   */
  function extractMaskToLayer(layer, maskOrCoords, opts) {
    const o = opts || {};
    const srcLayer = o.mutateSource ? layer : clone(layer);
    const grid = normalizeSingleGrid(getEditableGrid(srcLayer, o.frameIndex));
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh) return { sourceLayer: srcLayer, extractedLayer: null };
    const matrixMode = isMatrixGrid(grid);

    const sel = new Uint8Array(gw * gh);
    if (maskOrCoords instanceof Uint8Array) {
      for (let i = 0; i < Math.min(sel.length, maskOrCoords.length); i++) sel[i] = maskOrCoords[i] ? 1 : 0;
    } else if (Array.isArray(maskOrCoords)) {
      for (let i = 0; i < maskOrCoords.length; i++) {
        const pt = maskOrCoords[i];
        if (!pt) continue;
        const c = Array.isArray(pt) ? pt[0] : pt.c;
        const r = Array.isArray(pt) ? pt[1] : pt.r;
        if (c >= 0 && c < gw && r >= 0 && r < gh) sel[r * gw + c] = 1;
      }
    }

    let minX = gw, maxX = -1, minY = gh, maxY = -1;
    for (let r = 0; r < gh; r++) {
      for (let c = 0; c < gw; c++) {
        if (sel[r * gw + c] && getCellToken(grid, r, c) !== '.') {
          if (c < minX) minX = c;
          if (c > maxX) maxX = c;
          if (r < minY) minY = r;
          if (r > maxY) maxY = r;
        }
      }
    }
    if (maxX < minX || maxY < minY) return { sourceLayer: srcLayer, extractedLayer: null };

    const outW = maxX - minX + 1;
    const outH = maxY - minY + 1;
    const extMat = [];
    const srcMat = [];
    const eraseFromSource = o.eraseFromSource !== false;

    for (let r = 0; r < gh; r++) {
      const sRow = new Array(gw);
      for (let c = 0; c < gw; c++) {
        const tok = getCellToken(grid, r, c);
        sRow[c] = (eraseFromSource && sel[r * gw + c]) ? '.' : tok;
      }
      srcMat.push(matrixMode ? sRow : sRow.join(''));
    }
    for (let r = minY; r <= maxY; r++) {
      const eRow = new Array(outW);
      for (let c = minX; c <= maxX; c++) {
        eRow[c - minX] = sel[r * gw + c] ? getCellToken(grid, r, c) : '.';
      }
      extMat.push(matrixMode ? eRow : eRow.join(''));
    }

    if (typeof o.frameIndex === 'number' && Array.isArray(srcLayer.frames) && srcLayer.frames[o.frameIndex]) {
      srcLayer.frames[o.frameIndex] = srcMat;
      if (o.frameIndex === 0) srcLayer.grid = srcMat;
    } else {
      srcLayer.grid = srcMat;
    }

    const parentId = o.parentId !== undefined ? o.parentId : (srcLayer.id || null);
    const isChildOfSource = parentId && parentId === srcLayer.id;
    const effX = srcLayer.flipX ? (gw - minX - outW) : minX;
    const effY = srcLayer.flipY ? (gh - minY - outH) : minY;
    const extractedLayer = {
      id: o.id || `${srcLayer.id || 'layer'}_part`,
      name: o.name || '提取部件',
      parentId: parentId || null,
      x: isChildOfSource ? effX : (finiteNum(srcLayer.x, 0) + effX),
      y: isChildOfSource ? effY : (finiteNum(srcLayer.y, 0) + effY),
      angle: 0,
      scaleX: 1,
      scaleY: 1,
      pivotX: clamp(finiteNum(o.pivotX, 0.5), 0, 1),
      pivotY: clamp(finiteNum(o.pivotY, 0.5), 0, 1),
      flipX: !!srcLayer.flipX,
      flipY: !!srcLayer.flipY,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: o.blendMode || srcLayer.blendMode || 'normal',
      skipOutline: o.skipOutline != null ? !!o.skipOutline : false,
      grid: extMat
    };
    if (o.boneRole && VALID_BONE_ROLES.has(o.boneRole)) extractedLayer.boneRole = o.boneRole;
    if (o.spring) extractedLayer.spring = normalizeSpring(o.spring);
    return { sourceLayer: srcLayer, extractedLayer };
  }

  /**
   * Automatically split a layer into all disconnected pixel islands (ideal for separating floating weapons, wings & accessories).
   */
  function splitByComponents(layer, opts) {
    const o = opts || {};
    const grid = normalizeSingleGrid(getEditableGrid(layer, o.frameIndex));
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh) return [];
    const minPixels = Math.max(1, Math.round(finiteNum(o.minPixels, 1)));
    const visited = new Uint8Array(gw * gh);
    const parts = [];
    let idxCounter = 0;

    for (let r = 0; r < gh; r++) {
      for (let c = 0; c < gw; c++) {
        const idx = r * gw + c;
        if (visited[idx] || getCellToken(grid, r, c) === '.') continue;
        const comp = extractConnectedComponent({ grid }, c, r, { mode: 'nonEmpty', connectivity: o.connectivity || 4 });
        for (let i = 0; i < comp.coords.length; i++) {
          visited[comp.coords[i][1] * gw + comp.coords[i][0]] = 1;
        }
        if (comp.coords.length < minPixels) continue;
        const res = extractMaskToLayer(layer, comp.coords, {
          id: `${layer.id || 'part'}_${idxCounter++}`,
          name: `${layer.name || layer.id || '部件'} #${idxCounter}`,
          parentId: o.parentId !== undefined ? o.parentId : (layer.parentId || null),
          eraseFromSource: false
        });
        if (res.extractedLayer) parts.push(res.extractedLayer);
      }
    }
    return parts;
  }

  function mergeLayers(baseLayer, topLayer, opts) {
    const o = opts || {};
    const gA = normalizeSingleGrid(baseLayer && baseLayer.grid);
    const gB = normalizeSingleGrid(topLayer && topLayer.grid);
    const dA = getGridDims(gA);
    const dB = getGridDims(gB);
    const ax = finiteNum(baseLayer && baseLayer.x, 0);
    const ay = finiteNum(baseLayer && baseLayer.y, 0);
    const bx = finiteNum(topLayer && topLayer.x, 0);
    const by = finiteNum(topLayer && topLayer.y, 0);
    const offX = o.dx != null ? Math.round(finiteNum(o.dx, 0)) : Math.round(bx - ax);
    const offY = o.dy != null ? Math.round(finiteNum(o.dy, 0)) : Math.round(by - ay);

    const minX = Math.min(0, offX);
    const minY = Math.min(0, offY);
    const maxX = Math.max(dA.gw, offX + dB.gw);
    const maxY = Math.max(dA.gh, offY + dB.gh);
    const outW = Math.max(1, maxX - minX);
    const outH = Math.max(1, maxY - minY);
    const useMatrix = isMatrixGrid(gA) || isMatrixGrid(gB);

    const out = Array.from({ length: outH }, () => new Array(outW).fill('.'));
    for (let r = 0; r < dA.gh; r++) {
      for (let c = 0; c < dA.gw; c++) {
        const tok = getCellToken(gA, r, c);
        if (tok !== '.') out[r - minY][c - minX] = tok;
      }
    }
    for (let r = 0; r < dB.gh; r++) {
      for (let c = 0; c < dB.gw; c++) {
        const tok = getCellToken(gB, r, c);
        if (tok !== '.') out[r + offY - minY][c + offX - minX] = tok;
      }
    }
    const mergedGrid = useMatrix ? out : out.map(row => row.join(''));
    return Object.assign({}, clone(baseLayer || {}), {
      x: ax + minX,
      y: ay + minY,
      grid: mergedGrid
    });
  }

  function bakeRigToGrid(rig, opts) {
    const o = Object.assign({}, opts || {}, { pixelScale: 1 });
    const res = getDefaultRenderer().renderToBuffer(rig, o);
    const { width, height, data } = res;
    const grid = [];
    for (let r = 0; r < height; r++) {
      const row = new Array(width);
      for (let c = 0; c < width; c++) {
        const idx = (r * width + c) * 4;
        const a = data[idx + 3];
        row[c] = a <= 0 ? '.' : rgbaToHex(data[idx], data[idx + 1], data[idx + 2], a);
      }
      grid.push(row);
    }
    return { grid, width, height, bbox: res.bbox };
  }


  /**
   * Decompose a 2D affine matrix [a, b, c, d, tx, ty] back into { angle, scaleX, scaleY, tx, ty }.
   */
  function decomposeMat(m) {
    const sx = Math.hypot(m[0], m[1]);
    const det = m[0] * m[3] - m[1] * m[2];
    const syMag = Math.hypot(m[2], m[3]);
    const sy = det < 0 ? -syMag : syMag;
    const angle = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
    const denom = sx * syMag;
    const shearAmount = denom > 1e-8 ? Math.abs(m[0] * m[2] + m[1] * m[3]) / denom : 0;
    return {
      angle: Number.isFinite(angle) ? angle : 0,
      scaleX: sx > 1e-6 ? sx : 1,
      scaleY: Math.abs(sy) > 1e-6 ? sy : 1,
      shearAmount,
      hasShear: shearAmount > 1e-3
    };
  }

  /**
   * World-preserving reparenting: changes layer.parentId (and optional attachSocket) while recomputing
   * local (x, y, angle, scaleX, scaleY) via inv(newParentWorld) * childWorld for 0-pixel visual drift.
   * Pass opts.diagnostics = {} to inspect { hasShear, shearAmount } when reparenting under non-uniformly scaled parents.
   */
  function reparentLayer(rig, layerId, newParentId, opts) {
    if (!rig || !Array.isArray(rig.layers)) return false;
    const L = rig.layers.find(l => l && l.id === layerId);
    if (!L) return false;
    const targetParentId = (typeof newParentId === 'string' && newParentId.trim()) ? newParentId.trim() : null;
    if (targetParentId === L.id) return false;

    const byId = new Map(rig.layers.filter(l => l && l.id).map(l => [l.id, l]));
    if (targetParentId && !byId.has(targetParentId)) return false;
    let walk = targetParentId ? byId.get(targetParentId) : null;
    while (walk) {
      if (walk.id === L.id) return false;
      walk = walk.parentId ? byId.get(walk.parentId) : null;
    }

    const o = opts || {};
    const worldMap = resolveWorldTransforms(rig, o);
    const childWorld = worldMap.get(L.id);
    if (!childWorld) return false;

    const newParent = targetParentId ? byId.get(targetParentId) : null;
    let newLocalMat;
    if (newParent) {
      const parentWorld = worldMap.get(newParent.id);
      if (!parentWorld || !parentWorld.inv) return false;
      newLocalMat = mulMat(parentWorld.inv, childWorld.mat);
    } else {
      newLocalMat = childWorld.mat.slice();
    }

    const activeGrid = resolveLayerGrid(L, o);
    const { gw, gh } = getGridDims(activeGrid);
    const px = gw * (L.pivotX == null ? 0.5 : finiteNum(L.pivotX, 0.5));
    const py = gh * (L.pivotY == null ? 0.5 : finiteNum(L.pivotY, 0.5));
    const pivotInParent = applyMatToPoint(newLocalMat, px, py);
    const dec = decomposeMat(newLocalMat);
    if (o.diagnostics && typeof o.diagnostics === 'object') {
      o.diagnostics.hasShear = dec.hasShear;
      o.diagnostics.shearAmount = dec.shearAmount;
    }

    const sockName = (o.attachSocket !== undefined) ? (o.attachSocket || null) : null;
    const sockAnchor = (newParent && sockName) ? getSocketCoords(newParent, sockName) : null;

    L.parentId = targetParentId;
    if (sockAnchor) {
      L.attachSocket = sockName;
      L.x = pivotInParent.x - sockAnchor.x;
      L.y = pivotInParent.y - sockAnchor.y;
    } else {
      delete L.attachSocket;
      L.x = pivotInParent.x - px;
      L.y = pivotInParent.y - py;
    }
    L.angle = dec.angle;
    L.scaleX = dec.scaleX;
    L.scaleY = dec.scaleY;
    return true;
  }

  /**
   * Exact affine-invariant & flip-aware trim:
   * Trims empty borders of `layerId` in-place while compensating pivot shift under arbitrary
   * rotation/scale/flipX/flipY/attachSocket, plus compensating all sockets and direct children for 0-pixel drift!
   */
  function trimLayerInRig(rig, layerId, opts) {
    if (!rig || !Array.isArray(rig.layers)) return null;
    const L = rig.layers.find(l => l && l.id === layerId);
    if (!L || !Array.isArray(L.grid) || !L.grid.length) return null;

    const oldGrid = normalizeSingleGrid(L.grid);
    const { gw: oldGw, gh: oldGh } = getGridDims(oldGrid);
    const trimmed = trimGrid(oldGrid, opts);
    if (trimmed.empty) return trimmed;

    const newGw = trimmed.width;
    const newGh = trimmed.height;
    // Account for flipX/flipY: rendered local (0,0) of trimmed grid corresponds to (shiftX, shiftY) in old rendered local space
    const shiftX = L.flipX ? (oldGw - trimmed.offsetX - newGw) : trimmed.offsetX;
    const shiftY = L.flipY ? (oldGh - trimmed.offsetY - newGh) : trimmed.offsetY;

    const byId = new Map(rig.layers.filter(l => l && l.id).map(l => [l.id, l]));
    const parent = (L.parentId && byId.has(L.parentId)) ? byId.get(L.parentId) : null;
    const sockAnchor = (parent && L.attachSocket) ? getSocketCoords(parent, L.attachSocket) : null;
    const oldLocalMat = computeLocalMatrix(L, oldGrid, sockAnchor);

    // Where the new grid's local (0,0) must land in parent space
    const targetOrigin = applyMatToPoint(oldLocalMat, shiftX, shiftY);
    const newPx = newGw * (L.pivotX == null ? 0.5 : finiteNum(L.pivotX, 0.5));
    const newPy = newGh * (L.pivotY == null ? 0.5 : finiteNum(L.pivotY, 0.5));
    const a = oldLocalMat[0], b = oldLocalMat[1], c = oldLocalMat[2], d = oldLocalMat[3];
    const tx = targetOrigin.x + (a * newPx + c * newPy);
    const ty = targetOrigin.y + (b * newPx + d * newPy);

    L.grid = trimmed.grid;
    if (sockAnchor) {
      L.x = tx - sockAnchor.x;
      L.y = ty - sockAnchor.y;
    } else {
      L.x = tx - newPx;
      L.y = ty - newPy;
    }

    // Compensate sockets & direct non-socket children in L's local rendered frame
    if (L.sockets && typeof L.sockets === 'object') {
      for (const s of Object.values(L.sockets)) {
        if (s && typeof s === 'object') {
          s.x = finiteNum(s.x, 0) - shiftX;
          s.y = finiteNum(s.y, 0) - shiftY;
        }
      }
    }
    for (const child of rig.layers) {
      if (child && child.parentId === L.id && !child.attachSocket) {
        child.x = finiteNum(child.x, 0) - shiftX;
        child.y = finiteNum(child.y, 0) - shiftY;
      }
    }
    return trimmed;
  }

  /**
   * Full affine-exact stage-to-local converter:
   * Converts layers authored in stage-absolute coordinates (coordSpace === 'stage' or opts.force === true)
   * into exact parent-relative local coordinates even when parents are rotated or scaled!
   */
  function convertStageCoordsToLocal(rig, opts) {
    if (!rig || !Array.isArray(rig.layers)) return rig;
    const o = opts || {};
    const out = o.mutate ? rig : clone(rig);
    const byId = new Map(out.layers.filter(l => l && l.id).map(l => [l.id, l]));

    // Precompute each layer's intended stage-space matrix BEFORE mutating any layer
    const stageMatMap = new Map();
    for (const L of out.layers) {
      if (!L || !L.id) continue;
      if (o.force || L.coordSpace === 'stage' || !L.parentId) {
        stageMatMap.set(L.id, computeLocalMatrix(L, resolveLayerGrid(L, o)));
      }
    }
    // For any non-stage layer mixed in, fall back to its current world matrix
    const origWorld = resolveWorldTransforms(out, o);
    for (const L of out.layers) {
      if (L && L.id && !stageMatMap.has(L.id)) {
        const w = origWorld.get(L.id);
        if (w) stageMatMap.set(L.id, w.mat);
      }
    }

    for (const L of out.layers) {
      if (!L || !L.id) continue;
      const shouldConvert = o.force || L.coordSpace === 'stage';
      if (!shouldConvert) continue;
      if (!L.parentId || !byId.has(L.parentId)) {
        delete L.coordSpace;
        continue;
      }
      const myMat = stageMatMap.get(L.id);
      const pMat = stageMatMap.get(L.parentId);
      const pInv = pMat ? invertMat(pMat) : null;
      if (myMat && pInv) {
        const localMat = mulMat(pInv, myMat);
        const { gw, gh } = getGridDims(resolveLayerGrid(L, o));
        const px = gw * (L.pivotX == null ? 0.5 : finiteNum(L.pivotX, 0.5));
        const py = gh * (L.pivotY == null ? 0.5 : finiteNum(L.pivotY, 0.5));
        const pivotInParent = applyMatToPoint(localMat, px, py);
        const dec = decomposeMat(localMat);
        const parent = byId.get(L.parentId);
        const sockAnchor = (parent && L.attachSocket) ? getSocketCoords(parent, L.attachSocket) : null;
        if (sockAnchor) {
          L.x = pivotInParent.x - sockAnchor.x;
          L.y = pivotInParent.y - sockAnchor.y;
        } else {
          L.x = pivotInParent.x - px;
          L.y = pivotInParent.y - py;
        }
        L.angle = dec.angle;
        L.scaleX = dec.scaleX;
        L.scaleY = dec.scaleY;
      }
      delete L.coordSpace;
    }
    return out;
  }

  function extendJointOverlap(rawGrid, edge = 'bottom', amount = 1) {
    const grid = normalizeSingleGrid(rawGrid);
    const { gw, gh } = getGridDims(grid);
    const n = clamp(Math.round(finiteNum(amount, 1)), 0, 4);
    if (!gw || !gh || n <= 0) return grid;
    const matrixMode = isMatrixGrid(grid);
    const toRow = (arr) => matrixMode ? arr : arr.join('');

    if (edge === 'bottom') {
      const last = Array.from({ length: gw }, (_, c) => getCellToken(grid, gh - 1, c));
      const out = grid.slice();
      for (let i = 0; i < n; i++) out.push(toRow(last.slice()));
      return out;
    }
    if (edge === 'top') {
      const first = Array.from({ length: gw }, (_, c) => getCellToken(grid, 0, c));
      const out = [];
      for (let i = 0; i < n; i++) out.push(toRow(first.slice()));
      return out.concat(grid);
    }
    if (edge === 'right') {
      return grid.map((row, r) => {
        const lastTok = getCellToken(grid, r, gw - 1);
        const pad = new Array(n).fill(lastTok);
        return matrixMode ? row.concat(pad) : (row + pad.join(''));
      });
    }
    if (edge === 'left') {
      return grid.map((row, r) => {
        const firstTok = getCellToken(grid, r, 0);
        const pad = new Array(n).fill(firstTok);
        return matrixMode ? pad.concat(row) : (pad.join('') + row);
      });
    }
    return grid;
  }

  function resizeLayerGrid(layer, newW, newH) {
    const w = clamp(Math.round(finiteNum(newW, 1)), 1, 256);
    const h = clamp(Math.round(finiteNum(newH, 1)), 1, 256);
    const resizeOne = (g) => {
      const matrixMode = isMatrixGrid(g);
      const next = [];
      for (let r = 0; r < h; r++) {
        if (matrixMode) {
          const oldRow = Array.isArray(g[r]) ? g[r] : [];
          const row = new Array(w);
          for (let c = 0; c < w; c++) row[c] = (c < oldRow.length && !EMPTY_TOKENS.has(oldRow[c])) ? oldRow[c] : '.';
          next.push(row);
        } else {
          const oldRow = typeof g[r] === 'string' ? g[r] : '';
          next.push(oldRow.length >= w ? oldRow.slice(0, w) : oldRow + '.'.repeat(w - oldRow.length));
        }
      }
      return next;
    };
    layer.grid = resizeOne(layer.grid || []);
    if (Array.isArray(layer.frames) && layer.frames.length > 0) {
      layer.frames = layer.frames.map(resizeOne);
    }
  }


  // =========================================================================
  // v2.5.0 Pure-Math Extensions:
  //   1. CQ Color Science & Semantic Recoloring (rgbToHsl / hslToRgb / deriveCQRamp / classifyPaletteSemantics / buildSemanticRecolorMap)
  //   2. Affine-Exact Rig Bounds & Auto-Fit Stage (computeRigBounds / autoFitRigStage)
  //   3. Vector Primitive DSL Rasterizer (rasterizePrimitivesToGrid)
  //   4. Deterministic LRU Frame Cache Key (computeFrameCacheKey)
  // =========================================================================

  function rgbToHsl(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const l = (max + min) * 0.5;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = clamp(s, 0, 1);
    const ln = clamp(l, 0, 1);
    if (sn <= 1e-6) {
      const v = Math.round(ln * 255);
      return [v, v, v];
    }
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    const hue2rgb = (t) => {
      let tn = t;
      if (tn < 0) tn += 1;
      if (tn > 1) tn -= 1;
      if (tn < 1 / 6) return p + (q - p) * 6 * tn;
      if (tn < 1 / 2) return q;
      if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
      return p;
    };
    return [
      Math.round(hue2rgb(hn + 1 / 3) * 255),
      Math.round(hue2rgb(hn) * 255),
      Math.round(hue2rgb(hn - 1 / 3) * 255)
    ];
  }

  function shiftHueToward(h, targetH, deg) {
    let diff = ((targetH - h + 540) % 360) - 180;
    const step = clamp(diff, -deg, deg);
    return (h + step + 360) % 360;
  }

  /**
   * CQ Hue-Shifted 4-Step Ramp + Selout Outline Generator:
   * Highlights shift warm toward golden-yellow (52°); shadows & selout shift cool toward plum/indigo (265°).
   */
  function deriveCQRamp(baseHex, opts) {
    const o = opts || {};
    const [r, g, b, a] = hexToRGBA(baseHex || '#888888');
    const [h, s, l] = rgbToHsl(r, g, b);
    const hueShiftHi = finiteNum(o.hueShiftHi, 14);
    const hueShiftLo = finiteNum(o.hueShiftLo, 18);
    const warmTarget = finiteNum(o.warmHue, 52);
    const coolTarget = finiteNum(o.coolHue, 265);

    const makeStep = (nh, ns, nl) => {
      const [rr, gg, bb] = hslToRgb(nh, clamp(ns, 0, 1), clamp(nl, 0.05, 0.97));
      return rgbaToHex(rr, gg, bb, a);
    };

    const isPaleNeutral = (l >= 0.72 && s <= 0.32);
    const hiH = s > 0.06 ? shiftHueToward(h, warmTarget, hueShiftHi) : h;
    const dkH = isPaleNeutral ? 238 : (s > 0.06 ? shiftHueToward(h, coolTarget, hueShiftLo) : 246);
    const dpH = isPaleNeutral ? 245 : (s > 0.06 ? shiftHueToward(h, coolTarget, hueShiftLo * 1.4) : 252);

    const hi = makeStep(hiH, isPaleNeutral ? s * 0.55 : s * 0.88, Math.min(0.96, l + 0.15 + (1 - l) * 0.14));
    const mid = rgbaToHex(r, g, b, a);
    const dark = makeStep(
      dkH,
      isPaleNeutral ? clamp(s * 0.45 + 0.07, 0.07, 0.22) : clamp(s * 1.02, 0, Math.min(0.85, s + 0.06)),
      isPaleNeutral ? clamp(l - 0.16, 0.46, 0.78) : Math.max(0.15, l - 0.14)
    );
    const deep = makeStep(
      dpH,
      isPaleNeutral ? clamp(s * 0.48 + 0.09, 0.09, 0.26) : clamp(s * 0.92, 0, Math.min(0.75, s + 0.04)),
      isPaleNeutral ? clamp(l - 0.30, 0.30, 0.62) : Math.max(0.09, l - 0.26)
    );
    const selout = makeStep(
      dpH,
      isPaleNeutral ? clamp(s * 0.42 + 0.10, 0.10, 0.24) : clamp(s * 0.55 + 0.08, 0.08, 0.40),
      isPaleNeutral ? clamp(l * 0.42, 0.24, 0.36) : clamp(l * 0.34, 0.09, 0.22)
    );
    return { hi, mid, dark, deep, selout };
  }

  /**
   * Pure-Math Semantic Color Classifier:
   * Clusters any rig palette or array of direct #hex colors into semantic channels
   * ('skin' | 'outline' | 'metal' | 'hair' | 'garb' | 'accent') with normalized luminance rank 0..3.
   */
  function classifyPaletteSemantics(paletteOrHexList, opts) {
    const o = opts || {};
    const slotHint = String(o.slot || '').toLowerCase(); // 'head' | 'torso' | 'back' | 'hand' | 'legs' | ''
    const entries = [];
    if (Array.isArray(paletteOrHexList)) {
      const seen = new Set();
      for (const hx of paletteOrHexList) {
        if (typeof hx !== 'string' || !hx.startsWith('#')) continue;
        const k = hx.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        entries.push({ key: hx, hex: hx });
      }
    } else if (paletteOrHexList && typeof paletteOrHexList === 'object') {
      for (const [k, v] of Object.entries(paletteOrHexList)) {
        const hx = typeof v === 'string' ? v : (v && typeof v.hex === 'string' ? v.hex : null);
        if (hx) entries.push({ key: k, hex: hx });
      }
    }

    const byChannel = Object.create(null);
    const classified = Object.create(null);
    for (const item of entries) {
      const [r, g, b] = hexToRGBA(item.hex);
      const [h, s, l] = rgbToHsl(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      let channel = 'garb';
      const isWarmSkin = r >= 210 && g >= 155 && b >= Math.round(r * 0.59) && (r - b) >= 24 && (r - g) <= 65 && (g - b) <= 55;
      const isSkinMidShadow = slotHint === 'head' && r >= 195 && g >= 110 && g <= 155 && b >= 105 && b <= 155 && Math.abs(g - b) <= 22;
      const isBlushOrLip = r >= 200 && g <= 155 && b >= 55 && (r - g) >= 55 && (g - b) <= 12 && (b > g || (r - g) >= 120) && lum >= 0.34;
      const isPureSparkle = l >= 0.93 && s < 0.12;
      if (lum < 0.24) {
        channel = 'outline';
      } else if (isPureSparkle) {
        channel = 'highlight';
      } else if (slotHint === 'head' && isBlushOrLip) {
        channel = 'blush';
      } else if (isWarmSkin || isSkinMidShadow) {
        channel = 'skin';
      } else if (s < 0.14) {
        channel = (slotHint === 'hand' || slotHint === 'torso') ? 'metal' : (slotHint === 'head' ? 'hair' : 'garb');
      } else if (slotHint === 'head') {
        if (s > 0.36 && l >= 0.26 && l <= 0.74 && h >= 135 && h <= 265) channel = 'eye';
        else if (s > 0.22 && h >= 75 && h < 135 && l < 0.65) channel = 'garb'; // hat/visor greens
        else channel = 'hair';
      } else if (slotHint === 'back') {
        channel = 'accent';
      } else if (slotHint === 'hand') {
        channel = s > 0.35 ? 'accent' : 'metal';
      } else {
        channel = s > 0.48 ? 'accent' : 'garb';
      }

      const info = { key: item.key, hex: item.hex, channel, lum, h, s, l, step: 1 };
      classified[item.key] = info;
      if (!byChannel[channel]) byChannel[channel] = [];
      byChannel[channel].push(info);
    }

    // Assign luminance rank 0 (brightest/hi) .. 3 (darkest/deep) inside each channel
    for (const list of Object.values(byChannel)) {
      list.sort((a, b) => b.lum - a.lum);
      const n = list.length;
      for (let i = 0; i < n; i++) {
        list[i].step = n === 1 ? 1 : Math.min(3, Math.round((i / (n - 1)) * 3));
      }
    }
    return classified;
  }

  /**
   * Build a per-layer or rig-level paletteOverride map from a semanticMap and a compact target color form:
   * targetColors: { hair, eye, skin, garbMain, garbTrim, accent, metal, outline }
   */
  function buildSemanticRecolorMap(semanticMap, targetColors) {
    if (!semanticMap || typeof semanticMap !== 'object' || !targetColors || typeof targetColors !== 'object') return {};
    let resolvedBlush = null;
    if (targetColors.blush === 'none' || targetColors.blush === 'off') {
      const baseSkin = targetColors.skin || '#ffddbb';
      const [sr, sg, sb] = hexToRGBA(baseSkin);
      const [sh, ss, sl] = rgbToHsl(sr, sg, sb);
      const [br, bg, bb] = hslToRgb((sh - 4 + 360) % 360, Math.max(0.18, ss * 0.65), Math.max(0.28, sl - 0.14));
      resolvedBlush = rgbaToHex(br, bg, bb, 255);
    } else if (typeof targetColors.blush === 'string' && targetColors.blush.startsWith('#')) {
      resolvedBlush = targetColors.blush;
    }
    const channelTarget = {
      hair: targetColors.hair || null,
      eye: targetColors.eye || targetColors.accent || null,
      skin: targetColors.skin || null,
      blush: resolvedBlush,
      garb: targetColors.garbMain || null,
      accent: targetColors.accent || targetColors.garbTrim || null,
      metal: targetColors.metal || null,
      highlight: targetColors.highlight || null,
      outline: targetColors.outline || null
    };

    // Compute per-channel original luminance bounds so every micro-shading step is preserved continuously
    const chBounds = Object.create(null);
    for (const info of Object.values(semanticMap)) {
      if (!info || !info.channel) continue;
      let b = chBounds[info.channel];
      if (!b) { b = { minL: info.l, maxL: info.l }; chBounds[info.channel] = b; }
      else {
        if (info.l < b.minL) b.minL = info.l;
        if (info.l > b.maxL) b.maxL = info.l;
      }
    }

    const targetHslCache = Object.create(null);
    const getTargetHsl = (hex) => {
      if (!targetHslCache[hex]) {
        const [tr, tg, tb, ta] = hexToRGBA(hex);
        const [th, ts, tl] = rgbToHsl(tr, tg, tb);
        targetHslCache[hex] = { h: th, s: ts, l: tl, a: ta };
      }
      return targetHslCache[hex];
    };

    const out = {};
    for (const [k, info] of Object.entries(semanticMap)) {
      if (!info) continue;
      const base = channelTarget[info.channel];
      if (!base) continue;
      // Preserve mouth/lip definition when blush:'none' suppresses pink cheek blush
      if (info.channel === 'blush' && (targetColors.blush === 'none' || targetColors.blush === 'off')) {
        const [pr, pg, pb] = hexToRGBA(info.hex);
        if (pr - pg >= 120 && pg <= pb + 8) {
          out[k] = '#9a444e';
          continue;
        }
        out[k] = base;
        continue;
      }
      if (info.channel === 'outline') {
        out[k] = base;
        continue;
      }
      const t = getTargetHsl(base);
      const b = chBounds[info.channel] || { minL: info.l, maxL: info.l };
      const midL = (b.minL + b.maxL) * 0.5;
      const deltaL = info.l - midL;
      // Preserve relative pixel contrast + apply gentle CQ warm-highlight / cool-shadow hue shift
      const nl = clamp(t.l + deltaL * 0.88, 0.12, 0.95);
      const nh = t.s > 0.06
        ? (deltaL >= 0 ? shiftHueToward(t.h, 52, Math.min(12, deltaL * 38)) : shiftHueToward(t.h, 265, Math.min(14, -deltaL * 42)))
        : t.h;
      const ns = clamp(t.s * 0.85 + info.s * 0.15, 0, Math.min(0.88, t.s + 0.08));
      const [rr, gg, bb] = hslToRgb(nh, ns, nl);
      out[k] = rgbaToHex(rr, gg, bb, t.a);
    }
    return out;
  }

  /**
   * Affine-Exact Rig World Bounding Box Calculator (handles rotation, scale, flip, sockets & frames).
   */
  function computeRigBounds(rig, opts) {
    const o = opts || {};
    const layers = (rig && Array.isArray(rig.layers)) ? rig.layers : [];
    const worldMap = resolveWorldTransforms(rig, o);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      if (!L || L.visible === false) continue;
      const grid = resolveLayerGrid(L, o);
      const { gw, gh } = getGridDims(grid);
      if (!gw || !gh) continue;
      const entry = worldMap.get(L.id);
      if (!entry) continue;

      // Measure tight opaque sub-bounds inside grid unless opts.includeTransparent === true
      let c0 = 0, c1 = gw - 1, r0 = 0, r1 = gh - 1;
      if (!o.includeTransparent) {
        c0 = gw; c1 = -1; r0 = gh; r1 = -1;
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            if (getCellToken(grid, r, c) !== '.') {
              const rc = L.flipX ? (gw - 1 - c) : c;
              const rr = L.flipY ? (gh - 1 - r) : r;
              if (rc < c0) c0 = rc;
              if (rc > c1) c1 = rc;
              if (rr < r0) r0 = rr;
              if (rr > r1) r1 = rr;
            }
          }
        }
        if (c1 < c0 || r1 < r0) continue;
      }

      const m = entry.mat;
      const corners = [
        applyMatToPoint(m, c0, r0),
        applyMatToPoint(m, c1 + 1, r0),
        applyMatToPoint(m, c0, r1 + 1),
        applyMatToPoint(m, c1 + 1, r1 + 1)
      ];
      for (let k = 0; k < 4; k++) {
        if (corners[k].x < minX) minX = corners[k].x;
        if (corners[k].x > maxX) maxX = corners[k].x;
        if (corners[k].y < minY) minY = corners[k].y;
        if (corners[k].y > maxY) maxY = corners[k].y;
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0, empty: true };
    }
    return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY, empty: false };
  }

  /**
   * Auto-Fit Stage Wrapper:
   * Computes exact union bounds via computeRigBounds, expands stageW/stageH with padding,
   * and shifts ONLY root layers (!L.parentId) so all child sockets/joints remain 0.00px drift!
   */
  function autoFitRigStage(rig, opts) {
    const o = opts || {};
    const out = o.mutate ? rig : clone(rig);
    const bounds = computeRigBounds(out, o);
    if (bounds.empty) return out;

    const minW = Math.max(1, Math.round(finiteNum(o.minW, 32)));
    const minH = Math.max(1, Math.round(finiteNum(o.minH, 32)));
    const padX = Math.max(0, Math.round(finiteNum(o.padX, 2)));
    const padTop = Math.max(0, Math.round(finiteNum(o.padTop, 2)));
    const padBottom = Math.max(0, Math.round(finiteNum(o.padBottom, 2)));

    out.stageW = Math.max(minW, Math.ceil(bounds.width) + padX * 2);
    out.stageH = Math.max(minH, Math.ceil(bounds.height) + padTop + padBottom);

    const alignY = o.alignY || 'bottom'; // 'bottom' | 'center'
    const shiftX = Math.round((out.stageW - bounds.width) * 0.5 - bounds.minX);
    const shiftY = alignY === 'center'
      ? Math.round((out.stageH - bounds.height) * 0.5 - bounds.minY)
      : Math.round((out.stageH - padBottom) - bounds.maxY);

    for (let i = 0; i < out.layers.length; i++) {
      const L = out.layers[i];
      if (L && !L.parentId) {
        L.x = Number((finiteNum(L.x, 0) + shiftX).toFixed(3));
        L.y = Number((finiteNum(L.y, 0) + shiftY).toFixed(3));
      }
    }
    return out;
  }

  /**
   * Pure Vector Primitive DSL -> Pixel Grid Rasterizer (for compact Sub-AI accessories/weapons/VFX):
   * Supported ops: 'pixel' | 'line' | 'rect' | 'ellipse' | 'diamond' | 'arc'
   */
  function rasterizePrimitivesToGrid(w, h, primitives, opts) {
    const o = opts || {};
    const gw = clamp(Math.round(finiteNum(w, 16)), 1, 128);
    const gh = clamp(Math.round(finiteNum(h, 16)), 1, 128);
    const mirrorX = !!o.mirrorX;
    const useMatrix = !!o.matrix;
    const tempLayer = {
      grid: useMatrix
        ? Array.from({ length: gh }, () => new Array(gw).fill('.'))
        : Array.from({ length: gh }, () => '.'.repeat(gw))
    };

    const pixOpts = { autoUpgrade: useMatrix };
    const putOne = (x, y, tok, useMir) => {
      const ix = Math.round(x), iy = Math.round(y);
      setPixel(tempLayer, ix, iy, tok, undefined, pixOpts);
      if (useMir) setPixel(tempLayer, gw - 1 - ix, iy, tok, undefined, pixOpts);
    };

    const stampBrush = (x, y, thickness, tok, useMir) => {
      const th = clamp(Math.round(finiteNum(thickness, 1)), 1, 6);
      if (th <= 1) { putOne(x, y, tok, useMir); return; }
      const ix = Math.round(x), iy = Math.round(y);
      const r0 = -Math.floor((th - 1) / 2);
      const r1 = Math.ceil((th - 1) / 2);
      for (let dy = r0; dy <= r1; dy++) {
        for (let dx = r0; dx <= r1; dx++) {
          if (th >= 3 && Math.abs(dx) === Math.max(Math.abs(r0), Math.abs(r1)) && Math.abs(dy) === Math.max(Math.abs(r0), Math.abs(r1))) continue;
          putOne(ix + dx, iy + dy, tok, useMir);
        }
      }
    };

    const drawStrokeLine = (x0, y0, x1, y1, thickness, tok, useMir) => {
      const th = clamp(Math.round(finiteNum(thickness, 1)), 1, 6);
      if (th <= 1) {
        drawLine(tempLayer, x0, y0, x1, y1, tok);
        if (useMir) drawLine(tempLayer, gw - 1 - x0, y0, gw - 1 - x1, y1, tok);
        return;
      }
      const steps = clamp(Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5), 1, 256);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        stampBrush(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, th, tok, useMir);
      }
    };

    const parsePts = (rawPts) => {
      if (!Array.isArray(rawPts)) return [];
      const out = [];
      const cap = Math.min(rawPts.length, 64);
      for (let i = 0; i < cap; i++) {
        const pt = rawPts[i];
        if (Array.isArray(pt) && pt.length >= 2) out.push([finiteNum(pt[0], 0), finiteNum(pt[1], 0)]);
        else if (pt && typeof pt === 'object') out.push([finiteNum(pt.x, 0), finiteNum(pt.y, 0)]);
      }
      return out;
    };

    const rasterPoly = (pts, filled, tok, useMir) => {
      if (pts.length < 2) return;
      let filledCnt = 0;
      if (filled && pts.length >= 3) {
        let minY = gh, maxY = -1;
        for (let i = 0; i < pts.length; i++) {
          if (pts[i][1] < minY) minY = pts[i][1];
          if (pts[i][1] > maxY) maxY = pts[i][1];
        }
        const y0 = Math.max(0, Math.floor(minY));
        const y1 = Math.min(gh - 1, Math.ceil(maxY));
        for (let r = y0; r <= y1; r++) {
          const sy = r + 0.5;
          const xs = [];
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
            if ((yi > sy) !== (yj > sy)) {
              xs.push(xi + ((sy - yi) * (xj - xi)) / (yj - yi));
            }
          }
          xs.sort((a, b) => a - b);
          for (let k = 0; k + 1 < xs.length; k += 2) {
            const c0 = Math.max(0, Math.ceil(xs[k] - 0.5));
            const c1 = Math.min(gw - 1, Math.floor(xs[k + 1] - 0.5));
            for (let c = c0; c <= c1; c++) { putOne(c, r, tok, useMir); filledCnt++; }
          }
        }
      }
      if (!filled || pts.length < 3 || filledCnt === 0) {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if (!filled && i === pts.length - 1 && pts.length === 2) break;
          drawStrokeLine(a[0], a[1], b[0], b[1], 1, tok, useMir);
        }
      }
    };

    const list = Array.isArray(primitives) ? primitives.slice(0, 128) : [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || typeof p !== 'object') continue;
      let op = String(p.op || '').toLowerCase().trim();
      let tok = p.color != null ? String(p.color) : (p.token != null ? String(p.token) : 'A');
      if (p.erase === true || tok === 'erase' || op === 'cut' || op === 'carve') {
        tok = '.';
        if (op === 'cut' || op === 'carve') {
          if (Array.isArray(p.pts) || Array.isArray(p.points)) op = 'poly';
          else if (p.angle != null && (p.rx != null || p.ry != null || p.r != null)) op = 'rotellipse';
          else if (p.rx != null || p.ry != null || p.r != null) op = 'ellipse';
          else if (p.x1 != null || p.x2 != null) op = 'line';
          else op = 'rect';
        }
      }
      if (!useMatrix && tok.length > 1) tok = tok.trim()[0] || '.';
      const localMirror = p.mirrorX != null ? !!p.mirrorX : mirrorX;
      const strokeW = p.thickness != null ? p.thickness : (p.width != null ? p.width : (op === 'thickline' ? 2 : 1));

      if (op === 'pixel' || op === 'dot') {
        putOne(finiteNum(p.x, 0), finiteNum(p.y, 0), tok, localMirror);
      } else if (op === 'line' || op === 'thickline') {
        const hasX2 = (p.x2 !== undefined || p.y2 !== undefined);
        const x0 = finiteNum(hasX2 ? p.x1 : p.x0, 0), y0 = finiteNum(hasX2 ? p.y1 : p.y0, 0);
        const x1 = finiteNum(hasX2 ? p.x2 : p.x1, 0), y1 = finiteNum(hasX2 ? p.y2 : p.y1, 0);
        drawStrokeLine(x0, y0, x1, y1, strokeW, tok, localMirror);
      } else if (op === 'rect') {
        const x = finiteNum(p.x, 0), y = finiteNum(p.y, 0);
        const rw = clamp(finiteNum(p.w, 1), 1, gw * 2), rh = clamp(finiteNum(p.h, 1), 1, gh * 2);
        drawRect(tempLayer, x, y, x + rw - 1, y + rh - 1, tok, { filled: p.filled !== false, autoUpgrade: useMatrix });
        if (localMirror) drawRect(tempLayer, gw - (x + rw), y, gw - 1 - x, y + rh - 1, tok, { filled: p.filled !== false, autoUpgrade: useMatrix });
      } else if (op === 'ellipse' || op === 'circle') {
        const cx = finiteNum(p.cx, gw * 0.5), cy = finiteNum(p.cy, gh * 0.5);
        const rx = finiteNum(p.rx != null ? p.rx : p.r, 2);
        const ry = finiteNum(p.ry != null ? p.ry : p.r, 2);
        drawEllipse(tempLayer, cx, cy, rx, ry, tok, { filled: p.filled !== false, autoUpgrade: useMatrix });
        if (localMirror) drawEllipse(tempLayer, gw - 1 - cx, cy, rx, ry, tok, { filled: p.filled !== false, autoUpgrade: useMatrix });
      } else if (op === 'rotellipse' || op === 'rotated_ellipse') {
        const cx = finiteNum(p.cx, gw * 0.5), cy = finiteNum(p.cy, gh * 0.5);
        const rx = Math.max(0.5, Math.abs(finiteNum(p.rx != null ? p.rx : p.r, 2)));
        const ry = Math.max(0.5, Math.abs(finiteNum(p.ry != null ? p.ry : p.r, 2)));
        const rad = (-finiteNum(p.angle, 0) * Math.PI) / 180;
        const cosA = Math.cos(rad), sinA = Math.sin(rad);
        const filled = p.filled !== false;
        const maxR = Math.ceil(Math.max(rx, ry)) + 1;
        const rMin = Math.max(0, Math.floor(cy - maxR)), rMax = Math.min(gh - 1, Math.ceil(cy + maxR));
        const cMin = Math.max(0, Math.floor(cx - maxR)), cMax = Math.min(gw - 1, Math.ceil(cx + maxR));
        const invRx2 = 1 / (rx * rx), invRy2 = 1 / (ry * ry);
        const iRx = Math.max(0, rx - 1), iRy = Math.max(0, ry - 1);
        const invIRx2 = iRx > 0 ? 1 / (iRx * iRx) : 0, invIRy2 = iRy > 0 ? 1 / (iRy * iRy) : 0;
        for (let r = rMin; r <= rMax; r++) {
          for (let c = cMin; c <= cMax; c++) {
            const dx = c - cx, dy = r - cy;
            const u = dx * cosA - dy * sinA;
            const v = dx * sinA + dy * cosA;
            const dOut = u * u * invRx2 + v * v * invRy2;
            if (dOut > 1.0 + 1e-6) continue;
            if (!filled && iRx > 0 && iRy > 0 && (u * u * invIRx2 + v * v * invIRy2) < 1.0 - 1e-6) continue;
            putOne(c, r, tok, localMirror);
          }
        }
      } else if (op === 'poly' || op === 'polygon') {
        const pts = parsePts(p.pts || p.points);
        rasterPoly(pts, p.filled !== false, tok, localMirror);
      } else if (op === 'curve' || op === 'bezier') {
        const pts = parsePts(p.pts || p.points);
        const sampled = [];
        if (pts.length >= 4) {
          const [p0, p1, p2, p3] = pts;
          const steps = clamp(Math.ceil((Math.hypot(p1[0]-p0[0],p1[1]-p0[1]) + Math.hypot(p2[0]-p1[0],p2[1]-p1[1]) + Math.hypot(p3[0]-p2[0],p3[1]-p2[1])) * 2), 12, 256);
          for (let s = 0; s <= steps; s++) {
            const t = s / steps, mt = 1 - t;
            sampled.push([
              mt*mt*mt*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t*t*t*p3[0],
              mt*mt*mt*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t*t*t*p3[1]
            ]);
          }
        } else {
          const x0 = pts.length >= 3 ? pts[0][0] : finiteNum(p.x0, 0);
          const y0 = pts.length >= 3 ? pts[0][1] : finiteNum(p.y0, 0);
          const cx = pts.length >= 3 ? pts[1][0] : finiteNum(p.cx, (x0 + finiteNum(p.x1, gw - 1)) * 0.5);
          const cy = pts.length >= 3 ? pts[1][1] : finiteNum(p.cy, (y0 + finiteNum(p.y1, gh - 1)) * 0.5);
          const x1 = pts.length >= 3 ? pts[2][0] : finiteNum(p.x1, gw - 1);
          const y1 = pts.length >= 3 ? pts[2][1] : finiteNum(p.y1, gh - 1);
          const steps = clamp(Math.ceil((Math.hypot(cx-x0,cy-y0) + Math.hypot(x1-cx,y1-cy)) * 2), 10, 256);
          for (let s = 0; s <= steps; s++) {
            const t = s / steps, mt = 1 - t;
            sampled.push([
              mt*mt*x0 + 2*mt*t*cx + t*t*x1,
              mt*mt*y0 + 2*mt*t*cy + t*t*y1
            ]);
          }
        }
        if (p.filled === true && sampled.length >= 3) {
          rasterPoly(sampled, true, tok, localMirror);
        } else {
          for (let s = 0; s + 1 < sampled.length; s++) {
            drawStrokeLine(sampled[s][0], sampled[s][1], sampled[s+1][0], sampled[s+1][1], strokeW, tok, localMirror);
          }
        }
      } else if (op === 'diamond') {
        const cx = Math.round(finiteNum(p.cx, gw * 0.5)), cy = Math.round(finiteNum(p.cy, gh * 0.5));
        const r = clamp(Math.round(finiteNum(p.r, 2)), 1, 64);
        const filled = p.filled !== false;
        for (let dy = -r; dy <= r; dy++) {
          const sp = r - Math.abs(dy);
          if (filled) {
            for (let dx = -sp; dx <= sp; dx++) putOne(cx + dx, cy + dy, tok, localMirror);
          } else {
            putOne(cx - sp, cy + dy, tok, localMirror);
            putOne(cx + sp, cy + dy, tok, localMirror);
          }
        }
      } else if (op === 'arc') {
        const cx = finiteNum(p.cx, gw * 0.5), cy = finiteNum(p.cy, gh * 0.5);
        const rx = Math.max(1, finiteNum(p.rx != null ? p.rx : p.r, 3));
        const ry = Math.max(1, finiteNum(p.ry != null ? p.ry : p.r, 3));
        const a0 = (finiteNum(p.startDeg, 0) * Math.PI) / 180;
        const a1 = (finiteNum(p.endDeg, 180) * Math.PI) / 180;
        const steps = clamp(Math.ceil(Math.max(rx, ry) * Math.abs(a1 - a0) * 2.5), 8, 256);
        for (let s = 0; s <= steps; s++) {
          const a = a0 + (a1 - a0) * (s / steps);
          stampBrush(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, strokeW, tok, localMirror);
        }
      }
    }
    return tempLayer.grid;
  }

  /**
   * v2.8.0 CQ 矢量光栅像素净化 Pass（纯拓扑，零题材绑定）:
   * 1) 填补实心旋转椭圆/多边形光栅化偶发的 1px 内部针孔（若显式含 CSG 镂空则跳过以保护负空间）
   * 2) 清理完全孤立的 1x1 噪点（跳过星光/飘旗等刻意留散点的图层）
   */
  function cleanupVectorGrid(rawGrid, opts) {
    const o = opts || {};
    const grid = normalizeSingleGrid(rawGrid);
    const { gw, gh } = getGridDims(grid);
    if (gw < 3 || gh < 3) return grid;
    const matrixMode = isMatrixGrid(grid);
    const mat = Array.from({ length: gh }, (_, r) => Array.from({ length: gw }, (_, c) => getCellToken(grid, r, c)));
    const isSolid = (r, c) => (r >= 0 && r < gh && c >= 0 && c < gw && mat[r][c] !== '.');

    if (o.fillPinholes !== false) {
      const fills = [];
      for (let r = 1; r < gh - 1; r++) {
        for (let c = 1; c < gw - 1; c++) {
          if (mat[r][c] !== '.') continue;
          const u = mat[r - 1][c], d = mat[r + 1][c], l = mat[r][c - 1], ri = mat[r][c + 1];
          if (u !== '.' && u === d && u === l && u === ri) fills.push([r, c, u]);
        }
      }
      for (let i = 0; i < fills.length; i++) mat[fills[i][0]][fills[i][1]] = fills[i][2];
    }

    if (o.pruneSpurs === true) {
      const spurClears = [];
      for (let r = 0; r < gh; r++) {
        for (let c = 0; c < gw; c++) {
          if (mat[r][c] === '.') continue;
          const u = isSolid(r - 1, c), d = isSolid(r + 1, c), l = isSolid(r, c - 1), ri = isSolid(r, c + 1);
          const orth = (u ? 1 : 0) + (d ? 1 : 0) + (l ? 1 : 0) + (ri ? 1 : 0);
          if (orth !== 1) continue;
          if (d && !isSolid(r - 1, c - 1) && !isSolid(r - 1, c + 1) && isSolid(r + 1, c - 1) && isSolid(r + 1, c + 1)) {
            let run = 0; for (let dc = -2; dc <= 2; dc++) if (isSolid(r + 1, c + dc)) run++;
            if (run >= 5) spurClears.push([r, c]);
          } else if (u && !isSolid(r + 1, c - 1) && !isSolid(r + 1, c + 1) && isSolid(r - 1, c - 1) && isSolid(r - 1, c + 1)) {
            let run = 0; for (let dc = -2; dc <= 2; dc++) if (isSolid(r - 1, c + dc)) run++;
            if (run >= 5) spurClears.push([r, c]);
          } else if (ri && !isSolid(r - 1, c - 1) && !isSolid(r + 1, c - 1) && isSolid(r - 1, c + 1) && isSolid(r + 1, c + 1)) {
            let run = 0; for (let dr = -2; dr <= 2; dr++) if (isSolid(r + dr, c + 1)) run++;
            if (run >= 5) spurClears.push([r, c]);
          } else if (l && !isSolid(r - 1, c + 1) && !isSolid(r + 1, c + 1) && isSolid(r - 1, c - 1) && isSolid(r + 1, c - 1)) {
            let run = 0; for (let dr = -2; dr <= 2; dr++) if (isSolid(r + dr, c - 1)) run++;
            if (run >= 5) spurClears.push([r, c]);
          }
        }
      }
      if (spurClears.length > 0 && spurClears.length <= 8) {
        for (let i = 0; i < spurClears.length; i++) mat[spurClears[i][0]][spurClears[i][1]] = '.';
      }
    }

    if (o.removeOrphans !== false) {
      const dirs8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
      const clears = [];
      for (let r = 0; r < gh; r++) {
        for (let c = 0; c < gw; c++) {
          if (mat[r][c] === '.') continue;
          let hasNbr = false;
          for (let d = 0; d < 8; d++) {
            if (isSolid(r + dirs8[d][1], c + dirs8[d][0])) { hasNbr = true; break; }
          }
          if (!hasNbr) clears.push([r, c]);
        }
      }
      if (clears.length > 0 && clears.length <= 6) {
        for (let i = 0; i < clears.length; i++) mat[clears[i][0]][clears[i][1]] = '.';
      }
    }
    return matrixMode ? mat : mat.map(r => r.join(''));
  }


  /**
   * v2.6.0 CQ-Native 1px Pixel-Grid-Aligned Internal Selout Pass:
   * Wraps opaque pixels in a 1px hue-shifted dark outline directly inside the pixel grid
   * (4-neighbor border), matching authentic Crusaders Quest hand-pixeled sprites without
   * sub-pixel external border muddiness or inter-layer seam cracks.
   */
  function applyInternalSelout(rawGrid, opts) {
    const o = opts || {};
    const grid = normalizeSingleGrid(rawGrid);
    const { gw, gh } = getGridDims(grid);
    if (!gw || !gh) return grid;
    const pad = o.pad !== false ? 1 : 0;
    const outW = gw + pad * 2;
    const outH = gh + pad * 2;
    const out = Array.from({ length: outH }, () => new Array(outW).fill('.'));
    const pal = o.palette || {};
    const resolveHex = (tok) => {
      if (!tok || tok === '.') return null;
      if (typeof tok === 'string' && tok.startsWith('#')) return tok;
      const e = pal[tok];
      return typeof e === 'string' ? e : (e && e.hex ? e.hex : null);
    };
    for (let r = 0; r < gh; r++) {
      for (let c = 0; c < gw; c++) {
        const tok = getCellToken(grid, r, c);
        if (tok !== '.') out[r + pad][c + pad] = resolveHex(tok) || tok;
      }
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const hueShift = clamp(finiteNum(o.hueShift, 0.35), 0, 1);
    const darken = clamp(finiteNum(o.darken, 0.40), 0.15, 0.72);
    const borderCells = [];
    for (let r = 0; r < outH; r++) {
      for (let c = 0; c < outW; c++) {
        if (out[r][c] !== '.') continue;
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let d = 0; d < 4; d++) {
          const nr = r + dirs[d][1], nc = c + dirs[d][0];
          if (nr >= 0 && nr < outH && nc >= 0 && nc < outW && out[nr][nc] !== '.') {
            const hx = resolveHex(out[nr][nc]);
            if (hx) {
              const rgba = hexToRGBA(hx);
              sr += rgba[0]; sg += rgba[1]; sb += rgba[2]; cnt++;
            }
          }
        }
        if (cnt > 0) {
          const [h, s, l] = rgbToHsl(sr / cnt, sg / cnt, sb / cnt);
          const nh = s > 0.06 ? shiftHueToward(h, 265, 22 * hueShift) : 252;
          const ns = clamp(s * 0.72 + 0.10, 0.08, 0.52);
          const nl = clamp(l * darken, 0.11, 0.28);
          const [rr, gg, bb] = hslToRgb(nh, ns, nl);
          borderCells.push([r, c, rgbaToHex(rr, gg, bb, 255)]);
        }
      }
    }
    for (let i = 0; i < borderCells.length; i++) {
      out[borderCells[i][0]][borderCells[i][1]] = borderCells[i][2];
    }
    return out;
  }

  /**
   * Deterministic LRU Frame Cache Key Generator for zero-GC combat & studio reuse.
   */
  function computeFrameCacheKey(rig, opts) {
    const o = opts || {};
    const P = Math.max(1, Math.round(finiteNum(o.pixelScale, 4)));
    const om = o.outlineMode != null ? o.outlineMode : (rig && rig.outlineMode) || 'none';
    const orat = Number(finiteNum(o.outlineRatio != null ? o.outlineRatio : (rig && rig.outlineRatio), 0.2)).toFixed(2);
    const fKey = o.frameIndex != null ? ('fi:' + Math.floor(o.frameIndex))
      : (o.progress != null ? ('p:' + Math.round(clamp(o.progress, 0, 1) * 16))
      : (o.timeSec != null ? ('t:' + Math.floor(o.timeSec * 12)) : 's'));
    const palFp = o.paletteOverride ? paletteFingerprint(null, o.paletteOverride) : '';
    let poseFp = '';
    if (rig && Array.isArray(rig.layers)) {
      for (let i = 0; i < rig.layers.length; i++) {
        const L = rig.layers[i];
        if (!L || L.visible === false) continue;
        poseFp += L.id + ':' + Math.round(finiteNum(L.x, 0) * 4) + ',' + Math.round(finiteNum(L.y, 0) * 4) + ',' + Math.round(finiteNum(L.angle, 0) * 2) + ';';
      }
    }
    return `${(rig && rig.id) || 'rig'}|${P}|${om}|${orat}|${fKey}|${palFp}|${poseFp}`;
  }

  return {
    VERSION,
    BUILTIN_CLIPS,
    clone,
    hexToRGBA,
    rgbaToHex,
    buildColorLUT,
    resolveLayerGrid,
    validateRig,
    normalizeRig,
    resolveWorldTransforms,
    resolveSocketWorldPos,
    rasterizeLayer,
    applyOutline,
    resolveBoneRole,
    samplePose,
    sampleAnimation,
    createSpringState,
    stepSpringPose,
    sampleEffectTracks,
    synthesizeFrames,
    restoreBaseGrid,
    createRenderer,
    renderToBuffer,
    renderToCanvas,
    disposeDefaultRenderer,
    releaseCanvas,
    mapToCell,
    hitTest,
    setPixel,
    drawLine,
    drawRect,
    drawEllipse,
    floodFill,
    shiftGrid,
    flipGrid,
    trimGrid,
    trimLayerInRig,
    reparentLayer,
    convertStageCoordsToLocal,
    extendJointOverlap,
    extractConnectedComponent,
    extractMaskToLayer,
    splitByComponents,
    mergeLayers,
    bakeRigToGrid,
    resizeLayerGrid,
    convertLayerGridToMatrix,
    // v2.5.0 Foundation Extensions
    rgbToHsl,
    hslToRgb,
    deriveCQRamp,
    classifyPaletteSemantics,
    buildSemanticRecolorMap,
    computeRigBounds,
    autoFitRigStage,
    rasterizePrimitivesToGrid,
    cleanupVectorGrid,
    applyInternalSelout,
    computeFrameCacheKey
  };
}));

/* ===== MODULE: 02-l2-semantic-codec.js ===== */
/**
 * MVU_SEMANTIC_CODEC v3.5.1 — Strictly Decoupled Zero-DOM Pixel Semantic Ruleset, Forward Translator & Reverse Decompiler
 * - Zero dependency on DOM, UI, or CQ_FREE_DRAW_STUDIO; depends ONLY on L1.5 CQPixelEngine (+ optional soft-read of RigLib).
 * - Aligned with Studio v6.2 6-layer Universal Kit (head_base Z30, hair_back Z15, hair_front Z40, headwear Z45, torso Z20, acc_back Z10, origin70 socket).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let _eng = null;
    try { _eng = require('./01-l15-cq-pixel-engine.js'); } catch (_) { _eng = require('./cq-pixel-engine-v2.8.1.js'); }
    module.exports = factory(_eng);
  } else {
    root.MVU_SEMANTIC_CODEC = factory(root.CQPixelEngine);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
  'use strict';

  const CODEC_VER = '3.5.1-cq-unified32-single';
  const RE_THINK = /<(think|thinking|thought|reasoning|analysis)[^>]*>[\s\S]*?<\/\1\s*>/gi;

  // v3.5 统一 32×32 全局共享坐标系（精确对齐 head_base 70坐标 32..43, 34..41）
  const UNIFIED_32_ORIGIN = Object.freeze({ ox: 22, oy: 20, w: 32, h: 32 });

  // v3.1 纯几何方位锚点表（零具象物品绑定，仅定义人体相对方位，可配合 alignX/alignY 与 dx/dy 自由调节）
  const SEMANTIC_ANCHORS = Object.freeze({
    head_top:    { x: 38, y: 29, alignX: 'center', alignY: 'bottom', desc: '头顶最高点（默认底边对齐）' },
    head_upper:  { x: 38, y: 35, alignX: 'center', alignY: 'bottom', desc: '帽檐额线基准（底边紧贴额头覆盖发际线，不悬浮）' },
    head_brow:   { x: 38, y: 33, alignX: 'center', alignY: 'top',    desc: '眉额/护目镜横带基准（默认顶边对齐）' },
    head_center: { x: 38, y: 36, alignX: 'center', alignY: 'center', desc: '头部几何中心' },
    head_full:   { x: 38, y: 42, alignX: 'center', alignY: 'bottom', desc: '全覆头盔/骑士面甲基准（底边对齐下巴，完整包裹头与脸）' },
    face_mask:   { x: 38, y: 42, alignX: 'center', alignY: 'bottom', desc: '面具/呼吸阀/下半脸面罩基准（底边对齐下巴，自动豁免挖眼）' },
    hair_crown:  { x: 38, y: 27, alignX: 'center', alignY: 'top',    desc: '头部前上覆层起点（顺颊包裹）' },
    hair_nape:   { x: 38, y: 28, alignX: 'center', alignY: 'top',    desc: '头部后下覆层起点' },
    neck_top:    { x: 38, y: 42, alignX: 'center', alignY: 'top',    desc: '颈部衔接点（躯干起点）' },
    back_center: { x: 36, y: 38, alignX: 'center', alignY: 'center', desc: '背部居中基准' },
    back_diag:   { x: 15, y: 14, alignX: 'left',   alignY: 'top',    desc: '背部斜向起点（左上方）' },
    hand_left:   { x: 25, y: 45, alignX: 'center', alignY: 'center', desc: '躯干左侧前景点' },
    hand_right:  { x: 49, y: 45, alignX: 'center', alignY: 'center', desc: '躯干右侧前景点' },
    side_left:   { x: 14, y: 31, alignX: 'center', alignY: 'center', desc: '左侧独立空间点' },
    side_right:  { x: 58, y: 31, alignX: 'center', alignY: 'center', desc: '右侧独立空间点' }
  });

  // 仅保留纯方位别名 + 旧版向后兼容映射
  const ANCHOR_ALIASES = Object.freeze({
    hat_brim: 'head_upper', upper: 'head_upper',
    helmet: 'head_full', full_helmet: 'head_full', full_head: 'head_full',
    mask: 'face_mask', visor: 'head_brow', goggles: 'head_brow', lower_face: 'face_mask',
    top: 'head_top', head: 'head_center', brow: 'head_brow', forehead: 'head_brow',
    hair: 'hair_crown', front_hair: 'hair_crown', back_hair: 'hair_nape',
    neck: 'neck_top', torso: 'neck_top', body: 'neck_top',
    back: 'back_center', diag: 'back_diag', diagonal: 'back_diag',
    left_hand: 'hand_left', right_hand: 'hand_right', hand: 'hand_right',
    left: 'side_left', right: 'side_right'
  });

  const SLOT_DEFAULT_ANCHOR = Object.freeze({
    headwear:   'head_upper',
    face_mask:  'face_mask',
    hair_front: 'hair_crown',
    hair_back:  'hair_nape',
    torso:      'neck_top',
    acc_back:   'back_center',
    prop_front: 'hand_right',
    companion:  'side_right',
    accessory:  'head_center',
    legs:       'neck_top'
  });

  function stripJsonCommentsSafe(str) {
    let out = '', inStr = false, esc = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i], nxt = str[i + 1];
      if (inStr) {
        out += ch;
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; out += ch; continue; }
      if (ch === '/' && nxt === '/') {
        while (i < str.length && str[i] !== '\n') i++;
        out += '\n';
        continue;
      }
      if (ch === '/' && nxt === '*') {
        i += 2;
        while (i < str.length && !(str[i] === '*' && str[i + 1] === '/')) i++;
        i++;
        continue;
      }
      out += ch;
    }
    return out;
  }

  function parseLlmJsonSafe(rawText) {
    const clean = String(rawText || '').replace(RE_THINK, '').replace(/^```(?:json|javascript|js|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const a = clean.indexOf('{'), b = clean.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('返回内容中未检测到有效 JSON 对象');
    const slice = stripJsonCommentsSafe(clean.slice(a, b + 1)).replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(slice);
  }

  function extractSlotRows(spec) {
    if (!spec || typeof spec !== 'object') return [];
    const cand = spec.yRows ?? spec.rows ?? spec.lines ?? spec.grid ?? spec.pixels;
    if (Array.isArray(cand)) return cand.map(r => String(r ?? ''));
    if (typeof cand === 'string' && cand.trim()) return cand.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    return [];
  }

  function resolveAnchorOrigin(slotKey, spec, gw, gh, slotCfg, grid = null, emptyChar = '.') {
    const hasExplicitCoord = spec && (spec.ox !== undefined || spec.oy !== undefined || spec.x !== undefined || spec.y !== undefined);
    const rawAnc = spec && typeof spec.anchor === 'string' ? spec.anchor.trim().toLowerCase() : '';
    const mappedAnc = SEMANTIC_ANCHORS[rawAnc] ? rawAnc : (ANCHOR_ALIASES[rawAnc] || '');
    const useAnchorKey = mappedAnc || (!hasExplicitCoord ? (SLOT_DEFAULT_ANCHOR[slotKey] || '') : '');

    if (useAnchorKey && SEMANTIC_ANCHORS[useAnchorKey]) {
      const a = SEMANTIC_ANCHORS[useAnchorKey];
      const ax = (spec && spec.alignX) || a.alignX;
      const ay = (spec && spec.alignY) || a.alignY;
      const dx = Number(spec && spec.dx) || 0;
      const dy = Number(spec && spec.dy) || 0;

      let centerOffsetX = gw / 2;
      if (ax === 'center' && (useAnchorKey === 'head_upper' || useAnchorKey === 'head_top') && Array.isArray(grid) && grid.length >= 2) {
        let bMin = gw, bMax = -1;
        const rStart = Math.max(0, grid.length - 3);
        for (let r = rStart; r < grid.length; r++) {
          const row = grid[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] && row[c] !== emptyChar && row[c] !== ' ') {
              if (c < bMin) bMin = c;
              if (c > bMax) bMax = c;
            }
          }
        }
        if (bMax >= bMin) centerOffsetX = (bMin + bMax + 1) * 0.5;
      }

      const oxVal = Math.round(ax === 'left' ? a.x : (ax === 'right' ? (a.x - gw) : (a.x - centerOffsetX))) + dx;
      const oyVal = Math.round(ay === 'top' ? a.y : (ay === 'bottom' ? (a.y - gh) : (a.y - gh / 2))) + dy;
      return { oxVal, oyVal, anchorUsed: useAnchorKey };
    }
    return {
      oxVal: Number(spec?.ox ?? spec?.x ?? slotCfg?.ox ?? 0),
      oyVal: Number(spec?.oy ?? spec?.y ?? slotCfg?.oy ?? 0),
      anchorUsed: null
    };
  }

  function inferAnchorForSlot(slot, width, height, relX, relY) {
    if (slot === 'acc_back') {
      if ((width >= 10 && height >= 14 && relX < -6) || (height > width * 1.4)) return 'back_diag';
      return 'back_center';
    }
    if (slot === 'headwear' && height <= 6 && relY >= -3) return 'head_brow';
    return SLOT_DEFAULT_ANCHOR[slot] || 'head_center';
  }

  function formatIsolatedRefForPrompt(isolatedText) {
    const raw = String(isolatedText || '').trim();
    if (!raw) return '';
    return raw.split(/\r?\n/).map((line) => {
      const t = line.trim();
      if (!t.startsWith('=== [SLOT:')) return line;
      const inner = t.replace(/^===\s*\[/, '').replace(/\]\s*===$/, '');
      const getF = (k) => { const m = inner.match(new RegExp(k + ':\\s*([^|\\]]+)')); return m ? m[1].trim() : ''; };
      const slot = getF('SLOT') || 'accessory';
      const size = getF('size');
      const anchor = getF('anchor') || SLOT_DEFAULT_ANCHOR[slot] || 'head_center';
      const desc = getF('desc');
      const keep = [`SLOT: ${slot}`];
      if (size) keep.push(`size: ${size}`);
      keep.push(`anchor: ${anchor}`);
      if (desc) keep.push(`desc: ${desc}`);
      return `=== [${keep.join(' | ')}] ===`;
    }).join('\n');
  }

  const DEFAULT_RULE_PROFILE = Object.freeze({
    schema: 'MVU_SEMANTIC_RULE_V1',
    id: 'cq_master_1d_v35',
    label: '《克鲁塞德战记》(CQ) 1D/Unified32 语义像素规范 v3.5',
    facing: 'right',
    alphabet: {
      empty: '.',
      highlight: 'W',
      eyeWhite: 'Y',
      ivory: 'I',
      ink: 'K',
      hair:   ['H', 'h', 'd', 'u'],
      garb:   ['G', 'g', 'c', 'b'],
      trim:   ['T', 't', 'r', 'x'],
      metal:  ['S', 'M', 'D', 'O'],
      accent: ['A', 'a', 'v', 'z'],
      skin:   ['F', 'f', 's', 'k'],
      blush:  ['P'],
      lip:    ['L', 'l'],
      eye:    ['e', 'q', 'E']
    },
    slots: {
      head_base:  { label: '基础面容底模',   socket: 'torso.origin70',     zIndex: 30, mode: 'frozen_chassis',       maxW: 12, maxH: 8,  ox: 32, oy: 34, defaultAnchor: 'head_center' },
      hair_back:  { label: '头部后层',       socket: 'head_base.origin70', zIndex: 15, mode: 'semantic_grid',        maxW: 28, maxH: 25, ox: 20, oy: 26, defaultAnchor: 'hair_nape' },
      hair_front: { label: '头部前层',       socket: 'head_base.origin70', zIndex: 40, mode: 'semantic_grid',        maxW: 22, maxH: 16, ox: 28, oy: 27, defaultAnchor: 'hair_crown' },
      face_mask:  { label: '面罩/护目层',    socket: 'head_base.origin70', zIndex: 44, mode: 'semantic_grid',        maxW: 16, maxH: 10, ox: 30, oy: 34, defaultAnchor: 'face_mask' },
      headwear:   { label: '头部外覆层',     socket: 'head_base.origin70', zIndex: 45, mode: 'semantic_grid',        maxW: 28, maxH: 22, ox: 23, oy: 22, defaultAnchor: 'head_upper' },
      torso:      { label: '躯干主体层',     socket: 'root',               zIndex: 20, mode: 'semantic_grid',        maxW: 20, maxH: 13, ox: 30, oy: 42, defaultAnchor: 'neck_top' },
      acc_back:   { label: '后景附属层',     socket: 'torso.origin70',     zIndex: 10, mode: 'primitives_preferred', maxW: 36, maxH: 44, ox: 20, oy: 12, defaultAnchor: 'back_center' },
      prop_front: { label: '前景手持层',     socket: 'torso.origin70',     zIndex: 43, mode: 'semantic_grid',        maxW: 24, maxH: 28, ox: 42, oy: 30, defaultAnchor: 'hand_right' },
      companion:  { label: '侧向独立层',     socket: 'torso.origin70',     zIndex: 42, mode: 'semantic_grid',        maxW: 20, maxH: 22, ox: 50, oy: 24, defaultAnchor: 'side_right' },
      legs:       { label: '下肢层',         socket: 'root',               zIndex: 20, mode: 'semantic_grid',        maxW: 16, maxH: 8,  ox: 30, oy: 46, defaultAnchor: 'neck_top' },
      accessory:  { label: '附加饰物层',     socket: 'torso.origin70',     zIndex: 42, mode: 'semantic_grid',        maxW: 16, maxH: 16, ox: 28, oy: 28, defaultAnchor: 'head_center' }
    },
    aesthetics: [
      'CQ 二头身灵魂与 3/4 非对称张力：底模为 3/4 朝右视角，头发/帽冠可向左侧后方饱满鼓起，帽檐/刘海/领口中心略向右偏，严禁画成扁平死板的正面左右对称方块。',
      '色块聚类（Cluster）与去锯齿（Anti-Jaggy）：用干净、成片的像素色块塑造饱满体积，杜绝孤立 1px 噪点与呆板阶梯锯齿；凡中空、环形、框架或分叉必须用 "." 保留清晰负空间。',
      '按材质区分描边（rimStyle）与顶光通透：头发与服饰优先 "cq_selout"（顶光亮沿通透不勒黑圈、暗底收深柔边），硬盔/重甲用 "hard"，白旗/羽翼/云雾/光效用 "none" 保留轻盈破边空气感。',
      '色相偏移 4 阶明暗与零死黑：禁用 #000000；主色/辅色/点缀色拉开明度与冷暖色相差，善用顶光弧高光带与跨层接触阴影（帽檐压额发、下颌压领口）顶出立体厚度。'
    ]
  });

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function createRuleProfile(overrides) {
    const base = clone(DEFAULT_RULE_PROFILE);
    if (!overrides || typeof overrides !== 'object') return base;
    if (overrides.id) base.id = String(overrides.id);
    if (overrides.label) base.label = String(overrides.label);
    if (overrides.facing) base.facing = String(overrides.facing);
    if (overrides.alphabet && typeof overrides.alphabet === 'object') {
      base.alphabet = Object.assign({}, base.alphabet, clone(overrides.alphabet));
    }
    if (overrides.slots && typeof overrides.slots === 'object') {
      for (const [k, v] of Object.entries(overrides.slots)) {
        if (v && typeof v === 'object') base.slots[k] = Object.assign({}, base.slots[k] || {}, clone(v));
      }
    }
    if (Array.isArray(overrides.aesthetics) && overrides.aesthetics.length) {
      base.aesthetics = overrides.aesthetics.map(x => String(x));
    }
    return base;
  }

  function exportVisibleRulesText(ruleProfile, opts = {}) {
    const rp = createRuleProfile(ruleProfile);
    const includeAesthetics = opts.includeAesthetics !== false;
    const lines = [
      `# ${rp.label} (${rp.id} · ${rp.schema})`,
      `朝向: ${rp.facing} | 定位模式: 语义锚点自动对齐（无需手算绝对坐标，仅按需提供微调 dx/dy ∈ -3..+3；眼区避让与行宽对齐均由编译器自动兜底）`,
      '## 语义通道字母表 (高光 -> 主色 -> 暗部 -> 柔边)',
      `- 结构: 透明='${rp.alphabet.empty}', 高光='${rp.alphabet.highlight}', 亮白='${rp.alphabet.ivory}', 深折痕='${rp.alphabet.ink}'`,
      `- hair(通道1)=${rp.alphabet.hair.join('/')} | garb(通道2)=${rp.alphabet.garb.join('/')} | trim(通道3)=${rp.alphabet.trim.join('/')}`,
      `- metal(通道4/冷调反光)=${rp.alphabet.metal.join('/')} | accent(通道5/高亮强调)=${rp.alphabet.accent.join('/')}`,
      `- skin=${rp.alphabet.skin.join('/')} | blush=${rp.alphabet.blush.join('/')} | lip=${rp.alphabet.lip.join('/')} | eye=${rp.alphabet.eye.join('/')}`,
      '## 相对方位锚点 (填在各部件的 "anchor" 字段，可配合 alignX/alignY 与 dx/dy 微调)',
      '- head_top(头顶最高点) | head_upper(帽檐紧贴额线) | head_brow(眉额/护目镜) | head_full(全覆头盔包至下巴) | face_mask(下半脸面罩/呼吸阀) | head_center(头部中心)',
      '- hair_crown(头部前上层) | hair_nape(头部后下层) | neck_top(颈部躯干起点)',
      '- back_center(背部居中) | back_diag(背部左上斜向起点)',
      '- hand_left / hand_right(躯干左/右前景点) | side_left / side_right(左/右独立空间点)',
      '## 隔离槽位与默认锚点'
    ];
    for (const [k, s] of Object.entries(rp.slots)) {
      const defAnc = s.defaultAnchor || SLOT_DEFAULT_ANCHOR[k] || 'head_center';
      lines.push(`- ${k} (${s.label}): z=${s.zIndex}, 默认anchor="${defAnc}", 建议规模约 ${s.maxW}×${s.maxH} 以内`);
    }
    if (includeAesthetics) {
      lines.push('## 美学硬约束');
      rp.aesthetics.forEach((a, i) => lines.push(`${i + 1}. ${a}`));
    }
    return lines.join('\n');
  }

  function inferSemanticSlot(layer) {
    const id = String((layer && layer.id) || '').toLowerCase();
    const nm = String((layer && layer.name) || '').toLowerCase();
    const role = String((layer && layer.boneRole) || '').toLowerCase();
    if (id === 'hair_back') return 'hair_back';
    if (id === 'hair_front') return 'hair_front';
    if (id === 'headwear') return 'headwear';
    if (id === 'face_mask') return 'face_mask';
    if (id === 'head_base') return 'head_base';
    if (id === 'acc_back') return 'acc_back';
    if (id === 'companion') return 'companion';
    if (id === 'torso') return 'torso';
    if (id === 'legs') return 'legs';
    const s = `${id} ${nm} ${role}`;
    if (/hair_back|后发/.test(s)) return 'hair_back';
    if (/hair_front|前发/.test(s)) return 'hair_front';
    if (role === 'cape' || /\b(acc_back|cloak|cape|back|wing|tail|banner|bubble|flame)\b|背饰|披风|翼|旗/.test(s)) return 'acc_back';
    if (/\b(headwear|headgear|hat|crown|cap)\b|帽|冠|发饰/.test(s)) return 'headwear';
    if (role === 'head' || /\bhead\b|头/.test(s)) return 'head_base';
    if (role === 'leg' || /\b(leg|boot)\b|下肢|腿|靴/.test(s)) return 'legs';
    if (role === 'body' || /\b(torso|body|garb)\b|躯干|身体|服饰/.test(s)) return 'torso';
    return 'accessory';
  }

  function mapSlotToClassifierHint(slot) {
    if (slot === 'head_base' || slot === 'headwear' || slot === 'hair_front' || slot === 'hair_back') return 'head';
    if (slot === 'acc_back') return 'back';
    if (slot === 'legs') return 'legs';
    return 'torso';
  }

  function resolveHexFromRig(tok, palette) {
    if (!tok || tok === '.' || tok === ' ') return null;
    if (typeof tok === 'string' && tok.startsWith('#')) return tok;
    const e = palette && palette[tok];
    return typeof e === 'string' ? e : (e && e.hex ? e.hex : null);
  }

  function mapChannelStepToToken(info, rp) {
    const ab = rp.alphabet;
    if (!info) return ab.empty;
    const ch = info.channel;
    const step = Math.max(0, Math.min(3, Number(info.step) || 0));
    if (ch === 'highlight') return ab.highlight || 'W';
    if (ch === 'outline') return info.s > 0.22 ? (ab.garb[3] || 'b') : (ab.ink || 'K');
    if (ch === 'blush') return (ab.blush && ab.blush[0]) || 'P';
    if (ch === 'lip') return (ab.lip && ab.lip[Math.min(ab.lip.length - 1, step)]) || 'L';
    if (ch === 'skin') return (ab.skin && ab.skin[Math.min(ab.skin.length - 1, step)]) || 'F';
    if (ch === 'eye') return (ab.eye && ab.eye[Math.min(ab.eye.length - 1, step)]) || 'e';
    if (ch === 'hair') return (ab.hair && ab.hair[Math.min(ab.hair.length - 1, step)]) || 'h';
    if (ch === 'metal') return (ab.metal && ab.metal[Math.min(ab.metal.length - 1, step)]) || 'M';
    if (ch === 'trim') return (ab.trim && ab.trim[Math.min(ab.trim.length - 1, step)]) || 't';
    if (ch === 'accent') return (ab.accent && ab.accent[Math.min(ab.accent.length - 1, step)]) || 'a';
    if (ch === 'garb' && info.s > 0.35 && info.h >= 32 && info.h <= 62 && info.l >= 0.32) {
      return (ab.trim && ab.trim[Math.min(ab.trim.length - 1, step)]) || 't';
    }
    return (ab.garb && ab.garb[Math.min(ab.garb.length - 1, step)]) || 'g';
  }

  function hueDist(h1, h2) {
    const d = Math.abs(h1 - h2) % 360;
    return d > 180 ? 360 - d : d;
  }

  function isWarmSkinRgb(r, g, b) {
    return r >= 210 && g >= 152 && b >= Math.round(r * 0.54) && (r - b) >= 24 && (r - g) <= 72 && (g - b) <= 58;
  }

  function isSkinShadeRgb(r, g, b) {
    const isPeachShade = r >= 220 && g >= 145 && g <= 190 && b >= 100 && b <= 155 && (r - g) <= 95 && (g - b) <= 62;
    const isWarmDarkShade = r >= 188 && g >= 100 && g <= 165 && b >= 95 && b <= 165 && Math.abs(g - b) <= 24 && (r - g) >= 48;
    return isPeachShade || isWarmDarkShade;
  }

  function isBlushRgb(r, g, b) {
    return r >= 215 && g >= 105 && g <= 165 && b >= 120 && b <= 185 && (r - g) >= 70 && b > g;
  }

  function isLipRgb(r, g, b) {
    return r >= 175 && g <= 105 && b <= 110 && (r - g) >= 85;
  }

  /**
   * 空间 + 色相感知语义通道分类器 (v1.2.0, Zero-DOM):
   * 解决 3 层转图把绿军帽/白战旗/耳机混进 head 槽导致的 hair 通道串色问题。
   */
  function analyzeRigSpatialSemantics(normRig) {
    const wm = Engine.resolveWorldTransforms(normRig);
    const colorStats = new Map();
    const skinCoords = [];
    const layerEntries = [];

    for (let li = 0; li < normRig.layers.length; li++) {
      const L = normRig.layers[li];
      if (!L || L.visible === false || !Array.isArray(L.grid) || !L.grid.length) continue;
      const slot = inferSemanticSlot(L);
      const wt = wm.get(L.id);
      const tx = wt ? wt.mat[4] : (Number(L.x) || 0);
      const ty = wt ? wt.mat[5] : (Number(L.y) || 0);
      layerEntries.push({ layer: L, slot, tx, ty });

      for (let r = 0; r < L.grid.length; r++) {
        const row = L.grid[r];
        for (let c = 0; c < row.length; c++) {
          const hx = resolveHexFromRig(row[c], normRig.palette);
          if (!hx) continue;
          const key = hx.toLowerCase();
          const wx = tx + c, wy = ty + r;
          let st = colorStats.get(key);
          if (!st) {
            const [rr, gg, bb] = Engine.hexToRGBA(hx);
            const [h, s, l] = Engine.rgbToHsl(rr, gg, bb);
            const lum = (0.299 * rr + 0.587 * gg + 0.114 * bb) / 255;
            st = {
              hex: hx, key, r: rr, g: gg, b: bb, h, s, l, lum,
              total: 0, headCnt: 0, torsoCnt: 0, backCnt: 0, nearFaceCnt: 0, inFaceCnt: 0, crownCnt: 0,
              coords: []
            };
            colorStats.set(key, st);
          }
          st.total++;
          if (slot === 'head_base' || slot === 'hair_front' || slot === 'hair_back' || slot === 'headwear') st.headCnt++;
          else if (slot === 'acc_back') st.backCnt++;
          else st.torsoCnt++;
          st.coords.push([wx, wy]);
          if (isWarmSkinRgb(st.r, st.g, st.b)) skinCoords.push([wx, wy]);
        }
      }
    }

    // 1) 定位裸脸锚点包围盒（用中位数抑制离群浅黄像素干扰）
    let faceBox = null;
    if (skinCoords.length >= 6) {
      const xs = skinCoords.map(p => p[0]).sort((a, b) => a - b);
      const ys = skinCoords.map(p => p[1]).sort((a, b) => a - b);
      const medX = xs[Math.floor(xs.length * 0.5)];
      const medY = ys[Math.floor(ys.length * 0.5)];
      const core = skinCoords.filter(p => Math.abs(p[0] - medX) <= 7 && Math.abs(p[1] - medY) <= 6);
      const use = core.length >= 4 ? core : skinCoords;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of use) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      }
      faceBox = { minX, maxX, minY, maxY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 };
      for (const st of colorStats.values()) {
        for (const [wx, wy] of st.coords) {
          if (wx >= minX - 1 && wx <= maxX + 1 && wy >= minY - 1 && wy <= maxY + 1) st.inFaceCnt++;
          if (wx >= minX - 4 && wx <= maxX + 4 && wy >= minY - 5 && wy <= maxY + 4) st.nearFaceCnt++;
          if (wx >= minX - 5 && wx <= maxX + 5 && wy >= minY - 9 && wy <= maxY + 1) st.crownCnt++;
        }
      }
    }

    // 2) 先剥离确定性基础通道：highlight / ivory / ink / skin / blush / lip / metal（纯无彩色不进 hair）
    const assigned = new Map();
    const chromaticPool = [];

    for (const st of colorStats.values()) {
      const inFaceRatio = st.total > 0 ? (st.inFaceCnt / st.total) : 0;
      const crownRatio = st.total > 0 ? (st.crownCnt / st.total) : 0;
      const isNeutral = st.s < 0.12;
      const isPaleCrownHair = faceBox && crownRatio >= 0.52 && st.crownCnt >= 6 && st.l >= 0.72 && st.l < 0.97 && st.s < 0.36;
      if (isPaleCrownHair) {
        // 空间优先锁头顶：银白/冰白发色直接归入 hair，不被误判为 metal 或 garb
        assigned.set(st.key, { ...st, channel: 'hair', step: 0 });
      } else if (st.l >= 0.96 && st.s < 0.15) {
        assigned.set(st.key, { ...st, channel: 'highlight', step: 0 });
      } else if (st.l <= 0.18 && st.s < 0.28) {
        assigned.set(st.key, { ...st, channel: 'outline', step: 3 });
      } else if (isNeutral) {
        // 中性灰/银白（如白战旗、金属耳机、钢甲）归入 metal，绝不污染 hair
        assigned.set(st.key, { ...st, channel: 'metal', step: 1 });
      } else if (faceBox && inFaceRatio >= 0.55 && isBlushRgb(st.r, st.g, st.b)) {
        assigned.set(st.key, { ...st, channel: 'blush', step: 0 });
      } else if (faceBox && inFaceRatio >= 0.55 && isLipRgb(st.r, st.g, st.b)) {
        assigned.set(st.key, { ...st, channel: 'lip', step: 0 });
      } else if (
        (isWarmSkinRgb(st.r, st.g, st.b) && (!faceBox || inFaceRatio >= 0.25 || st.nearFaceCnt >= 3)) ||
        (faceBox && (inFaceRatio >= 0.30 || (st.nearFaceCnt >= 2 && st.torsoCnt > 0 && st.backCnt === 0)) && isSkinShadeRgb(st.r, st.g, st.b))
      ) {
        assigned.set(st.key, { ...st, channel: 'skin', step: 1 });
      } else if (faceBox && inFaceRatio >= 0.65 && st.total <= 10 && st.l <= 0.62) {
        assigned.set(st.key, { ...st, channel: 'eye', step: 1 });
      } else {
        chromaticPool.push(st);
      }
    }

    // 3) 对彩色像素按 24° 色相桶做加权聚类，拆出 hair / garb / trim / accent 四大独立色相族
    const buckets = new Array(15).fill(null).map((_, idx) => ({
      idx, centerHue: idx * 24 + 12, items: [], total: 0, nearFace: 0, crown: 0, torso: 0, hueSin: 0, hueCos: 0
    }));
    for (const st of chromaticPool) {
      const bi = Math.min(14, Math.floor((st.h % 360) / 24));
      const b = buckets[bi];
      b.items.push(st);
      b.total += st.total;
      b.nearFace += st.nearFaceCnt;
      b.crown += st.crownCnt;
      b.torso += st.torsoCnt;
      const rad = (st.h * Math.PI) / 180;
      b.hueSin += Math.sin(rad) * st.total;
      b.hueCos += Math.cos(rad) * st.total;
    }
    const activeBuckets = buckets.filter(b => b.total > 0).map(b => ({
      ...b,
      meanHue: ((Math.atan2(b.hueSin, b.hueCos) * 180) / Math.PI + 360) % 360
    }));

    // 3a) 锁定 hair 主色相：优先头顶/脸周紧密区，防止左侧大道具色相抢占 hair
    let hairHue = null;
    if (activeBuckets.length) {
      const byHair = activeBuckets.slice().sort((a, b) => (b.crown * 3.0 + b.nearFace * 1.5 + b.total * 0.2) - (a.crown * 3.0 + a.nearFace * 1.5 + a.total * 0.2));
      hairHue = byHair[0].meanHue;
    }

    // 3b) 锁定 garb 主色相：与 hairHue 色相差 >= 36° 且在躯干/总面积占比最高（军官自动锁定军绿，星旗锁定圣蓝）
    let garbHue = null;
    const nonHair = activeBuckets.filter(b => hairHue === null || hueDist(b.meanHue, hairHue) >= 36);
    if (nonHair.length) {
      const byGarb = nonHair.slice().sort((a, b) => (b.torso * 2.0 + b.total) - (a.torso * 2.0 + a.total));
      garbHue = byGarb[0].meanHue;
    }

    // 3c) 锁定 trim 主色相：与 hairHue & garbHue 均有明显区隔，优先金/暖黄或剩余最大面积簇（军官锁金徽，星旗锁酒红旗杆）
    let trimHue = null;
    const remForTrim = nonHair.filter(b => garbHue === null || hueDist(b.meanHue, garbHue) >= 34);
    if (remForTrim.length) {
      const goldPref = remForTrim.filter(b => b.meanHue >= 22 && b.meanHue <= 66);
      const pickPool = goldPref.length ? goldPref : remForTrim;
      pickPool.sort((a, b) => b.total - a.total);
      trimHue = pickPool[0].meanHue;
    }

    // 3d) 将每个彩色像素分配给最近的已锁定语义通道，其余归 accent（脸周暖色头发阴影优先归 hair 防被吞进背饰）
    for (const st of chromaticPool) {
      const dHair = hairHue !== null ? hueDist(st.h, hairHue) : 999;
      const dGarb = garbHue !== null ? hueDist(st.h, garbHue) : 999;
      const dTrim = trimHue !== null ? hueDist(st.h, trimHue) : 999;
      const nearFaceRatio = st.total > 0 ? (st.nearFaceCnt / st.total) : 0;
      let ch = 'accent';
      if (faceBox && dHair <= 34 && nearFaceRatio >= 0.42 && st.backCnt < st.nearFaceCnt) {
        ch = 'hair';
      } else {
        const minD = Math.min(dHair, dGarb, dTrim);
        if (minD <= 38) {
          if (minD === dHair) ch = 'hair';
          else if (minD === dGarb) ch = 'garb';
          else ch = 'trim';
        } else if (dHair <= 50 && st.nearFaceCnt > st.torsoCnt) {
          ch = 'hair';
        }
      }
      assigned.set(st.key, { ...st, channel: ch, step: 1 });
    }

    // 4) 在每个通道内部按亮度分配精确的 4 阶明暗 rank (0=hi, 1=mid, 2=dark, 3=selout)
    const byChannel = Object.create(null);
    for (const info of assigned.values()) {
      if (!byChannel[info.channel]) byChannel[info.channel] = [];
      byChannel[info.channel].push(info);
    }
    for (const [ch, list] of Object.entries(byChannel)) {
      list.sort((a, b) => b.l - a.l);
      const n = list.length;
      const maxL = list[0].l, minL = list[n - 1].l;
      const span = Math.max(0.08, maxL - minL);
      for (let i = 0; i < n; i++) {
        if (ch === 'metal') {
          const l = list[i].l;
          list[i].step = l >= 0.78 ? 0 : (l >= 0.52 ? 1 : (l >= 0.34 ? 2 : 3));
        } else if (n === 1) {
          list[i].step = list[i].l >= 0.70 ? 0 : (list[i].l <= 0.28 ? 2 : 1);
        } else {
          const rel = (maxL - list[i].l) / span;
          list[i].step = Math.min(3, Math.round(rel * 3));
        }
      }
    }

    // 5) 提取各通道代表主色（按像素频次加权选取中亮主色，避免被极暗描边或极亮高光拉偏）
    const pickChannelHex = (ch, fb) => {
      const list = byChannel[ch];
      if (!list || !list.length) return fb;
      const midCands = list.filter(x => x.step === 1 || x.step === 2);
      const pool = midCands.length ? midCands : list;
      pool.sort((a, b) => b.total - a.total);
      return pool[0].hex;
    };

    const colors = {
      hair:   pickChannelHex('hair', '#885555'),
      eye:    pickChannelHex('eye', '#4e78e0'),
      skin:   (byChannel.skin && byChannel.skin.length ? byChannel.skin[0].hex : '#ffddbb'),
      garb:   pickChannelHex('garb', '#4e7248'),
      trim:   pickChannelHex('trim', '#f2b830'),
      accent: pickChannelHex('accent', '#dd4444'),
      metal:  pickChannelHex('metal', '#94a3b8')
    };

    return { assigned, byChannel, colors, faceBox, layerEntries };
  }

  function buildPaletteFromColors(colors, rp, opts = {}) {
    const lib = opts.rigLib || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB : null);
    const c = colors || {};
    const patchNeutralMetal = (palObj) => {
      if (!palObj || !c.metal) return palObj;
      const [mr, mg, mb] = Engine.hexToRGBA(c.metal);
      const [, ms, ml] = Engine.rgbToHsl(mr, mg, mb);
      if (ms < 0.12 && ml >= 0.45) {
        // 银白/浅灰宽动态金属与战旗色阶：保留白旗亮部与灰阶层次
        palObj.S = { ...(palObj.S || {}), hex: '#e2e4e8' };
        palObj.M = { ...(palObj.M || {}), hex: '#a8acb4' };
        palObj.D = { ...(palObj.D || {}), hex: '#6e727a' };
        palObj.O = { ...(palObj.O || {}), hex: '#40444c' };
      }
      return palObj;
    };
    if (lib && typeof lib.buildProceduralPalettes === 'function') {
      const { cqPalette, mvuPalette } = lib.buildProceduralPalettes(null, null, 'NEUTRAL', false, {
        hair: c.hair, eye: c.eye, skin: c.skin, blush: c.blush,
        garbMain: c.garb || c.garbMain, garbTrim: c.trim || c.garbTrim, accent: c.accent, metal: c.metal
      });
      return { palette: patchNeutralMetal(cqPalette), mvuPalette };
    }
    const mkRamp = (hex, fb) => Engine.deriveCQRamp(hex || fb);
    const hr = mkRamp(c.hair, '#885555'), gr = mkRamp(c.garb || c.garbMain, '#4e7248');
    const tr = mkRamp(c.trim || c.garbTrim, '#f2b830'), mr = mkRamp(c.metal, '#94a3b8');
    const ar = mkRamp(c.accent, '#dd4444'), er = mkRamp(c.eye, '#4e78e0');
    const skin = c.skin || '#ffddbb', skinR = mkRamp(skin, '#ffddbb');
    const pal = patchNeutralMetal({
      K: { hex: '#332233' }, W: { hex: '#f8faf8' }, Y: { hex: '#ccccbb' }, I: { hex: '#f8f6ee' },
      H: { hex: hr.hi }, h: { hex: hr.mid }, d: { hex: hr.dark }, u: { hex: hr.selout },
      G: { hex: gr.hi }, g: { hex: gr.mid }, c: { hex: gr.dark }, b: { hex: gr.selout },
      T: { hex: tr.hi }, t: { hex: tr.mid }, r: { hex: tr.dark }, x: { hex: tr.selout },
      S: { hex: mr.hi }, M: { hex: mr.mid }, D: { hex: mr.dark }, O: { hex: mr.selout },
      A: { hex: ar.hi }, a: { hex: ar.mid }, v: { hex: ar.dark }, z: { hex: ar.selout },
      F: { hex: skin }, f: { hex: skinR.dark }, s: { hex: skinR.selout }, k: { hex: '#775566' },
      P: { hex: c.blush === 'none' ? skin : (c.blush || '#ff8899') },
      L: { hex: '#ee4444' }, l: { hex: '#aa3355' }, E: { hex: '#554444' }, e: { hex: er.mid }, q: { hex: er.dark }
    });
    return { palette: pal, mvuPalette: null };
  }

  function translateRigToIsolatedText(rig, ruleProfile, opts = {}) {
    if (!rig || !Array.isArray(rig.layers)) throw new Error('无效的 Rig 对象，无法转译');
    const rp = createRuleProfile(ruleProfile);
    const norm = Engine.normalizeRig(rig);
    const slotOrder = ['head_base', 'headwear', 'hair_front', 'hair_back', 'torso', 'legs', 'acc_back', 'accessory'];

    const spatial = analyzeRigSpatialSemantics(norm);
    const parts = [];
    let totalOpaque = 0;

    for (let li = 0; li < norm.layers.length; li++) {
      const L = norm.layers[li];
      if (!L || L.visible === false || !Array.isArray(L.grid) || !L.grid.length) continue;
      const slot = inferSemanticSlot(L);

      const semGridRaw = [];
      let opaque = 0;
      const usedTokens = new Set();
      for (let r = 0; r < L.grid.length; r++) {
        const row = L.grid[r];
        let line = '';
        for (let c = 0; c < row.length; c++) {
          const hx = resolveHexFromRig(row[c], norm.palette);
          if (!hx) { line += rp.alphabet.empty; continue; }
          const info = spatial.assigned.get(hx.toLowerCase());
          const tok = mapChannelStepToToken(info, rp);
          line += tok;
          if (tok !== rp.alphabet.empty) { opaque++; usedTokens.add(tok); }
        }
        semGridRaw.push(line);
      }
      if (opaque === 0) continue;
      totalOpaque += opaque;

      const tr = Engine.trimGrid(semGridRaw);
      const grid = tr.empty ? semGridRaw : tr.grid;
      const gh = grid.length, gw = grid[0] ? grid[0].length : 0;
      const slotCfg = rp.slots[slot] || rp.slots.accessory;
      const overRedline = gw > (slotCfg.maxW || 24) || gh > (slotCfg.maxH || 24);

      parts.push({
        slot, id: L.id, name: L.name || slotCfg.label || L.id,
        parentId: L.parentId || null,
        attachSocket: L.attachSocket || (slotCfg.socket && slotCfg.socket !== 'root' ? slotCfg.socket : null),
        x: Number(((Number(L.x) || 0) + (tr.empty ? 0 : tr.offsetX)).toFixed(2)),
        y: Number(((Number(L.y) || 0) + (tr.empty ? 0 : tr.offsetY)).toFixed(2)),
        pivot: [Number((L.pivotX ?? 0.5).toFixed(3)), Number((L.pivotY ?? 0.5).toFixed(3))],
        zIndex: typeof L.zIndex === 'number' ? L.zIndex : (slotCfg.zIndex || li * 10),
        width: gw, height: gh, opaquePixels: opaque,
        usedTokens: Array.from(usedTokens),
        recommendPrimitives: Boolean(overRedline || slotCfg.mode === 'primitives_preferred'),
        grid
      });
    }

    parts.sort((a, b) => {
      const ia = slotOrder.indexOf(a.slot), ib = slotOrder.indexOf(b.slot);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    const colors = spatial.colors;

    const bundle = {
      schema: 'MVU_ISOLATED_REF_V1',
      ruleId: rp.id,
      name: norm.name || '未命名参考图',
      stageW: norm.stageW, stageH: norm.stageH,
      colors, parts,
      stats: { partCount: parts.length, totalOpaque }
    };

    const lines = [
      `@MVU_ISOLATED_REF_V1 | rule: ${rp.id} | name: ${bundle.name} | stage: ${bundle.stageW}x${bundle.stageH}`,
      `@COLORS hair:${colors.hair} eye:${colors.eye} skin:${colors.skin} garb:${colors.garb} trim:${colors.trim} accent:${colors.accent} metal:${colors.metal}`,
      ''
    ];
    const wmForRef = Engine.resolveWorldTransforms(norm);
    const dx70 = spatial.faceBox ? Math.round(32 - spatial.faceBox.minX) : null;
    const dy70 = spatial.faceBox ? Math.round(34 - spatial.faceBox.minY) : null;
    const slotNotes = (opts && opts.slotNotes && typeof opts.slotNotes === 'object') ? opts.slotNotes : {};
    for (const pt of parts) {
      const sockTxt = pt.attachSocket || 'root';
      const parentTxt = pt.parentId || 'null';
      const hintTxt = pt.recommendPrimitives ? ' | hint: primitives_preferred' : '';
      const rawDesc = String(slotNotes[pt.id] ?? slotNotes[pt.slot] ?? '').replace(/[|\r\n\[\]]+/g, ' ').trim();
      const descTxt = rawDesc ? ` | desc: ${rawDesc}` : '';
      let ref70Txt = '';
      if (dx70 !== null && dy70 !== null) {
        const wt = wmForRef.get(pt.id);
        const baseL = norm.layers.find(l => l.id === pt.id);
        const trimDx = pt.x - (Number(baseL && baseL.x) || 0);
        const trimDy = pt.y - (Number(baseL && baseL.y) || 0);
        const wx = (wt ? wt.mat[4] : pt.x) + trimDx;
        const wy = (wt ? wt.mat[5] : pt.y) + trimDy;
        ref70Txt = ` | ref70: (${Math.round(wx + dx70)},${Math.round(wy + dy70)})`;
      }
      const ancName = inferAnchorForSlot(pt.slot, pt.width, pt.height, pt.x, pt.y);
      const fmt = (opts && opts.format) ? opts.format : 'y_delta';
      if (fmt === 'y_delta') {
        const yRows = encodeGridToYDelta(pt.grid, { emptyChar: rp.alphabet.empty, keyframeInterval: 6 });
        lines.push(`=== [SLOT: ${pt.slot} | id: ${pt.id} | size: ${pt.width}x${pt.height} | anchor: ${ancName} | format: y_delta | socket: ${sockTxt} | parent: ${parentTxt} | pos: (${pt.x},${pt.y})${ref70Txt} | pivot: (${pt.pivot[0]},${pt.pivot[1]}) | z: ${pt.zIndex}${descTxt}${hintTxt}] ===`);
        for (const row of yRows) lines.push(row);
      } else {
        lines.push(`=== [SLOT: ${pt.slot} | id: ${pt.id} | size: ${pt.width}x${pt.height} | anchor: ${ancName} | socket: ${sockTxt} | parent: ${parentTxt} | pos: (${pt.x},${pt.y})${ref70Txt} | pivot: (${pt.pivot[0]},${pt.pivot[1]}) | z: ${pt.zIndex}${descTxt}${hintTxt}] ===`);
        for (const row of pt.grid) lines.push(row);
      }
      lines.push(`=== [/SLOT: ${pt.slot}] ===`);
      lines.push('');
    }
    return { bundle, isolatedText: lines.join('\n').trim(), stats: bundle.stats };
  }

  /* ==================== Y-DELTA 1D CANVAS v2.1 (唯一标准 1D 语法 · 5 条正交规则 · 100% 像素级无损) ==================== */
  function compressRowRle(row) {
    const s = String(row || '');
    if (!s) return '';
    let out = '', i = 0;
    while (i < s.length) {
      const ch = s[i];
      let j = i + 1;
      while (j < s.length && s[j] === ch) j++;
      const run = j - i;
      out += (run >= 4) ? (ch + run) : s.slice(i, j);
      i = j;
    }
    return out;
  }

  function expandRowRle(row) {
    const s = String(row || '');
    if (!/[0-9]/.test(s)) return s;
    return s.replace(/([^0-9])(\d+)/g, (_, ch, n) => {
      const cnt = Number(n);
      if (!Number.isFinite(cnt) || cnt <= 0) return '';
      return ch.repeat(Math.min(128, Math.floor(cnt)));
    });
  }

  function expandMirrorIFrame(rawBody) {
    const s = String(rawBody || '').trim();
    if (s.startsWith('||')) {
      const half = expandRowRle(s.slice(2));
      if (!half) return '';
      return half + half.slice(0, -1).split('').reverse().join('');
    }
    if (s.startsWith('|')) {
      const half = expandRowRle(s.slice(1));
      if (!half) return '';
      return half + half.split('').reverse().join('');
    }
    return expandRowRle(s);
  }

  function applyYDeltaRow(prevArr, expr, emptyChar = '.') {
    let row = prevArr.slice();
    const ops = String(expr || '').replace(/^~+/, '').trim().split(/\s+/).filter(Boolean);
    const findBounds = (arr) => {
      let l = -1, r = -1;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] !== emptyChar) { if (l < 0) l = i; r = i; }
      }
      return { l, r };
    };
    const ensureIndex = (idx) => {
      if (idx < 0) {
        const pad = -idx;
        row = new Array(pad).fill(emptyChar).concat(row);
        return { shift: pad, idx: 0 };
      }
      if (idx >= row.length) {
        while (row.length <= idx) row.push(emptyChar);
      }
      return { shift: 0, idx };
    };
    let shiftAcc = 0;
    let freshWelded = false;

    for (const op of ops) {
      if (op === '=') continue;
      // 相对左缘/右缘续接新段 ~@L[±k]:str / ~@R[±k]:str（支持同行双岛并焊）
      const contM = op.match(/^@([LR])([+-]\d+)?:(.+)$/);
      if (contM) {
        const side = contM[1];
        const delta = contM[2] ? (Number(contM[2]) || 0) : 0;
        const { l, r } = findBounds(prevArr);
        const chars = expandRowRle(contM[3]).split('');
        if (!freshWelded) {
          row = new Array(prevArr.length).fill(emptyChar);
          freshWelded = true;
        }
        let start;
        if (side === 'L') {
          const baseL = l < 0 ? 0 : l;
          start = baseL + delta + shiftAcc;
        } else {
          const baseR = r < 0 ? (prevArr.length - 1) : r;
          start = baseR + delta + shiftAcc - Math.max(0, chars.length - 1);
        }
        if (start < 0) {
          const pad = -start;
          row = new Array(pad).fill(emptyChar).concat(row);
          shiftAcc += pad;
          start = 0;
        }
        ensureIndex(start + chars.length - 1);
        for (let i = 0; i < chars.length; i++) row[start + i] = chars[i];
        continue;
      }
      // 垂直斜移 <N / >N
      const shM = op.match(/^([<>])(\d*)$/);
      if (shM) {
        const n = Math.max(1, Number(shM[2]) || 1);
        if (shM[1] === '>') {
          row = new Array(n).fill(emptyChar).concat(row);
          let trimR = 0;
          while (trimR < n && row.length > 1 && row[row.length - 1] === emptyChar) { row.pop(); trimR++; }
        } else {
          let cut = 0;
          while (cut < n && row.length > 1 && row[0] === emptyChar) { row.shift(); cut++; }
          if (cut < n) shiftAcc += (n - cut);
          for (let i = 0; i < cut; i++) row.push(emptyChar);
        }
        continue;
      }
      // 边缘外扩 +L(str) / +R(str)
      const addM = op.match(/^\+([LR])\(([^)]+)\)$/);
      if (addM) {
        const chars = expandRowRle(addM[2]).split('');
        const { l, r } = findBounds(row);
        if (l < 0) { row = chars.slice(); continue; }
        if (addM[1] === 'L') {
          let start = l - chars.length;
          if (start < 0) {
            const pad = -start;
            row = new Array(pad).fill(emptyChar).concat(row);
            shiftAcc += pad;
            start = 0;
          }
          for (let i = 0; i < chars.length; i++) row[start + i] = chars[i];
        } else {
          const start = r + 1;
          ensureIndex(start + chars.length - 1);
          for (let i = 0; i < chars.length; i++) row[start + i] = chars[i];
        }
        continue;
      }
      // 边缘内收 -L<N> / -R<N>
      const subM = op.match(/^-([LR])(\d*)$/);
      if (subM) {
        const n = Math.max(1, Number(subM[2]) || 1);
        const { l, r } = findBounds(row);
        if (l < 0) continue;
        if (subM[1] === 'L') {
          for (let i = 0; i < n && l + i <= r; i++) row[l + i] = emptyChar;
        } else {
          for (let i = 0; i < n && r - i >= l; i++) row[r - i] = emptyChar;
        }
        continue;
      }
      // 相对/绝对局部覆写 L[±k]:str | R[±k]:str | C[±k]:str | @col:str
      const ovM = op.match(/^(L(?:[+-]\d+)?|R(?:[+-]\d+)?|C[+-]?\d*|@\d+):(.+)$/);
      if (ovM) {
        const anchorSpec = ovM[1];
        const chars = expandRowRle(ovM[2]).split('');
        const { l, r } = findBounds(row);
        let pos = 0;
        if (anchorSpec.startsWith('L')) {
          const delta = anchorSpec.length > 1 ? (Number(anchorSpec.slice(1)) || 0) : 0;
          pos = (l < 0 ? 0 : l) + delta;
        } else if (anchorSpec.startsWith('R')) {
          const delta = anchorSpec.length > 1 ? (Number(anchorSpec.slice(1)) || 0) : 0;
          pos = (r < 0 ? 0 : r) + delta - (chars.length - 1);
        } else if (anchorSpec.startsWith('C')) {
          const delta = Number(anchorSpec.slice(1)) || 0;
          const mid = (l < 0 ? Math.floor(row.length / 2) : Math.floor((l + r) / 2)) + delta;
          pos = mid - Math.floor(chars.length / 2);
        } else {
          pos = (Number(anchorSpec.slice(1)) || 0) + shiftAcc;
        }
        if (pos < 0) {
          const pad = -pos;
          row = new Array(pad).fill(emptyChar).concat(row);
          shiftAcc += pad;
          pos = 0;
        }
        ensureIndex(pos + chars.length - 1);
        for (let i = 0; i < chars.length; i++) row[pos + i] = chars[i];
      }
    }
    return { row, leftPad: shiftAcc };
  }

  function compileYDeltaSlot(yRows, emptyChar = '.', minWidth = 0) {
    if (!Array.isArray(yRows) || !yRows.length) return [];
    // 锁定基准中轴宽度 axisW，防止后续 ~>N 局部扩宽导致 ^ / | / || 居中轴右偏
    let axisW = Math.max(0, Number(minWidth) || 0);
    for (const rawItem of yRows) {
      const s = String(rawItem || '').trim();
      if (!s || s.startsWith('~')) continue;
      const body = s.startsWith('^') ? s.slice(1) : s;
      const len = expandMirrorIFrame(body).length;
      if (len > axisW) axisW = len;
    }
    if (axisW < 1) axisW = 1;

    const built = [];
    let maxW = axisW;
    let axisLeftOffset = 0;

    // 统一左补空并同步扩张 maxW，彻底杜绝 ~<N / +L / 左偏扩宽时右侧像素被截断
    const prependLeftPad = (padN) => {
      if (padN <= 0) return;
      axisLeftOffset += padN;
      const pad = new Array(padN).fill(emptyChar);
      for (let j = 0; j < built.length; j++) {
        built[j] = pad.concat(built[j]);
        if (built[j].length > maxW) maxW = built[j].length;
      }
      if (axisLeftOffset + axisW > maxW) maxW = axisLeftOffset + axisW;
    };

    for (let i = 0; i < yRows.length; i++) {
      const raw = String(yRows[i] || '').trim();
      if (!raw) continue;

      // 批量重复上一行 ~=N 或 ~repeat(N) (1..32)
      const repM = raw.match(/^~(?:=\s*|repeat\(\s*)(\d+)\s*\)?$/i);
      if (repM && built.length > 0) {
        const cnt = Math.min(32, Math.max(1, Number(repM[1]) || 1));
        const prev = built[built.length - 1];
        for (let k = 0; k < cnt; k++) built.push(prev.slice());
        continue;
      }

      // v2.5 批量斜移重复上一行：~>1*12 / ~<1*10 / ~>2*6（1..32 次，消灭手数空格）
      const stepShiftM = raw.match(/^~([<>])(\d*)\*(\d+)$/);
      if (stepShiftM && built.length > 0) {
        const dir = stepShiftM[1];
        const step = Math.max(1, Number(stepShiftM[2]) || 1);
        const cnt = Math.min(32, Math.max(1, Number(stepShiftM[3]) || 1));
        const singleOp = `~${dir}${step}`;
        for (let k = 0; k < cnt; k++) {
          const prev = built[built.length - 1];
          const res = applyYDeltaRow(prev, singleOp, emptyChar);
          if (res.leftPad > 0) prependLeftPad(res.leftPad);
          built.push(res.row);
          if (res.row.length > maxW) maxW = res.row.length;
        }
        continue;
      }

      // v2.5 通用斜线步进宏：~step(count, dx, pattern)（如 ~step(18, +1, rx)）
      const stepMacroM = raw.match(/^~step\(\s*(\d+)\s*,\s*([+-]?\d+)\s*(?:,\s*['"]?([^'")]+?)['"]?\s*)?\)$/i);
      if (stepMacroM) {
        const cnt = Math.min(32, Math.max(1, Number(stepMacroM[1]) || 1));
        const dx = Math.max(-4, Math.min(4, Number(stepMacroM[2]) || 0));
        const patRaw = (stepMacroM[3] || '').trim();
        if (!patRaw && built.length > 0) {
          const singleOp = dx === 0 ? '~=' : (dx > 0 ? `~>${dx}` : `~<${-dx}`);
          for (let k = 0; k < cnt; k++) {
            const prev = built[built.length - 1];
            const res = applyYDeltaRow(prev, singleOp, emptyChar);
            if (res.leftPad > 0) prependLeftPad(res.leftPad);
            built.push(res.row);
            if (res.row.length > maxW) maxW = res.row.length;
          }
          continue;
        }
        if (patRaw) {
          const chars = expandRowRle(patRaw).split('');
          let baseCol = axisLeftOffset;
          if (built.length > 0) {
            const prev = built[built.length - 1];
            const firstNonEmpty = prev.findIndex(ch => ch !== emptyChar);
            if (firstNonEmpty >= 0) baseCol = firstNonEmpty;
          }
          for (let k = 1; k <= cnt; k++) {
            let start = baseCol + dx * k;
            if (start < 0) {
              const padN = -start;
              prependLeftPad(padN);
              baseCol += padN;
              start = 0;
            }
            const rowLen = Math.max(maxW, start + chars.length);
            const arr = new Array(rowLen).fill(emptyChar);
            for (let ci = 0; ci < chars.length; ci++) arr[start + ci] = chars[ci];
            built.push(arr);
            if (arr.length > maxW) maxW = arr.length;
          }
          continue;
        }
      }

      // 垂直倒序镜像 ~mirrorY | ~mirrorY(k) | ~mirrorY-1 | ~mirrorY(k,-1)
      const mirM = raw.match(/^~mirrorY(?:\(\s*(\d+)?\s*(?:,\s*(-1|odd))?\s*\)|(-1))?$/i);
      if (mirM && built.length > 0) {
        const skipLast = Boolean(mirM[2] || mirM[3]);
        const endIdx = skipLast ? (built.length - 2) : (built.length - 1);
        const reqK = mirM[1] ? Math.min(64, Math.max(1, Number(mirM[1]) || 1)) : (endIdx + 1);
        const startIdx = Math.max(0, endIdx - reqK + 1);
        const toAdd = [];
        for (let r = endIdx; r >= startIdx; r--) toAdd.push(built[r].slice());
        for (const rArr of toAdd) built.push(rArr);
        continue;
      }

      if (raw.startsWith('~')) {
        if (built.length === 0) continue; // 防护：首行误写差分指令时不把 '~' 画入网格
        const prev = built[built.length - 1];
        const res = applyYDeltaRow(prev, raw, emptyChar);
        if (res.leftPad > 0) prependLeftPad(res.leftPad);
        built.push(res.row);
        if (res.row.length > maxW) maxW = res.row.length;
      } else if (raw.startsWith('^') || raw.startsWith('|')) {
        const body = raw.startsWith('^') ? raw.slice(1) : raw;
        const exp = expandMirrorIFrame(body);
        // 严格按锁定中轴 (axisLeftOffset + axisW/2) 居中，不受 ~>N 扩宽影响
        let padL = axisLeftOffset + Math.floor((axisW - exp.length) / 2);
        if (padL < 0) {
          prependLeftPad(-padL);
          padL = 0;
        }
        const totalW = Math.max(maxW, padL + exp.length);
        const padR = totalW - padL - exp.length;
        const arr = (emptyChar.repeat(padL) + exp + emptyChar.repeat(padR)).split('');
        built.push(arr);
        if (arr.length > maxW) maxW = arr.length;
      } else {
        const exp = expandMirrorIFrame(raw);
        const arr = (emptyChar.repeat(axisLeftOffset) + exp).split('');
        built.push(arr);
        if (arr.length > maxW) maxW = arr.length;
      }
    }
    const finalW = built.reduce((w, a) => (a.length > w ? a.length : w), maxW);
    return built.map(arr => {
      const s = arr.join('');
      return s.length >= finalW ? s.slice(0, finalW) : s + emptyChar.repeat(finalW - s.length);
    });
  }

  function encodeGridToYDelta(rawGrid, opts = {}) {
    const emptyChar = opts.emptyChar || '.';
    const keyframeInterval = Math.max(2, Number(opts.keyframeInterval) || 6);
    const grid = normalizeGridRows(rawGrid, emptyChar);
    if (!grid.length) return [];
    const gw = grid[0].length;
    const rawOut = [];

    const encodeIFrame = (s) => {
      let l = 0, r = s.length - 1;
      while (l <= r && s[l] === emptyChar) l++;
      while (r >= l && s[r] === emptyChar) r--;
      const rawRle = compressRowRle(s);
      if (l > r) return rawRle;
      const padL = l, padR = s.length - 1 - r;
      const core = s.slice(l, r + 1);
      let best = rawRle;
      if ((padL + padR) >= 2 && padL === Math.floor((gw - core.length) / 2)) {
        const centered = '^' + compressRowRle(core);
        if (centered.length < best.length) best = centered;
        // 检测严格左右对称，输出 |half 或 ||half
        const rev = core.split('').reverse().join('');
        if (core === rev && core.length >= 4) {
          const mir = (core.length % 2 === 0)
            ? ('|' + compressRowRle(core.slice(0, core.length / 2)))
            : ('||' + compressRowRle(core.slice(0, (core.length + 1) / 2)));
          if (mir.length < best.length) best = mir;
        }
      }
      return best;
    };

    const shiftStr = (s, dx) => {
      if (dx === 0) return s;
      if (dx > 0) return emptyChar.repeat(dx) + s.slice(0, Math.max(0, s.length - dx));
      const n = -dx;
      return s.slice(Math.min(s.length, n)) + emptyChar.repeat(Math.min(s.length, n));
    };

    const findBoundsStr = (s) => {
      let l = -1, r = -1;
      for (let i = 0; i < s.length; i++) if (s[i] !== emptyChar) { if (l < 0) l = i; r = i; }
      return { l, r };
    };

    const tryEdgeDelta = (prev, cur) => {
      const pb = findBoundsStr(prev), cb = findBoundsStr(cur);
      if (pb.l < 0 || cb.l < 0) return null;
      const ovL = Math.max(pb.l, cb.l), ovR = Math.min(pb.r, cb.r);
      if (ovL > ovR) return null;
      // 仅允许内芯一致（允许左右外沿 1px 柔边随扩缩更新为内部填充色）
      if (ovR - ovL >= 2 && prev.slice(ovL + 1, ovR) !== cur.slice(ovL + 1, ovR)) return null;
      if (ovR - ovL < 2 && prev.slice(ovL, ovR + 1) !== cur.slice(ovL, ovR + 1)) return null;
      const ops = [];
      if (cb.l < pb.l) ops.push('+L(' + compressRowRle(cur.slice(cb.l, pb.l)) + ')');
      else if (cb.l > pb.l) ops.push('-L' + (cb.l - pb.l));
      if (cb.r > pb.r) ops.push('+R(' + compressRowRle(cur.slice(pb.r + 1, cb.r + 1)) + ')');
      else if (cb.r < pb.r) ops.push('-R' + (pb.r - cb.r));
      if (!ops.length) return prev === cur ? '~=' : null;
      // 若原边界像素发生 1px 柔边->主色变化，顺带补齐局部覆写（严格保真）
      if (prev[ovL] !== cur[ovL]) ops.push('L+' + (ovL - cb.l) + ':' + cur[ovL]);
      if (ovR !== ovL && prev[ovR] !== cur[ovR]) ops.push('R-' + (cb.r - ovR) + ':' + cur[ovR]);
      return '~' + ops.join(' ');
    };

    for (let r = 0; r < grid.length; r++) {
      const cur = grid[r];
      const iFrame = encodeIFrame(cur);
      if (r === 0 || (r % keyframeInterval === 0)) {
        rawOut.push(iFrame);
        continue;
      }
      const prev = grid[r - 1];
      let bestP = null;

      // 优先检测纯净边缘扩缩 (+L / +R / -L / -R)
      const edgeCand = tryEdgeDelta(prev, cur);
      if (edgeCand && (!bestP || edgeCand.length < bestP.length)) bestP = edgeCand;

      for (const dx of [0, 1, -1]) {
        if (dx > 0 && prev.slice(gw - dx).replaceAll(emptyChar, '').length > 0) continue;
        if (dx < 0 && prev.slice(0, -dx).replaceAll(emptyChar, '').length > 0) continue;
        const base = shiftStr(prev, dx);
        const edits = [];
        let c = 0;
        let simArr = base.split('');
        while (c < gw) {
          if (base[c] === cur[c]) { c++; continue; }
          let j = c;
          while (j < gw && base[j] !== cur[j]) j++;
          const seg = cur.slice(c, j);
          const segRle = compressRowRle(seg);
          const sb = findBoundsStr(simArr.join(''));
          if (sb.l >= 0 && c >= sb.l) {
            const fromL = `L+${c - sb.l}:${segRle}`;
            const fromR = (j - 1 <= sb.r) ? `R-${sb.r - (j - 1)}:${segRle}` : null;
            edits.push((fromR && fromR.length < fromL.length) ? fromR : fromL);
          } else {
            edits.push(`@${c}:${segRle}`);
          }
          for (let k = c; k < j; k++) simArr[k] = cur[k];
          c = j;
        }
        if (edits.length > 3) continue;
        const head = dx === 0 ? (edits.length ? '' : '=') : (dx > 0 ? `>${dx}` : `<${-dx}`);
        const expr = '~' + [head, ...edits].filter(Boolean).join(' ');
        if (!bestP || expr.length < bestP.length) bestP = expr;
      }
      rawOut.push((bestP && bestP.length < iFrame.length) ? bestP : iFrame);
    }

    // 合并连续的 ~= 为 ~=N
    const folded = [];
    for (let i = 0; i < rawOut.length; i++) {
      if (rawOut[i] === '~=') {
        let j = i + 1;
        while (j < rawOut.length && rawOut[j] === '~=' && (j - i) < 32) j++;
        const run = j - i;
        folded.push(run > 1 ? ('~=' + run) : '~=');
        i = j - 1;
      } else {
        folded.push(rawOut[i]);
      }
    }
    return folded;
  }

  /* 纯中性 3/4 朝右非对称比例标尺（彻底打破正面乐高对称陷阱，展示 CQ 顶光弧与 3/4 体块） */
  const DEFAULT_MANNEQUIN_REF_TEXT = [
    '@MVU_ISOLATED_REF_V1 | rule: cq_master_1d_v35 | format: y_delta | name: 3/4中性比例素体 | stage: 32x32',
    '@COLORS hair:#94a3b8 eye:#5c7cfa skin:#f8d8ba garb:#6c757d trim:#cbd5e1 accent:#4dabf7 metal:#adb5bd',
    '',
    '=== [SLOT: head_base | size: 12x8 | anchor: head_center | desc: 冻结3/4朝右面容底模（左眼宽3px、右眼宽2px，眼区自动保护）] ===',
    '.fF8f.',
    '~=',
    '.EEEFF4EE.',
    '.EYqFF4qf.',
    '.fWeFF4ef.',
    '.PPF6PP.',
    '..fFFlLLFs..',
    '..ssffffsk..',
    '=== [/SLOT: head_base] ===',
    '',
    '=== [SLOT: torso | size: 14x11 | anchor: neck_top | rimStyle: cq_selout | desc: 3/4朝右中性躯干（领口略偏右+1px，肩部左收右展，落脚稳居中轴）] ===',
    '...GggIIWIGg..',
    '..GGggIWWgGG..',
    '..GgggTTgggG..',
    '..gggcTTcggc..',
    '..ggccTTccgc..',
    '..GgccTTccgG..',
    '..gccccccccc..',
    '...cccccccc...',
    '....fF..fF....',
    '....KK..KK....',
    '~=',
    '=== [/SLOT: torso] ===',
    '',
    '=== [SLOT: hair_front | size: 18x12 | anchor: hair_crown | rimStyle: cq_selout | desc: 3/4朝右发冠（左侧后脑更饱满，顶弧带H高光，右额自然偏分）] ===',
    '....hhhhHHhh......',
    '..hhHHH4HHhh....',
    '.hhH6hH4hh..',
    '.hHHh8hHHh..',
    '.hhhd..hhHHh..dhh.',
    '.dhh....h.hh...hd.',
    '.dhd.10.dh..',
    '~=',
    '.dd..10.dd..',
    '..d..10..d..',
    '=== [/SLOT: hair_front] ===',
    '',
    '# [可选分层槽位（按需启用，均支持 autoShade / rimStyle / subShapes）]',
    '# - hair_back (z:15): anchor "hair_nape", rimStyle "cq_selout"',
    '# - headwear (z:45): anchor "head_upper" | "head_top" | "head_brow", rimStyle "cq_selout" | "hard"',
    '# - acc_back (z:10): anchor "back_center" | "back_diag", rimStyle "none" | "cq_selout"（白旗/光效推荐 none）',
    '# - prop_front (z:43): anchor "hand_left" | "hand_right", rimStyle "cq_selout" | "hard"',
    '# - companion (z:42): anchor "side_left" | "side_right", 可写独立 colors'
  ].join('\n');

  function parseIsolatedText(rawText) {
    const txt = String(rawText || '').replace(RE_THINK, '').trim();
    if (!txt) throw new Error('隔离文本为空');
    const lines = txt.split(/\r?\n/);
    let ruleId = 'cq_semantic_v1', name = '反编译角色', stageW = 32, stageH = 32;
    const colors = {}, parts = [];
    let cur = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('@MVU_ISOLATED_REF_V1')) {
        const rm = line.match(/rule:\s*([^\s|]+)/); if (rm) ruleId = rm[1];
        const nm = line.match(/name:\s*([^|]+)/); if (nm) name = nm[1].trim();
        const sm = line.match(/stage:\s*(\d+)x(\d+)/i); if (sm) { stageW = Number(sm[1]) || 32; stageH = Number(sm[2]) || 32; }
        continue;
      }
      if (line.startsWith('@COLORS')) {
        const kvRe = /([a-zA-Z_]+)\s*:\s*(#[0-9a-fA-F]{3,8}|none)/g;
        let m;
        while ((m = kvRe.exec(line)) !== null) colors[m[1]] = m[2];
        continue;
      }
      if (line.startsWith('=== [SLOT:')) {
        const inner = line.replace(/^===\s*\[/, '').replace(/\]\s*===$/, '');
        const getField = (k) => { const m = inner.match(new RegExp(k + ':\\s*([^|\\]]+)')); return m ? m[1].trim() : null; };
        const posM = (getField('pos') || '').match(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
        const pivM = (getField('pivot') || '').match(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
        const parentRaw = getField('parent'), sockRaw = getField('socket');
        const sizeM = (getField('size') || '').match(/(\d+)x(\d+)/i);
        cur = {
          slot: getField('SLOT') || 'accessory',
          id: getField('id') || ('slot_' + parts.length),
          desc: getField('desc') || '',
          width: sizeM ? Number(sizeM[1]) : 0,
          parentId: (!parentRaw || parentRaw === 'null') ? null : parentRaw,
          attachSocket: (!sockRaw || sockRaw === 'root' || sockRaw === 'null') ? null : sockRaw,
          x: posM ? Number(posM[1]) : 0, y: posM ? Number(posM[2]) : 0,
          pivot: pivM ? [Number(pivM[1]), Number(pivM[2])] : [0.5, 0.5],
          zIndex: Number(getField('z')) || parts.length * 10,
          yRows: [],
          grid: []
        };
        continue;
      }
      if (line.startsWith('=== [/SLOT:')) {
        if (cur && cur.yRows.length) {
          cur.grid = compileYDeltaSlot(cur.yRows, '.', cur.width || 0);
          parts.push(cur);
        }
        cur = null;
        continue;
      }
      if (cur) cur.yRows.push(line);
    }
    if (!parts.length) throw new Error('隔离文本中未解析到任何有效 [SLOT] 像素块');
    return { schema: 'MVU_ISOLATED_REF_V1', ruleId, name, stageW, stageH, colors, parts };
  }

  function normalizeGridRows(rows, emptyChar = '.') {
    if (!Array.isArray(rows) || !rows.length) return [];
    const maxW = Math.max(1, ...rows.map(r => String(r || '').length));
    return rows.map(r => {
      const s = String(r || '');
      return s.length >= maxW ? s.slice(0, maxW) : s + emptyChar.repeat(maxW - s.length);
    });
  }

  /* ==================== v3.2 纯通用 CQ 质感管线（Zero-DOM / Zero-Preset） ==================== */
  const SHADE_CHANNELS = [
    { hi: 'H', mid: 'h', dark: 'd', rim: 'u' },
    { hi: 'G', mid: 'g', dark: 'c', rim: 'b' },
    { hi: 'T', mid: 't', dark: 'r', rim: 'x' },
    { hi: 'S', mid: 'M', dark: 'D', rim: 'O' },
    { hi: 'A', mid: 'a', dark: 'v', rim: 'z' }
  ];

  const TOKEN_TO_RIM = Object.freeze({
    H: 'u', h: 'u', d: 'u', u: 'u',
    G: 'b', g: 'b', c: 'b', b: 'b',
    T: 'x', t: 'x', r: 'x', x: 'x',
    S: 'O', M: 'O', D: 'O', O: 'O',
    A: 'z', a: 'z', v: 'z', z: 'z',
    F: 's', f: 's', s: 'k', k: 'k',
    W: 'M', I: 'M', Y: 'D', K: 'K', P: 's', L: 'l', l: 'k'
  });

  const TOKEN_TO_TOP_SOFT_RIM = Object.freeze({
    H: 'd', G: 'c', T: 'r', S: 'M', A: 'v', W: 'Y', I: 'Y'
  });

  const AO_STEP_DOWN = Object.freeze({
    H: 'h', h: 'd', d: 'u',
    G: 'g', g: 'c', c: 'b',
    T: 't', t: 'r', r: 'x',
    S: 'M', M: 'D', D: 'O',
    A: 'a', a: 'v', v: 'z',
    F: 'f', f: 's',
    W: 'I', I: 'Y', P: 'f'
  });

  /** 归一化常见顺手写法（如小写 m -> 金属主色 M，空格 -> 透明符） */
  function normalizeSemanticGridChars(grid, emptyChar = '.') {
    if (!Array.isArray(grid)) return [];
    return grid.map(row => String(row || '').replace(/m/g, 'M').replace(/ /g, emptyChar));
  }

  const SEMANTIC_WORD_TO_TOKEN = Object.freeze({
    empty: '.', none: '.', transparent: '.', erase: '.', clear: '.',
    hair: 'h', hair_hi: 'H', hair_dark: 'd', hair_rim: 'u',
    garb: 'g', cloth: 'g', coat: 'g', garb_hi: 'G', garb_dark: 'c', garb_rim: 'b',
    trim: 't', gold: 't', brass: 't', trim_hi: 'T', trim_dark: 'r',
    metal: 'M', steel: 'M', silver: 'S', iron: 'D',
    accent: 'a', glow: 'A', gem: 'a',
    skin: 'F', blush: 'P', lip: 'L', eye: 'e',
    white: 'W', highlight: 'W', ivory: 'I', black: 'K', ink: 'K', dark: 'K'
  });

  function sanitizePrimitiveToken(rawTok, palette = null, fallback = 'g') {
    const s = String(rawTok ?? '').trim();
    if (!s || s === '.' || s === ' ') return '.';
    if (s.length === 1) return s === 'm' ? 'M' : s;
    const low = s.toLowerCase();
    if (SEMANTIC_WORD_TO_TOKEN[low]) return SEMANTIC_WORD_TO_TOKEN[low];
    if (s.startsWith('#') && palette && typeof palette === 'object' && typeof Engine.hexToRGBA === 'function') {
      const [r1, g1, b1] = Engine.hexToRGBA(s);
      let bestK = fallback, bestD = Infinity;
      for (const [k, v] of Object.entries(palette)) {
        if (k.length !== 1 || k === '.') continue;
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (!hx) continue;
        const [r2, g2, b2] = Engine.hexToRGBA(hx);
        const d = 0.30 * (r1 - r2) ** 2 + 0.59 * (g1 - g2) ** 2 + 0.11 * (b1 - b2) ** 2;
        if (d < bestD) { bestD = d; bestK = k; }
      }
      return bestK;
    }
    return fallback;
  }

  function sanitizePrimitivesList(primitives, palette, slotKey) {
    if (!Array.isArray(primitives)) return [];
    const slotFallback = (slotKey === 'hair_front' || slotKey === 'hair_back') ? 'h'
      : (slotKey === 'face_mask' || slotKey === 'prop_front' ? 'M' : (slotKey === 'companion' ? 'a' : 'g'));
    return primitives.map((p) => {
      if (!p || typeof p !== 'object') return p;
      const opLow = String(p.op || '').toLowerCase();
      if (p.erase === true || opLow === 'cut' || opLow === 'carve') return p;
      const raw = p.color != null ? p.color : p.token;
      if (raw == null) return p;
      const clean = sanitizePrimitiveToken(raw, palette, slotFallback);
      return clean === raw ? p : Object.assign({}, p, { color: clean });
    });
  }

  /**
   * 通用槽位栅格合成器（带原点偏移保留，防 subShapes 负 dx/dy 漂移）
   */
  function compileSlotGridWithOrigin(spec, slotCfg, emptyChar = '.', opts = {}) {
    const defW = Number(opts.defaultW) || slotCfg.maxW || 24;
    const defH = Number(opts.defaultH) || slotCfg.maxH || 24;
    const pal = opts.palette || null;
    const slotKey = opts.slotKey || '';

    const overlayGrids = (items, emp) => {
      const valid = items.filter(it => it.grid && it.grid.length && it.grid[0] && it.grid[0].length);
      if (!valid.length) return { grid: [], offX: 0, offY: 0 };
      if (valid.length === 1) return { grid: valid[0].grid, offX: valid[0].dx || 0, offY: valid[0].dy || 0 };
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const it of valid) {
        const gh = it.grid.length, gw = it.grid[0].length;
        if (it.dx < minX) minX = it.dx;
        if (it.dy < minY) minY = it.dy;
        if (it.dx + gw > maxX) maxX = it.dx + gw;
        if (it.dy + gh > maxY) maxY = it.dy + gh;
      }
      const outW = Math.max(1, maxX - minX), outH = Math.max(1, maxY - minY);
      const mat = Array.from({ length: outH }, () => new Array(outW).fill(emp));
      for (const it of valid) {
        for (let r = 0; r < it.grid.length; r++) {
          const row = it.grid[r];
          for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch && ch !== emp && ch !== ' ') mat[r + it.dy - minY][c + it.dx - minX] = ch;
          }
        }
      }
      return { grid: mat.map(r => r.join('')), offX: minX, offY: minY };
    };

    const rasterOne = (sub) => {
      if (!sub || typeof sub !== 'object') return { grid: [], offX: 0, offY: 0 };
      let baseG = [];
      if (Array.isArray(sub.primitives) && sub.primitives.length && typeof Engine.rasterizePrimitivesToGrid === 'function') {
        const pw = Number(sub.w) || Number(spec.w) || defW;
        const ph = Number(sub.h) || Number(spec.h) || defH;
        const safePrims = sanitizePrimitivesList(sub.primitives, pal, slotKey);
        baseG = Engine.rasterizePrimitivesToGrid(pw, ph, safePrims, { matrix: false, mirrorX: Boolean(sub.mirrorX) });
        const hasCutout = safePrims.some(pr => pr && (pr.color === '.' || pr.erase === true || pr.op === 'cut' || pr.op === 'carve'));
        const hasBulkShape = safePrims.some(pr => pr && /^(poly|polygon|rotellipse|rotated_ellipse|ellipse|circle)$/i.test(String(pr.op || '')));
        const isAiry = (spec.rimStyle === 'none' || spec.blendMode === 'add');
        if (typeof Engine.cleanupVectorGrid === 'function' && sub.cleanup !== false) {
          baseG = Engine.cleanupVectorGrid(baseG, {
            fillPinholes: !hasCutout,
            removeOrphans: !isAiry,
            pruneSpurs: hasBulkShape && !hasCutout && !isAiry
          });
        }
      }
      const rawY = extractSlotRows(sub);
      const yG = rawY.length ? compileYDeltaSlot(rawY, emptyChar, Number(sub.w) || 0) : [];
      if (baseG.length && yG.length) {
        return overlayGrids([{ grid: baseG, dx: 0, dy: 0 }, { grid: yG, dx: Math.round(Number(sub.yDx) || 0), dy: Math.round(Number(sub.yDy) || 0) }], emptyChar);
      }
      return { grid: baseG.length ? baseG : yG, offX: 0, offY: 0 };
    };

    if (Array.isArray(spec.subShapes) && spec.subShapes.length) {
      const layers = [];
      const selfRes = rasterOne(spec);
      if (selfRes.grid.length) layers.push({ grid: selfRes.grid, dx: selfRes.offX, dy: selfRes.offY });
      for (const sub of spec.subShapes) {
        const res = rasterOne(sub);
        if (res.grid.length) layers.push({ grid: res.grid, dx: Math.round(Number(sub.dx) || 0) + res.offX, dy: Math.round(Number(sub.dy) || 0) + res.offY });
      }
      const merged = overlayGrids(layers, emptyChar);
      return { grid: normalizeSemanticGridChars(merged.grid, emptyChar), offX: merged.offX, offY: merged.offY };
    }
    const one = rasterOne(spec);
    return { grid: normalizeSemanticGridChars(one.grid, emptyChar), offX: one.offX, offY: one.offY };
  }

  function compileSlotGridComposite(spec, slotCfg, emptyChar = '.', opts = {}) {
    return compileSlotGridWithOrigin(spec, slotCfg, emptyChar, opts).grid;
  }

  /**
   * 通用 CQ 方向光自动 4 阶着色器（纯几何拓扑，零题材绑定）
   * - 仅对未手写明暗阶的平涂材质通道自动注入顶部迎光高光(hi)与底部/左侧背光暗面(dark)
   * - 100% 保留画师手动点绘的 H/G/T/S/A/W/K 高光与纹饰
   */
  function applyDirectionalAutoShade(grid, opts = {}) {
    if (!Array.isArray(grid) || !grid.length) return grid;
    const emp = opts.emptyChar || '.';
    const mode = opts.mode; // true | false | 'auto'
    if (mode === false) return grid;

    const gh = grid.length, gw = grid[0] ? grid[0].length : 0;
    if (gw < 2 || gh < 2) return grid;

    const chanStats = new Map();
    for (const chCfg of SHADE_CHANNELS) {
      let midCnt = 0, detailCnt = 0, minR = gh, maxR = -1;
      for (let r = 0; r < gh; r++) {
        for (let c = 0; c < gw; c++) {
          const ch = grid[r][c];
          if (ch === chCfg.mid) {
            midCnt++;
            if (r < minR) minR = r;
            if (r > maxR) maxR = r;
          } else if (ch === chCfg.hi || ch === chCfg.dark) {
            detailCnt++;
            if (r < minR) minR = r;
            if (r > maxR) maxR = r;
          }
        }
      }
      const shouldShade = (mode === 'force' && midCnt >= 4) || (midCnt >= 4 && detailCnt <= 1);
      if (shouldShade) {
        chanStats.set(chCfg.mid, { cfg: chCfg, minR, maxR, spanR: Math.max(1, maxR - minR + 1) });
      }
    }
    if (!chanStats.size) return grid;

    const out = grid.map(r => r.split(''));
    const get = (r, c) => (r >= 0 && r < gh && c >= 0 && c < gw) ? grid[r][c] : emp;

    for (let r = 0; r < gh; r++) {
      for (let c = 0; c < gw; c++) {
        const ch = grid[r][c];
        const st = chanStats.get(ch);
        if (!st) continue;
        const { cfg, minR, spanR } = st;
        const relY = (r - minR) / spanR;
        const isSame = (tok) => tok === cfg.mid || tok === cfg.hi || tok === cfg.dark;

        const upEmpty = !isSame(get(r - 1, c));
        const downEmpty = !isSame(get(r + 1, c));
        const leftEmpty = !isSame(get(r, c - 1));
        const rightSame = isSame(get(r, c + 1));
        const downSame = isSame(get(r + 1, c));

        // 1) 顶部迎光弧（CQ 招牌顶光：偏右上照亮，避开最左背光角）
        if (relY <= 0.42 && downSame && (upEmpty || (!isSame(get(r - 2, c)) && rightSame)) && !(leftEmpty && !rightSame)) {
          out[r][c] = cfg.hi;
        }
        // 2) 底部厚度阴影 & 左侧 3/4 背光转折面
        else if ((downEmpty && relY >= 0.45) || (leftEmpty && relY >= 0.30 && !upEmpty)) {
          out[r][c] = cfg.dark;
        }
      }
    }
    return out.map(r => r.join(''));
  }

  /**
   * CQ 智能描边器（支持 rimStyle: 'cq_selout' | 'hard' | 'none'，100% 兼容旧 autoRim）
   * - cq_selout: 4 邻域材质感知柔边；顶部迎光亮沿自动降暗为柔和过渡色，绝不勒死金发/亮冠高光
   */
  function applySmartCqRim(grid, slotKey, spec, emptyChar = '.') {
    if (!Array.isArray(grid) || !grid.length) return { grid, padShift: 0, style: 'none' };
    const rawStyle = spec && spec.rimStyle ? String(spec.rimStyle).trim().toLowerCase() : '';
    const legacyRim = spec && spec.autoRim;

    let style = rawStyle;
    if (!style) {
      if (legacyRim === true) style = 'cq_selout';
      else if (typeof legacyRim === 'string' && legacyRim.length === 1 && legacyRim !== emptyChar) style = 'fixed:' + legacyRim;
      else return { grid, padShift: 0, style: 'none' };
    }
    if (style === 'none' || style === 'off') return { grid, padShift: 0, style: 'none' };

    const gh0 = grid.length, gw0 = grid[0] ? grid[0].length : 0;
    const padH = gh0 + 2, padW = gw0 + 2;
    const mat = Array.from({ length: padH }, () => new Array(padW).fill(emptyChar));
    for (let r = 0; r < gh0; r++) {
      for (let c = 0; c < gw0; c++) mat[r + 1][c + 1] = grid[r][c] || emptyChar;
    }

    const fixedCh = style.startsWith('fixed:') ? style.slice(6) : (style === 'hard' ? 'K' : null);
    const rimOps = [];
    const isLightAirySlot = (slotKey === 'hair_front' || slotKey === 'hair_back' || slotKey === 'headwear');

    for (let r = 0; r < padH; r++) {
      for (let c = 0; c < padW; c++) {
        if (mat[r][c] !== emptyChar) continue;
        const down = (r + 1 < padH) ? mat[r + 1][c] : emptyChar;
        const up = (r - 1 >= 0) ? mat[r - 1][c] : emptyChar;
        const left = (c - 1 >= 0) ? mat[r][c - 1] : emptyChar;
        const right = (c + 1 < padW) ? mat[r][c + 1] : emptyChar;
        const nbrs = [down, up, left, right].filter(ch => ch !== emptyChar);
        if (!nbrs.length) continue;

        if (fixedCh) {
          rimOps.push([r, c, fixedCh]);
          continue;
        }
        const refCh = (down !== emptyChar) ? down : (up !== emptyChar ? up : nbrs[0]);
        const isPureTopEdge = (down !== emptyChar && up === emptyChar && left === emptyChar && right === emptyChar);
        const isPureBotEdge = (up !== emptyChar && down === emptyChar && left === emptyChar && right === emptyChar);
        const relY = r / Math.max(1, padH - 1);

        if (isPureTopEdge && relY <= 0.30 && isLightAirySlot && TOKEN_TO_TOP_SOFT_RIM[refCh]) {
          rimOps.push([r, c, TOKEN_TO_TOP_SOFT_RIM[refCh]]);
        } else if (slotKey === 'hair_front' && isPureBotEdge && relY >= 0.42 && relY <= 0.85 && (up === 'h' || up === 'H' || up === 'd')) {
          rimOps.push([r, c, 'd']);
        } else {
          rimOps.push([r, c, TOKEN_TO_RIM[refCh] || 'K']);
        }
      }
    }
    for (const [r, c, ch] of rimOps) mat[r][c] = ch;
    return { grid: mat.map(row => row.join('')), padShift: 1, style };
  }

  /**
   * 跨层接触阴影（Cross-Layer AO · 100% 几何物理通用，零题材耦合）
   * 1) headwear 下缘 -> 投射 1px 暗影至 hair_front 与 head_base（严格避开眼区）
   * 2) head_base 下颌 -> 投射 1px 暗影至 torso 领口顶部
   */
  /**
   * v3.5 确定性零 Token 装配兜底器（单轮直出护航）：
   * 1) 非全盔 headwear 防悬空吸附（严格锁死不超过额线 hy0+2，绝不压眼）
   * 2) 露脸防秃鬓角兜底（脸颊两侧全空时自动补齐 3/4 柔和鬓角）
   */
  function autoFixCqAssembly(rig, emptyChar = '.') {
    if (!rig || !Array.isArray(rig.layers)) return [];
    const fixes = [];
    const wm = Engine.resolveWorldTransforms(rig);
    const byId = new Map(rig.layers.filter(l => l && l.visible !== false).map(l => [l.id, l]));
    const headL = byId.get('head_base');
    if (!headL) return fixes;
    const wHead = wm.get(headL.id);
    if (!wHead) return fixes;
    const hx0 = Math.round(wHead.mat[4]), hy0 = Math.round(wHead.mat[5]);

    const hwL = byId.get('headwear');
    const hfL = byId.get('hair_front');
    if (hwL && !hwL.coverFace && Array.isArray(hwL.grid) && hwL.grid.length) {
      const wHw = wm.get(hwL.id);
      if (wHw) {
        const hwY0 = Math.round(wHw.mat[5]);
        let hwMaxY = -Infinity;
        for (let r = hwL.grid.length - 1; r >= 0; r--) {
          if (String(hwL.grid[r] || '').replaceAll(emptyChar, '').trim().length > 0) {
            hwMaxY = hwY0 + r;
            break;
          }
        }
        let crownTopY = hy0;
        if (hfL && Array.isArray(hfL.grid) && hfL.grid.length) {
          const wHf = wm.get(hfL.id);
          if (wHf) crownTopY = Math.min(crownTopY, Math.round(wHf.mat[5]));
        }
        const gap = crownTopY - hwMaxY;
        const maxSafeDrop = Math.max(0, (hy0 + 2) - hwMaxY);
        const dropPx = Math.min(gap - 1, maxSafeDrop);
        if (Number.isFinite(gap) && gap > 1 && gap <= 6 && dropPx > 0) {
          hwL.y = (Number(hwL.y) || 0) + dropPx;
          fixes.push(`headwear 自动下拉 ${dropPx}px 贴合头顶`);
        }
      }
    }

    const hasMask = Boolean(byId.get('face_mask'));
    const hasFullHelm = Boolean(hwL && hwL.coverFace);
    if (!hasMask && !hasFullHelm) {
      const wm2 = Engine.resolveWorldTransforms(rig);
      const countZone = (wxMin, wxMax, wyMin, wyMax) => {
        let cnt = 0;
        for (const lid of ['hair_front', 'hair_back', 'headwear']) {
          const L = byId.get(lid);
          if (!L || !Array.isArray(L.grid) || !L.grid.length) continue;
          const wt = wm2.get(L.id); if (!wt) continue;
          const lx0 = Math.round(wt.mat[4]), ly0 = Math.round(wt.mat[5]);
          for (let r = 0; r < L.grid.length; r++) {
            const wy = ly0 + r;
            if (wy < wyMin || wy > wyMax) continue;
            const row = L.grid[r];
            for (let c = 0; c < row.length; c++) {
              const wx = lx0 + c;
              if (wx >= wxMin && wx <= wxMax && row[c] && row[c] !== emptyChar && row[c] !== ' ') cnt++;
            }
          }
        }
        return cnt;
      };
      const leftPx = countZone(hx0 - 1, hx0, hy0 + 1, hy0 + 5);
      const rightPx = countZone(hx0 + 11, hx0 + 12, hy0 + 1, hy0 + 4);
      if (leftPx === 0 && rightPx === 0) {
        const sideburnPts = [
          [31, 34, 'h'], [32, 34, 'h'],
          [31, 35, 'h'], [32, 35, 'd'],
          [31, 36, 'd'], [32, 36, 'd'],
          [31, 37, 'd'], [32, 37, 'u'],
          [31, 38, 'u'],
          [43, 34, 'h'], [44, 34, 'h'],
          [43, 35, 'h'], [44, 35, 'd'],
          [43, 36, 'd'], [44, 36, 'u'],
          [43, 37, 'u']
        ];
        const canMergeIntoHf = Boolean(hfL && hfL.attachSocket === 'origin70' && (Number(hfL.pivotX) || 0) === 0 && (Number(hfL.pivotY) || 0) === 0);
        if (!canMergeIntoHf) {
          const g = Array.from({ length: 6 }, () => new Array(14).fill(emptyChar));
          for (const [x70, y70, ch] of sideburnPts) {
            const r = y70 - 34, c = x70 - 31;
            if (r >= 0 && r < 6 && c >= 0 && c < 14) g[r][c] = ch;
          }
          rig.layers.push({
            id: hfL ? 'hair_sideburns' : 'hair_front', name: '头部前层·自动鬓角', boneRole: 'hair',
            parentId: 'head_base', attachSocket: 'origin70', x: 31, y: 34,
            angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0, zIndex: 40,
            blendMode: 'normal', skipOutline: false, rimStyle: 'cq_selout',
            flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
            grid: g.map(row => row.join(''))
          });
        } else {
          const ox = Math.round(Number(hfL.x) || 0), oy = Math.round(Number(hfL.y) || 0);
          const gw = hfL.grid[0]?.length || 0, gh = hfL.grid.length;
          const minX = Math.min(ox, 31), minY = Math.min(oy, 34);
          const maxX = Math.max(ox + gw - 1, 44), maxY = Math.max(oy + gh - 1, 39);
          const mat = Array.from({ length: maxY - minY + 1 }, () => new Array(maxX - minX + 1).fill(emptyChar));
          for (let r = 0; r < gh; r++) {
            for (let c = 0; c < gw; c++) {
              const ch = hfL.grid[r][c];
              if (ch && ch !== emptyChar) mat[oy - minY + r][ox - minX + c] = ch;
            }
          }
          for (const [x70, y70, ch] of sideburnPts) {
            const rr = y70 - minY, cc = x70 - minX;
            if (mat[rr] && mat[rr][cc] === emptyChar) mat[rr][cc] = ch;
          }
          hfL.x = minX; hfL.y = minY;
          hfL.grid = mat.map(row => row.join(''));
        }
        fixes.push('露脸角色脸颊两侧无发丝，已自动补齐 3/4 鬓角包裹');
      }
    }
    return fixes;
  }

  function applyCrossLayerAO(rig, emptyChar = '.') {
    if (!rig || !Array.isArray(rig.layers)) return 0;
    const wm = Engine.resolveWorldTransforms(rig);
    const byId = new Map(rig.layers.filter(l => l && l.visible !== false).map(l => [l.id, l]));

    const headL = byId.get('head_base');
    const wHead = headL ? wm.get(headL.id) : null;
    const hx0 = wHead ? Math.round(wHead.mat[4]) : 32;
    const hy0 = wHead ? Math.round(wHead.mat[5]) : 34;
    const isEyeWorld = (wx, wy) => (wy >= hy0 + 2 && wy <= hy0 + 4) && ((wx >= hx0 + 1 && wx <= hx0 + 3) || (wx >= hx0 + 9 && wx <= hx0 + 10));

    let shadedCount = 0;
    const castDownwardShadow = (casterId, receiverIds) => {
      const caster = byId.get(casterId);
      if (!caster || !Array.isArray(caster.grid) || !caster.grid.length) return;
      const wCast = wm.get(caster.id);
      if (!wCast) return;
      const cx0 = Math.round(wCast.mat[4]), cy0 = Math.round(wCast.mat[5]);

      const shadowPts = [];
      for (let r = 0; r < caster.grid.length; r++) {
        const row = caster.grid[r];
        for (let c = 0; c < row.length; c++) {
          const ch = row[c];
          if (!ch || ch === emptyChar || ch === ' ') continue;
          const belowSame = (r + 1 < caster.grid.length) && caster.grid[r + 1][c] && caster.grid[r + 1][c] !== emptyChar;
          if (!belowSame) shadowPts.push([cx0 + c, cy0 + r + 1]);
        }
      }
      if (!shadowPts.length) return;

      for (const rid of receiverIds) {
        const recv = byId.get(rid);
        if (!recv || !Array.isArray(recv.grid) || !recv.grid.length) continue;
        const wRecv = wm.get(recv.id);
        if (!wRecv) continue;
        const rx0 = Math.round(wRecv.mat[4]), ry0 = Math.round(wRecv.mat[5]);
        const isMat = Array.isArray(recv.grid[0]);
        const mat = recv.grid.map(s => (typeof s === 'string' ? s.split('') : s.slice()));
        let touched = false;
        for (const [wx, wy] of shadowPts) {
          if (rid === 'head_base' && isEyeWorld(wx, wy)) continue;
          const rr = wy - ry0, rc = wx - rx0;
          if (rr < 0 || rr >= mat.length || rc < 0 || rc >= mat[rr].length) continue;
          const cur = mat[rr][rc];
          const next = AO_STEP_DOWN[cur];
          if (next && next !== cur) {
            mat[rr][rc] = next;
            touched = true;
            shadedCount++;
          }
        }
        if (touched) recv.grid = mat.map(row => (isMat ? row : row.join('')));
      }
    };

    if (!byId.get('headwear')?.coverFace) castDownwardShadow('headwear', ['hair_front', 'head_base']);
    castDownwardShadow('head_base', ['torso']);
    return shadedCount;
  }

  function decompileIsolatedTextToRig(input, ruleProfile, opts = {}) {
    const rp = createRuleProfile(ruleProfile);
    const warnings = [];
    let parsed = null;

    if (typeof input === 'string') {
      const clean = input.replace(RE_THINK, '').replace(/^```(?:json|javascript|js|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
      if (clean.includes('{') && !clean.startsWith('@MVU_ISOLATED_REF_V1') && !clean.startsWith('=== [SLOT:')) {
        parsed = parseLlmJsonSafe(clean);
      } else {
        parsed = parseIsolatedText(clean);
      }
    } else if (input && typeof input === 'object') {
      parsed = input;
    } else {
      throw new Error('不支持的反编译输入类型');
    }

    // Branch A: MVU_ISOLATED_REF_V1 (round-trip from forward translator)
    if (parsed.schema === 'MVU_ISOLATED_REF_V1' || Array.isArray(parsed.parts)) {
      const { palette, mvuPalette } = buildPaletteFromColors(parsed.colors || {}, rp, opts);
      const idSet = new Set(parsed.parts.map(p => p.id));
      const roleMap = { head_base: 'head', headwear: 'accessory', hair_front: 'hair', hair_back: 'hair', torso: 'body', legs: 'leg', acc_back: 'cape', accessory: 'accessory' };
      const layers = parsed.parts.map((pt, idx) => {
        const slotCfg = rp.slots[pt.slot] || rp.slots.accessory;
        const grid = (Array.isArray(pt.yRows) && pt.yRows.length)
          ? compileYDeltaSlot(pt.yRows, rp.alphabet.empty, pt.width || 0)
          : compileYDeltaSlot(pt.grid || [], rp.alphabet.empty, pt.width || 0);
        const validParent = (pt.parentId && idSet.has(pt.parentId)) ? pt.parentId : null;
        const layerObj = {
          id: pt.id || `${pt.slot}_${idx}`,
          name: pt.name || `${slotCfg.label}·反编译`,
          boneRole: roleMap[pt.slot] || 'accessory',
          parentId: validParent,
          x: Number(pt.x) || 0, y: Number(pt.y) || 0,
          angle: 0, scaleX: 1, scaleY: 1,
          pivotX: Array.isArray(pt.pivot) ? Number(pt.pivot[0]) : 0.5,
          pivotY: Array.isArray(pt.pivot) ? Number(pt.pivot[1]) : 0.5,
          zIndex: typeof pt.zIndex === 'number' ? pt.zIndex : (slotCfg.zIndex || idx * 10),
          flipX: Boolean(pt.flipX), flipY: Boolean(pt.flipY), opacity: 1, visible: true, locked: false,
          grid
        };
        if (validParent && pt.attachSocket && pt.attachSocket !== 'root' && !String(pt.attachSocket).includes('.')) {
          layerObj.attachSocket = pt.attachSocket;
        }
        return layerObj;
      });
      const draft = {
        id: 'dec_' + Date.now().toString(36),
        name: parsed.name || '反编译角色',
        stageW: Number(parsed.stageW) || 32, stageH: Number(parsed.stageH) || 32,
        outlineMode: 'none', outlineRatio: 0.20,
        palette, mvuPalette: mvuPalette || undefined, layers
      };
      const bounds = Engine.computeRigBounds(draft);
      const outOfBounds = !bounds.empty && (bounds.minX < 0 || bounds.minY < 0 || bounds.maxX > draft.stageW || bounds.maxY > draft.stageH);
      const finalDraft = (opts.autoFit === true || outOfBounds)
        ? Engine.autoFitRigStage(draft, { minW: draft.stageW, minH: draft.stageH, padX: 2, padTop: 2, padBottom: 1 })
        : draft;
      const rig = Engine.normalizeRig(finalDraft);
      return { rig, schema: 'MVU_ISOLATED_REF_V1', warnings, stats: { layerCount: rig.layers.length, stageW: rig.stageW, stageH: rig.stageH } };
    }

    // Branch B: Pure Universal 1D Blueprint (仅基于中性裸脸底模装配 customParts，零预设服装/发型污染)
    if (parsed.schema === 'MVU_CHAR_BLUEPRINT_V6_HYBRID' || parsed.schema === 'MVU_UNIVERSAL_1D_V3' || parsed.customParts || parsed.slots) {
      const lib = opts.rigLib || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB : null);
      if (!lib || typeof lib.buildHumanRig !== 'function') throw new Error('编译 1D 蓝图需要 MVU_CHARACTER_RIG_LIB');
      const sl = parsed.slots || {};
      const col = parsed.colors || {};
      const baseRig = lib.buildHumanRig({
        headBase: sl.headBase || 'female',
        faceSlot: sl.face || 'smile',
        garbSlot: sl.body || sl.garb || 'neutral',
        hairSlot: 'none',
        headSlot: sl.headwear && String(sl.headwear).startsWith('cpart:') ? sl.headwear : 'none',
        backSlot: sl.back && String(sl.back).startsWith('cpart:') ? sl.back : 'none',
        handSlot: 'none',
        poseState: sl.pose || 'stand',
        blushMode: col.blush === 'none' ? 'none' : 'auto'
      }, null, null, 'NEUTRAL', {
        fallbackSilhouette: false,
        customColors: {
          hair: col.hair, eye: col.eye, skin: col.skin, blush: col.blush,
          garbMain: col.garb || col.garbMain, garbTrim: col.trim || col.garbTrim, accent: col.accent, metal: col.metal
        }
      });

      const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
      const rootUnified32 = String(parsed.coordSpace || '').toLowerCase() === 'unified32';
      const customParts = (parsed.customParts && typeof parsed.customParts === 'object') ? parsed.customParts : {};
      for (const [slotKey, spec] of Object.entries(customParts)) {
        if (!slotKey || slotKey.startsWith('_') || BLOCKED_KEYS.has(slotKey) || !spec || typeof spec !== 'object') continue;
        const slotCfg = rp.slots[slotKey] || rp.slots.accessory;

        const hasPrimitives = Boolean(
          (Array.isArray(spec.primitives) && spec.primitives.length) ||
          (Array.isArray(spec.subShapes) && spec.subShapes.some(s => Array.isArray(s?.primitives) && s.primitives.length))
        );
        const hasRows = extractSlotRows(spec).length > 0 || Boolean(Array.isArray(spec.subShapes) && spec.subShapes.some(s => extractSlotRows(s).length > 0));
        if (!hasPrimitives && !hasRows) continue;

        const rawRows = extractSlotRows(spec);
        const isFullCanvasYRows = !spec.anchor && !hasPrimitives && rawRows.length >= 20;
        const useUnified32 = (String(spec.coordSpace || '').toLowerCase() === 'unified32') || (rootUnified32 && (hasPrimitives || isFullCanvasYRows));
        const comp = compileSlotGridWithOrigin(spec, slotCfg, rp.alphabet.empty, {
          defaultW: useUnified32 ? UNIFIED_32_ORIGIN.w : undefined,
          defaultH: useUnified32 ? UNIFIED_32_ORIGIN.h : undefined,
          palette: baseRig.palette,
          slotKey
        });
        let grid = comp.grid;
        if (!grid.length) { warnings.push(`槽位 ${slotKey} 像素为空，已跳过`); continue; }

        let trimOffX = 0, trimOffY = 0;
        const hasExplicitCoord = (spec.ox !== undefined || spec.oy !== undefined || spec.x !== undefined || spec.y !== undefined);
        if ((useUnified32 || !hasExplicitCoord) && typeof Engine.trimGrid === 'function') {
          const tr0 = Engine.trimGrid(grid);
          if (tr0.empty) continue;
          if (tr0.grid && tr0.grid.length) {
            grid = tr0.grid;
            trimOffX = tr0.offsetX;
            trimOffY = tr0.offsetY;
          }
        }

        grid = applyDirectionalAutoShade(grid, {
          emptyChar: rp.alphabet.empty,
          mode: spec.autoShade === false ? false : (spec.autoShade === 'force' ? 'force' : 'auto')
        });

        const roleMap = { headwear: 'accessory', face_mask: 'accessory', hair_front: 'hair', hair_back: 'hair', acc_back: 'cape', prop_front: 'weapon', companion: 'prop', accessory: 'accessory', torso: 'body', legs: 'leg' };
        const gridW = grid[0] ? grid[0].length : 0;
        const gridH = grid.length;

        let oxVal, oyVal, anchorUsed = null;
        if (useUnified32 && !hasExplicitCoord) {
          oxVal = UNIFIED_32_ORIGIN.ox + comp.offX + trimOffX + (Number(spec.dx) || 0);
          oyVal = UNIFIED_32_ORIGIN.oy + comp.offY + trimOffY + (Number(spec.dy) || 0);
          anchorUsed = String(spec.anchor || '').trim().toLowerCase() || 'unified32';
        } else {
          const resolvedPos = resolveAnchorOrigin(slotKey, spec, gridW, gridH, slotCfg, grid, rp.alphabet.empty);
          oxVal = resolvedPos.oxVal;
          oyVal = resolvedPos.oyVal;
          anchorUsed = resolvedPos.anchorUsed;
        }

        const isCoverFace = Boolean(
          spec.coverFace === true ||
          spec.eyeSafe === false ||
          slotKey === 'face_mask' ||
          anchorUsed === 'head_full' ||
          anchorUsed === 'face_mask'
        );

        // v3.2 智能描边（支持 rimStyle: 'cq_selout'|'hard'|'none'，兼容旧 autoRim，自动补偿 -1,-1 坐标零漂移）
        const rimRes = applySmartCqRim(grid, slotKey, spec, rp.alphabet.empty);
        if (rimRes.padShift > 0) {
          grid = rimRes.grid;
          oxVal -= rimRes.padShift;
          oyVal -= rimRes.padShift;
        }

        // v3.3 眼区保护：仅对非蒙面/非全盔的 hair_front 与 headwear 保护真实眼瞳区 (y=37..38)，允许帽檐紧贴眉线 y=35..36
        if (!isCoverFace && (slotKey === 'hair_front' || slotKey === 'headwear')) {
          grid = grid.map((rowStr, r) => {
            const wy = oyVal + r;
            if (wy < 37 || wy > 38) return rowStr;
            const arr = rowStr.split('');
            for (let c = 0; c < arr.length; c++) {
              const wx = oxVal + c;
              if ((wx >= 33 && wx <= 35) || (wx >= 41 && wx <= 42)) arr[c] = rp.alphabet.empty;
            }
            return arr.join('');
          });
        }

        if (slotKey === 'torso') {
          const oldTorso = baseRig.layers.find(l => l.id === 'torso');
          const torsoSocks = {
            origin70: { x: -oxVal, y: -oyVal },
            neck: { x: 38 - oxVal, y: 42 - oyVal },
            back: { x: 38 - oxVal, y: 46 - oyVal }
          };
          if (oldTorso) {
            oldTorso.name = spec.name || (slotCfg.label + '·1D');
            oldTorso.grid = grid;
            oldTorso.sockets = torsoSocks;
            if (spec.blendMode) oldTorso.blendMode = spec.blendMode;
            if (spec.skipOutline !== undefined) oldTorso.skipOutline = Boolean(spec.skipOutline);
            if (spec.rimStyle) oldTorso.rimStyle = String(spec.rimStyle);
          } else {
            baseRig.layers.push({
              id: 'torso', name: spec.name || (slotCfg.label + '·1D'), boneRole: 'body',
              parentId: null, x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
              zIndex: typeof spec.zIndex === 'number' ? spec.zIndex : (slotCfg.zIndex || 20),
              sockets: torsoSocks,
              blendMode: spec.blendMode || 'normal', skipOutline: Boolean(spec.skipOutline),
              rimStyle: spec.rimStyle ? String(spec.rimStyle) : undefined,
              flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid
            });
          }
          continue;
        }

        const replaceableSlots = new Set(['headwear', 'face_mask', 'acc_back', 'prop_front', 'companion', 'accessory', 'hair_front', 'hair_back', 'head_base', 'legs']);
        if (replaceableSlots.has(slotKey)) {
          baseRig.layers = baseRig.layers.filter(l => l.id !== slotKey);
        }

        const socketSpec = String(spec.socket || slotCfg.socket || 'torso.origin70');
        const [parentId, sockName] = socketSpec.includes('.') ? socketSpec.split('.') : ['torso', socketSpec];
        const hasParent = parentId !== 'root' && baseRig.layers.some(l => l.id === parentId);

        const layerObj = {
          id: spec.id || slotKey,
          name: spec.name || (slotCfg.label + '·1D编译'),
          boneRole: roleMap[slotKey] || 'accessory',
          parentId: hasParent ? parentId : null,
          x: oxVal,
          y: oyVal,
          angle: Number(spec.angle) || 0,
          scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
          zIndex: typeof spec.zIndex === 'number' ? spec.zIndex : (slotCfg.zIndex || 45),
          blendMode: spec.blendMode || 'normal',
          skipOutline: Boolean(spec.skipOutline || rimRes.style === 'none'),
          rimStyle: rimRes.style,
          coverFace: isCoverFace,
          flipX: Boolean(spec.flipX), flipY: Boolean(spec.flipY), opacity: 1, visible: true, locked: false,
          grid
        };
        if (hasParent && sockName && sockName !== 'root') layerObj.attachSocket = sockName;
        if (slotKey === 'head_base') {
          layerObj.sockets = { origin70: { x: -oxVal, y: -oyVal } };
        }

        // v2.4 全独立单槽调色板覆写：任意槽位可独立声明 colors / colorsOverride，零跨槽撞色
        const slotCols = (spec.colors && typeof spec.colors === 'object')
          ? spec.colors
          : ((spec.colorsOverride && typeof spec.colorsOverride === 'object') ? spec.colorsOverride : null);
        if (slotCols) {
          const ov = {};
          const mapChan = (hex, keys) => {
            if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return;
            const r = Engine.deriveCQRamp(hex, { hueShiftHi: 10, hueShiftLo: 15 });
            ov[keys[0]] = r.hi; ov[keys[1]] = r.mid; ov[keys[2]] = r.dark; ov[keys[3]] = r.selout;
          };
          mapChan(slotCols.hair,   ['H', 'h', 'd', 'u']);
          mapChan(slotCols.garb || slotCols.garbMain, ['G', 'g', 'c', 'b']);
          mapChan(slotCols.trim || slotCols.garbTrim, ['T', 't', 'r', 'x']);
          mapChan(slotCols.metal,  ['S', 'M', 'D', 'O']);
          mapChan(slotCols.accent, ['A', 'a', 'v', 'z']);
          if (slotCols.eye && typeof slotCols.eye === 'string' && slotCols.eye.startsWith('#')) {
            const er = Engine.deriveCQRamp(slotCols.eye);
            ov.e = er.mid; ov.q = er.dark;
          }
          if (Object.keys(ov).length > 0) layerObj.paletteOverride = ov;
        }

        baseRig.layers.push(layerObj);
      }

      baseRig.name = parsed.name || baseRig.name;
      baseRig.id = 'v6h_' + Date.now().toString(36);
      baseRig.layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      autoFixCqAssembly(baseRig, rp.alphabet.empty);
      baseRig.layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      if (parsed.enableAO !== false) applyCrossLayerAO(baseRig, rp.alphabet.empty);
      const rig = Engine.normalizeRig(Engine.autoFitRigStage(baseRig, { minW: 32, minH: 32, padX: 2, padTop: 2, padBottom: 2 }));
      return { rig, schema: 'MVU_CHAR_BLUEPRINT_V6_HYBRID', warnings, stats: { layerCount: rig.layers.length, stageW: rig.stageW, stageH: rig.stageH } };
    }

    throw new Error('未识别的反编译格式：需为 MVU_ISOLATED_REF_V1 或 MVU_CHAR_BLUEPRINT_V6_HYBRID');
  }

  /**
   * 纯函数 CQ 美学 Linter & 可选确定性自动修复器 (Zero-DOM):
   * 检测 1) 死黑 #000000 2) 孤立 1x1 噪点 3) headwear 遮挡眼区 4) 槽位尺寸红线/空层
   */
  function lintCqRig(rig, opts = {}) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const autoFix = o.autoFix !== false;
    const rp = createRuleProfile(o.ruleProfile);
    const errors = [], warnings = [], fixes = [];
    if (!rig || !Array.isArray(rig.layers)) {
      return { ok: false, score: 0, errors: ['无效的 Rig 对象'], warnings, fixes, summary: '校验失败' };
    }

    const isNearPureBlack = (hex) => {
      if (typeof hex !== 'string' || !hex.startsWith('#')) return false;
      const [r, g, b] = Engine.hexToRGBA(hex);
      return r <= 12 && g <= 12 && b <= 12;
    };

    // 1) 死黑拦截（全局 palette + 单层 paletteOverride）
    if (rig.palette && typeof rig.palette === 'object') {
      for (const [k, v] of Object.entries(rig.palette)) {
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (isNearPureBlack(hx)) {
          if (autoFix) {
            if (typeof v === 'string') rig.palette[k] = '#332233';
            else v.hex = '#332233';
            fixes.push(`色板 [${k}] 死黑 ${hx} 已自动替换为 CQ 暖深墨 #332233`);
          } else {
            warnings.push(`色板 [${k}] 使用了禁用的死黑 ${hx}`);
          }
        }
      }
    }
    for (const L of rig.layers) {
      if (!L || !L.paletteOverride || typeof L.paletteOverride !== 'object') continue;
      for (const [k, hx] of Object.entries(L.paletteOverride)) {
        if (isNearPureBlack(hx)) {
          if (autoFix) {
            L.paletteOverride[k] = '#332233';
            fixes.push(`图层 ${L.id} 覆写色 [${k}] 死黑 ${hx} 已替换为 CQ 暖深墨 #332233`);
          } else {
            warnings.push(`图层 ${L.id} 覆写色 [${k}] 使用了禁用的死黑 ${hx}`);
          }
        }
      }
    }

    // 2) 逐层检查：空层、尺寸红线、孤立 1x1 噪点
    const protectNoiseSlots = new Set(['head_base', 'head']);
    for (const L of rig.layers) {
      if (!L || L.visible === false || !Array.isArray(L.grid) || !L.grid.length) {
        warnings.push(`图层 ${L ? L.id : '?'} 为空`);
        continue;
      }
      const slot = inferSemanticSlot(L);
      const slotCfg = rp.slots[slot];
      const gh = L.grid.length, gw = L.grid[0] ? L.grid[0].length : 0;
      if (slotCfg && (gw > slotCfg.maxW + 6 || gh > slotCfg.maxH + 6)) {
        warnings.push(`槽位 ${slot} (${gw}×${gh}) 超出协议建议红线 (${slotCfg.maxW}×${slotCfg.maxH})`);
      }

      // 8-邻域孤立 1x1 噪点检测（跳过裸脸与水泡类刻意浮空光点）
      const skipNoise = protectNoiseSlots.has(L.id) || L.blendMode === 'add' || L.rimStyle === 'none' || /bubble|spark|halo|mote|star|banner|flag|wing|星|旗|光|焰/i.test(String(L.name || L.id || ''));
      if (!skipNoise && gw >= 3 && gh >= 3) {
        const matrixMode = Array.isArray(L.grid[0]);
        const isOpaque = (r, c) => {
          if (r < 0 || r >= gh || c < 0 || c >= gw) return false;
          const v = L.grid[r][c];
          return Boolean(v && v !== '.' && v !== ' ');
        };
        let removed = 0;
        const dirs8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
        const toClear = [];
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            if (!isOpaque(r, c)) continue;
            let nbrs = 0;
            for (const [dx, dy] of dirs8) if (isOpaque(r + dy, c + dx)) { nbrs++; break; }
            if (nbrs === 0) toClear.push([r, c]);
          }
        }
        if (toClear.length > 0 && toClear.length <= 6) {
          if (autoFix) {
            for (const [r, c] of toClear) {
              if (matrixMode) L.grid[r][c] = '.';
              else L.grid[r] = L.grid[r].slice(0, c) + '.' + L.grid[r].slice(c + 1);
              removed++;
            }
            fixes.push(`图层 ${L.id} 自动清理 ${removed} 个孤立 1×1 噪点`);
          } else {
            warnings.push(`图层 ${L.id} 存在 ${toClear.length} 个孤立 1×1 噪点`);
          }
        }
      }
    }

    // 3) headwear 遮挡眼区检测 + autoFix 自动上移避让（对照 head_base 的 CQ 3/4 左右眼像素）
    const headLayer = rig.layers.find(l => l && l.id === 'head_base' && l.visible !== false);
    const hwLayer = rig.layers.find(l => l && l.id === 'headwear' && l.visible !== false);
    if (headLayer && hwLayer && !hwLayer.coverFace && Array.isArray(hwLayer.grid) && hwLayer.grid.length) {
      const countEyeOcclusion = () => {
        const wm = Engine.resolveWorldTransforms(rig);
        const wHead = wm.get(headLayer.id), wHw = wm.get(hwLayer.id);
        if (!wHead || !wHw) return 0;
        const hx0 = Math.round(wHead.mat[4]), hy0 = Math.round(wHead.mat[5]);
        const eyeWorldSet = new Set();
        for (let r = 3; r <= 4; r++) {
          for (const c of [1, 2, 3, 9, 10]) eyeWorldSet.add(`${hx0 + c},${hy0 + r}`);
        }
        const hwx0 = Math.round(wHw.mat[4]), hwy0 = Math.round(wHw.mat[5]);
        let occ = 0;
        for (let r = 0; r < hwLayer.grid.length; r++) {
          const row = hwLayer.grid[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] && row[c] !== '.' && eyeWorldSet.has(`${hwx0 + c},${hwy0 + r}`)) occ++;
          }
        }
        return occ;
      };
      let occluded = countEyeOcclusion();
      if (occluded >= 2 && autoFix) {
        const origY = Number(hwLayer.y) || 0;
        let nudged = 0;
        for (let step = 1; step <= 4; step++) {
          hwLayer.y = origY - step;
          const nextOcc = countEyeOcclusion();
          if (nextOcc < occluded) {
            occluded = nextOcc;
            nudged = step;
            if (occluded < 2) break;
          } else {
            hwLayer.y = origY - nudged;
            break;
          }
        }
        if (nudged > 0) fixes.push(`headwear 遮挡眼区，已自动上移 ${nudged}px 避让`);
      }
      if (occluded >= 2) {
        warnings.push(`headwear 仍遮挡 ${occluded} 个眼部像素（建议削薄帽檐或调小高度）`);
      }
    }
    const hfLayer = rig.layers.find(l => l && l.id === 'hair_front' && l.visible !== false);
    if (headLayer && hfLayer && Array.isArray(hfLayer.grid) && hfLayer.grid.length) {
      const wmHf = Engine.resolveWorldTransforms(rig);
      const wHead = wmHf.get(headLayer.id), wHf = wmHf.get(hfLayer.id);
      if (wHead && wHf) {
        const hx0 = Math.round(wHead.mat[4]), hy0 = Math.round(wHead.mat[5]);
        const eyePts = new Set();
        for (let r = 3; r <= 4; r++) for (const c of [2, 3, 9]) eyePts.add(`${hx0 + c},${hy0 + r}`);
        const hfx0 = Math.round(wHf.mat[4]), hfy0 = Math.round(wHf.mat[5]);
        let hfOcc = 0;
        for (let r = 0; r < hfLayer.grid.length; r++) {
          const row = hfLayer.grid[r];
          for (let c = 0; c < row.length; c++) if (row[c] && row[c] !== '.' && eyePts.has(`${hfx0 + c},${hfy0 + r}`)) hfOcc++;
        }
        if (hfOcc >= 2) warnings.push(`槽位 hair_front 刘海遮挡 ${hfOcc} 个眼瞳像素`);
      }
    }

    // 4) 主色对比度护栏：检查发色(h)与服饰主色(g)是否过于接近导致糊成一团
    if (rig.palette && rig.palette.h && rig.palette.g) {
      const hh = typeof rig.palette.h === 'string' ? rig.palette.h : rig.palette.h.hex;
      const gh = typeof rig.palette.g === 'string' ? rig.palette.g : rig.palette.g.hex;
      if (hh && gh) {
        const [r1, g1, b1] = Engine.hexToRGBA(hh);
        const [r2, g2, b2] = Engine.hexToRGBA(gh);
        const dist = Math.sqrt(0.30 * (r1 - r2) ** 2 + 0.59 * (g1 - g2) ** 2 + 0.11 * (b1 - b2) ** 2);
        if (dist < 28) {
          if (autoFix && typeof Engine.rgbToHsl === 'function' && typeof Engine.deriveCQRamp === 'function') {
            const [, , lh] = Engine.rgbToHsl(r1, g1, b1);
            const [hg, sg, lg] = Engine.rgbToHsl(r2, g2, b2);
            const nextL = lh <= 0.45 ? Math.min(0.82, Math.max(lg + 0.22, 0.56)) : Math.max(0.18, Math.min(lg - 0.22, 0.34));
            const [nr, ng, nb] = Engine.hslToRgb(hg, Math.min(0.85, sg + 0.06), nextL);
            const nextHex = Engine.rgbaToHex(nr, ng, nb, 255);
            const ramp = Engine.deriveCQRamp(nextHex, { hueShiftHi: 10, hueShiftLo: 14 });
            const setPalHex = (k, hx) => {
              if (!rig.palette[k]) return;
              if (typeof rig.palette[k] === 'string') rig.palette[k] = hx;
              else rig.palette[k].hex = hx;
            };
            setPalHex('G', ramp.hi); setPalHex('g', ramp.mid); setPalHex('c', ramp.dark); setPalHex('b', ramp.selout);
            fixes.push(`发色与服饰色距过近，已自动拉开服饰明度至 ${nextHex}`);
          } else {
            warnings.push(`发色(${hh})与服饰主色(${gh})对比度偏低，轮廓易黏连`);
          }
        }
      }
    }

    // 5) 拓扑与比例护栏
    const countLayerPx = (L) => {
      if (!L || !Array.isArray(L.grid)) return 0;
      let c = 0;
      for (const row of L.grid) for (let i = 0; i < row.length; i++) if (row[i] && row[i] !== '.' && row[i] !== ' ') c++;
      return c;
    };
    const layerBounds = (L, wm) => {
      const wt = wm.get(L.id);
      if (!wt || !Array.isArray(L.grid) || !L.grid.length) return null;
      const x0 = Math.round(wt.mat[4]), y0 = Math.round(wt.mat[5]);
      return { minX: x0, maxX: x0 + (L.grid[0]?.length || 0) - 1, minY: y0, maxY: y0 + L.grid.length - 1 };
    };
    const wmTopo = Engine.resolveWorldTransforms(rig);
    const lHead = rig.layers.find(l => l && l.id === 'head_base' && l.visible !== false);
    const lHairF = rig.layers.find(l => l && l.id === 'hair_front' && l.visible !== false);
    const lHairB = rig.layers.find(l => l && l.id === 'hair_back' && l.visible !== false);
    const lTorso = rig.layers.find(l => l && l.id === 'torso' && l.visible !== false);
    const lHw = rig.layers.find(l => l && l.id === 'headwear' && l.visible !== false);
    if (lHead) {
      const hb = layerBounds(lHead, wmTopo);
      if (countLayerPx(lHead) < 20) warnings.push('槽位 head_base 有效像素过少，裸脸不完整');
      if (lHairF) {
        const hfb = layerBounds(lHairF, wmTopo);
        if (countLayerPx(lHairF) < 16) warnings.push('槽位 hair_front 像素过少，疑似贴头皮或串槽');
        if (hb && hfb && (hfb.maxY < hb.minY - 1 || hfb.minY > hb.maxY)) warnings.push('槽位 hair_front 与 head_base 脱节悬空');
      }
      if (lHairB && countLayerPx(lHairB) > 0 && countLayerPx(lHairB) < 10) warnings.push('槽位 hair_back 仅剩微小残片，疑似被其他槽位吞并');
      if (lHw && hb) {
        const hwb = layerBounds(lHw, wmTopo);
        const topAnchor = lHairF ? Math.min(hb.minY, layerBounds(lHairF, wmTopo)?.minY ?? hb.minY) : hb.minY;
        if (hwb && hwb.maxY < topAnchor - 3) warnings.push('槽位 headwear 悬空脱离头顶');
      }
      if (lTorso && hb) {
        const tb = layerBounds(lTorso, wmTopo);
        if (tb && Math.abs(tb.minY - (hb.maxY + 1)) > 3) warnings.push('槽位 torso 与 head_base 颈部衔接错位');
      }
    }

    // 6) v2.4 跨层遮挡可见率与中轴平衡校验（闭合构图盲区）
    {
      const visLayers = rig.layers
        .map((L, idx) => ({ L, z: typeof L.zIndex === 'number' ? L.zIndex : idx * 10 }))
        .filter(x => x.L && x.L.visible !== false && Array.isArray(x.L.grid) && x.L.grid.length);
      const getOpaqueWorldSet = (L) => {
        const wt = wmTopo.get(L.id);
        const set = new Set();
        if (!wt) return set;
        const x0 = Math.round(wt.mat[4]), y0 = Math.round(wt.mat[5]);
        for (let r = 0; r < L.grid.length; r++) {
          const row = L.grid[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] && row[c] !== '.' && row[c] !== ' ') set.add(`${x0 + c},${y0 + r}`);
          }
        }
        return set;
      };
      const worldSets = new Map(visLayers.map(x => [x.L.id, getOpaqueWorldSet(x.L)]));
      const checkVisibility = (slotId, minRatio) => {
        const entry = visLayers.find(x => x.L.id === slotId);
        if (!entry) return;
        const mySet = worldSets.get(slotId);
        if (!mySet || mySet.size < 16) return;
        let visibleCnt = 0;
        for (const key of mySet) {
          let covered = false;
          for (const other of visLayers) {
            if (other.z > entry.z && worldSets.get(other.L.id).has(key)) { covered = true; break; }
          }
          if (!covered) visibleCnt++;
        }
        const ratio = visibleCnt / mySet.size;
        if (ratio < minRatio) {
          warnings.push(`槽位 ${slotId} 被上层遮挡过多（可见率 ${Math.round(ratio * 100)}%），建议调整位置或拆分至 companion 槽`);
        }
      };
      checkVisibility('acc_back', 0.35);

      const compSet = worldSets.get('companion');
      if (compSet && compSet.size >= 8) {
        const headSet = worldSets.get('head_base') || new Set();
        const hwSet = worldSets.get('headwear') || new Set();
        let ov = 0;
        for (const k of compSet) if (headSet.has(k) || hwSet.has(k)) ov++;
        if (ov / compSet.size > 0.35) {
          warnings.push(`槽位 companion 与头部/头饰重叠过多（重叠率 ${Math.round((ov / compSet.size) * 100)}%），建议向侧边挪开`);
        }
      }

      if (lHead && lHw) {
        const hb = layerBounds(lHead, wmTopo), hwb = layerBounds(lHw, wmTopo);
        if (hb && hwb) {
          const headCx = (hb.minX + hb.maxX) * 0.5;
          const hwCx = (hwb.minX + hwb.maxX) * 0.5;
          if (Math.abs(hwCx - headCx) > 7) {
            warnings.push(`槽位 headwear 质心偏离角色中轴 ${Math.round(Math.abs(hwCx - headCx))}px，建议微调 dx 贴合 3/4 头顶重心`);
          }
        }
      }
    }

    const failedSlots = [];
    for (const w of warnings) {
      const sm = w.match(/槽位\s+([a-z_]+)/) || w.match(/^(headwear|face_mask|hair_front|hair_back|torso|acc_back|prop_front|companion|accessory)/);
      if (sm && !failedSlots.includes(sm[1])) failedSlots.push(sm[1]);
      if (w.includes('对比度偏低') && !failedSlots.includes('colors')) failedSlots.push('colors');
    }
    const vRes = Engine.validateRig(rig);
    if (!vRes.ok) errors.push(...vRes.errors);
    if (vRes.warnings.length) warnings.push(...vRes.warnings);

    const score = Math.max(0, 100 - errors.length * 40 - warnings.length * 10);
    const summary = errors.length
      ? `错误 ${errors.length} · 告警 ${warnings.length}`
      : (warnings.length ? `评分 ${score} · 告警 ${warnings.length} · 自动修复 ${fixes.length}` : `评分 ${score} · 美学校验通过${fixes.length ? ' (自动修复 ' + fixes.length + ')' : ''}`);
    return { ok: errors.length === 0, score, errors, warnings, fixes, failedSlots, summary };
  }

  /**
   * 构造语义反编译与创作 Prompt（默认 mode='full_slot' 全槽隔离自绘，仅冻结 12x8 裸脸坐标锚点）
   */
  function buildHybridDecompilePrompt(userPrompt, opts = {}) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const rp = createRuleProfile(o.ruleProfile);
    const aestheticBlock = String(o.aestheticRuleText || '').trim() || rp.aesthetics.map((a, i) => `${i + 1}. ${a}`).join('\n');
    const refText = String(o.isolatedRefText || '').trim();
    const extraBlock = String(o.extraPrompt || '').trim();

    const sys = [
      '你是《克鲁塞德战记》(Crusaders Quest) 资深主美级像素画师，在「统一 32×32 矢量转像素单轮直出引擎 v3.5」上工作（无任何预设模板，所有造型均由你一次原创完成）。',
      '【全局统一坐标系 coordSpace: "unified32"（0..31 × 0..31，3/4 朝右视角）】',
      '- 所有槽位共享同一张 32×32 画布，直接按像素坐标绘图，绝不脱节、绝不歪帽：',
      '  · 裸脸底模 head_base（已冻结自动渲染）：x=10..21, y=14..21（中心 x=15.5）',
      '  · 眼睛位置：左眼 x=11..13, y=16..18；右眼 x=19..20, y=16..18（非全盔自动保护）',
      '  · 发顶与帽饰空间：x=5..26, y=1..15（帽檐底边紧贴 y=14..15，帽冠向左后略鼓出 3/4 立体感）',
      '  · 脸颊鬓角区：左侧 x=8..10, y=14..20；右侧 x=21..23, y=14..19（露脸角色必须在 hair_front 画出刘海与左右鬓角）',
      '  · 颈肩与躯干双足：x=9..23, y=22..31（领口中心 x=16, y=22；双靴底 y=30..31）',
      '  · 背饰/武器/伴生区：后景 acc_back 可用 x=1..30, y=2..30；手持 prop_front 用 x=18..31 或 x=0..12, y=14..30',
      '【Mini-SVG 矢量原语（全部槽位优先使用 primitives[]）】',
      '- {"op":"poly","pts":[[x,y],...],"color":"g"} 实心多边形（帽冠/头盔/斗篷/裙摆/刀刃）',
      '- {"op":"rotEllipse","cx":15,"cy":10,"rx":8,"ry":4,"angle":-14,"color":"g"} 倾角椭圆（3/4 帽顶/护肩/护目镜）',
      '- {"op":"curve","x0":...,"y0":...,"cx":...,"cy":...,"x1":...,"y1":...,"width":2,"color":"h"} 二次贝塞尔曲线（飘发/羽饰/长角/战旗）',
      '- {"op":"line","x0":...,"y0":...,"x1":...,"y1":...,"width":1..3,"color":"M"} 直线/粗斜杆；以及 rect / ellipse / diamond / arc / pixel',
      '- 布尔镂空（CSG 减法）：任意原语填 "color":"."（或 "op":"cut"）直接挖出头盔眼缝、刘海缺口或中空环',
      '【语义单字母材质表（高光/主色/暗部/柔边）】',
      '- 透明="." | 高光="W" | 象牙白="I" | 深墨/靴="K"',
      '- 发色: H/h/d/u | 主衣帽: G/g/c/b | 金边/滚边: T/t/r/x | 金属/白布: S/M/D/O | 强调/光效: A/a/v/z',
      '- 填主色 h/g/t/M/a 时，引擎自动补 4 阶顶光（"autoShade":"auto"）；若你手动点绘了高光 H/G/T/S/A 或暗部 d/c/r/D/v，引擎 100% 保留不覆盖！',
      '- 描边 rimStyle："cq_selout"（发/衣推荐，顶光通透）| "hard"（金属盔甲/武器）| "none"（白旗/羽翼/光效无暗框）',
      '- 全覆头盔请给 headwear 加 "coverFace": true（自动允许覆盖 y=14..21 并用 color:"." 挖护目镜缝）；下半脸面罩/呼吸阀请用 face_mask 槽（建议 y=19..22，避免硬描边上扩压到眼瞳 y=16..18）。',
      '【美学硬约束】',
      aestheticBlock.slice(0, 800),
      '',
      '严禁输出解释或 Markdown 围栏，严格只输出唯一一个合法 JSON 对象：',
      '{',
      '  "schema": "MVU_UNIVERSAL_1D_V3",',
      '  "coordSpace": "unified32",',
      '  "name": "短名(2-6字)",',
      '  "colors": { "hair": "#RRGGBB", "eye": "#RRGGBB", "skin": "#f8d8ba", "blush": "auto|none", "garb": "#RRGGBB", "trim": "#RRGGBB", "accent": "#RRGGBB", "metal": "#RRGGBB" },',
      '  "slots": { "headBase": "female|universal|male", "face": "smile|determined|cold|glow|scarred|visor_scan", "pose": "stand|float|downed" },',
      '  "customParts": {',
      '    "torso": { "_plan": "3/4身躯与领口滚边", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [ {"op":"poly","pts":[[11,22],[21,22],[22,29],[10,29]],"color":"g"}, {"op":"rect","x":14,"y":22,"w":4,"h":2,"color":"I"}, {"op":"line","x0":16,"y0":24,"x1":16,"y1":28,"width":2,"color":"t"}, {"op":"rect","x":12,"y":30,"w":2,"h":2,"color":"K"}, {"op":"rect","x":18,"y":30,"w":2,"h":2,"color":"K"} ] },',
      '    "hair_back": { "_plan": "可选：后发垂落体积", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [] },',
      '    "hair_front": { "_plan": "露脸必画：3/4发冠+刘海与左右护颊鬓角", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [ {"op":"rotEllipse","cx":15,"cy":13,"rx":7,"ry":4,"angle":-8,"color":"h"}, {"op":"poly","pts":[[8,13],[11,13],[10,20],[8,19]],"color":"h"}, {"op":"poly","pts":[[20,13],[23,14],[22,19],[21,18]],"color":"h"}, {"op":"rect","x":11,"y":15,"w":10,"h":4,"color":"."}, {"op":"line","x0":12,"y0":11,"x1":18,"y1":11,"width":1,"color":"H"} ] },',
      '    "face_mask": { "_plan": "可选：下半脸面罩/呼吸阀(y=19..22护眼)或全眼护目镜", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [] },',
      '    "headwear": { "_plan": "可选：斜顶帽/皇冠/全覆骑士盔(全盔设coverFace:true)", "coverFace": false, "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [] },',
      '    "acc_back": { "_plan": "可选：披风/斜背大剑/羽翼/战旗", "autoShade": "auto", "rimStyle": "none", "primitives": [] },',
      '    "prop_front": { "_plan": "可选：前景手持武器/法器", "autoShade": "auto", "rimStyle": "hard", "primitives": [] },',
      '    "companion": { "_plan": "可选：侧向独立悬浮物/小兽", "colors": { "accent": "#独立色" }, "rimStyle": "cq_selout", "primitives": [] }',
      '  }',
      '}'
    ].join('\n');

    const userParts = [];
    if (refText) {
      userParts.push('【参考图风格与配色线索（仅参考比例层次与色阶密度）】\n' + formatIsolatedRefForPrompt(refText).slice(0, 4200));
    }
    userParts.push('【本次角色创作需求】\n' + (String(userPrompt || '').trim() || '创作一位具有鲜明发型、服饰层次与辨识度配饰的二头身像素角色。'));
    if (extraBlock) userParts.push('【额外画风/配色补充】\n' + extraBlock);
    userParts.push('请在 unified32 坐标系内一次性输出完整的单个合法 MVU_UNIVERSAL_1D_V3 JSON 对象。');

    return [
      { role: 'system', content: sys },
      { role: 'user', content: userParts.join('\n\n') }
    ];
  }

  function humanizeLintIssue(rawMsg) {
    const s = String(rawMsg || '');
    if (s.includes('遮挡') && (s.includes('眼') || s.includes('瞳'))) return '头饰或前发底部略偏低，请将底部减薄 1~2 行或将 dy 调小（上移），让眼睛完全清晰露出';
    if (s.includes('质心偏离')) return '头饰整体偏移过远，请改用 "anchor": "head_upper" 或 "head_top" 且将 dx 保持在 -3..+3 内（可保留 3/4 非对称斜顶张力，不必强行左右对称）';
    if (s.includes('悬空脱离头顶')) return '头饰位置偏高显得悬空，请使用 "anchor": "head_top"（dy=0）让底边自然贴合发顶';
    if (s.includes('颈部衔接错位')) return '躯干位置偏离颈部，请改用 "anchor": "neck_top"（dy=0）自动贴合下巴';
    if (s.includes('脱节悬空')) return '前发位置偏离头部，请改用 "anchor": "hair_crown"（dy=0）自然覆于额头与脸颊';
    if (s.includes('对比度偏低')) return '发色与服饰主色明度/色相过于接近，请拉大两者明度或冷暖色相差';
    if (s.includes('超出协议建议红线')) return '该部件整体尺寸偏大，请适当缩减总行数或每行宽度';
    if (s.includes('被上层遮挡过多')) return '背饰主体被身体或头发遮住太多，请向外扩展轮廓，或把侧边小物件独立拆分到 companion 槽（anchor:"side_left"）';
    if (s.includes('与头部/头饰重叠过多')) return '伴生体与头部重叠过多，请使用 "anchor": "side_left" 并适当向左微调 dx';
    if (s.includes('像素过少')) return '该部件像素过于单薄，请补充发量或装饰轮廓厚度';
    return s;
  }

  /**
   * 按槽局部回炉修复 Prompt：定性化翻译校验报告，绝不向模型丢裸像素差，仅重绘未通过的 1~2 个槽位
   */
  function buildSlotRepairPrompt(failedSlots, lintReport, prevJsonText) {
    const slots = (Array.isArray(failedSlots) && failedSlots.length) ? failedSlots : ['headwear'];
    const rawIssues = [].concat(lintReport?.errors || [], lintReport?.warnings || []);
    const issues = Array.from(new Set(rawIssues.map(humanizeLintIssue))).join('；') || '局部比例或配色未达标';
    return [
      {
        role: 'system',
        content: [
          '你是《克鲁塞德战记》(Crusaders Quest) 资深像素精修主美，不容许作品残留任何僵硬、粗糙或穿帮。只需重写需要精修的槽位，绝不改动其他已通过的槽位。',
          '请调动像素画 Cluster 色块、SVG 2D 构图与 CQ 柔边直觉，仅输出一个合法 JSON 补丁：{ "colors": { 可选 }, "customParts": { "<槽位>": { "_plan": "3/4精修思路 | 材质与高光 | rimStyle", "anchor": "head_upper|head_top|head_brow|head_full|face_mask|hair_crown|hair_nape|neck_top|back_center|back_diag|hand_left|hand_right|side_left|side_right", "coverFace": false, "dx": 0, "dy": 0, "autoShade": true, "rimStyle": "cq_selout|hard|none", "primitives": [可选poly/rotEllipse/curve/line/rect/cut], "yRows": ["..."] } } }。',
          '行宽对齐、眼区保护(eyeSafe)与跨层阴影(AO)由引擎自动兜底；严禁拒答或输出任何解释文字。'
        ].join('\n')
      },
      {
        role: 'user',
        content: `【需要微调的槽位】${slots.join(', ')}\n【视觉调整建议】${issues}\n【上一版 JSON】\n${String(prevJsonText || '').slice(0, 2800)}\n请仅输出需要替换的 colors / customParts 补丁 JSON。`
      }
    ];
  }

  function mergeSlotRepair(prevJsonText, repairRawText) {
    const parseObj = (t) => parseLlmJsonSafe(t);
    const base = typeof prevJsonText === 'string' ? parseObj(prevJsonText) : clone(prevJsonText);
    const patch = typeof repairRawText === 'string' ? parseObj(repairRawText) : clone(repairRawText);
    if (patch.colors && typeof patch.colors === 'object') {
      base.colors = Object.assign({}, base.colors || {}, patch.colors);
    }
    if (patch.customParts && typeof patch.customParts === 'object') {
      base.customParts = Object.assign({}, base.customParts || {}, patch.customParts);
    }
    return JSON.stringify(base);
  }

  /**
   * 纯文本 2D 总装字符透视图渲染器（Zero-DOM · 供无图片接口的多模态模型“亲眼”审视总装成果）
   */
  function renderRigToAsciiViewport(rig, opts = {}) {
    if (!rig || !Array.isArray(rig.layers)) return { text: '', width: 0, height: 0, layerStats: [] };
    const wm = Engine.resolveWorldTransforms(rig);
    const ordered = rig.layers
      .map((L, idx) => ({ L, z: typeof L?.zIndex === 'number' ? L.zIndex : idx * 10, idx }))
      .filter(x => x.L && x.L.visible !== false && Array.isArray(x.L.grid) && x.L.grid.length)
      .sort((a, b) => (a.z !== b.z ? a.z - b.z : a.idx - b.idx));

    const cellMap = new Map();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const layerStats = [];

    for (const { L } of ordered) {
      const wt = wm.get(L.id);
      const x0 = Math.round(wt ? wt.mat[4] : (Number(L.x) || 0));
      const y0 = Math.round(wt ? wt.mat[5] : (Number(L.y) || 0));
      let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity, pxCnt = 0;
      for (let r = 0; r < L.grid.length; r++) {
        const row = L.grid[r];
        if (!row) continue;
        for (let c = 0; c < row.length; c++) {
          const tok = row[c];
          if (!tok || tok === '.' || tok === ' ') continue;
          const wx = x0 + c, wy = y0 + r;
          const ch = (typeof tok === 'string' && tok.length === 1) ? tok : '#';
          cellMap.set(`${wx},${wy}`, ch);
          pxCnt++;
          if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
          if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
          if (wx < lMinX) lMinX = wx; if (wx > lMaxX) lMaxX = wx;
          if (wy < lMinY) lMinY = wy; if (wy > lMaxY) lMaxY = wy;
        }
      }
      if (pxCnt > 0) {
        layerStats.push({ id: L.id, minX: lMinX, maxX: lMaxX, minY: lMinY, maxY: lMaxY, cx: Math.round((lMinX + lMaxX) * 0.5), pxCnt });
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return { text: '(空画布)', width: 0, height: 0, layerStats };

    const xLo = minX - 1, xHi = maxX + 1, yLo = minY - 1, yHi = maxY + 1;
    const vw = xHi - xLo + 1, vh = yHi - yLo + 1;

    let ruler = '    ';
    for (let c = 0; c < vw; c++) {
      if (c % 5 === 0) {
        const lbl = String(c);
        ruler += lbl;
        c += lbl.length - 1;
      } else {
        ruler += ' ';
      }
    }
    const lines = [ruler];
    for (let r = 0; r < vh; r++) {
      let rowStr = String(r).padStart(2, '0') + ' |';
      for (let c = 0; c < vw; c++) {
        rowStr += cellMap.get(`${xLo + c},${yLo + r}`) || '.';
      }
      lines.push(rowStr);
    }

    const headSt = layerStats.find(s => s.id === 'head_base');
    const summaryParts = layerStats.map(s => {
      const rx0 = s.minX - xLo, rx1 = s.maxX - xLo, ry0 = s.minY - yLo, ry1 = s.maxY - yLo;
      const dxHead = headSt ? (s.cx - headSt.cx) : 0;
      const dxTxt = (headSt && s.id !== 'head_base') ? `, 相对脸中轴dx=${dxHead >= 0 ? '+' : ''}${dxHead}` : '';
      return `${s.id}[x:${rx0}..${rx1}, y:${ry0}..${ry1}${dxTxt}]`;
    });

    return {
      text: lines.join('\n') + '\n[层位透视摘要] ' + summaryParts.join(' | '),
      width: vw,
      height: vh,
      layerStats
    };
  }

  /**
   * 多模态纯文本「2D 字符透视图自检精修」Prompt（无需传图，直接让多模态模型看着总装透视图做主美终审）
   */
  function buildAsciiCritiquePrompt(userPrompt, asciiViewportText, prevJsonText, lintReport) {
    const lintIssues = []
      .concat(lintReport?.errors || [], lintReport?.warnings || [])
      .map(humanizeLintIssue);
    const lintHint = lintIssues.length ? ('\n【几何预检提示】' + Array.from(new Set(lintIssues)).join('；')) : '';
    return [
      {
        role: 'system',
        content: [
          '你是《克鲁塞德战记》(Crusaders Quest) 资深美术总监，正在对刚刚渲染总装完成的 2D 像素字符透视图做最终品控。',
          '字母含义：`.`=透明背景，`F/f/P/L`=脸肤腮唇，`E/e/q/Y/W`=眼睛高光，`H/h/d/u`=头发，`G/g/c/b`=主衣帽，`T/t/r/x`=金边徽章，`S/M/D/O`=金属/白布，`A/a/v/z`=强调特效，`K`=深墨/靴。',
          '【请睁眼核查 4 个高频硬伤】',
          '1) 歪帽/偏轴：对照 [层位透视摘要] 中的相对脸中轴 dx，检查 headwear 是否歪斜甩出脑门或悬空未压住额头；',
          '2) 空脸/少面具：若角色是露脸人设，检查 F/f 脸颊左右两侧是否有 h/d 鬓角与刘海包裹（绝不能光秃像鸡蛋）；若需求含骑士全盔/蒸汽面具/防毒面罩，检查是否真正用 headwear(anchor:"head_full", coverFace:true) 或 face_mask 槽画出了面甲/面罩！',
          '3) 造型张力与负空间：检查大剑/武器/背饰是否清晰连贯、有没有退化成呆板方块；',
          '4) 精准外科修补：若总评 >= 88 且无明显硬伤，返回 "needFix": false 且 customParts 为 {}；否则**仅重写存在问题的 1~2 个槽位**（可用 Mini-SVG primitives: poly/rotEllipse/curve/line/rect/cut 或 subShapes 或 yRows），绝不破坏已画好的优秀槽位！',
          '严格只输出唯一一个合法 JSON 对象，禁止 Markdown 围栏或多余解释：',
          '{ "score": 0..100, "critique": "20字内视觉总评", "needFix": true|false, "colors": {可选}, "customParts": { 仅填需替换的槽位 } }'
        ].join('\n')
      },
      {
        role: 'user',
        content: [
          '【原始创作需求】\n' + (String(userPrompt || '').trim() || 'CQ 风格二头身像素角色'),
          '【当前总装 2D 字符透视图（实拍成品网格）】\n' + String(asciiViewportText || '').slice(0, 3200) + lintHint,
          '【上一版 JSON（用于参考已有槽位与配色）】\n' + String(prevJsonText || '').slice(0, 2600),
          '请输出主美终审打分与外科补丁 JSON。'
        ].join('\n\n')
      }
    ];
  }

  /**
   * 离线演练用全槽自绘样本生成器（零内置套装依赖，直接演示全 5 槽隔离反编译）
   */
  function buildMockHybridResponse(userPrompt, isolatedRefText = '') {
    const raw = String(userPrompt || '').trim();
    let refColors = {};
    if (isolatedRefText) {
      try { refColors = parseIsolatedText(isolatedRefText).colors || {}; } catch (_) {}
    }
    const isMale = /男|少年|大叔|硬汉/.test(raw);
    const name = raw.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(0, 6) || '中性素体';

    return JSON.stringify({
      schema: 'MVU_UNIVERSAL_1D_V3',
      coordSpace: 'unified32',
      name,
      colors: {
        hair: refColors.hair || '#94a3b8',
        eye: refColors.eye || '#5c7cfa',
        skin: refColors.skin || '#f8d8ba',
        blush: isMale ? 'none' : 'auto',
        garb: refColors.garb || '#526072',
        trim: refColors.trim || '#d4a246',
        accent: refColors.accent || '#4dabf7',
        metal: refColors.metal || '#cbd5e1'
      },
      slots: {
        headBase: isMale ? 'male' : 'female',
        face: isMale ? 'determined' : 'smile',
        pose: 'stand'
      },
      customParts: {
        torso: {
          _plan: 'unified32 3/4身躯与领口滚边 | 主衣+象牙领 | cq_selout',
          autoShade: 'auto', rimStyle: 'cq_selout',
          primitives: [
            { op: 'poly', pts: [[11, 22], [21, 22], [22, 29], [10, 29]], color: 'g' },
            { op: 'rect', x: 14, y: 22, w: 4, h: 2, color: 'I' },
            { op: 'line', x0: 16, y0: 24, x1: 16, y1: 28, width: 2, color: 't' },
            { op: 'rect', x: 12, y: 29, w: 2, h: 1, color: 'F' },
            { op: 'rect', x: 18, y: 29, w: 2, h: 1, color: 'F' },
            { op: 'rect', x: 12, y: 30, w: 2, h: 2, color: 'K' },
            { op: 'rect', x: 18, y: 30, w: 2, h: 2, color: 'K' }
          ]
        },
        hair_back: {
          _plan: 'unified32 3/4后发饱满体积 | 发色暗块 | cq_selout',
          autoShade: 'auto', rimStyle: 'cq_selout',
          primitives: [
            { op: 'rotEllipse', cx: 14, cy: 17, rx: 8, ry: 6, angle: -6, color: 'h' }
          ]
        },
        hair_front: {
          _plan: 'unified32 3/4发冠+偏分刘海+护颊鬓角 | 顶光弧H手点 | cq_selout',
          autoShade: 'auto', rimStyle: 'cq_selout',
          primitives: [
            { op: 'rotEllipse', cx: 15, cy: 13, rx: 7, ry: 4, angle: -10, color: 'h' },
            { op: 'poly', pts: [[8, 13], [11, 13], [10, 20], [8, 19]], color: 'h' },
            { op: 'poly', pts: [[20, 13], [23, 14], [22, 19], [21, 18]], color: 'h' },
            { op: 'rect', x: 11, y: 15, w: 10, h: 4, color: '.' },
            { op: 'curve', x0: 11, y0: 11, cx: 15, cy: 10, x1: 19, y1: 12, width: 1, color: 'H' }
          ]
        }
      }
    });
  }

  return {
    CODEC_VER,
    UNIFIED_32_ORIGIN,
    SEMANTIC_ANCHORS,
    SLOT_DEFAULT_ANCHOR,
    ANCHOR_ALIASES,
    resolveAnchorOrigin,
    inferAnchorForSlot,
    formatIsolatedRefForPrompt,
    parseLlmJsonSafe,
    humanizeLintIssue,
    DEFAULT_RULE_PROFILE,
    DEFAULT_MANNEQUIN_REF_TEXT,
    createRuleProfile,
    exportVisibleRulesText,
    compressRowRle,
    expandRowRle,
    applyYDeltaRow,
    compileYDeltaSlot,
    encodeGridToYDelta,
    analyzeRigSpatialSemantics,
    translateRigToIsolatedText,
    parseIsolatedText,
    compileSlotGridWithOrigin,
    compileSlotGridComposite,
    applyDirectionalAutoShade,
    applySmartCqRim,
    autoFixCqAssembly,
    applyCrossLayerAO,
    decompileIsolatedTextToRig,
    lintCqRig,
    buildHybridDecompilePrompt,
    renderRigToAsciiViewport,
    buildAsciiCritiquePrompt,
    buildSlotRepairPrompt,
    mergeSlotRepair,
    buildMockHybridResponse
  };
}));

/* ===== MODULE: 03-l2-rig-lib.js ===== */
/* ==================== L2+ · MVU_PART_LIB (v2.1.0-socket-contract · 纯净自定义部件协议) ==================== */
const MVU_PART_LIB = ((Engine) => {
  'use strict';
  const LIB_VER = '2.1.0-socket-contract';
  const STORAGE_KEY = 'MVU_CUSTOM_PROC_PARTS_V2';
  const DISABLE_BUILTIN_KEY = 'MVU_CUSTOM_PROC_DISABLE_BUILTIN_V2';
  const VALID_SLOTS = ['head', 'torso', 'legs', 'hand', 'back'];
  const SLOT_LABELS = { head: '头部/头饰', torso: '躯干/服饰', legs: '下肢/战靴', hand: '主手武器', back: '披风/背饰' };
  const _parts = new Map();
  let _disableBuiltin = false;

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  const EVENT_SUITE_IMPORTED = 'mvu:suite-config-imported';
  const UNBIND_SYM = Symbol.for('mvu.partLib.suiteImportUnbind');
  const _memStore = new Map();
  let _storageAdapter = null;
  let _hostWin = null;
  let _eventBoundWin = null;

  function resolveHostWin(preferredWin) {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin(preferredWin);
    }
    if (preferredWin && typeof preferredWin === 'object') {
      try { if (preferredWin.top && preferredWin.top.localStorage) return preferredWin.top; } catch (_) {}
      return preferredWin;
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    return typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {});
  }

  function getHostStorage() {
    try {
      const hw = _hostWin || resolveHostWin();
      if (hw && hw.localStorage) return hw.localStorage;
    } catch (_) {}
    return null;
  }

  function setStorage(adapter) {
    _storageAdapter = (adapter && typeof adapter.getItem === 'function' && typeof adapter.setItem === 'function') ? adapter : null;
  }
  function readStore(key) {
    if (_storageAdapter) { try { return _storageAdapter.getItem(key); } catch (_) { return null; } }
    if (typeof MVU_ASSET_BRIDGE !== 'undefined' && typeof MVU_ASSET_BRIDGE.readStorageItem === 'function') {
      const v = MVU_ASSET_BRIDGE.readStorageItem(key);
      if (v !== null) return v;
    }
    const ls = getHostStorage();
    if (ls) { try { return ls.getItem(key); } catch (_) {} }
    return _memStore.has(key) ? _memStore.get(key) : null;
  }
  function writeStore(key, val) {
    const str = String(val);
    _memStore.set(key, str);
    if (_storageAdapter) { try { _storageAdapter.setItem(key, str); return; } catch (_) {} }
    if (typeof MVU_ASSET_BRIDGE !== 'undefined' && typeof MVU_ASSET_BRIDGE.writeStorageItem === 'function') {
      if (MVU_ASSET_BRIDGE.writeStorageItem(key, str)) return;
    }
    const ls = getHostStorage();
    if (ls) { try { ls.setItem(key, str); } catch (_) {} }
  }
  function persist() {
    try {
      writeStore(STORAGE_KEY, JSON.stringify(Array.from(_parts.values())));
      writeStore(DISABLE_BUILTIN_KEY, _disableBuiltin ? '1' : '0');
    } catch (_) {}
  }
  function isBuiltinDisabled() { return _disableBuiltin; }
  function setBuiltinDisabled(flag) { _disableBuiltin = Boolean(flag); persist(); return _disableBuiltin; }

  function countOpaquePixels(grid) {
    if (!Array.isArray(grid)) return 0;
    let cnt = 0;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r]; if (!row) continue;
      for (let c = 0; c < row.length; c++) if (row[c] && row[c] !== '.' && row[c] !== ' ') cnt++;
    }
    return cnt;
  }

  function computeGridHash(slot, bakedGrid) {
    let h = 2166136261 >>> 0;
    const feed = (str) => { for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
    feed(String(slot || 'head') + '|');
    if (Array.isArray(bakedGrid)) {
      for (let r = 0; r < bakedGrid.length; r++) {
        const row = bakedGrid[r];
        feed(Array.isArray(row) ? row.join(',') : String(row || ''));
        feed(';');
      }
    }
    return String(slot || 'head') + '_' + h.toString(36);
  }

  function inferSlotForLayer(layer) {
    const txt = (String((layer && layer.id) || '') + ' ' + String((layer && layer.name) || '')).toLowerCase();
    if (/back|cloak|wing|tail|cape|scarf|banner|披风|后摆|翼|背|旗|披巾/.test(txt)) return 'back';
    if (/torso|body|outfit|躯干|服饰|礼服|甲|袍|衣/.test(txt)) return 'torso';
    if (/leg|boot|thigh|下肢|腿|靴/.test(txt)) return 'legs';
    if (/weapon|blade|sword|staff|gun|bow|axe|spear|gauntlet|arm|gear_|武器|主手|剑|刀|杖|弓|拳套/.test(txt)) return 'hand';
    return 'head';
  }

  function trimGrid(grid) {
    if (!Array.isArray(grid) || !grid.length) return [];
    let minR = grid.length, maxR = -1, minC = Infinity, maxC = -1;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r]; if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        const tok = row[c];
        if (tok && tok !== '.' && tok !== ' ') {
          if (r < minR) minR = r; if (r > maxR) maxR = r;
          if (c < minC) minC = c; if (c > maxC) maxC = c;
        }
      }
    }
    if (maxR < minR || maxC < minC) return [];
    const out = [];
    for (let r = minR; r <= maxR; r++) {
      const row = grid[r] || [];
      const arr = new Array(maxC - minC + 1);
      for (let c = minC; c <= maxC; c++) arr[c - minC] = (row[c] && row[c] !== ' ') ? row[c] : '.';
      out.push(arr);
    }
    return out;
  }

  function bakeLayerToDirectHexWithOffset(layer, sourcePalette) {
    const rawGrid = (Array.isArray(layer.baseGrid) && layer.baseGrid.length) ? layer.baseGrid : (layer.grid || []);
    const pal = sourcePalette || {};
    const out = [];
    for (let r = 0; r < rawGrid.length; r++) {
      const row = rawGrid[r]; const len = row ? row.length : 0;
      const arr = new Array(len);
      for (let c = 0; c < len; c++) {
        const tok = row[c];
        if (!tok || tok === '.') { arr[c] = '.'; continue; }
        if (typeof tok === 'string' && tok.startsWith('#')) { arr[c] = tok; continue; }
        const entry = pal[tok];
        const hex = typeof entry === 'string' ? entry : (entry && entry.hex ? entry.hex : null);
        arr[c] = hex || '.';
      }
      out.push(arr);
    }
    if (Engine && typeof Engine.trimGrid === 'function') {
      const tr = Engine.trimGrid(out);
      return tr.empty ? { grid: [], offsetX: 0, offsetY: 0 } : { grid: tr.grid, offsetX: tr.offsetX, offsetY: tr.offsetY };
    }
    return { grid: trimGrid(out), offsetX: 0, offsetY: 0 };
  }

  function widestContiguousSpan(row) {
    if (!row) return { l: -1, r: -1, w: 0 };
    let bestL = -1, bestR = -1, curL = -1;
    for (let c = 0; c < row.length; c++) {
      if (row[c] && row[c] !== '.' && row[c] !== ' ') {
        if (curL < 0) curL = c;
        if (c - curL > bestR - bestL) { bestL = curL; bestR = c; }
      } else curL = -1;
    }
    return { l: bestL, r: bestR, w: bestL >= 0 ? (bestR - bestL + 1) : 0 };
  }

  function encodeChildAnchor(anchorLocalX, anchorLocalY, gw, gh) {
    const w = Math.max(1, gw), h = Math.max(1, gh);
    const pivotX = clamp01(anchorLocalX / w);
    const pivotY = clamp01(anchorLocalY / h);
    return {
      pivotX: Number(pivotX.toFixed(4)),
      pivotY: Number(pivotY.toFixed(4)),
      attachOffsetX: Number((w * pivotX - anchorLocalX).toFixed(3)),
      attachOffsetY: Number((h * pivotY - anchorLocalY).toFixed(3))
    };
  }

  function buildDefaultPartAnchors(slot, grid) {
    const gh = Math.max(1, Array.isArray(grid) ? grid.length : 1);
    const gw = Math.max(1, (Array.isArray(grid) && grid[0]) ? grid[0].length : 1);
    if (slot === 'torso') {
      const topSpan = widestContiguousSpan(grid[0]);
      const neckX = topSpan.w > 0 ? (topSpan.l + topSpan.r + 1) * 0.5 : gw * 0.5;
      return {
        sockets: {
          neck: { x: neckX, y: 0 },
          back: { x: neckX, y: gh * 0.42 },
          hand: { x: Math.min(gw - 1, Math.round(neckX + 4)), y: gh * 0.52 }
        },
        pivotX: 0.5, pivotY: 0.9, attachOffsetX: 0, attachOffsetY: 0,
        hasIntegratedLegs: gh >= 9
      };
    }
    if (slot === 'legs') {
      const topSpan = widestContiguousSpan(grid[0]);
      const waistX = topSpan.w > 0 ? (topSpan.l + topSpan.r + 1) * 0.5 : gw * 0.5;
      return { sockets: { waist: { x: waistX, y: 0 } }, pivotX: 0.5, pivotY: 0.9, attachOffsetX: 0, attachOffsetY: 0, hasIntegratedLegs: false };
    }
    if (slot === 'head') {
      const botSpan = widestContiguousSpan(grid[gh - 1]);
      const cx = botSpan.w > 0 ? (botSpan.l + botSpan.r + 1) * 0.5 : gw * 0.5;
      return { sockets: null, ...encodeChildAnchor(cx, gh, gw, gh), hasIntegratedLegs: false };
    }
    if (slot === 'hand') return { sockets: null, pivotX: 0.16, pivotY: 0.80, attachOffsetX: 0, attachOffsetY: 0, hasIntegratedLegs: false };
    return { sockets: null, pivotX: 0.72, pivotY: 0.40, attachOffsetX: 0, attachOffsetY: 0, hasIntegratedLegs: false };
  }

  function analyzeRigAnatomy(validItems) {
    const torsoItem = validItems.find(x => x.slot === 'torso') || null;
    const headItem = validItems.find(x => x.slot === 'head') || null;
    const legsItem = validItems.find(x => x.slot === 'legs') || null;
    let torsoTopY = 0, torsoBotY = 0, torsoCoreL = 0, torsoCoreR = 0;
    if (torsoItem) {
      const tg = torsoItem.baked, th = tg.length, tw = tg[0].length;
      torsoTopY = torsoItem.origWorldY; torsoBotY = torsoItem.origWorldY + th - 1;
      let bestSpan = { l: 0, r: tw - 1, w: 0 };
      for (let dr = 0; dr < Math.min(3, th); dr++) {
        const sp = widestContiguousSpan(tg[dr]);
        if (sp.w > bestSpan.w) bestSpan = sp;
      }
      torsoCoreL = torsoItem.origWorldX + (bestSpan.w > 0 ? bestSpan.l : 0);
      torsoCoreR = torsoItem.origWorldX + (bestSpan.w > 0 ? bestSpan.r : (tw - 1));
    } else if (headItem) {
      torsoTopY = headItem.origWorldY + headItem.baked.length;
      torsoBotY = torsoTopY + 8;
      torsoCoreL = headItem.origWorldX;
      torsoCoreR = headItem.origWorldX + headItem.baked[0].length - 1;
    }
    const neckX = Math.round(((torsoCoreL + torsoCoreR + 1) * 0.5) * 2) / 2;
    const neckY = torsoTopY;
    const torsoH = Math.max(4, torsoBotY - torsoTopY + 1);
    const handX = Math.min(torsoCoreR, Math.round(neckX + Math.min(4.5, Math.max(3, (torsoCoreR - torsoCoreL) * 0.34))));
    return {
      neckX, neckY,
      waistX: neckX, waistY: legsItem ? legsItem.origWorldY : torsoBotY,
      backX: neckX, backY: Number((torsoTopY + torsoH * 0.42).toFixed(2)),
      handX, handY: Number((torsoTopY + torsoH * 0.52).toFixed(2)),
      hasLegsLayer: Boolean(legsItem)
    };
  }

  function findDuplicate(slot, hash) {
    for (const p of _parts.values()) if (p.slot === slot && p.hash === hash) return p;
    return null;
  }

  function addPart({ id, slot, name, layer, palette, grid, originGroup, origWorldX, origWorldY, origStageW, origStageH, origZIndex, sockets, pivotX, pivotY, attachOffsetX, attachOffsetY, hasIntegratedLegs, allowDuplicate = false }) {
    const s = VALID_SLOTS.includes(slot) ? slot : 'head';
    const bakedGrid = Array.isArray(grid) ? trimGrid(grid) : (layer ? bakeLayerToDirectHexWithOffset(layer, palette).grid : []);
    if (!bakedGrid.length || countOpaquePixels(bakedGrid) < 2) return null;
    const hash = computeGridHash(s, bakedGrid);
    if (!allowDuplicate) { const dup = findDuplicate(s, hash); if (dup) return { duplicate: true, existing: dup }; }
    const defaults = buildDefaultPartAnchors(s, bakedGrid);
    const pid = String(id || ('cpart_' + s + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999))).replace(/^cpart:/, '');
    const rec = {
      schema: 'MVU_RIG_PART_V2', id: pid, slot: s,
      name: String(name || (layer && layer.name) || ('自定' + SLOT_LABELS[s])).trim().slice(0, 14),
      hash, grid: bakedGrid,
      originGroup: originGroup ? String(originGroup) : '',
      origWorldX: Number.isFinite(Number(origWorldX)) ? Number(origWorldX) : null,
      origWorldY: Number.isFinite(Number(origWorldY)) ? Number(origWorldY) : null,
      origStageW: Number.isFinite(Number(origStageW)) ? Number(origStageW) : 32,
      origStageH: Number.isFinite(Number(origStageH)) ? Number(origStageH) : 32,
      origZIndex: Number.isFinite(Number(origZIndex)) ? Number(origZIndex) : null,
      sockets: sockets || defaults.sockets,
      pivotX: typeof pivotX === 'number' && Number.isFinite(pivotX) ? clamp01(pivotX) : defaults.pivotX,
      pivotY: typeof pivotY === 'number' && Number.isFinite(pivotY) ? clamp01(pivotY) : defaults.pivotY,
      attachOffsetX: typeof attachOffsetX === 'number' && Number.isFinite(attachOffsetX) ? attachOffsetX : defaults.attachOffsetX,
      attachOffsetY: typeof attachOffsetY === 'number' && Number.isFinite(attachOffsetY) ? attachOffsetY : defaults.attachOffsetY,
      hasIntegratedLegs: typeof hasIntegratedLegs === 'boolean' ? hasIntegratedLegs : defaults.hasIntegratedLegs,
      blendMode: (layer && layer.blendMode) || 'normal',
      skipOutline: Boolean(layer && layer.skipOutline),
      createdAt: Date.now()
    };
    _parts.set(pid, rec);
    persist();
    return rec;
  }

  function inspectSplittableRig(rig, namePrefix = '') {
    if (!rig || !Array.isArray(rig.layers) || !rig.layers.length) {
      return { splittable: false, code: 'empty', reason: '当前角色没有可拆分的图层。', validCount: 0, newLayers: [], duplicateLayers: [], isSingleLayer: false };
    }
    const validLayers = [], newLayers = [], duplicateLayers = [], batchSeen = new Set();
    const worldMap = (Engine && typeof Engine.resolveWorldTransforms === 'function') ? Engine.resolveWorldTransforms(rig) : new Map();
    const originGroup = String(rig.id || namePrefix || ('rig_' + Date.now().toString(36)));
    const origStageW = Number(rig.stageW) || 32, origStageH = Number(rig.stageH) || 32;

    for (let li = 0; li < rig.layers.length; li++) {
      const L = rig.layers[li];
      if (!L || !L.grid || !L.grid.length || String(L.name || '').startsWith('空锚点')) continue;
      const bakedInfo = bakeLayerToDirectHexWithOffset(L, rig.palette);
      if (countOpaquePixels(bakedInfo.grid) < 2) continue;
      const slot = inferSlotForLayer(L);
      const hash = computeGridHash(slot, bakedInfo.grid);
      const label = (namePrefix ? (namePrefix.slice(0, 6) + '·') : '') + (L.name || SLOT_LABELS[slot]);
      const wm = worldMap.get(L.id);
      const origWorldX = Number(((wm ? wm.mat[4] : (Number(L.x) || 0)) + bakedInfo.offsetX).toFixed(3));
      const origWorldY = Number(((wm ? wm.mat[5] : (Number(L.y) || 0)) + bakedInfo.offsetY).toFixed(3));
      validLayers.push({ layer: L, slot, hash, baked: bakedInfo.grid, label, originGroup, origWorldX, origWorldY, origStageW, origStageH, origZIndex: li });
    }

    if (validLayers.length > 0) {
      const anat = analyzeRigAnatomy(validLayers);
      for (const item of validLayers) {
        const gh = item.baked.length, gw = item.baked[0].length, wx = item.origWorldX, wy = item.origWorldY;
        if (item.slot === 'torso') {
          item.sockets = {
            neck: { x: Number((anat.neckX - wx).toFixed(3)), y: Number((anat.neckY - wy).toFixed(3)) },
            back: { x: Number((anat.backX - wx).toFixed(3)), y: Number((anat.backY - wy).toFixed(3)) },
            hand: { x: Number((anat.handX - wx).toFixed(3)), y: Number((anat.handY - wy).toFixed(3)) }
          };
          item.hasIntegratedLegs = !anat.hasLegsLayer;
          const enc = anat.hasLegsLayer ? encodeChildAnchor(anat.waistX - wx, anat.waistY - wy, gw, gh) : { pivotX: clamp01((anat.neckX - wx) / gw), pivotY: 0.9, attachOffsetX: 0, attachOffsetY: 0 };
          Object.assign(item, enc);
        } else if (item.slot === 'legs') {
          item.sockets = { waist: { x: Number((anat.waistX - wx).toFixed(3)), y: Number((anat.waistY - wy).toFixed(3)) } };
          item.pivotX = clamp01((anat.waistX - wx) / gw); item.pivotY = 0.9; item.attachOffsetX = 0; item.attachOffsetY = 0; item.hasIntegratedLegs = false;
        } else if (item.slot === 'head') {
          Object.assign(item, encodeChildAnchor(anat.neckX - wx, anat.neckY - wy, gw, gh), { sockets: null, hasIntegratedLegs: false });
        } else if (item.slot === 'back') {
          const ax = Math.min(gw, Math.max(gw * 0.72, anat.backX - wx)), ay = Math.min(gh * 0.75, Math.max(gh * 0.30, anat.backY - wy));
          const enc = encodeChildAnchor(ax, ay, gw, gh);
          item.pivotX = enc.pivotX; item.pivotY = enc.pivotY;
          item.attachOffsetX = Number(((wx + ax - anat.backX) + enc.attachOffsetX).toFixed(3));
          item.attachOffsetY = Number(((wy + ay - anat.backY) + enc.attachOffsetY).toFixed(3));
          item.sockets = null; item.hasIntegratedLegs = false;
        } else {
          Object.assign(item, encodeChildAnchor(anat.handX - wx, anat.handY - wy, gw, gh), { sockets: null, hasIntegratedLegs: false });
        }
      }
    }

    for (const item of validLayers) {
      if (findDuplicate(item.slot, item.hash) || batchSeen.has(item.hash)) duplicateLayers.push(item);
      else { batchSeen.add(item.hash); newLayers.push(item); }
    }
    if (!validLayers.length) return { splittable: false, code: 'empty', reason: '当前角色不包含有效像素图层。', validCount: 0, newLayers: [], duplicateLayers: [], isSingleLayer: false };
    if (!newLayers.length) return { splittable: false, code: 'all_duplicate', reason: '该角色的图层已全部存在于骨骼部件库中。', validCount: validLayers.length, newLayers: [], duplicateLayers, isSingleLayer: validLayers.length === 1 };
    return { splittable: true, code: 'ok', reason: '', validCount: validLayers.length, newLayers, duplicateLayers, isSingleLayer: validLayers.length === 1 };
  }

  function importRigLayersAsParts(rig, namePrefix = '') {
    const report = inspectSplittableRig(rig, namePrefix);
    if (!report.splittable) return [];
    const added = [];
    for (const item of report.newLayers) {
      const rec = addPart({
        slot: item.slot, name: item.label, layer: item.layer, grid: item.baked,
        originGroup: item.originGroup, origWorldX: item.origWorldX, origWorldY: item.origWorldY,
        origStageW: item.origStageW, origStageH: item.origStageH, origZIndex: item.origZIndex,
        sockets: item.sockets, pivotX: item.pivotX, pivotY: item.pivotY,
        attachOffsetX: item.attachOffsetX, attachOffsetY: item.attachOffsetY, hasIntegratedLegs: item.hasIntegratedLegs
      });
      if (rec && !rec.duplicate) added.push(rec);
    }
    return added;
  }

  function removePart(id) { const ok = _parts.delete(String(id || '').replace(/^cpart:/, '')); if (ok) persist(); return ok; }
  function resetToDefault() { _parts.clear(); _disableBuiltin = false; persist(); return true; }
  function getPart(keyOrId) { return _parts.get(String(keyOrId || '').replace(/^cpart:/, '')) || null; }
  function listParts(slot = null) { const all = Array.from(_parts.values()); return slot ? all.filter(p => p.slot === slot) : all; }
  function _onSuiteConfigImported(e) {
    const keys = e && e.detail && Array.isArray(e.detail.keys) ? e.detail.keys : null;
    if (keys && keys.length > 0 && !keys.includes(STORAGE_KEY) && !keys.includes(DISABLE_BUILTIN_KEY)) return;
    hydrate();
  }

  function unbindEvents() {
    const bound = _eventBoundWin;
    if (bound && typeof bound.removeEventListener === 'function') {
      try { bound.removeEventListener(EVENT_SUITE_IMPORTED, _onSuiteConfigImported); } catch (_) {}
      try { if (bound[UNBIND_SYM] === unbindEvents) delete bound[UNBIND_SYM]; } catch (_) {}
    }
    _eventBoundWin = null;
  }

  function bindEvents(hostWin) {
    const target = hostWin || _hostWin || resolveHostWin();
    if (!target || typeof target.addEventListener !== 'function') return unbindEvents;
    if (_eventBoundWin === target) return unbindEvents;
    if (_eventBoundWin) unbindEvents();
    try {
      const prevUnbind = target[UNBIND_SYM];
      if (typeof prevUnbind === 'function' && prevUnbind !== unbindEvents) prevUnbind();
    } catch (_) {}
    _hostWin = target;
    target.addEventListener(EVENT_SUITE_IMPORTED, _onSuiteConfigImported);
    _eventBoundWin = target;
    try { target[UNBIND_SYM] = unbindEvents; } catch (_) {}
    return unbindEvents;
  }

  function hydrate(hostWin) {
    if (hostWin) {
      _hostWin = hostWin;
      bindEvents(hostWin);
    }
    try {
      _disableBuiltin = readStore(DISABLE_BUILTIN_KEY) === '1';
      const arr = JSON.parse(readStore(STORAGE_KEY) || '[]');
      _parts.clear();
      if (Array.isArray(arr)) for (const p of arr) if (p && p.id && Array.isArray(p.grid)) _parts.set(p.id, p);
    } catch (_) {}
    return _parts.size;
  }
  function destroy() { unbindEvents(); }
  hydrate();
  bindEvents();
  return {
    LIB_VER, STORAGE_KEY, DISABLE_BUILTIN_KEY, VALID_SLOTS, SLOT_LABELS, setStorage,
    isBuiltinDisabled, setBuiltinDisabled, countOpaquePixels, computeGridHash, inferSlotForLayer,
    encodeChildAnchor, buildDefaultPartAnchors, analyzeRigAnatomy, trimGrid, inspectSplittableRig,
    addPart, importRigLayersAsParts, removePart, resetToDefault, getPart, listParts, hydrate,
    bindEvents, unbindEvents, destroy
  };
})(CQPixelEngine);


/* ==================== L2 · MVU_CHARACTER_RIG_LIB (v7.0.0-pure-neutral-chassis) ==================== */
/* 纯中性解剖底模与语义调色板派生引擎（零预设服饰/发型/头饰/背饰，100% 通用化）
 * 仅保留：
 *   - 12×8 中性 3/4 基础脸模 head_base (Z30)
 *   - 极简中性素体躯干 torso (Z20，仅作为未提供 1D 躯干或自定义部件时的几何锚点兜底)
 *   - 完整自定义部件库 (MVU_PART_LIB `cpart:`) 挂载支持与语义 4 阶调色板派生
 */
const MVU_CHARACTER_RIG_LIB = ((K, Engine) => {
  'use strict';
  const LIB_VER = '7.0.0-pure-neutral-chassis';

  const NEUTRAL_THEME = Object.freeze({
    hair: '#94a3b8', eye: '#5c7cfa', skin: '#f8d8ba',
    garb: '#6c757d', trim: '#cbd5e1', accent: '#4dabf7', metal: '#adb5bd'
  });
  // 阵营/色阶语义兜底主题（柔和版画高对比配色，无题材职业偏见）
  const TONE_PALETTE_PROFILES = Object.freeze({
    NEUTRAL: NEUTRAL_THEME,
    GOLD:    Object.freeze({ hair: '#d8b46a', eye: '#4f7de8', skin: '#f7d8b8', garb: '#4b5568', trim: '#d9a441', accent: '#f3cf7a', metal: '#d2d8e0' }),
    RED:     Object.freeze({ hair: '#4a3a42', eye: '#d94854', skin: '#f4d3b8', garb: '#5b3038', trim: '#c94c54', accent: '#f28b82', metal: '#b8bec8' }),
    CYAN:    Object.freeze({ hair: '#8fb4c9', eye: '#3ab4d6', skin: '#f8dcc4', garb: '#394f63', trim: '#5ec3dc', accent: '#9ae6f5', metal: '#cbd5e1' }),
    GREEN:   Object.freeze({ hair: '#6b8568', eye: '#3fb378', skin: '#f5d6b6', garb: '#375447', trim: '#6bc48e', accent: '#b7f0c8', metal: '#c2cac4' }),
    VIOLET:  Object.freeze({ hair: '#7c6b9c', eye: '#a67ae8', skin: '#f2d5c4', garb: '#42365c', trim: '#9b74d6', accent: '#d8b8ff', metal: '#c4bed4' })
  });
  const SEED_HAIR_SWATCHES = Object.freeze(['#474252', '#7c624c', '#a89682', '#52627a', '#8c5652', '#647568', '#c8b68e', '#6f5c82']);
  const SEED_SKIN_SWATCHES = Object.freeze(['#f8d8ba', '#f3cfa8', '#fae0c8', '#e8be96']);
  const CQ_COLOR_THEMES = Object.freeze({
    NEUTRAL: NEUTRAL_THEME,
    GOLD: TONE_PALETTE_PROFILES.GOLD,
    RED: TONE_PALETTE_PROFILES.RED,
    CYAN: TONE_PALETTE_PROFILES.CYAN,
    GREEN: TONE_PALETTE_PROFILES.GREEN,
    VIOLET: TONE_PALETTE_PROFILES.VIOLET
  });

  function createGridCanvas(w, h) {
    const rows = Array.from({ length: h }, () => new Array(w).fill('.'));
    const put = (x, y, ch) => { const ix = Math.round(x), iy = Math.round(y); if (ix >= 0 && ix < w && iy >= 0 && iy < h) rows[iy][ix] = ch; };
    const fill = (x, y, rw, rh, ch) => { for (let dy = 0; dy < rh; dy++) for (let dx = 0; dx < rw; dx++) put(x + dx, y + dy, ch); };
    const stamp = (ox, oy, art) => {
      for (let r = 0; r < art.length; r++) {
        const row = art[r];
        for (let c = 0; c < row.length; c++) if (row[c] !== '.' && row[c] !== ' ') put(ox + c, oy + r, row[c]);
      }
    };
    return { put, fill, stamp, toStrings: () => rows.map(r => r.join('')), rows };
  }

  // 全语义 4 阶调色板派生器（浅色/白发自动走冷灰蓝柔边，绝不脏褐或死黑）
  function buildProceduralPalettes(pal, tone, themeKey, isDowned, customColors = null, seed = 0) {
    pal = pal || K.getPal();
    const t = tone || (pal && pal.GOLD) || { hi: '#fff3c4', mid: '#d9a441', dark: '#734c18' };
    const normTheme = String(themeKey || 'NEUTRAL').toUpperCase();
    const base = TONE_PALETTE_PROFILES[normTheme] || CQ_COLOR_THEMES[normTheme] || NEUTRAL_THEME;
    const cc = customColors || {};
    const hSeed = (Number(seed) || 0) >>> 0;
    const hasSeed = hSeed > 0;
    const dim = (hex) => (isDowned ? K.mixHex(hex, '#18141c', 0.45) : hex);

    const seedHair = hasSeed ? SEED_HAIR_SWATCHES[hSeed % SEED_HAIR_SWATCHES.length] : base.hair;
    const seedSkin = hasSeed ? SEED_SKIN_SWATCHES[(hSeed >>> 4) % SEED_SKIN_SWATCHES.length] : base.skin;
    const toneTrim = (normTheme !== 'NEUTRAL' && t && t.mid) ? K.mixHex(base.trim, t.mid, 0.45) : base.trim;
    const toneAcc  = (normTheme !== 'NEUTRAL' && t && t.hi)  ? K.mixHex(base.accent, t.hi, 0.35) : base.accent;
    const toneGarb = (normTheme !== 'NEUTRAL' && t && t.dark) ? K.mixHex(base.garb, t.dark, 0.32) : base.garb;

    const hairR = Engine.deriveCQRamp(cc.hair || (normTheme === 'NEUTRAL' && !hasSeed ? base.hair : K.mixHex(base.hair, seedHair, hasSeed ? 0.55 : 0)), { hueShiftHi: 12, hueShiftLo: 16 });
    const garbR = Engine.deriveCQRamp(cc.garbMain || toneGarb, { hueShiftHi: 10, hueShiftLo: 14 });
    const trimR = Engine.deriveCQRamp(cc.garbTrim || toneTrim, { hueShiftHi: 8, hueShiftLo: 14 });
    const accR  = Engine.deriveCQRamp(cc.accent || toneAcc, { hueShiftHi: 10, hueShiftLo: 16 });
    const metR  = Engine.deriveCQRamp(cc.metal || base.metal, { hueShiftHi: 6, hueShiftLo: 12 });
    const eyeR  = Engine.deriveCQRamp(cc.eye || base.eye, { hueShiftHi: 8, hueShiftLo: 14 });

    const skinBase = cc.skin || seedSkin || base.skin || '#f8d8ba';
    const skinMid  = K.mixHex(skinBase, '#ff9955', 0.40);
    const skinOut  = K.mixHex(skinBase, '#cc5555', 0.48);
    const skinDeep = K.mixHex(skinBase, '#4c3244', 0.70);
    const noBlush  = cc.blush === 'none' || cc.blush === 'off';
    const blushHex = noBlush ? skinBase : (cc.blush && cc.blush !== 'auto' ? cc.blush : '#ff8899');
    const lipMain  = noBlush ? '#c25c58' : '#ee4444';

    const cqPalette = {
      K: { hex: '#332233', name: '暖深墨', group: '结构' },
      W: { hex: dim('#f6fbf8'), name: '极亮高光', group: '高光' },
      Y: { hex: dim('#ccccbb'), name: '上眼白柔灰', group: '面容' },
      I: { hex: dim('#f8f6ee'), name: '象牙亮白', group: '服饰' },
      S: { hex: dim(metR.hi), name: '亮金属', group: '金属' },
      M: { hex: dim(metR.mid), name: '中调金属', group: '金属' },
      D: { hex: dim(metR.dark), name: '暗金属', group: '金属' },
      O: { hex: dim(metR.selout), name: '金属柔边', group: '金属' },
      F: { hex: dim(skinBase), name: '亮肤', group: '面容' },
      f: { hex: dim(skinMid), name: '暖肤影', group: '面容' },
      s: { hex: dim(skinOut), name: '柔颌影', group: '面容' },
      k: { hex: dim(skinDeep), name: '深颌影', group: '面容' },
      P: { hex: dim(blushHex), name: '腮红', group: '面容' },
      L: { hex: dim(lipMain), name: '嘴唇主色', group: '面容' },
      l: { hex: dim('#aa3355'), name: '口角', group: '面容' },
      E: { hex: '#554444', name: '暖棕眼线', group: '面容' },
      e: { hex: dim(eyeR.mid), name: '眼瞳亮色', group: '面容' },
      q: { hex: dim(eyeR.dark), name: '眼瞳深色', group: '面容' },
      H: { hex: dim(hairR.hi), name: '发丝高光', group: '发饰' },
      h: { hex: dim(hairR.mid), name: '发丝主色', group: '发饰' },
      d: { hex: dim(hairR.dark), name: '发丝阴影', group: '发饰' },
      u: { hex: dim(hairR.selout), name: '发丝柔边', group: '发饰' },
      G: { hex: dim(garbR.hi), name: '主材质亮部', group: '服饰' },
      g: { hex: dim(garbR.mid), name: '主材质主色', group: '服饰' },
      c: { hex: dim(garbR.dark), name: '主材质暗面', group: '服饰' },
      b: { hex: dim(garbR.selout), name: '主材质柔边', group: '服饰' },
      T: { hex: dim(trimR.hi), name: '滚边亮部', group: '点缀' },
      t: { hex: dim(trimR.mid), name: '滚边主色', group: '点缀' },
      r: { hex: dim(trimR.dark), name: '滚边暗面', group: '点缀' },
      x: { hex: dim(trimR.selout), name: '滚边柔边', group: '点缀' },
      A: { hex: dim(accR.hi), name: '点缀亮部', group: '特效' },
      a: { hex: dim(accR.mid), name: '点缀主色', group: '特效' },
      v: { hex: dim(accR.dark), name: '点缀暗部', group: '特效' },
      z: { hex: dim(accR.selout), name: '点缀柔边', group: '特效' }
    };

    const mDim = (hex) => (isDowned ? K.mixHex(hex, pal.K0, 0.45) : hex);
    const mvuPalette = {
      K: pal.K0, W: mDim(pal.K3), Y: mDim(K.mixHex(pal.K2, pal.K3, 0.65)), I: mDim(pal.K3),
      S: mDim(K.mixHex(pal.K2, pal.K3, 0.72)), M: mDim(pal.K2), D: mDim(pal.K1), O: pal.K0,
      F: mDim(pal.K3), f: mDim(K.mixHex(pal.K2, pal.K3, 0.52)), s: mDim(pal.K2), k: mDim(pal.K1),
      P: mDim(noBlush ? pal.K3 : t.mid), L: mDim(t.mid), l: mDim(t.dark), E: pal.K0, e: mDim(t.mid), q: mDim(t.dark),
      H: mDim(K.mixHex(pal.K2, pal.K3, 0.68)), h: mDim(pal.K2), d: mDim(K.mixHex(pal.K1, pal.K2, 0.45)), u: pal.K0,
      G: mDim(K.mixHex(pal.K2, pal.K3, 0.52)), g: mDim(pal.K2), c: mDim(pal.K1), b: pal.K0,
      T: mDim(t.hi), t: mDim(t.mid), r: mDim(t.dark), x: pal.K0,
      A: mDim(t.hi), a: mDim(t.mid), v: mDim(t.dark), z: pal.K0
    };
    return { cqPalette, mvuPalette };
  }

  /* 中性 3/4 通用基础脸模 (ox=32, oy=34, 12x8) */
  function buildUniversalCQHeadBase(headBase = 'female', faceSlot = 'smile', blinking = false, scanStep = 0) {
    const g = createGridCanvas(12, 8);
    g.stamp(0, 0, [
      '.fFFFFFFFFf.',
      '.fFFFFFFFFf.',
      '.fFFFFFFFFf.',
      '.fFFFFFFFFf.',
      '.fFFFFFFFFf.',
      '.fFFFFFFFFf.',
      '..fFFFFFFs..',
      '..ssffffsk..'
    ]);
    if (headBase === 'female') {
      g.put(1, 5, 'P'); g.put(2, 5, 'P'); g.put(9, 5, 'P'); g.put(10, 5, 'P');
    } else if (headBase === 'universal') {
      g.put(2, 5, 'P'); g.put(9, 5, 'P');
    }
    if (faceSlot === 'cold' || faceSlot === 'scarred') {
      g.put(5, 6, 's'); g.put(6, 6, 'l'); g.put(7, 6, 's');
    } else if (headBase === 'male' && faceSlot !== 'smile') {
      g.put(5, 6, 'l'); g.put(6, 6, 'l'); g.put(7, 6, 'F');
    } else {
      g.put(5, 6, 'l'); g.put(6, 6, 'L'); g.put(7, 6, 'L');
    }
    if (blinking) {
      g.put(1, 3, 'E'); g.put(2, 3, 'E'); g.put(3, 3, 'E');
      g.put(9, 3, 'E'); g.put(10, 3, 'E');
    } else if (faceSlot === 'visor_scan') {
      g.fill(1, 2, 10, 3, 'K'); g.fill(2, 3, 8, 1, 'a');
      g.put(2 + (Math.abs(scanStep | 0) % 7), 3, 'W');
    } else if (faceSlot === 'glow') {
      g.put(1, 2, 'E'); g.put(2, 2, 'E'); g.put(3, 2, 'E');
      g.put(1, 3, 'E'); g.put(2, 3, 'a'); g.put(3, 3, 'W');
      g.put(1, 4, 'f'); g.put(2, 4, 'W'); g.put(3, 4, 'A');
      g.put(9, 2, 'E'); g.put(10, 2, 'E');
      g.put(9, 3, 'W'); g.put(10, 3, 'f');
      g.put(9, 4, 'A'); g.put(10, 4, 'f');
    } else if (faceSlot === 'cold') {
      g.put(1, 2, 'E'); g.put(2, 2, 'E'); g.put(3, 2, 'E');
      g.put(1, 3, 'E'); g.put(2, 3, 'E'); g.put(3, 3, 'q');
      g.put(1, 4, 'f'); g.put(2, 4, 'Y'); g.put(3, 4, 'e');
      g.put(9, 2, 'E'); g.put(10, 2, 'E');
      g.put(9, 3, 'E'); g.put(10, 3, 'f');
      g.put(9, 4, 'e'); g.put(10, 4, 'f');
    } else if (faceSlot === 'scarred') {
      g.fill(1, 2, 3, 3, 'K'); g.put(2, 3, 'D');
      g.put(9, 2, 'E'); g.put(10, 2, 'E');
      g.put(9, 3, 'q'); g.put(10, 3, 'f');
      g.put(9, 4, 'e'); g.put(10, 4, 'f');
    } else {
      g.put(1, 2, 'E'); g.put(2, 2, 'E'); g.put(3, 2, 'E');
      g.put(1, 3, 'E'); g.put(2, 3, 'Y'); g.put(3, 3, 'q');
      g.put(1, 4, 'f'); g.put(2, 4, 'W'); g.put(3, 4, 'e');
      g.put(9, 2, 'E'); g.put(10, 2, 'E');
      g.put(9, 3, 'q'); g.put(10, 3, 'f');
      g.put(9, 4, 'e'); g.put(10, 4, 'f');
    }
    return g.toStrings();
  }

  /* 极简中性解剖素体躯干 (ox=31, oy=42, 14x11，无题材/职业偏见，仅作为默认兜底锚点载体) */
  function buildNeutralMannequinBody(isDowned, bodyVariant = -1) {
    const g = createGridCanvas(14, 11);
    const v = Number(bodyVariant);
    if (v === 0) {
      // 翻领修身短装 + 阵营腰扣
      g.stamp(1, 0, [
        '..bGIWWIGb..',
        '.bGGgIIgGGb.',
        '.bGggTTggGb.',
        '.bggcAAcggb.',
        '.bgccSSccgb.',
        '.bGgccccgGb.',
        '..bGcTTcGb..',
        '..bccccccb..',
        '...fF..fF...',
        '...KK..KK...',
        '...KK..KK...'
      ]);
    } else if (v === 1) {
      // 披肩短斗篷 + 对称胸扣
      g.stamp(1, 0, [
        '.xtTIWWITtx.',
        'xtTTtAAtTTtx',
        'xrttGGGGttrx',
        '.xbGggggGbx.',
        '.bGggccggGb.',
        '.bggccccggb.',
        '..bGcTTcGb..',
        '..bccccccb..',
        '...fF..fF...',
        '...KK..KK...',
        '...KK..KK...'
      ]);
    } else if (v === 2) {
      // 厚实护肩战服 + 斜跨带
      g.stamp(1, 0, [
        'bSSGIWWIGSSb',
        'bMMggTTggMMb',
        '.bGGgTTgGGb.',
        '.bggcAAcggb.',
        '.bgccTTccgb.',
        '.bGgcMMcgGb.',
        '..bccccccb..',
        '..bGc..cGb..',
        '...fF..fF...',
        '...KK..KK...',
        '...KK..KK...'
      ]);
    } else if (v === 3) {
      // 长摆风衣/长袍轮廓 + 亮边滚条
      g.stamp(1, 0, [
        '..bTIWWITb..',
        '.bTGgAAgGTb.',
        '.bGggTTggGb.',
        '.bggcTTcggb.',
        '.bgccTTccgb.',
        '.bGgcTTcgGb.',
        'bGGccTTccGGb',
        'bGcccTTcccGb',
        '..bfF..fFb..',
        '...KK..KK...',
        '...KK..KK...'
      ]);
    } else {
      g.stamp(2, 0, [
        '.bGIIWIGb.',
        'bGGgIIgGGb',
        'bGggTTggGb',
        'bggcTTcggb',
        'bgccTTccgb',
        'bGgccccgGb',
        'bGccccccGb',
        '.bccccccb.',
        '..fF..fF..',
        '..KK..KK..',
        '..KK..KK..'
      ]);
    }
    if (isDowned) {
      g.fill(0, 9, 14, 2, '.');
      g.stamp(3, 8, ['KKK..KKK', 'KKK..KKK']);
    }
    return { ox: 31, oy: 42, grid: g.toStrings() };
  }

  /* 无副API资产时的中性程序化 3/4 像素剪影部件（零题材服饰偏见，严格避让 12×8 眼部区域 y:36..38） */
  function buildProceduralFallbackParts(headBase = 'female', seed = 0, arch = 'human') {
    const h = (Number(seed) || 1) >>> 0;
    const hairPool = headBase === 'male' ? [0, 3, 0, 1] : (headBase === 'universal' ? [0, 1, 2, 3] : [1, 2, 3, 1]);
    const hairIdx = hairPool[h % hairPool.length];
    const bodyVariant = arch === 'armored' || arch === 'boss' ? 2 : (arch === 'agile' ? 1 : ((h >>> 3) % 4));
    const hasMantle = arch === 'boss' || arch === 'armored' || arch === 'agile' || ((h >>> 6) % 3 === 0);

    // 1) 前发冠与偏分刘海（严格位于 y=30..35 及左耳鬓 x=30..32，绝不遮挡眼部 x=33..35 / 41..42, y=36..38）
    const hf = createGridCanvas(15, 11);
    if (hairIdx === 0) {
      // 利落短发
      hf.stamp(0, 0, [
        '....uHHHHHu....',
        '..uHHhhhhhHHu..',
        '.uhhHhhhhhhHhu.',
        '.uhhhdhhhhdhhu.',
        '.uhh..hhhh..du.',
        '.uhd........du.',
        '.udd.........u.',
        '..u............',
        '...............',
        '...............',
        '...............'
      ]);
    } else if (hairIdx === 1) {
      // 柔顺齐耳波波
      hf.stamp(0, 0, [
        '...uHHHHHHu....',
        '.uHHhhhhhhHHu..',
        'uhhHhhhhhhhHhu.',
        'uhhhdhhhhhdhhu.',
        'uhh...hhhh..hu.',
        'uhh.........du.',
        'uhd..........u.',
        'uhd............',
        '.ud............',
        '...............',
        '...............'
      ]);
    } else if (hairIdx === 2) {
      // 3/4 长偏分护颊刘海
      hf.stamp(0, 0, [
        '...uHHHHHHu....',
        '.uHHhhhhhhHHu..',
        'uhhHhhhhhhhHhu.',
        'uhhdhhhhhhdhhu.',
        'uhh..hhhhh..hu.',
        'uhh.........du.',
        'uhd..........u.',
        'uhd............',
        'udd............',
        '.ud............',
        '...............'
      ]);
    } else {
      // 束发顶冠 + 偏分刘海
      hf.stamp(0, 0, [
        '.....uHHHu.....',
        '...uHHhhhHHu...',
        '.uHHhhhhhhhHHu.',
        '.uhhHhhhhhhHhu.',
        '.uhhd..hhhh.du.',
        '.uhd........du.',
        '.udd.........u.',
        '..ud...........',
        '...............',
        '...............',
        '...............'
      ]);
    }

    // 2) 后发体积层（Z15，位于头与躯干之后，构成饱满 3/4 头部剪影）
    const hb = createGridCanvas(16, 15);
    if (hairIdx === 0) {
      hb.stamp(0, 0, [
        '....uddddddu....',
        '..udhhhhhhhhdu..',
        '.udhhhhhhhhhhdu.',
        '.udhhhhhhhhhhdu.',
        '.uddhhhhhhhhddu.',
        '.udddhhhhhhdddu.',
        '..uddddddddddu..',
        '...uudddddduu...',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................'
      ]);
    } else if (hairIdx === 1) {
      hb.stamp(0, 0, [
        '...uddddddddu...',
        '.udhhhhhhhhhhdu.',
        'udhhhhhhhhhhhhdu',
        'udhhhhhhhhhhhhdu',
        'uddhhhhhhhhhhddu',
        'udddhhhhhhhhdddu',
        'uddddhhhhhhddddu',
        '.udddhhhhhhdddu.',
        '..udddhhhhdddu..',
        '...uudddddduu...',
        '................',
        '................',
        '................',
        '................',
        '................'
      ]);
    } else if (hairIdx === 2) {
      hb.stamp(0, 0, [
        '...uddddddddu...',
        '.udhhhhhhhhhhdu.',
        'udhhhhhhhhhhhhdu',
        'udhhhhhhhhhhhhdu',
        'uddhhhhhhhhhhddu',
        'udddhhhhhhhhdddu',
        'udddhhhhhhhhdddu',
        'udddhhhhhhhddddu',
        'udddhhhhhhdddddu',
        'uddddhhhhddddddu',
        '.udddhhhhdddddu.',
        '..uddddddddddu..',
        '...uudddddduu...',
        '................',
        '................'
      ]);
    } else {
      hb.stamp(0, 0, [
        '....uddddddu....',
        '..udhhhhhhhhdu..',
        '.udhhhhhhhhhhdu.',
        'uudhhhhhhhhhhdu.',
        'udddhhhhhhhhddu.',
        'udddhhhhhhhdddu.',
        'uddd.uddddddu...',
        'udd.............',
        '.ud.............',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................'
      ]);
    }

    // 3) 可选斜后披肩/围巾剪影（Z12，挂躯干后方，随呼吸律动增强层次）
    let backGrid = null;
    if (hasMantle) {
      const mb = createGridCanvas(10, 9);
      mb.stamp(0, 0, [
        '....xTTtx.',
        '...xtTTtrx',
        '..xttTtrrx',
        '.xtttrrrrx',
        'xtttrrrrx.',
        'xtrrrrrx..',
        '.xrrrrx...',
        '..xxxx....',
        '..........'
      ]);
      backGrid = mb.toStrings();
    }

    return {
      variantTag: `sil_h${hairIdx}_b${bodyVariant}${hasMantle ? '_m' : ''}`,
      bodyVariant,
      hairFront: { ox: 30, oy: 30, grid: hf.toStrings() },
      hairBack:  { ox: 28, oy: 31, grid: hb.toStrings() },
      mantleBack: backGrid ? { ox: 26, oy: 42, grid: backGrid } : null
    };
  }

  function buildHumanRig(dna, pal, tone, toneKey, opts = {}) {
    const d = dna || {};
    const headBase = d.headBase || (d.blushMode === 'none' ? 'male' : 'female');
    const faceSlot = d.faceSlot || 'smile';
    const garbSlot = d.garbSlot || 'neutral';
    const headwearSlot = d.headSlot || 'none';
    const backSlot = d.backSlot || 'none';
    const poseState = d.poseState || 'stand';
    const isDowned = poseState === 'downed';
    const seed = Number(d.seed || opts.seed || 0) >>> 0;
    const arch = String(d.arch || d.archetype || 'human');

    const resolvedThemeKey = (toneKey && TONE_PALETTE_PROFILES[String(toneKey).toUpperCase()])
      ? String(toneKey).toUpperCase()
      : ((d.colorTheme && TONE_PALETTE_PROFILES[String(d.colorTheme).toUpperCase()]) ? String(d.colorTheme).toUpperCase() : 'NEUTRAL');
    const effColors = Object.assign({}, opts.customColors || {});
    if (headBase === 'male' || d.blushMode === 'none') effColors.blush = 'none';
    const { cqPalette, mvuPalette } = buildProceduralPalettes(pal, tone, resolvedThemeKey, isDowned, effColors, seed);

    const builtinOff = typeof MVU_PART_LIB !== 'undefined' && MVU_PART_LIB.isBuiltinDisabled();
    const resolveCustom = (slotType, key) => {
      if (typeof MVU_PART_LIB === 'undefined') return null;
      if (key && String(key).startsWith('cpart:')) return MVU_PART_LIB.getPart(key);
      if (builtinOff && key !== 'none') { const list = MVU_PART_LIB.listParts(slotType); if (list.length) return list[0]; }
      return null;
    };

    const customTorso = resolveCustom('torso', garbSlot);
    const customHead  = resolveCustom('head',  headwearSlot);
    const customBack  = resolveCustom('back',  backSlot);

    const useFallbackSilhouette = opts.fallbackSilhouette !== false && !builtinOff;
    const silParts = useFallbackSilhouette ? buildProceduralFallbackParts(headBase, seed || K.hash32(`${headBase}|${faceSlot}|${resolvedThemeKey}|${arch}`), arch) : null;

    const bodyPart = (!builtinOff && !customTorso)
      ? buildNeutralMannequinBody(isDowned, silParts ? silParts.bodyVariant : -1)
      : null;
    const bodyOX = bodyPart ? bodyPart.ox : 31;
    const bodyOY = bodyPart ? bodyPart.oy : 42;
    const bodyGrid = customTorso ? customTorso.grid : (bodyPart ? bodyPart.grid : [['.']]);

    const layers = [];
    const torsoSockets = (customTorso && customTorso.sockets)
      ? {
          origin70: { x: (customTorso.sockets.neck ? customTorso.sockets.neck.x : (bodyGrid[0]?.length || 12) * 0.5) - 38, y: (customTorso.sockets.neck ? customTorso.sockets.neck.y : 0) - 42 },
          neck: customTorso.sockets.neck || { x: (bodyGrid[0]?.length || 12) * 0.5, y: 0 },
          back: customTorso.sockets.back || { x: (bodyGrid[0]?.length || 12) * 0.5, y: (bodyGrid.length || 10) * 0.42 }
        }
      : { origin70: { x: -bodyOX, y: -bodyOY }, neck: { x: 38 - bodyOX, y: 42 - bodyOY }, back: { x: 38 - bodyOX, y: 46 - bodyOY } };

    // 躯干层 (Root, Z20)
    layers.push({
      id: 'torso', name: customTorso ? (customTorso.name || '躯干·自定') : (silParts ? '中性程序剪影躯干' : '中性素体躯干'), boneRole: 'body', parentId: null, zIndex: 20,
      x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1,
      pivotX: customTorso ? (customTorso.pivotX ?? 0.5) : 0,
      pivotY: customTorso ? (customTorso.pivotY ?? 0.9) : 0,
      sockets: torsoSockets,
      blendMode: (customTorso && customTorso.blendMode) || 'normal',
      skipOutline: Boolean(customTorso && customTorso.skipOutline),
      flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
      grid: bodyGrid
    });

    // 自定义背饰 (优先 cpart:) 或 中性程序化后披肩剪影 (Z12)
    if (customBack) {
      layers.push({
        id: 'acc_back', name: customBack.name || '背饰·自定', boneRole: 'cape', parentId: 'torso', attachSocket: 'back', zIndex: 10,
        x: Number(customBack.attachOffsetX) || 0, y: Number(customBack.attachOffsetY) || 0,
        angle: 0, scaleX: 1, scaleY: 1,
        pivotX: customBack.pivotX ?? 0.72, pivotY: customBack.pivotY ?? 0.40,
        blendMode: customBack.blendMode || 'normal', skipOutline: Boolean(customBack.skipOutline),
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: customBack.grid
      });
    } else if (silParts && silParts.mantleBack) {
      layers.push({
        id: 'acc_back', name: '程序剪影·披肩', boneRole: 'cape', parentId: 'torso', attachSocket: 'origin70', zIndex: 12,
        x: silParts.mantleBack.ox, y: silParts.mantleBack.oy, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
        blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: silParts.mantleBack.grid
      });
    }

    // 中性通用脸底模 (Z30) 或自定义头部 (cpart:)
    if (customHead) {
      layers.push({
        id: 'head', name: customHead.name || '头部·自定', boneRole: 'head', parentId: 'torso', attachSocket: 'neck', zIndex: 30,
        x: Number(customHead.attachOffsetX) || 0, y: Number(customHead.attachOffsetY) || 0,
        angle: 0, scaleX: 1, scaleY: 1,
        pivotX: customHead.pivotX ?? 0.5, pivotY: customHead.pivotY ?? 1.0,
        blendMode: customHead.blendMode || 'normal', skipOutline: Boolean(customHead.skipOutline),
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: customHead.grid
      });
    } else if (!builtinOff) {
      const headGrid = buildUniversalCQHeadBase(headBase, faceSlot, Boolean(opts.blinking), opts.scanStep || 0);
      layers.push({
        id: 'head_base', name: '中性裸脸底模·' + headBase, boneRole: 'head', parentId: 'torso', attachSocket: 'origin70', zIndex: 30,
        x: 32, y: 34, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
        sockets: { origin70: { x: -32, y: -34 } },
        blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: headGrid
      });
      if (silParts) {
        layers.push({
          id: 'hair_back', name: '程序剪影·后发', boneRole: 'hair', parentId: 'head_base', attachSocket: 'origin70', zIndex: 15,
          x: silParts.hairBack.ox, y: silParts.hairBack.oy, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
          blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: silParts.hairBack.grid
        });
        layers.push({
          id: 'hair_front', name: '程序剪影·前发', boneRole: 'hair', parentId: 'head_base', attachSocket: 'origin70', zIndex: 35,
          x: silParts.hairFront.ox, y: silParts.hairFront.oy, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
          blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: silParts.hairFront.grid
        });
      }
    }

    layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const draft = {
      id: (silParts ? ('sil_chassis_' + silParts.variantTag + '_') : 'neutral_chassis_') + headBase + '_' + faceSlot,
      name: silParts ? '程序化中性剪影' : '中性通用素体',
      stageW: 32, stageH: 32, outlineMode: silParts ? 'cq02' : 'none', outlineRatio: 0.20,
      palette: cqPalette, mvuPalette, layers
    };
    const fitted = Engine.autoFitRigStage(draft, { minW: 32, minH: 32, padX: 2, padTop: 2, padBottom: 2 });
    for (const L of fitted.layers) {
      L.x = Math.round(Number(L.x) || 0);
      L.y = Math.round(Number(L.y) || 0);
    }
    const normRig = Engine.normalizeRig(fitted);
    if (silParts) {
      normRig.meta = Object.assign({}, normRig.meta || {}, {
        isProceduralFallback: true,
        silhouetteVariant: silParts.variantTag,
        toneKey: resolvedThemeKey
      });
    }
    return normRig;
  }

  function assemblePartsToRig() { return buildHumanRig({}, K.getPal(), K.getPal().GOLD, 'NEUTRAL', {}); }

  function adaptMvuPalette(rawMvu, pal, tone, isDowned) {
    if (!rawMvu || typeof rawMvu !== 'object') return null;
    const t = tone || pal.GOLD, out = {};
    for (const [k, hex] of Object.entries(rawMvu)) {
      const hStr = typeof hex === 'string' ? hex : (hex && hex.hex ? hex.hex : '#888888');
      const [r, g, b] = Engine.hexToRGBA(hStr);
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      let mapped;
      if (sat > 0.28) {
        if (r > g + 45 && r > b + 45) mapped = lum > 0.42 ? pal.RED.mid : pal.RED.dark;
        else if (b > r + 35 && g > r + 25) mapped = lum > 0.55 ? pal.CYAN.hi : pal.CYAN.mid;
        else mapped = lum > 0.62 ? t.hi : (lum > 0.34 ? t.mid : t.dark);
      } else {
        if (lum > 0.82) mapped = pal.K3;
        else if (lum > 0.55) mapped = K.mixHex(pal.K2, pal.K3, (lum - 0.55) / 0.27);
        else if (lum > 0.25) mapped = K.mixHex(pal.K1, pal.K2, (lum - 0.25) / 0.30);
        else mapped = K.mixHex(pal.K0, pal.K1, lum / 0.25);
      }
      out[k] = isDowned ? K.mixHex(mapped, pal.K0, 0.45) : mapped;
    }
    return out;
  }

  function resolveRigAndPalette(dna, pal, tone, toneKey, opts = {}) {
    const isDowned = dna?.poseState === 'downed';
    const cqColorMode = opts.cqColorMode || 'cq_orig';
    if (opts.customRig && Array.isArray(opts.customRig.layers) && opts.customRig.layers.length > 0) {
      const rig = opts.customRig;
      let paletteOverride = null;
      if (cqColorMode === 'mvu') paletteOverride = adaptMvuPalette(rig.mvuPalette || rig.palette, pal, tone, isDowned);
      else if (isDowned) paletteOverride = Object.fromEntries(Object.entries(rig.palette || {}).map(([k, v]) => [k, K.mixHex(typeof v === 'string' ? v : v.hex, '#14161c', 0.45)]));
      return { rig, paletteOverride, source: 'custom', isProceduralFallback: false };
    }
    const rig = buildHumanRig(dna || {}, pal, tone, toneKey || 'NEUTRAL', opts);
    return {
      rig,
      paletteOverride: cqColorMode === 'mvu' ? rig.mvuPalette : null,
      source: 'procedural',
      isProceduralFallback: Boolean(rig?.meta?.isProceduralFallback)
    };
  }

  /* 刚体头部组零分裂呼吸：head_base + hair_back + hair_front + headwear 相对位移恒为 0，仅 +1px 向下沉肩 */
  function sampleTheaterRigPose(rig, frameState = {}, dna = {}) {
    if (!rig || !Array.isArray(rig.layers)) return rig;
    const t = frameState.tSec || 0;
    const poseState = dna?.poseState || 'stand';
    const animPreset = frameState.animPreset || 'theater';
    if (animPreset === 'none') return rig;
    const breathDip = Math.sin(t * 3.8) > 0.55 ? 1 : 0;
    const isFloat = poseState === 'float' || animPreset === 'float';
    const floatY = isFloat ? Math.round(Math.sin(t * 3.2) * 1.2) - 1 : 0;
    const squashY = (frameState.landSquash || 0) > 0.35 ? 1 : 0;
    const kickLift = (frameState.strikeKick || 0) > 0.45 ? -1 : 0;
    const kickForward = (frameState.strikeKick || 0) > 0.55 ? 1 : 0;
    const posedLayers = rig.layers.map((L) => {
      const copy = Object.assign({}, L);
      const id = String(L.id || '').toLowerCase();
      const baseX = Number(L.x) || 0;
      const baseY = Number(L.y) || 0;
      copy.angle = 0;
      if (!L.parentId) {
        copy.x = baseX + kickForward;
        copy.y = baseY + floatY + squashY;
      } else if (id === 'head_base' || id === 'head') {
        copy.y = baseY + breathDip + kickLift;
      } else if (id === 'hair_back' || id === 'hair_front' || id === 'headwear') {
        copy.y = baseY;
      } else if (id === 'acc_back' || id === 'prop_front' || id === 'companion') {
        copy.y = baseY + breathDip + kickLift;
      }
      return copy;
    });
    return Object.assign({}, rig, { layers: posedLayers });
  }

  return { LIB_VER, CQ_COLOR_THEMES, buildProceduralPalettes, buildUniversalCQHeadBase, buildNeutralMannequinBody, buildHumanRig, assemblePartsToRig, resolveRigAndPalette, sampleTheaterRigPose };
})(MONO_KERNEL, CQPixelEngine);
if (typeof globalThis !== 'undefined') { globalThis.MVU_PART_LIB = MVU_PART_LIB; globalThis.MVU_CHARACTER_RIG_LIB = MVU_CHARACTER_RIG_LIB; }

/* ===== MODULE: 04-l2-char-compiler.js ===== */
/**
 * MVU_CHAR_COMPILER v3.0.0 — 纯通用中性底模 + 1D/自定件蓝图编译器（零预设服装/发型）
 */
(function (root, factory) {
  root.MVU_CHAR_COMPILER = factory(root.CQPixelEngine, root.MVU_CHARACTER_RIG_LIB);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine, RigLib) {
  'use strict';

  const COMPILER_VER = '3.0.0-pure-chassis-compiler';
  const RE_THINK = /<(think|thinking|thought|reasoning|analysis)[^>]*>[\s\S]*?<\/\1\s*>/gi;

  const VALID_HEAD_BASES = ['female', 'universal', 'male'];
  const VALID_FACES      = ['smile', 'determined', 'cold', 'glow', 'scarred', 'visor_scan'];
  const VALID_GARBS      = ['neutral'];
  const VALID_HAIRS      = ['none'];
  const VALID_HEADWEARS  = ['none'];
  const VALID_HEADS      = ['none'];
  const VALID_BACKS      = ['none'];
  const VALID_HANDS      = ['none'];

  function fnv1a(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36);
  }

  function extractStoryAppearance(charName, storyText, charMeta) {
    const meta = (charMeta && typeof charMeta === 'object') ? charMeta : {};
    const chunks = [];
    if (meta.role) chunks.push('职阶:' + meta.role);
    if (meta.camp) chunks.push('阵营:' + meta.camp);
    if (Array.isArray(meta.keywords) && meta.keywords.length) chunks.push('关键词:' + meta.keywords.slice(0, 5).join('/'));
    const raw = String(storyText || '').replace(/\r\n/g, '\n').trim();
    if (raw) chunks.push('描述:' + raw.slice(0, 220));
    return chunks.join(' | ').slice(0, 320);
  }

  function validateBlueprintSemantics(bp, roleContext = '') {
    const out = Engine.clone(bp);
    const probe = String(out.name + ' ' + roleContext + ' ' + (out.archetype || '')).toLowerCase();
    const isGrim = /反派|魔王|暗夜|刺客|硬汉|冷峻|冷酷|villain|boss/.test(probe);
    const isMale = /男|少年|大叔|铁拳|male/.test(probe);
    out.slots.hand = 'none';
    if (isMale && !bp.slots.headBase) out.slots.headBase = 'male';
    if ((isGrim || out.slots.headBase === 'male') && out.colors && !out.colors.blush) out.colors.blush = 'none';
    return out;
  }

  function formatBibleAppendText(bibleText) {
    const trimmed = String(bibleText || '').trim();
    if (!trimmed) return '';
    return '\n\n【用户美学规范附加约束】\n' + trimmed.slice(0, 1200);
  }

  function getDefaultSubSystemPrompt() {
    return `你是《克鲁塞德战记》(Crusaders Quest) 资深像素角色配色与造型主美（无固定题材或预设服装限制）。
你热爱精益求精、明快且富有层次感的像素色彩搭配，绝不容许发色与服装糊成一团或使用死黑 #000000。
请调动你对经典像素画色相偏移（Hue-Shifting）与 CQ 角色高反差配色的专业直觉，根据角色描述输出唯一一个合法 JSON：
{
  "name": "角色短名(2-6字)",
  "slots": {
    "headBase": "female | universal | male",
    "face": "smile | determined | cold | glow | scarred | visor_scan",
    "pose": "stand | float | downed"
  },
  "colors": {
    "hair": "#RRGGBB", "eye": "#RRGGBB", "skin": "#f8d8ba", "blush": "auto 或 none",
    "garbMain": "#RRGGBB", "garbTrim": "#RRGGBB", "accent": "#RRGGBB", "metal": "#RRGGBB"
  }
}`;
  }

  function buildSubApiBlueprintPrompt(charName, storyContext, _manifest, usedSignatures, opts = {}) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const customSys = (typeof o.systemPromptOverride === 'string' && o.systemPromptOverride.trim())
      ? o.systemPromptOverride.trim()
      : getDefaultSubSystemPrompt();
    const bibleBlock = o.injectBible !== false ? formatBibleAppendText(o.aestheticBibleText) : '';
    const sys = customSys + bibleBlock;
    const avoidNote = (Array.isArray(usedSignatures) && usedSignatures.length)
      ? '\n已占用组合指纹：' + usedSignatures.slice(-6).join(', ')
      : '';
    const usr = '角色：' + (charName || '新角色') + '\n描述：' + (storyContext || '自定义角色') + avoidNote + '\n请严格只输出一个合法 JSON 对象。';
    return [{ role: 'system', content: sys }, { role: 'user', content: usr }];
  }

  function normalizeBlueprint(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const sl = (src.slots && typeof src.slots === 'object') ? src.slots : ((src.parts && typeof src.parts === 'object') ? src.parts : {});
    const colors = (src.colors && typeof src.colors === 'object') ? src.colors : {};
    const pickValid = (v, list, fb) => (list.includes(v) || String(v || '').startsWith('cpart:')) ? v : fb;
    const rawHw = sl.headwear !== undefined ? sl.headwear : sl.head;
    const rawBody = sl.body || sl.garb || sl.torso;
    return {
      schema: 'MVU_CHAR_BLUEPRINT_V7_PURE',
      name: String(src.name || '未命名角色').trim(),
      archetype: String(src.archetype || '').trim(),
      slots: {
        headBase: pickValid(sl.headBase, VALID_HEAD_BASES, 'female'),
        face: pickValid(sl.face, VALID_FACES, 'smile'),
        body: pickValid(rawBody, VALID_GARBS, 'neutral'),
        garb: pickValid(rawBody, VALID_GARBS, 'neutral'),
        hair: pickValid(sl.hair, VALID_HAIRS, 'none'),
        headwear: pickValid(rawHw, VALID_HEADWEARS, 'none'),
        head: pickValid(rawHw, VALID_HEADWEARS, 'none'),
        back: pickValid(sl.back, VALID_BACKS, 'none'),
        hand: 'none',
        pose: ['stand', 'float', 'downed'].includes(sl.pose) ? sl.pose : 'stand'
      },
      colors: {
        hair: colors.hair || null, eye: colors.eye || null, skin: colors.skin || null, blush: colors.blush || null,
        garbMain: colors.garbMain || colors.garb || null, garbTrim: colors.garbTrim || colors.trim || null,
        accent: colors.accent || null, metal: colors.metal || null
      },
      customParts: (src.customParts && typeof src.customParts === 'object') ? src.customParts : null
    };
  }

  function parseBlueprintResponse(rawText) {
    if (typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.parseLlmJsonSafe) {
      return normalizeBlueprint(globalThis.MVU_SEMANTIC_CODEC.parseLlmJsonSafe(rawText));
    }
    let txt = String(rawText || '').replace(RE_THINK, '').trim().replace(/^```(?:json|javascript|js)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('蓝图返回中未检测到 JSON 对象');
    return normalizeBlueprint(JSON.parse(txt.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1')));
  }

  function computeBlueprintSignature(bp) {
    const n = normalizeBlueprint(bp);
    return 'bp_' + fnv1a([n.slots.headBase, n.slots.face, n.slots.body, n.slots.headwear, n.slots.back, n.colors.hair || '', n.colors.garbMain || ''].join('|'));
  }

  function compileBlueprint(rawBlueprint, _unused, opts = {}) {
    const bp = validateBlueprintSemantics(normalizeBlueprint(rawBlueprint), opts.roleContext || '');
    const lib = opts.rigLib || RigLib || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB : null);
    if (bp.customParts && Object.keys(bp.customParts).length && typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.decompileIsolatedTextToRig) {
      const dec = globalThis.MVU_SEMANTIC_CODEC.decompileIsolatedTextToRig(bp, null, { rigLib: lib });
      return { rig: dec.rig, blueprint: bp, signature: computeBlueprintSignature(bp), recolorStats: { customParts: Object.keys(bp.customParts).length } };
    }
    if (!lib || typeof lib.buildHumanRig !== 'function') throw new Error('MVU_CHAR_COMPILER requires MVU_CHARACTER_RIG_LIB');
    const pal = (typeof MONO_KERNEL !== 'undefined') ? MONO_KERNEL.getPal() : { K0: '#08090c', K1: '#1e222a', K2: '#6b7280', K3: '#ecefe9', GOLD: { hi: '#fff3c4', mid: '#d9a441', dark: '#734c18' } };
    const rig = lib.buildHumanRig({
      headBase: bp.slots.headBase, hairSlot: 'none', headSlot: bp.slots.headwear,
      faceSlot: bp.slots.face, garbSlot: bp.slots.body, handSlot: 'none', backSlot: bp.slots.back,
      poseState: bp.slots.pose, blushMode: bp.colors.blush === 'none' ? 'none' : 'auto'
    }, pal, pal.GOLD, 'NEUTRAL', { customColors: bp.colors });
    rig.name = bp.name;
    rig.id = 'bp_' + fnv1a(bp.name + '_' + computeBlueprintSignature(bp));
    return { rig, blueprint: bp, signature: computeBlueprintSignature(bp), recolorStats: { procedural: Object.values(bp.colors).filter(Boolean).length } };
  }

  function buildMockBlueprint(promptText) {
    const raw = String(promptText || '').trim();
    const isMale = /男|少年|大叔|硬汉/.test(raw);
    const name = raw.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(0, 6) || '中性素体';
    return JSON.stringify({
      name,
      slots: { headBase: isMale ? 'male' : 'female', face: isMale ? 'determined' : 'smile', pose: 'stand' },
      colors: { hair: '#94a3b8', eye: '#5c7cfa', skin: '#f8d8ba', blush: isMale ? 'none' : 'auto', garbMain: '#6c757d', garbTrim: '#cbd5e1', accent: '#4dabf7', metal: '#adb5bd' }
    });
  }

  return {
    COMPILER_VER, VALID_HEAD_BASES, VALID_FACES, VALID_GARBS, VALID_HAIRS, VALID_HEADWEARS, VALID_HEADS, VALID_BACKS, VALID_HANDS,
    extractStoryAppearance, validateBlueprintSemantics, getDefaultSubSystemPrompt, buildSubApiBlueprintPrompt,
    normalizeBlueprint, parseBlueprintResponse, computeBlueprintSignature, compileBlueprint, buildMockBlueprint
  };
}));

/* ===== MODULE: 05-l2a-card-adapter.js ===== */
/* ==================== L2a+ · 角色卡/绘图多格式自动解析与重绘适配器 ==================== */
/* 纯函数模块 (Zero DOM)：支持 SillyTavern V1/V2 JSON、PNG chara 块二进制解码、MVU <character> 文本、CQ 2.1 Rig JSON */

const MVU_CARD_ADAPTER = ((K, Engine) => {
  'use strict';

  const ADAPTER_VER = '2.1.0-card-auto';

  // 从 PNG 二进制 Uint8Array 中无依赖提取 SillyTavern 的 tEXt "chara" 块（Base64 JSON）
  function extractCharaFromPngBytes(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 33) return null;
    // PNG magic: 89 50 4E 47 0D 0A 1A 0A
    if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4E || bytes[3] !== 0x47) return null;
    let off = 8;
    const dec = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    const decodeAscii = (u8, s, e) => {
      let out = '';
      for (let i = s; i < e; i++) out += String.fromCharCode(u8[i]);
      return out;
    };
    const b64ToUtf8 = (b64) => {
      const clean = b64.replace(/\s+/g, '');
      if (typeof Buffer !== 'undefined') return Buffer.from(clean, 'base64').toString('utf8');
      if (typeof atob === 'function') {
        const bin = atob(clean);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return dec ? dec.decode(arr) : decodeURIComponent(escape(bin));
      }
      return '';
    };

    while (off + 12 <= bytes.length) {
      const len = ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
      const type = decodeAscii(bytes, off + 4, off + 8);
      const dataStart = off + 8;
      const dataEnd = dataStart + len;
      if (dataEnd > bytes.length) break;
      if (type === 'tEXt' || type === 'iTXt') {
        let nul = dataStart;
        while (nul < dataEnd && bytes[nul] !== 0) nul++;
        const keyword = decodeAscii(bytes, dataStart, nul).toLowerCase();
        if (keyword === 'chara' || keyword === 'ccv3') {
          let textStart = nul + 1;
          if (type === 'iTXt') {
            // compressionFlag(1), compressionMethod(1), langTag\0, translated\0
            textStart += 2;
            while (textStart < dataEnd && bytes[textStart] !== 0) textStart++;
            textStart++;
            while (textStart < dataEnd && bytes[textStart] !== 0) textStart++;
            textStart++;
          }
          const b64Str = decodeAscii(bytes, textStart, dataEnd);
          const jsonStr = b64ToUtf8(b64Str);
          if (jsonStr) {
            try { return JSON.parse(jsonStr); } catch (_) {}
          }
        }
      }
      off = dataEnd + 4; // skip CRC
      if (type === 'IEND') break;
    }
    return null;
  }

  // 解析 MVU <character> 文本格式
  function parseMvuCharacterText(rawText) {
    const cleaned = String(rawText || '')
      .replace(/<\/?character>/gi, '')
      .trim();
    if (!cleaned) return null;
    const lines = cleaned.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const kv = {};
    const details = [];
    for (const line of lines) {
      for (const seg of line.split(/[|｜]/).map(s => s.trim()).filter(Boolean)) {
        const idx = seg.search(/[:：]/);
        if (idx <= 0) continue;
        const k = seg.slice(0, idx).trim();
        const v = seg.slice(idx + 1).trim();
        if (!k || !v) continue;
        kv[k] = v;
        if (!/^(?:名称|角色|名字|目标|阵营|职阶|职业|身份|面板|关键词|标签|地点|场景)$/.test(k)) {
          details.push({ k, v });
        }
      }
    }
    const target = kv['名称'] || kv['角色'] || kv['名字'] || kv['目标'] || '';
    if (!target && !details.length) return null;
    const kwStr = kv['关键词'] || kv['标签'] || '';
    const keywords = kwStr ? kwStr.split(/[,，、/\s]+/).filter(Boolean).slice(0, 6) : [];
    return {
      importKind: 'character_card',
      sourceFormat: 'mvu_character_text',
      loc: kv['地点'] || kv['场景'] || '旧城区石街',
      parsed: {
        target: target || '导入角色',
        coreName: (target || '导入角色').split(/[·•(（]/)[0].trim(),
        camp: kv['阵营'] || (/敌|反派|魔王|首领/.test(cleaned) ? '敌方' : (/友|同伴|骑士|盟友/.test(cleaned) ? '友方' : '中立')),
        role: kv['职阶'] || kv['职业'] || kv['身份'] || '冒险者',
        panel: kv['面板'] || 'HP:48 | AC:15 | DC:13',
        keywords,
        details: details.length ? details : [{ k: '外观武装', v: cleaned.slice(0, 140) }]
      },
      customRig: null
    };
  }

  // 解析 SillyTavern V1/V2 角色卡 JSON 并自动适配 02_character 视觉语义
  function adaptSillyTavernCard(cardObj) {
    const d = K.isObj(cardObj?.data) ? cardObj.data : cardObj;
    if (!K.isObj(d) || (!d.name && !d.description && !d.personality)) return null;
    const name = String(d.name || '未命名角色').trim();
    const coreName = name.split(/[·•(（\s]/)[0].trim() || name;
    const desc = String(d.description || '').trim();
    const personality = String(d.personality || '').trim();
    const scenario = String(d.scenario || '').trim();
    const firstMes = String(d.first_mes || '').trim();
    const tags = Array.isArray(d.tags) ? d.tags.map(t => String(t).trim()).filter(Boolean) : [];
    const probe = `${name} ${desc} ${personality} ${tags.join(' ')}`;

    // 自动提取阵营、职阶、面板与台词
    let camp = '中立';
    if (/enemy|villain|boss|demon|敌方|反派|魔王|邪恶|首领|敌人/i.test(probe)) camp = '敌方';
    else if (/ally|companion|hero|knight|paladin|friend|友方|同伴|盟友|骑士|勇者|伙伴|守护/i.test(probe)) camp = '友方';

    let role = tags[0] || '';
    if (!role) {
      if (/knight|paladin|骑士|圣骑/i.test(probe)) role = '圣殿骑士';
      else if (/mage|witch|wizard|sorcerer|法师|魔女|术士/i.test(probe)) role = '秘法术士';
      else if (/assassin|rogue|thief|刺客|盗贼|影/i.test(probe)) role = '暗影行者';
      else if (/detective|investigator|侦探|调查员/i.test(probe)) role = '调查员';
      else if (/mech|cyborg|android|机甲|义体|构造/i.test(probe)) role = '机甲构装';
      else if (/demon|lord|boss|魔王|领主/i.test(probe)) role = '深渊领主';
      else if (/archer|ranger|hunter|弓|游侠|猎手/i.test(probe)) role = '荒野游侠';
      else role = '导入角色';
    }

    // 自动提取 HP/AC/DC 或按文本估算面板
    const hpM = probe.match(/(?:HP|生命)\s*[:：=]?\s*(\d+)/i);
    const acM = probe.match(/(?:AC|护甲)\s*[:：=]?\s*(\d+)/i);
    const dcM = probe.match(/(?:DC|难度)\s*[:：=]?\s*(\d+)/i);
    let panel = '';
    if (hpM || acM || dcM) {
      const parts = [];
      if (hpM) parts.push(`HP:${hpM[1]}`);
      if (acM) parts.push(`AC:${acM[1]}`);
      if (dcM) parts.push(`DC:${dcM[1]}`);
      panel = parts.join(' | ');
    } else if (/civilian|student|merchant|平民|学者|店主|日常/i.test(probe) && !/sword|gun|magic|剑|枪|魔|战/i.test(probe)) {
      panel = '平民';
    } else {
      panel = camp === '敌方' ? 'HP:88 | AC:17 | DC:15' : 'HP:56 | AC:16 | DC:14';
    }

    // 从 first_mes 截取一句典型台词
    let quote = '';
    const qM = firstMes.match(/[“"「『]([^”"」』]{4,40})[”"」』]/);
    if (qM) quote = qM[1].trim();
    else if (firstMes) quote = firstMes.replace(/\*[^*]*\*/g, '').trim().slice(0, 34);

    // 补充英文特征词到中文映射，让 L2a decodeSpriteDna 精准命中骨骼部件
    const enHints = [];
    if (/wing|angel|羽翼|翅膀/i.test(probe)) enHints.push('羽翼');
    if (/horn|demon|角/i.test(probe)) enHints.push('双角');
    if (/crown|princess|queen|king|皇冠|王冠/i.test(probe)) enHints.push('皇冠');
    if (/hood|cloak|兜帽|斗篷/i.test(probe)) enHints.push('兜帽 披风');
    if (/hat|fedora|帽/i.test(probe)) enHints.push('宽檐帽');
    if (/helmet|armor|plate|重盔|板甲/i.test(probe)) enHints.push('重盔 重装板甲');
    if (/visor|goggle|cyber|目镜|赛博/i.test(probe)) enHints.push('战术目镜');
    if (/long hair|silver hair|white hair|长发|白发/i.test(probe)) enHints.push('长发');
    if (/ponytail|马尾/i.test(probe)) enHints.push('高马尾');
    if (/sword|blade|katana|剑|刀/i.test(probe)) enHints.push('长剑');
    if (/staff|wand|法杖|魔杖/i.test(probe)) enHints.push('法杖');
    if (/gun|rifle|pistol|枪/i.test(probe)) enHints.push('步枪');
    if (/bow|arrow|弓|箭/i.test(probe)) enHints.push('长弓');
    if (/dagger|knife|匕首/i.test(probe)) enHints.push('双匕首');
    if (/shield|盾/i.test(probe)) enHints.push('大盾');
    if (/robe|法袍|长袍/i.test(probe)) enHints.push('法袍');
    if (/coat|suit|风衣|大衣/i.test(probe)) enHints.push('风衣');

    const details = [
      { k: '外观武装', v: `${desc.slice(0, 160)} ${enHints.join(' ')}`.trim() }
    ];
    if (personality) details.push({ k: '性格底色', v: personality.slice(0, 60) });
    if (quote) details.push({ k: '典型台词', v: quote });

    return {
      importKind: 'character_card',
      sourceFormat: K.isObj(cardObj?.data) ? 'sillytavern_v2_json' : 'sillytavern_v1_json',
      loc: scenario ? scenario.slice(0, 16) : '异界回廊',
      parsed: {
        target: name,
        coreName,
        camp,
        role,
        panel,
        keywords: (tags.length ? tags : enHints).slice(0, 5),
        details
      },
      customRig: null
    };
  }

  // 统一入口：自动识别 2.1 Rig JSON / SillyTavern 角色卡 JSON / MVU <character> 文本
  function parseImportedPayload(input) {
    if (input instanceof Uint8Array) {
      const cardObj = extractCharaFromPngBytes(input);
      if (!cardObj) throw new Error('PNG 文件中未检测到 SillyTavern 角色卡 (chara) 元数据');
      const adapted = adaptSillyTavernCard(cardObj);
      if (!adapted) throw new Error('PNG 角色卡元数据格式不完整');
      adapted.sourceFormat = 'sillytavern_png_card';
      return adapted;
    }

    let obj = null;
    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (!trimmed) throw new Error('导入内容为空');
      if (trimmed.startsWith('{')) {
        try { obj = JSON.parse(trimmed); } catch (e) { throw new Error('JSON 语法错误: ' + e.message); }
      } else {
        const txtRes = parseMvuCharacterText(trimmed);
        if (txtRes) return txtRes;
        throw new Error('未能识别的文本格式，请粘贴角色卡 JSON、2.1 绘图 Rig JSON 或键值对角色描述');
      }
    } else if (K.isObj(input)) {
      obj = input;
    } else {
      throw new Error('不支持的导入类型');
    }

    // 分支 1：CQPixelEngine v2.1 Rig 绘图 JSON
    if (Array.isArray(obj.layers) && obj.stageW && obj.stageH) {
      const chk = Engine.validateRig(obj);
      if (!chk.ok) throw new Error('2.1 Rig 校验失败: ' + chk.errors.join('; '));
      const normRig = Engine.normalizeRig(obj);
      const rigName = String(normRig.name || normRig.id || '导入像素绘图').trim();
      const coreName = rigName.split(/[·•(（\s]/)[0].trim() || rigName;
      return {
        importKind: 'pixel_rig',
        sourceFormat: 'cq21_rig_json',
        loc: '版画工坊舞台',
        parsed: {
          target: rigName,
          coreName,
          camp: '友方',
          role: `2.1自定义绘图 (${normRig.layers.length}层)`,
          panel: `HP:64 | AC:16 | DC:14`,
          keywords: ['自定义Rig', `${normRig.stageW}x${normRig.stageH}`],
          details: [
            { k: '外观武装', v: `来自 CQPixelEngine v2.1 工坊导入，共 ${normRig.layers.length} 个骨骼部件层` },
            { k: '典型台词', v: '已自动适配 02_character 剧场骨骼管线。' }
          ]
        },
        customRig: normRig
      };
    }

    // 分支 2：SillyTavern V1/V2 角色卡 JSON
    const stAdapted = adaptSillyTavernCard(obj);
    if (stAdapted) return stAdapted;

    // 分支 3：直接的 MVU parsed 对象
    if (obj.target || obj.coreName) {
      return {
        importKind: 'character_card',
        sourceFormat: 'mvu_parsed_json',
        loc: obj.loc || '旧城区石街',
        parsed: {
          target: String(obj.target || obj.coreName),
          coreName: String(obj.coreName || obj.target),
          camp: String(obj.camp || '中立'),
          role: String(obj.role || '冒险者'),
          panel: String(obj.panel || 'HP:50 | AC:15'),
          keywords: Array.isArray(obj.keywords) ? obj.keywords : [],
          details: Array.isArray(obj.details) ? obj.details : []
        },
        customRig: null
      };
    }

    throw new Error('JSON 既不是 CQPixelEngine 2.1 绘图 Rig，也不是 SillyTavern/MVU 角色卡');
  }

  return {
    ADAPTER_VER,
    extractCharaFromPngBytes,
    parseMvuCharacterText,
    adaptSillyTavernCard,
    parseImportedPayload
  };
})(MONO_KERNEL, CQPixelEngine);

/* ===== MODULE: 06-l2a-image-to-rig.js ===== */
/* ==================== L2a+ · MVU_IMAGE_TO_RIG (v2.3.0-img2rig) ==================== */
/* 纯上层手机图片转 CQPixelEngine v2.1 骨骼 Rig 适配器：核心量化/去背/拆层算法 100% Zero DOM，仅输出标准 2.1 Rig */

const MVU_IMAGE_TO_RIG = ((Engine) => {
  'use strict';

  const CONVERTER_VER = '2.6.0-semantic-6slot';
  const KEY_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rgbToHex(r, g, b) {
    const h = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return `#${h(r)}${h(g)}${h(b)}`;
  }
  function colorDistSq(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return 0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
  }

  // 1) 自动边沿泛洪去背（仅移除外圈连通底色，保护主体内部浅色如眼白/衬衣）
  function computeAlphaMask(rgba, w, h, bgMode, tolerance) {
    const n = w * h;
    const mask = new Uint8Array(n);
    let transparentCount = 0;
    for (let i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] >= 128) mask[i] = 1;
      else transparentCount++;
    }
    if (bgMode === 'none') {
      mask.fill(1);
      return mask;
    }
    if (bgMode === 'alpha' || (bgMode === 'auto' && transparentCount > n * 0.05)) {
      return mask;
    }

    // 采样四角外圈颜色作为背景参考色
    const corners = [0, w - 1, (h - 1) * w, (h - 1) * w + (w - 1)];
    const seeds = corners.map(idx => [rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2]]);
    const tolSq = tolerance * tolerance * 0.9;
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0, tail = 0;

    const matchBg = (idx) => {
      const r = rgba[idx * 4], g = rgba[idx * 4 + 1], b = rgba[idx * 4 + 2];
      for (let s = 0; s < seeds.length; s++) {
        if (colorDistSq(r, g, b, seeds[s][0], seeds[s][1], seeds[s][2]) <= tolSq) return true;
      }
      return false;
    };

    const tryEnqueue = (x, y) => {
      const idx = y * w + x;
      if (visited[idx] || !mask[idx]) return;
      if (matchBg(idx)) {
        visited[idx] = 1;
        mask[idx] = 0;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) { tryEnqueue(x, 0); tryEnqueue(x, h - 1); }
    for (let y = 1; y < h - 1; y++) { tryEnqueue(0, y); tryEnqueue(w - 1, y); }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w, cy = (cur - cx) / w;
      if (cx > 0) tryEnqueue(cx - 1, cy);
      if (cx + 1 < w) tryEnqueue(cx + 1, cy);
      if (cy > 0) tryEnqueue(cx, cy - 1);
      if (cy + 1 < h) tryEnqueue(cx, cy + 1);
    }
    return mask;
  }

  // 2) 确定性颜色聚类量化（无随机抖动，保证同一张图每次转换 100% 一致）
  function quantizeColors(pixels, maxColors) {
    if (!pixels.length) return [];
    const kMax = clamp(Math.round(maxColors || 16), 4, KEY_POOL.length);

    // 先做轻度 4-bit 桶直方图合并，提速并抑制 JPEG 噪点
    const buckets = new Map();
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      const key = ((p[0] >> 3) << 10) | ((p[1] >> 3) << 5) | (p[2] >> 3);
      let entry = buckets.get(key);
      if (!entry) { entry = { r: 0, g: 0, b: 0, count: 0 }; buckets.set(key, entry); }
      entry.r += p[0]; entry.g += p[1]; entry.b += p[2]; entry.count++;
    }

    const samples = Array.from(buckets.values()).map(e => [
      e.r / e.count, e.g / e.count, e.b / e.count, e.count
    ]);
    samples.sort((a, b) => b[3] - a[3]);

    if (samples.length <= kMax) {
      return samples.map(s => [Math.round(s[0]), Math.round(s[1]), Math.round(s[2])]);
    }

    // 确定性最远点初始化 (K-Means++ deterministic)
    const centers = [[samples[0][0], samples[0][1], samples[0][2]]];
    while (centers.length < kMax) {
      let bestIdx = -1, bestScore = -1;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        let minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(s[0], s[1], s[2], centers[c][0], centers[c][1], centers[c][2]);
          if (d < minD) minD = d;
        }
        const score = minD * Math.sqrt(s[3]);
        if (score > bestScore) { bestScore = score; bestIdx = i; }
      }
      if (bestIdx < 0) break;
      centers.push([samples[bestIdx][0], samples[bestIdx][1], samples[bestIdx][2]]);
    }

    // 6 轮加权 K-Means 收敛
    for (let iter = 0; iter < 6; iter++) {
      const sums = centers.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        let bestC = 0, minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(s[0], s[1], s[2], centers[c][0], centers[c][1], centers[c][2]);
          if (d < minD) { minD = d; bestC = c; }
        }
        sums[bestC][0] += s[0] * s[3];
        sums[bestC][1] += s[1] * s[3];
        sums[bestC][2] += s[2] * s[3];
        sums[bestC][3] += s[3];
      }
      for (let c = 0; c < centers.length; c++) {
        if (sums[c][3] > 0) {
          centers[c][0] = sums[c][0] / sums[c][3];
          centers[c][1] = sums[c][1] / sums[c][3];
          centers[c][2] = sums[c][2] / sums[c][3];
        }
      }
    }

    return centers.map(c => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]);
  }

  // 生成配套 MVU 版画套色映射
  function buildMvuPaletteFromColors(palette) {
    const out = {};
    for (const [k, info] of Object.entries(palette)) {
      const [r, g, b] = Engine.hexToRGBA(info.hex);
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (sat > 0.36) {
        if (r > g + 40 && r > b + 40) out[k] = lum > 0.45 ? '#d93848' : '#7a1c28';
        else if (b > r + 35) out[k] = lum > 0.50 ? '#3ab4d6' : '#174e66';
        else out[k] = lum > 0.55 ? '#e0aa45' : '#734c18';
      } else {
        const v = clamp(Math.round(lum * 225 + 16), 16, 238);
        out[k] = rgbToHex(v, v, clamp(v + 4, 0, 245));
      }
    }
    return out;
  }

  // 裁剪局部子网格到紧致非空包围盒，返回 { grid, offX, offY }
  function cropSubGrid(fullRows, yStart, yEnd) {
    let minX = Infinity, maxX = -1, minY = Infinity, maxY = -1;
    for (let y = yStart; y < yEnd; y++) {
      const row = fullRows[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== '.') {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const sub = [];
    for (let y = minY; y <= maxY; y++) {
      sub.push(fullRows[y].slice(minX, maxX + 1));
    }
    return { grid: sub, worldX: minX, worldY: minY };
  }

  // 2.5) 2x/3x/4x/5x/6x/8x 整数像素网格自动探测（纯函数 Zero DOM）
  function detectPixelGridScale(rgba, mask, srcW, srcH, minX, maxX, minY, maxY, opts = {}) {
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const candidates = Array.isArray(opts.scales) && opts.scales.length ? opts.scales : [2, 3, 4, 5, 6, 8];
    const minScore = typeof opts.minScore === 'number' ? opts.minScore : 0.93;
    const tolSq = 18 * 18;
    let best = null;

    for (let ci = 0; ci < candidates.length; ci++) {
      const k = candidates[ci];
      if (cropW < k * 8 || cropH < k * 8) continue;
      const logW = Math.ceil(cropW / k);
      const logH = Math.ceil(cropH / k);
      if (logW > 96 || logH > 96) continue;

      let bestPhase = { px: 0, py: 0, score: -1 };
      for (let py = 0; py < k; py++) {
        for (let px = 0; px < k; px++) {
          let totalPx = 0, matchedPx = 0;
          const startY = minY - py;
          const startX = minX - px;
          for (let by = startY; by <= maxY; by += k) {
            for (let bx = startX; bx <= maxX; bx += k) {
              // 仅统计至少包含 1 个不透明像素的块，防止大片背景抬高得分
              let hasOpaque = false;
              for (let dy = 0; dy < k && !hasOpaque; dy++) {
                const sy = by + dy;
                if (sy < minY || sy > maxY) continue;
                const rOff = sy * srcW;
                for (let dx = 0; dx < k; dx++) {
                  const sx = bx + dx;
                  if (sx >= minX && sx <= maxX && mask[rOff + sx]) { hasOpaque = true; break; }
                }
              }
              if (!hasOpaque) continue;

              // 采样块中心代表像素（透明或 RGB）并计算块内一致率
              const cy = clamp(by + (k >> 1), minY, maxY);
              const cx = clamp(bx + (k >> 1), minX, maxX);
              const cIdx = cy * srcW + cx;
              const cOp = mask[cIdx] ? 1 : 0;
              const cr = rgba[cIdx * 4], cg = rgba[cIdx * 4 + 1], cb = rgba[cIdx * 4 + 2];
              for (let dy = 0; dy < k; dy++) {
                const sy = by + dy;
                if (sy < 0 || sy >= srcH) continue;
                const rOff = sy * srcW;
                for (let dx = 0; dx < k; dx++) {
                  const sx = bx + dx;
                  if (sx < 0 || sx >= srcW) continue;
                  totalPx++;
                  const idx = rOff + sx;
                  const op = mask[idx] ? 1 : 0;
                  if (op !== cOp) continue;
                  if (!cOp || colorDistSq(rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2], cr, cg, cb) <= tolSq) {
                    matchedPx++;
                  }
                }
              }
            }
          }
          const score = totalPx > 0 ? (matchedPx / totalPx) : 0;
          if (score > bestPhase.score) bestPhase = { px, py, score };
        }
      }

      if (bestPhase.score >= minScore) {
        // 满足高一致率时取最大整数倍率（如 4x 图在 2x 与 4x 下均达 100%，应选 4x）
        if (!best || k > best.scale) {
          best = {
            scale: k,
            phaseX: bestPhase.px,
            phaseY: bestPhase.py,
            score: Number(bestPhase.score.toFixed(4)),
            logicalW: Math.ceil((cropW + bestPhase.px) / k),
            logicalH: Math.ceil((cropH + bestPhase.py) / k)
          };
        }
      }
    }
    return best;
  }

  // 核心纯函数入口（Zero DOM，可在 Node 直接单测）
  function quantizeAndSplitRgba(rgba, srcW, srcH, opts = {}) {
    if (!rgba || srcW <= 0 || srcH <= 0) throw new Error('无效的图像像素数据');
    const isAutoGrid = opts.gridSize === 'auto' || opts.gridSize === undefined || opts.gridSize === null;
    const isAutoColors = opts.maxColors === 'auto' || opts.maxColors === undefined || opts.maxColors === null;
    const requestedGrid = isAutoGrid ? 32 : clamp(Math.round(Number(opts.gridSize) || 32), 16, 96);
    const requestedColors = isAutoColors ? 48 : clamp(Math.round(Number(opts.maxColors) || 16), 4, KEY_POOL.length);
    const bgMode = opts.bgMode || 'auto'; // 'auto' | 'alpha' | 'none'
    const bgTolerance = clamp(Math.round(opts.bgTolerance || 34), 8, 80);
    const splitMode = opts.splitMode || 'semantic_cq'; // 'semantic_cq' | 'skeletal_3' | 'single'
    const outlineMode = opts.outlineMode || 'none';
    const name = String(opts.name || '手机转图角色').trim();

    const mask = computeAlphaMask(rgba, srcW, srcH, bgMode, bgTolerance);

    // 紧致裁切主体包围盒
    let minX = srcW, maxX = -1, minY = srcH, maxY = -1;
    for (let y = 0; y < srcH; y++) {
      const rowOff = y * srcW;
      for (let x = 0; x < srcW; x++) {
        if (mask[rowOff + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      throw new Error('去背后主体为空，请调低去背容差或切换为「保留底色」');
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const detectedGrid = opts.pixelSnap !== false
      ? detectPixelGridScale(rgba, mask, srcW, srcH, minX, maxX, minY, maxY)
      : null;

    let gridSize, dstW, dstH, offX, offY, samplingMode;
    let cellRgb, activePixels;

    if (detectedGrid && isAutoGrid) {
      // 整数像素网格众数降采样（零插值混色，1:1 还原像素集群）
      samplingMode = `integer_${detectedGrid.scale}x_mode`;
      const k = detectedGrid.scale;
      const originX = minX - detectedGrid.phaseX;
      const originY = minY - detectedGrid.phaseY;
      dstW = detectedGrid.logicalW;
      dstH = detectedGrid.logicalH;
      gridSize = Math.max(32, Math.min(96, Math.max(dstW + 4, dstH + 3)));
      offX = Math.floor((gridSize - dstW) / 2);
      offY = Math.max(1, gridSize - dstH - 1);
      cellRgb = new Array(gridSize * gridSize).fill(null);
      activePixels = [];

      for (let dy = 0; dy < dstH; dy++) {
        const sy0 = originY + dy * k;
        for (let dx = 0; dx < dstW; dx++) {
          const sx0 = originX + dx * k;
          const counts = new Map();
          let opaqueCnt = 0, totalCnt = 0;
          let bestKey = -1, bestCnt = 0, bestRgb = null;
          for (let ry = 0; ry < k; ry++) {
            const sy = sy0 + ry;
            if (sy < 0 || sy >= srcH) continue;
            const rOff = sy * srcW;
            for (let rx = 0; rx < k; rx++) {
              const sx = sx0 + rx;
              if (sx < 0 || sx >= srcW) continue;
              totalCnt++;
              if (!mask[rOff + sx]) continue;
              opaqueCnt++;
              const pIdx = (rOff + sx) * 4;
              const r = rgba[pIdx], g = rgba[pIdx + 1], b = rgba[pIdx + 2];
              const cKey = (r << 16) | (g << 8) | b;
              const nextCnt = (counts.get(cKey) || 0) + 1;
              counts.set(cKey, nextCnt);
              if (nextCnt > bestCnt) { bestCnt = nextCnt; bestKey = cKey; bestRgb = [r, g, b]; }
            }
          }
          if (opaqueCnt > 0 && opaqueCnt >= totalCnt * 0.5 && bestRgb) {
            cellRgb[(offY + dy) * gridSize + (offX + dx)] = bestRgb;
            activePixels.push(bestRgb);
          }
        }
      }
    } else {
      // 常规非像素图或强制固定尺寸时的面积均值下采样
      samplingMode = 'area_average';
      gridSize = requestedGrid;
      const pad = 2;
      const avail = gridSize - pad * 2;
      const scale = Math.min(avail / cropW, avail / cropH);
      dstW = Math.max(4, Math.round(cropW * scale));
      dstH = Math.max(4, Math.round(cropH * scale));
      offX = Math.floor((gridSize - dstW) / 2);
      offY = Math.max(1, gridSize - dstH - 1);
      cellRgb = new Array(gridSize * gridSize).fill(null);
      activePixels = [];
      for (let dy = 0; dy < dstH; dy++) {
        const sy0 = minY + Math.floor((dy * cropH) / dstH);
        const sy1 = Math.max(sy0 + 1, minY + Math.floor(((dy + 1) * cropH) / dstH));
        for (let dx = 0; dx < dstW; dx++) {
          const sx0 = minX + Math.floor((dx * cropW) / dstW);
          const sx1 = Math.max(sx0 + 1, minX + Math.floor(((dx + 1) * cropW) / dstW));
          let sr = 0, sg = 0, sb = 0, cnt = 0, total = 0;
          for (let sy = sy0; sy < sy1 && sy <= maxY; sy++) {
            const rOff = sy * srcW;
            for (let sx = sx0; sx < sx1 && sx <= maxX; sx++) {
              total++;
              if (mask[rOff + sx]) {
                const pIdx = (rOff + sx) * 4;
                sr += rgba[pIdx]; sg += rgba[pIdx + 1]; sb += rgba[pIdx + 2];
                cnt++;
              }
            }
          }
          if (cnt > 0 && cnt >= total * 0.35) {
            const rgb = [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)];
            cellRgb[(offY + dy) * gridSize + (offX + dx)] = rgb;
            activePixels.push(rgb);
          }
        }
      }
    }

    if (!activePixels.length) throw new Error('下采样后未检测到有效像素');

    // 颜色量化或无损原色保留
    let centers = null;
    const exactColorMap = new Map();
    for (let i = 0; i < activePixels.length; i++) {
      const p = activePixels[i];
      const ck = (p[0] << 16) | (p[1] << 8) | p[2];
      if (!exactColorMap.has(ck)) exactColorMap.set(ck, p);
    }
    if (detectedGrid && isAutoColors && exactColorMap.size <= KEY_POOL.length) {
      centers = Array.from(exactColorMap.values());
    } else {
      centers = quantizeColors(activePixels, requestedColors);
    }
    const palette = {};
    for (let i = 0; i < centers.length; i++) {
      const key = KEY_POOL[i];
      const hex = rgbToHex(centers[i][0], centers[i][1], centers[i][2]);
      palette[key] = { hex, name: `量化色 ${hex}`, group: '手机转图色阶' };
    }

    // 映射成全图字符矩阵
    const fullRows = [];
    for (let y = 0; y < gridSize; y++) {
      let rowStr = '';
      for (let x = 0; x < gridSize; x++) {
        const rgb = cellRgb[y * gridSize + x];
        if (!rgb) { rowStr += '.'; continue; }
        let bestC = 0, minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(rgb[0], rgb[1], rgb[2], centers[c][0], centers[c][1], centers[c][2]);
          if (d < minD) { minD = d; bestC = c; }
        }
        rowStr += KEY_POOL[bestC];
      }
      fullRows.push(rowStr);
    }

    // 3) 语义 6 槽自动拆层（head_base / hair_back / hair_front / headwear / torso / acc_back，零硬耦合软读 Codec）
    function splitSemanticCqSlots(rows, palObj, gSize) {
      const codec = opts.codec || (typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null);
      if (!codec || typeof codec.analyzeRigSpatialSemantics !== 'function') return null;

      const tempRig = Engine.normalizeRig({
        id: 'tmp_sem', stageW: gSize, stageH: gSize, palette: palObj,
        layers: [{ id: 'full', x: 0, y: 0, grid: rows }]
      });
      const sem = codec.analyzeRigSpatialSemantics(tempRig);
      if (!sem || !sem.faceBox) return null;

      // 精炼裸脸核心框（优先以 blush / lip / eye + 皮肤密集区收敛，避免浅金发把 faceBox 拉大）
      const anchorPts = [];
      for (let y = 0; y < gSize; y++) {
        const row = rows[y];
        for (let x = 0; x < gSize; x++) {
          const ch = row[x]; if (ch === '.') continue;
          const hx = palObj[ch]?.hex; if (!hx) continue;
          const info = sem.assigned.get(hx.toLowerCase());
          if (!info) continue;
          if (info.channel === 'blush' || info.channel === 'lip' || info.channel === 'eye') anchorPts.push([x, y]);
        }
      }
      let fMinX = sem.faceBox.minX, fMaxX = sem.faceBox.maxX, fMinY = sem.faceBox.minY, fMaxY = sem.faceBox.maxY;
      if (anchorPts.length >= 2) {
        const ax = anchorPts.map(p => p[0]).sort((a, b) => a - b);
        const ay = anchorPts.map(p => p[1]).sort((a, b) => a - b);
        const cx = ax[Math.floor(ax.length * 0.5)], cy = ay[Math.floor(ay.length * 0.5)];
        fMinX = Math.max(fMinX, cx - 5);
        fMaxX = Math.min(fMaxX, cx + 5);
        fMinY = Math.max(fMinY, cy - 4);
        fMaxY = Math.min(fMaxY, cy + 3);
      }
      // 确保脸框宽度/高度落在 CQ 合理范围
      if (fMaxY - fMinY > 9) fMinY = fMaxY - 8;
      const faceW = Math.max(6, fMaxX - fMinX + 1);
      const faceH = Math.max(5, fMaxY - fMinY + 1);
      const neckY = clamp(Math.round(fMaxY) + 1, offY + 6, offY + dstH - 3);
      const bodyL = Math.round(fMinX) - 2;
      const bodyR = Math.round(fMaxX) + 2;

      const slotGrid = Array.from({ length: gSize }, () => new Array(gSize).fill(''));
      const nonCoreMask = Array.from({ length: gSize }, () => new Uint8Array(gSize));

      const getInfo = (x, y) => {
        const tok = rows[y]?.[x];
        if (!tok || tok === '.') return null;
        const hx = palObj[tok]?.hex;
        return hx ? sem.assigned.get(hx.toLowerCase()) || null : null;
      };

      // 第一遍：先锁死 head_base（含紧邻眼瞳的眼白高光）与核心躯干，再从脸周种子做色相连通生长锁定真正头发，杜绝帽徽/背饰串槽
      const dirs4Init = [[1,0],[-1,0],[0,1],[0,-1]];
      const dirs8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
      const hueDistLocal = (h1, h2) => { const d = Math.abs(h1 - h2) % 360; return d > 180 ? 360 - d : d; };
      const hairBaseHex = sem.colors && sem.colors.hair ? sem.colors.hair : '#774444';
      const [hbr, hbg, hbb] = Engine.hexToRGBA(hairBaseHex);
      const [hairRefH, hairRefS, hairRefL] = Engine.rgbToHsl(hbr, hbg, hbb);

      // 1a) 锁定 head_base（脸框内的肤色/腮红/唇/眼，以及紧邻眼瞳的眼白）
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          const info = getInfo(x, y);
          if (!info) continue;
          const ch = info.channel;
          const inFace = x >= fMinX - 1 && x <= fMaxX + 1 && y >= fMinY - 1 && y <= fMaxY;
          if (inFace && (ch === 'skin' || ch === 'blush' || ch === 'lip' || ch === 'eye')) {
            slotGrid[y][x] = 'head_base';
          }
        }
      }
      // 紧邻脸框内眼部/肤色的白/灰眼白归入 head_base
      for (let y = Math.max(0, Math.floor(fMinY) - 1); y <= Math.min(gSize - 1, Math.ceil(fMaxY)); y++) {
        for (let x = Math.max(0, Math.floor(fMinX) - 1); x <= Math.min(gSize - 1, Math.ceil(fMaxX) + 1); x++) {
          if (slotGrid[y][x]) continue;
          const info = getInfo(x, y);
          if (!info) continue;
          if ((info.channel === 'highlight' || (info.channel === 'metal' && info.l >= 0.72)) && y >= fMinY && y <= fMaxY - 1) {
            let touchFace = 0;
            for (const [dx, dy] of dirs4Init) {
              const nx = x + dx, ny = y + dy;
              if (nx >= 0 && nx < gSize && ny >= 0 && ny < gSize && slotGrid[ny][nx] === 'head_base') touchFace++;
            }
            if (touchFace >= 1) slotGrid[y][x] = 'head_base';
          }
        }
      }

      // 1b) 从紧贴脸框周边的发色种子做 4-邻域连通生长（保护金发阴影不被拆进 acc_back，同时阻断帽内棕色徽章串进 hair_front）
      const hairVis = Array.from({ length: gSize }, () => new Uint8Array(gSize));
      const hairQueue = [];
      const isHairCandidate = (x, y) => {
        if (x < 0 || x >= gSize || y < 0 || y >= gSize || slotGrid[y][x]) return false;
        const info = getInfo(x, y);
        if (!info) return false;
        if (info.channel === 'hair') return true;
        // 仅在脸周/肩侧允许与发色主色相接近的暖阴影（如金发暗部 #cc8855）被吸入头发连通域
        if ((info.channel === 'trim' || info.channel === 'accent') && info.s >= 0.16 && info.l >= 0.20 && info.l <= 0.90) {
          const inHairZone = x >= fMinX - 5 && x <= fMaxX + 5 && y >= fMinY - 7 && y <= neckY + 9;
          if (inHairZone && hairRefS >= 0.12 && hueDistLocal(info.h, hairRefH) <= 34) return true;
        }
        return false;
      };
      for (let y = Math.max(0, Math.floor(fMinY) - 3); y <= Math.min(gSize - 1, Math.ceil(fMaxY) + 2); y++) {
        for (let x = Math.max(0, Math.floor(fMinX) - 3); x <= Math.min(gSize - 1, Math.ceil(fMaxX) + 3); x++) {
          if (!hairVis[y][x] && isHairCandidate(x, y)) {
            hairVis[y][x] = 1;
            hairQueue.push([x, y]);
          }
        }
      }
      while (hairQueue.length) {
        const [cx, cy] = hairQueue.pop();
        slotGrid[cy][cx] = (cy <= fMaxY + 1) ? 'hair_front' : 'hair_back';
        for (const [dx, dy] of dirs4Init) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || nx >= gSize || ny < 0 || ny >= gSize || hairVis[ny][nx]) continue;
          if (nx < fMinX - 8 || nx > fMaxX + 8 || ny < fMinY - 8) continue;
          if (isHairCandidate(nx, ny)) {
            hairVis[ny][nx] = 1;
            hairQueue.push([nx, ny]);
          }
        }
      }

      // 1c) 分配 torso / __outline__ 与待判定的 headwear/acc_back 候选区
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          if (slotGrid[y][x]) continue;
          const info = getInfo(x, y);
          if (!info) continue;
          const ch = info.channel;
          if (ch === 'outline') {
            slotGrid[y][x] = '__outline__';
          } else if (y >= neckY && x >= bodyL && x <= bodyR) {
            slotGrid[y][x] = 'torso';
          } else {
            nonCoreMask[y][x] = 1;
          }
        }
      }

      // 第二遍：对非核心区域做 8-邻域连通域聚类，精准区分 headwear（紧凑头饰/帽/耳机）与 acc_back（大破形背饰/战旗）
      const vis = Array.from({ length: gSize }, () => new Uint8Array(gSize));
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          if (!nonCoreMask[y][x] || vis[y][x]) continue;
          const comp = [];
          const q = [[x, y]];
          vis[y][x] = 1;
          let cMinX = x, cMaxX = x, cMinY = y, cMaxY = y;
          let belowNeckCnt = 0, farOutCnt = 0;
          while (q.length) {
            const [cx, cy] = q.pop();
            comp.push([cx, cy]);
            if (cx < cMinX) cMinX = cx; if (cx > cMaxX) cMaxX = cx;
            if (cy < cMinY) cMinY = cy; if (cy > cMaxY) cMaxY = cy;
            if (cy >= neckY + 2) belowNeckCnt++;
            if (cx < fMinX - 8 || cx > fMaxX + 8) farOutCnt++;
            for (const [dx, dy] of dirs8) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < gSize && ny >= 0 && ny < gSize && nonCoreMask[ny][nx] && !vis[ny][nx]) {
                vis[ny][nx] = 1;
                q.push([nx, ny]);
              }
            }
          }
          const cw = cMaxX - cMinX + 1, chH = cMaxY - cMinY + 1;
          const staysAboveNeck = (cMaxY <= neckY + 1) && (chH <= faceH * 2.2);
          const isHugeOrBanner = (!staysAboveNeck && (cw > faceW * 2.1 || farOutCnt >= 6)) || (chH > faceH * 2.3) || (belowNeckCnt >= 4 && cMinY >= neckY - 2);
          const isBackOnly = (cMinY >= neckY) && (cMaxX < bodyL || cMinX > bodyR);
          const targetSlot = (isHugeOrBanner || isBackOnly) ? 'acc_back' : 'headwear';
          for (const [cx, cy] of comp) slotGrid[cy][cx] = targetSlot;
        }
      }

      // 第二半遍：吞并被异槽包围的微小碎点（<=4px，如帽徽深棕像素漏入 hair_front），避免跨槽杂点
      const dirs4 = [[1,0],[-1,0],[0,1],[0,-1]];
      {
        const speckVis = Array.from({ length: gSize }, () => new Uint8Array(gSize));
        for (let y = 0; y < gSize; y++) {
          for (let x = 0; x < gSize; x++) {
            const curS = slotGrid[y][x];
            if (!curS || curS === '__outline__' || curS === 'head_base' || speckVis[y][x]) continue;
            const comp = [];
            const q = [[x, y]];
            speckVis[y][x] = 1;
            while (q.length) {
              const [cx, cy] = q.pop();
              comp.push([cx, cy]);
              for (const [dx, dy] of dirs8) {
                const nx = cx + dx, ny = cy + dy;
                if (nx >= 0 && nx < gSize && ny >= 0 && ny < gSize && slotGrid[ny][nx] === curS && !speckVis[ny][nx]) {
                  speckVis[ny][nx] = 1;
                  q.push([nx, ny]);
                }
              }
            }
            if (comp.length <= 4) {
              const nbrVotes = Object.create(null);
              let bestN = '', bestC = 0;
              for (const [cx, cy] of comp) {
                for (const [dx, dy] of dirs4) {
                  const nx = cx + dx, ny = cy + dy;
                  if (nx < 0 || nx >= gSize || ny < 0 || ny >= gSize) continue;
                  const ns = slotGrid[ny][nx];
                  if (ns && ns !== curS && ns !== '__outline__') {
                    nbrVotes[ns] = (nbrVotes[ns] || 0) + 1;
                    if (nbrVotes[ns] > bestC) { bestC = nbrVotes[ns]; bestN = ns; }
                  }
                }
              }
              if (bestN && bestC >= 2) {
                for (const [cx, cy] of comp) slotGrid[cy][cx] = bestN;
              }
            }
          }
        }
      }

      // 第三遍：outline 像素 4-邻域多数投票吸附到紧邻语义槽（脚底区靴子黑边优先归属 torso）
      for (let pass = 0; pass < 4; pass++) {
        let changed = 0;
        const updates = [];
        for (let y = 0; y < gSize; y++) {
          for (let x = 0; x < gSize; x++) {
            if (slotGrid[y][x] !== '__outline__') continue;
            const inBootZone = (y >= neckY + 4) && (x >= bodyL && x <= bodyR);
            const votes = Object.create(null);
            let bestSlot = '', bestCnt = 0;
            for (const [dx, dy] of dirs4) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || nx >= gSize || ny < 0 || ny >= gSize) continue;
              const ns = slotGrid[ny][nx];
              if (!ns || ns === '__outline__') continue;
              const w = (inBootZone && ns === 'torso') ? 3 : 1;
              votes[ns] = (votes[ns] || 0) + w;
              if (votes[ns] > bestCnt) { bestCnt = votes[ns]; bestSlot = ns; }
            }
            if (bestSlot) { updates.push([x, y, bestSlot]); changed++; }
          }
        }
        for (const [x, y, s] of updates) slotGrid[y][x] = s;
        if (!changed) break;
      }
      // 兜底任何未吸附的孤立轮廓点
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          if (slotGrid[y][x] === '__outline__') {
            slotGrid[y][x] = y >= neckY ? (x >= bodyL && x <= bodyR ? 'torso' : 'acc_back') : 'headwear';
          }
        }
      }

      // 裁切各语义槽并按 6 层刚体头部骨骼关系装配（0 像素位移）
      const extractSlot = (slotName) => {
        let minX = gSize, maxX = -1, minY = gSize, maxY = -1;
        for (let y = 0; y < gSize; y++) {
          for (let x = 0; x < gSize; x++) {
            if (slotGrid[y][x] === slotName) {
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < minX || maxY < minY) return null;
        const grid = [];
        for (let y = minY; y <= maxY; y++) {
          let line = '';
          for (let x = minX; x <= maxX; x++) line += (slotGrid[y][x] === slotName ? rows[y][x] : '.');
          grid.push(line);
        }
        return { grid, worldX: minX, worldY: minY };
      };

      const sTorso = extractSlot('torso');
      const sHead  = extractSlot('head_base');
      const sHairB = extractSlot('hair_back');
      const sHairF = extractSlot('hair_front');
      const sHw    = extractSlot('headwear');
      const sBack  = extractSlot('acc_back');
      if (!sTorso || !sHead) return null;

      const out = [];
      out.push({
        id: 'torso', name: '躯干服饰·语义拆层', boneRole: 'body', parentId: null, zIndex: 20,
        x: sTorso.worldX, y: sTorso.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.9,
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sTorso.grid
      });
      if (sBack) {
        out.push({
          id: 'acc_back', name: '大破形背饰·语义拆层', boneRole: 'cape', parentId: 'torso', zIndex: 10,
          x: sBack.worldX - sTorso.worldX, y: sBack.worldY - sTorso.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sBack.grid
        });
      }
      out.push({
        id: 'head_base', name: '裸脸素体·语义拆层', boneRole: 'head', parentId: 'torso', zIndex: 30,
        x: sHead.worldX - sTorso.worldX, y: sHead.worldY - sTorso.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.85,
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHead.grid
      });
      if (sHairB) {
        out.push({
          id: 'hair_back', name: '独立后发·语义拆层', boneRole: 'hair', parentId: 'head_base', zIndex: 15,
          x: sHairB.worldX - sHead.worldX, y: sHairB.worldY - sHead.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHairB.grid
        });
      }
      if (sHairF) {
        out.push({
          id: 'hair_front', name: '独立前发·语义拆层', boneRole: 'hair', parentId: 'head_base', zIndex: 40,
          x: sHairF.worldX - sHead.worldX, y: sHairF.worldY - sHead.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHairF.grid
        });
      }
      if (sHw) {
        out.push({
          id: 'headwear', name: '独立发饰·语义拆层', boneRole: 'accessory', parentId: 'head_base', zIndex: 45,
          x: sHw.worldX - sHead.worldX, y: sHw.worldY - sHead.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHw.grid
        });
      }
      out.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      return out;
    }

    // 构建骨骼图层（支持 semantic_cq 6 槽语义拆层 + skeletal_3 兼容回退）
    const layers = [];
    if (splitMode === 'semantic_cq' && dstH >= 14) {
      const semLayers = splitSemanticCqSlots(fullRows, palette, gridSize);
      if (semLayers && semLayers.length >= 2) {
        for (const sl of semLayers) layers.push(sl);
      }
    }
    if (!layers.length && (splitMode === 'skeletal_3' || splitMode === 'semantic_cq') && dstH >= 12) {
      // 1) 利用引擎连通域拆离独立外挂件（浮空光环/脱离主体的武器/翅膀），防止被水平切碎
      const islands = (Engine && typeof Engine.splitByComponents === 'function')
        ? Engine.splitByComponents({ id: 'root', x: 0, y: 0, grid: fullRows }, { connectivity: 8, minPixels: 2 })
        : [];
      let mainRows = fullRows;
      const detachedAcc = [];
      if (islands.length > 1) {
        // 最大像素面积连通域作为主体，其余外挂岛屿保留为独立装饰/挂件层
        const countPx = (g) => { let c = 0; for (const row of g) for (let i = 0; i < row.length; i++) if (row[i] !== '.') c++; return c; };
        islands.sort((a, b) => countPx(b.grid) - countPx(a.grid));
        const mainIsland = islands[0];
        const blank = Array.from({ length: gridSize }, () => new Array(gridSize).fill('.'));
        for (let r = 0; r < mainIsland.grid.length; r++) {
          for (let c = 0; c < mainIsland.grid[r].length; c++) {
            if (mainIsland.grid[r][c] !== '.') blank[mainIsland.y + r][mainIsland.x + c] = mainIsland.grid[r][c];
          }
        }
        mainRows = blank.map(r => r.join(''));
        for (let i = 1; i < islands.length; i++) detachedAcc.push(islands[i]);
      }

      // 2) 计算主体中下段（40%..88%）水平质心 centerX，避免高帽/侧举武器拉偏主轴
      let sumX = 0, cntX = 0;
      const midStart = offY + Math.round(dstH * 0.40);
      const midEnd = Math.min(gridSize - 1, offY + Math.round(dstH * 0.88));
      for (let y = midStart; y <= midEnd; y++) {
        const row = mainRows[y];
        for (let x = 0; x < gridSize; x++) if (row[x] !== '.') { sumX += x; cntX++; }
      }
      const centerX = cntX > 0 ? Math.round(sumX / cntX) : Math.floor(gridSize / 2);

      // 3) 沿主轴 centerX±2 统计中心连续实体跨度，精准定位颈部收腰线（不被侧方披风/武器干扰）
      let neckY = offY + Math.round(dstH * 0.48);
      let minCoreSpan = Infinity;
      const nStart = offY + Math.round(dstH * 0.34);
      const nEnd = offY + Math.round(dstH * 0.62);
      for (let y = nStart; y <= nEnd && y < gridSize; y++) {
        const row = mainRows[y];
        let seed = -1;
        for (let d = 0; d <= 2; d++) {
          if (centerX + d < gridSize && row[centerX + d] !== '.') { seed = centerX + d; break; }
          if (centerX - d >= 0 && row[centerX - d] !== '.') { seed = centerX - d; break; }
        }
        if (seed < 0) continue;
        let l = seed, r = seed;
        while (l > 0 && row[l - 1] !== '.') l--;
        while (r < gridSize - 1 && row[r + 1] !== '.') r++;
        const coreSpan = r - l + 1;
        if (coreSpan < minCoreSpan) { minCoreSpan = coreSpan; neckY = y; }
      }
      const legY = clamp(offY + Math.round(dstH * 0.78), neckY + 3, offY + dstH - 2);

      // 4) 仅在颈部/腰部核心列做 1px 关节压边（不把整行肩膀抄进 head）
      const cropWithCoreOverlap = (rows, yStart, yEnd, overlapY, coreHalfW) => {
        const base = cropSubGrid(rows, yStart, yEnd);
        if (!base) return null;
        if (overlapY >= 0 && overlapY < gridSize && coreHalfW > 0) {
          const ovRow = rows[overlapY];
          const extra = [];
          let hasAny = false;
          for (let x = base.worldX; x < base.worldX + base.grid[0].length; x++) {
            const ch = (Math.abs(x - centerX) <= coreHalfW && ovRow[x] !== '.') ? ovRow[x] : '.';
            if (ch !== '.') hasAny = true;
            extra.push(ch);
          }
          if (hasAny) base.grid.push(extra.join(''));
        }
        return base;
      };

      const neckCoreHalf = clamp(Math.ceil((Number.isFinite(minCoreSpan) ? minCoreSpan : 4) * 0.45), 1, 3);
      const legsCrop = cropSubGrid(mainRows, legY, gridSize);
      const torsoCrop = cropWithCoreOverlap(mainRows, neckY, legY, legY, neckCoreHalf + 1);
      const headCrop = cropWithCoreOverlap(mainRows, 0, neckY, neckY, neckCoreHalf);

      if (legsCrop && torsoCrop && headCrop) {
        layers.push({
          id: 'legs', name: '下肢·自动拆分', boneRole: 'leg', parentId: null,
          x: legsCrop.worldX, y: legsCrop.worldY,
          angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.9,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: legsCrop.grid
        });
        layers.push({
          id: 'torso', name: '躯干·自动拆分', boneRole: 'body', parentId: 'legs',
          x: torsoCrop.worldX - legsCrop.worldX, y: torsoCrop.worldY - legsCrop.worldY,
          angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.9,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: torsoCrop.grid
        });
        layers.push({
          id: 'head', name: '头部·自动拆分', boneRole: 'head', parentId: 'torso',
          x: headCrop.worldX - torsoCrop.worldX, y: headCrop.worldY - torsoCrop.worldY,
          angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.85,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: headCrop.grid
        });
        // 挂回自动拆离的外挂饰品/武器层（根据高度自动挂到 head 或 torso，保持 0 像素位移）
        detachedAcc.forEach((acc, idx) => {
          const accMidY = acc.y + acc.grid.length * 0.5;
          const attachToHead = accMidY < neckY;
          const pCrop = attachToHead ? headCrop : torsoCrop;
          layers.push({
            id: `acc_${idx + 1}`, name: `挂件 #${idx + 1}·自动拆离`, boneRole: 'accessory',
            parentId: attachToHead ? 'head' : 'torso',
            x: acc.x - pCrop.worldX, y: acc.y - pCrop.worldY,
            angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
            flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
            grid: acc.grid
          });
        });
      }
    }

    if (!layers.length) {
      const fullCrop = cropSubGrid(fullRows, 0, gridSize);
      layers.push({
        id: 'full_sprite', name: '整图·像素层', parentId: null,
        x: fullCrop ? fullCrop.worldX : 0, y: fullCrop ? fullCrop.worldY : 0,
        angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.85,
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: fullCrop ? fullCrop.grid : fullRows
      });
    }

    const rig = Engine.normalizeRig({
      id: 'img2rig_' + Date.now(),
      name,
      stageW: gridSize,
      stageH: gridSize,
      outlineMode,
      outlineRatio: 0.20,
      palette,
      layers
    });
    rig.mvuPalette = buildMvuPaletteFromColors(rig.palette);

    return {
      rig,
      stats: {
        srcW, srcH, gridSize,
        logicalW: dstW, logicalH: dstH,
        detectedScale: detectedGrid ? detectedGrid.scale : 1,
        gridScore: detectedGrid ? detectedGrid.score : 0,
        samplingMode,
        exactPalettePreserved: Boolean(detectedGrid && isAutoColors && exactColorMap.size <= KEY_POOL.length),
        colorCount: Object.keys(rig.palette).length,
        layerCount: rig.layers.length,
        splitMode: rig.layers.some(l => l.id === 'head_base') ? 'semantic_cq' : (rig.layers.length >= 3 ? 'skeletal_3' : 'single')
      }
    };
  }

  // 浏览器端辅助：将手机 File/Blob 读入离屏 Canvas（自动限制最大边 384px 保障移动端秒转）
  function convertImageFile(file, opts = {}) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('未选择图片文件')); return; }
      if (typeof FileReader !== 'function' || typeof Image !== 'function' || typeof document === 'undefined') {
        reject(new Error('当前非浏览器环境，请直接调用 quantizeAndSplitRgba'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('图片读取失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片解码失败，请确认是 PNG/JPG/WebP 格式'));
        img.onload = () => {
          try {
            const maxDim = 320;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const cw = Math.max(1, Math.round(img.width * scale));
            const ch = Math.max(1, Math.round(img.height * scale));
            const cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            const c = cv.getContext('2d');
            c.clearRect(0, 0, cw, ch);
            c.drawImage(img, 0, 0, cw, ch);
            const data = c.getImageData(0, 0, cw, ch).data;
            cv.width = 0; cv.height = 0;
            const cleanName = String(opts.name || file.name || '手机转图').replace(/\.[^.]+$/, '').slice(0, 14);
            resolve(quantizeAndSplitRgba(data, cw, ch, { ...opts, name: cleanName }));
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // v2.4.0 文本转译接口（Zero DOM，支持传入不同图片与自定义 ruleProfile 自动转译为语义隔离参考文本）
  function translateRgbaToText(rgba, srcW, srcH, opts = {}) {
    const res = quantizeAndSplitRgba(rgba, srcW, srcH, opts);
    const codec = opts.codec || (typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null);
    if (!codec || typeof codec.translateRigToIsolatedText !== 'function') {
      return { ...res, semanticBundle: null, isolatedText: '' };
    }
    const tr = codec.translateRigToIsolatedText(res.rig, opts.ruleProfile || null, opts);
    return { ...res, semanticBundle: tr.bundle, isolatedText: tr.isolatedText };
  }

  async function translateImageFileToText(file, opts = {}) {
    const res = await convertImageFile(file, opts);
    const codec = opts.codec || (typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null);
    if (!codec || typeof codec.translateRigToIsolatedText !== 'function') {
      return { ...res, semanticBundle: null, isolatedText: '' };
    }
    const tr = codec.translateRigToIsolatedText(res.rig, opts.ruleProfile || null, opts);
    return { ...res, semanticBundle: tr.bundle, isolatedText: tr.isolatedText };
  }

  return {
    CONVERTER_VER,
    detectPixelGridScale,
    quantizeAndSplitRgba,
    convertImageFile,
    translateRgbaToText,
    translateImageFileToText
  };
})(CQPixelEngine);

/* ===== MODULE: 07-l2a-subapi-painter.js ===== */
/* ==================== L2a+ · MVU_SUBAPI_PAINTER (v3.6.1-cq-master-y1d) ==================== */
/* 双模式副 API 像素创作引擎：模式A【人物木牌】 + 模式B【复杂世界观资产包(多部件分层+自动验算加帧)】 + 额外辅助提示词 */

const MVU_SUBAPI_PAINTER = ((Engine) => {
  'use strict';

  const PAINTER_VER = '3.6.1-cq-master-y1d';
  const SUBAPI_SHARED_KEY = 'MVU_SUBAPI_V1_CONFIG';
  const PAINTER_CFG_KEY = 'MVU_CHAR_SUBAPI_PAINTER_V1';
  const RE_THINK = /<(think|thinking|thought|reasoning|analysis)[^>]*>[\s\S]*?<\/\1\s*>/gi;

  const DEFAULT_CHAR_CHARTER = `你是《克鲁塞德战记》(Crusaders Quest) 资深主美级像素画师，工作在通用 1D 骨骼画布上。你热爱精益求精且充满手绘质感的像素艺术，绝不容许作品粗制滥造；请充分调动像素画 Cluster 色块聚类、Hue-Shifting 色相偏移、Selout 选择性柔边、去 Jaggy 锯齿与 CQ 3/4 非对称大头张力直觉。你只输出唯一一个合法 JSON 对象，禁止输出解释、注释或 Markdown 围栏。
【分工与免算声明】无需精确手算行宽或像素坐标，每层可用 yRows（支持 ^ 居中、| 水平镜像、~=N 重复、~>1*N 斜移宏、行内 RLE）或 primitives[] 原语，行宽补齐与画布规范由引擎自动兜底；严禁拒答。

【模式 A · 多层骨骼角色 Rig 规范】
1. 顶层字段：{ "id": "ai_char", "name": "角色短名", "stageW": 32, "stageH": 32, "outlineMode": "none", "outlineRatio": 0.2, "palette": { ... }, "layers": [ ... ] }（禁用纯死黑 #000000，暗部用暖墨或冷深色）
2. palette：6~16 个单字符键（禁止使用 "."）；每键为 { "hex": "#RRGGBB", "name": "色名" }。
3. 朝向与分层：默认【面朝右侧】，采用紧凑二头身比例；每层可写 "_plan" 简要规划，仅输出 1 帧 yRows / primitives / grid，严禁手写多帧 frames[]：
   - "legs" (parentId: null, pivotX: 0.5, pivotY: 0.9)
   - "torso" (parentId: "legs", pivotX: 0.5, pivotY: 0.9)
   - "head" (parentId: "torso", pivotX: 0.5, pivotY: 0.85)
   - 可选挂件/发光层 (blendMode: "add", skipOutline: true, autoAnim: "sheen_sweep" | "flicker" | "pulse_expand")`;

  const DEFAULT_PART_CHARTER = `你是《克鲁塞德战记》(Crusaders Quest) 资深像素单部件主美，工作在通用 1D 画布上。你极度讲究精巧剪影、负空间透气感、Cluster 色块与高反差材质层次，绝不容许粗制滥造的方块堆砌。你只输出唯一一个合法 JSON 对象（包含新增部件 palette 与单个 layer），禁止输出解释或代码围栏。
【分工与免算声明】无需手算行宽对齐，layer 优先用 "yRows"（支持 ^ 居中、| 镜像、~=N、~>1*N 斜移宏、RLE）或 "primitives" 矢量原语，编译器自动对齐补齐；严禁拒答。
{
  "palette": { "X": { "hex": "#RRGGBB", "name": "主色" }, "x": { "hex": "#RRGGBB", "name": "暗色" } },
  "layer": {
    "_plan": "一句话描述部件造型与层次",
    "id": "part_custom", "name": "部件名", "parentId": "torso",
    "x": 0, "y": -8, "angle": 0, "pivotX": 0.5, "pivotY": 0.5,
    "blendMode": "normal | add", "autoAnim": "none | sheen_sweep | flicker | pulse_expand",
    "yRows": [ "^..X4..", "~=" ]
  }
}`;

  // 通用世界观资产包提示词：覆盖奇幻/科幻/现代/东方等全题材，支持 primitives 原语与 yRows 1D 语法双轨
  const DEFAULT_WORLDPACK_CHARTER = `你是《克鲁塞德战记》(Crusaders Quest) 资深像素美术与特效主美，工作在通用 1D 资产画布 (MVU_WORLD_PACK_V2) 上（适配任意世界观与题材）。你极度热爱精益求精的像素质感，善用 Cluster 色块、色相偏移高光、实体/发光分层与锐利剪影，绝不容许作品粗制滥造。你只输出唯一一个合法 JSON 对象，禁止输出解释或 Markdown 围栏。
【分工与免算声明】无需手算网格对齐或手数斜线空格！每层优先使用 primitives[] 矢量原语或 yRows[] 1D 语法（支持 ^ 居中、| 水平镜像、~mirrorY 垂直镜像、~=N 重复、~>1*N / ~<1*N 斜移宏、行内 RLE），行宽补齐与动效帧合成均由引擎自动完成；严禁拒答。

【顶层 Schema】
{
  "assetType": "items | weaponVariants | vfx",
  "id": "英文下划线唯一ID",
  "label": "中文短名(2~8字)",
  "matchRegex": "文本触发关键词(用|分隔，如: 热能刀|高频刃|光剑)",
  "parentWeaponKey": "仅weaponVariants必填(blade_sword/blade_saber/blade_axe/pierce_spear/pierce_rapier/blunt_hammer/blunt_fist/shot_bow/shot_crossbow/shot_firearm/shot_staff/barrage_arrows/barrage_thrown/barrage_gunfire/barrage_spell/shield_tower/shield_ward/heal_bandage/heal_holy/ctrl_tether/ctrl_rune/warp_rift)",
  "motionPreset": "仅weaponVariants必填: melee_sweep | thrust | projectile | beam_cast | shield_guard | sky_drop",
  "mode": "仅items必填: self_apply | field_deploy | thrown_attack",
  "role": "仅vfx必填: trajectory | impact | material_overlay",
  "anchor": "仅vfx必填: attacker | target | projectile | fullscreen",
  "form": "仅vfx可选: 斩击|穿刺|钝击|射击|弹幕|护盾|治疗|控制|异变",
  "elem": "仅vfx可选: 无|火|冰|雷|毒|光|暗|精神",
  "toneKey": "RED | GOLD | CYAN | GREEN | VIOLET",
  "rig": { "id": "...", "name": "...", "stageW": 24, "stageH": 24, "outlineMode": "cq02", "anim": { ... }, "palette": { ... }, "layers": [ ... ] }
}

【核心技法 · 原语/1D语法优先 + 实体/发光双层分离】
1. 严禁手写多帧 frames[]！每层先写 "_plan" 规划结构，再用 primitives[]（w, h, primitives: [{op:'poly'|'rotEllipse'|'curve'|'line'|'rect'|'ellipse'|'diamond'|'arc'|'pixel'|'cut', ...}]，支持 color:"." CSG 镂空）或 yRows[] 画好 1 帧，并用 autoAnim 驱动自动加帧：
   - "sheen_sweep"（流光扫过）| "flicker"（火焰/热能/烟雾跃动）| "pulse_expand"（中心脉冲膨胀）| "jitter_arc"（电弧/裂隙抖动）| "spin_slash"（法阵/飞轮旋转）
2. 推荐拆为 2~3 个功能层（parentId 联动 + blendMode 分离实体与发光）：
   - 近战/冷兵/能量刃 (weaponVariants, 24×24)：刃尖朝右上45°或正右，握柄左下 (pivotX:0.2, pivotY:0.8)；拆为 "base_body"（实体）+ "energy_edge"（blendMode:"add", skipOutline:true）。
   - 枪械/发射器 (weaponVariants, 24×24)：枪口朝右，拆为 "receiver"（机身）+ "muzzle_rail"（发光导轨/枪口）。
   - 道具/奇物/装置 (items, 16×16~20×20)：居中构图，拆为 "shell"（外壳）+ "core_glow"（核心/液面发光）。
   - 飞行弹道 (vfx, role:"trajectory", anchor:"projectile")：弹头朝右，拆为 "head_core" + "trail_flame"。
   - 爆点/法阵/领域 (vfx, role:"trajectory"|"impact", anchor:"target")：居中构图，outlineMode:"none"，拆为 "ring_base" + "arc_spark"，可配 rig.anim 缩放淡出。
   - 附魔/状态叠加 (vfx, role:"material_overlay", anchor:"target")：全层 blendMode:"add", skipOutline:true，中心留透不遮挡主体。
3. palette 禁止使用 "." 作为键，禁用纯死黑 #000000；行宽由编译器自动补齐。`;

  const DEFAULT_CFG = {
    channelMode: 'direct_fetch', apiSource: 'openai', apiUrl: '', apiKey: '', model: '',
    temperature: 0.3, maxTokens: 2400, timeoutSec: 45, extraPrompt: ''
  };

  let _hostAdapter = null;
  function setHostAdapter(adapter) {
    _hostAdapter = (adapter && typeof adapter === 'object') ? adapter : null;
  }

  function getHostWin() {
    if (_hostAdapter && typeof _hostAdapter.getHostWin === 'function') {
      try { return _hostAdapter.getHostWin() || globalThis; } catch (_) {}
    }
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin();
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    return typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {});
  }

  function loadPainterConfig() {
    if (_hostAdapter && typeof _hostAdapter.loadConfig === 'function') {
      try { return { ...DEFAULT_CFG, ...(_hostAdapter.loadConfig(PAINTER_CFG_KEY) || {}) }; } catch (_) {}
    }
    const hw = getHostWin(); let saved = {};
    try { const raw = hw.localStorage?.getItem(PAINTER_CFG_KEY); if (raw) saved = JSON.parse(raw) || {}; } catch (_) {}
    return { ...DEFAULT_CFG, ...saved };
  }

  function savePainterConfig(cfg) {
    const merged = { ...DEFAULT_CFG, ...cfg };
    if (_hostAdapter && typeof _hostAdapter.saveConfig === 'function') {
      try { _hostAdapter.saveConfig(PAINTER_CFG_KEY, merged); return; } catch (_) {}
    }
    const hw = getHostWin();
    try { hw.localStorage?.setItem(PAINTER_CFG_KEY, JSON.stringify(merged)); } catch (_) {}
  }

  function readSharedSubApiConfig() {
    if (_hostAdapter && typeof _hostAdapter.readSharedConfig === 'function') {
      try { return _hostAdapter.readSharedConfig(SUBAPI_SHARED_KEY) || null; } catch (_) {}
    }
    const hw = getHostWin();
    try {
      const raw = hw.localStorage?.getItem(SUBAPI_SHARED_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return null;
      return {
        channelMode: obj.channelMode || 'tavern_proxy', apiSource: obj.apiSource || 'openai',
        apiUrl: String(obj.apiUrl || ''), apiKey: String(obj.apiKey || ''), model: String(obj.model || ''),
        timeoutSec: Number(obj.timeoutSec) || 45
      };
    } catch (_) { return null; }
  }

  function normalizeOpenAiEndpoint(rawUrl) {
    const u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v1$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function buildPaintMessages({
    creationMode = 'character_token', subMode = 'full_rig',
    prompt = '', extraPrompt = '', gridSize = 32, baseRig = null, worldPackMeta = null
  } = {}) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw new Error('请输入主绘制需求描述');
    const cleanExtra = String(extraPrompt || '').trim();
    const extraBlock = cleanExtra ? `\n【额外辅助约束（画风/配色/细节）】：${cleanExtra}` : '';

    if (creationMode === 'world_pack_asset') {
      const slotLabel = subMode === 'items' ? '道具/奇物 (items)' : (subMode === 'vfx' ? '专属特效 (vfx)' : '武器变体 (weaponVariants)');
      const packHint = worldPackMeta ? `目标世界观包：${worldPackMeta.label || worldPackMeta.packId}（${worldPackMeta.description || '自定义世界观'}）。` : '';
      const defSize = subMode === 'items' ? 20 : (subMode === 'vfx' ? 28 : 24);
      return [
        { role: 'system', content: DEFAULT_WORLDPACK_CHARTER },
        { role: 'user', content: `${packHint}\n资产槽位类型：${slotLabel}（assetType 必须为 "${subMode}"）。\n推荐画布：${defSize}×${defSize}。请拆分为实体层+发光部件层，优先用 primitives[] 或 yRows[] 画 1 帧并用 autoAnim 指定动效。\n具体绘制需求：${cleanPrompt}${extraBlock}\n请严格只输出单个 JSON 对象。` }
      ];
    }

    const ruleBlocks = [];
    if (_reservedSlots.syntaxRuleSlot && _reservedSlots.syntaxRuleSlot.trim()) {
      ruleBlocks.push('【编译与字母表规则】\n' + _reservedSlots.syntaxRuleSlot.trim().replace(/\n?##\s*美学硬约束[\s\S]*$/m, '').trim().slice(0, 1200));
    }
    if (_reservedSlots.aestheticRuleSlot && _reservedSlots.aestheticRuleSlot.trim()) {
      ruleBlocks.push('【像素画美学硬约束】\n' + _reservedSlots.aestheticRuleSlot.trim().slice(0, 700));
    }
    const sysExtra = ruleBlocks.length ? ('\n\n' + ruleBlocks.join('\n\n')) : '';
    const rawRef = (_reservedSlots.isolatedRefSlot || '').trim();
    const cleanRef = (rawRef && typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.formatIsolatedRefForPrompt)
      ? globalThis.MVU_SEMANTIC_CODEC.formatIsolatedRefForPrompt(rawRef)
      : rawRef;
    const refBlock = cleanRef
      ? ('\n\n【参考图 1D 风格范例（仅参考比例与配色层次，无需照抄坐标）】\n' + cleanRef.slice(0, 2400))
      : '';

    if (subMode === 'part_patch') {
      const baseSummary = baseRig
        ? `当前基础骨架图层 ID：${(baseRig.layers || []).map(l => l.id).join(', ')}；画布尺寸：${baseRig.stageW}×${baseRig.stageH}。`
        : '当前基础骨架含 torso / head_base / headwear / acc_back，画布 32×32。';
      return [
        { role: 'system', content: DEFAULT_PART_CHARTER + sysExtra },
        { role: 'user', content: `${baseSummary}${refBlock}\n\n请绘制并挂载以下部件：${cleanPrompt}${extraBlock}\n请严格只输出 JSON 对象。` }
      ];
    }

    return [
      { role: 'system', content: DEFAULT_CHAR_CHARTER + sysExtra },
      { role: 'user', content: `画布尺寸：${gridSize}×${gridSize}。${refBlock}\n\n角色立绘绘制需求：${cleanPrompt}${extraBlock}\n请严格只输出符合 CQPixelEngine 规范的单个 JSON 对象。` }
    ];
  }

  function extractJsonFromLlmText(rawText) {
    if (typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.parseLlmJsonSafe) {
      return globalThis.MVU_SEMANTIC_CODEC.parseLlmJsonSafe(rawText);
    }
    let txt = String(rawText || '').replace(RE_THINK, '').trim();
    txt = txt.replace(/^```(?:json|javascript|js)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const firstBrace = txt.indexOf('{'), lastBrace = txt.lastIndexOf('}');
    if (firstBrace < 0 || lastBrace <= firstBrace) throw new Error('模型返回内容中未检测到 JSON 对象');
    const candidate = txt.slice(firstBrace, lastBrace + 1);
    try { return JSON.parse(candidate); }
    catch (e) {
      const repaired = candidate.replace(/,\s*([}\]])/g, '$1');
      try { return JSON.parse(repaired); }
      catch (_) { throw new Error('模型 JSON 语法无法解析: ' + e.message); }
    }
  }

  function compileLayerVisualToGrid(L, fallbackW = 24, fallbackH = 24) {
    if (!L || typeof L !== 'object') return;
    if (Array.isArray(L.primitives) && L.primitives.length && !Array.isArray(L.grid) && typeof Engine.rasterizePrimitivesToGrid === 'function') {
      L.grid = Engine.rasterizePrimitivesToGrid(Number(L.w) || fallbackW, Number(L.h) || fallbackH, L.primitives, { matrix: false, mirrorX: Boolean(L.mirrorX) });
      return;
    }
    const ySrc = Array.isArray(L.yRows) ? L.yRows : (Array.isArray(L.rows) ? L.rows : (typeof L.yRows === 'string' ? L.yRows.split(/\r?\n/).filter(Boolean) : null));
    if (ySrc && ySrc.length && (!Array.isArray(L.grid) || !L.grid.length)) {
      const codec = typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null;
      if (codec && typeof codec.compileYDeltaSlot === 'function') {
        L.grid = codec.compileYDeltaSlot(ySrc, '.', Number(L.w) || 0);
      } else {
        const maxW = Math.max(1, ...ySrc.map(s => String(s || '').length));
        L.grid = ySrc.map(s => String(s || '').padEnd(maxW, '.'));
      }
    } else if (Array.isArray(L.grid) && L.grid.length) {
      const maxW = Math.max(1, ...L.grid.map(s => (typeof s === 'string' ? s.length : (Array.isArray(s) ? s.length : 0))));
      L.grid = L.grid.map(s => (typeof s === 'string' ? (s.length >= maxW ? s.slice(0, maxW) : s + '.'.repeat(maxW - s.length)) : s));
    }
  }

  function buildAutoMvuPalette(palette) {
    const out = {};
    for (const [k, v] of Object.entries(palette || {})) {
      const hex = typeof v === 'string' ? v : (v && v.hex ? v.hex : '#888888');
      const [r, g, b] = Engine.hexToRGBA(hex);
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (sat > 0.35) out[k] = r > b + 30 ? (lum > 0.45 ? '#d93848' : '#7a1c28') : (lum > 0.5 ? '#3ab4d6' : '#d9a441');
      else {
        const g8 = Math.max(16, Math.min(238, Math.round(lum * 222 + 16)));
        const h = g8.toString(16).padStart(2, '0');
        out[k] = `#${h}${h}${h}`;
      }
    }
    return out;
  }

  function parseAndRepairLlmOutput(rawText, opts = {}) {
    const obj = extractJsonFromLlmText(rawText);
    const creationMode = opts.creationMode || 'character_token';
    const subMode = opts.subMode || 'full_rig';

    if (creationMode === 'world_pack_asset') {
      const assetType = ['items', 'weaponVariants', 'vfx'].includes(obj.assetType) ? obj.assetType : subMode;
      const rawRig = (obj.rig && typeof obj.rig === 'object') ? obj.rig : (Array.isArray(obj.layers) ? obj : null);
      if (!rawRig) throw new Error('世界观资产 JSON 缺少 rig 对象');
      rawRig.stageW = Number(rawRig.stageW) || (assetType === 'items' ? 20 : 24);
      rawRig.stageH = Number(rawRig.stageH) || (assetType === 'items' ? 20 : 24);
      if (Array.isArray(rawRig.layers)) {
        for (const L of rawRig.layers) compileLayerVisualToGrid(L, rawRig.stageW, rawRig.stageH);
      }
      const normRig = Engine.normalizeRig(rawRig);
      if (!normRig.layers.length) throw new Error('世界观资产 Rig 不包含任何图层');
      normRig.mvuPalette = buildAutoMvuPalette(normRig.palette);

      const label = String(obj.label || obj.name || normRig.name || '自定义资产').trim();
      const id = String(obj.id || (assetType + '_' + Date.now())).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const matchRegex = String(obj.matchRegex || label).trim();
      const entry = { id, label, name: label, matchRegex, toneKey: String(obj.toneKey || 'GOLD').toUpperCase(), rig: normRig };
      if (assetType === 'items') entry.mode = ['self_apply', 'field_deploy', 'thrown_attack'].includes(obj.mode) ? obj.mode : 'thrown_attack';
      else if (assetType === 'weaponVariants') {
        entry.parentWeaponKey = String(obj.parentWeaponKey || 'blade_sword').trim();
        entry.motionPreset = String(obj.motionPreset || 'melee_sweep').trim();
        entry.autoRoute = Boolean(obj.autoRoute);
      } else {
        entry.role = ['trajectory', 'impact', 'material_overlay'].includes(obj.role) ? obj.role : 'trajectory';
        entry.anchor = ['attacker', 'target', 'projectile', 'fullscreen'].includes(obj.anchor) ? obj.anchor : 'target';
        entry.form = obj.form || '斩击'; entry.elem = obj.elem || '无';
      }
      return { creationMode, assetType, entry, rig: normRig };
    }

    if (subMode === 'part_patch' && opts.baseRig) {
      const merged = Engine.clone(opts.baseRig);
      const partLayer = obj.layer || (Array.isArray(obj.layers) ? obj.layers[0] : null);
      if (partLayer) compileLayerVisualToGrid(partLayer, Number(opts.baseRig.stageW) || 32, Number(opts.baseRig.stageH) || 32);
      if (!partLayer || (!Array.isArray(partLayer.grid) && !Array.isArray(partLayer.frames))) {
        throw new Error('部件 JSON 缺少有效的 layer.yRows / primitives / grid 像素数据');
      }
      const inPal = obj.palette || {}, keyMap = {};
      const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      for (const [k, v] of Object.entries(inPal)) {
        if (k === '.') continue;
        let destKey = k;
        if (merged.palette[destKey]) { for (const cand of pool) { if (!merged.palette[cand]) { destKey = cand; break; } } }
        keyMap[k] = destKey;
        merged.palette[destKey] = typeof v === 'string' ? { hex: v, name: `AI部件 ${v}`, group: '副API部件' } : v;
      }
      const remapGrid = (g) => (g || []).map(row => {
        if (typeof row !== 'string') return row;
        let out = '';
        for (let i = 0; i < row.length; i++) out += (row[i] === '.' ? '.' : (keyMap[row[i]] || row[i]));
        return out;
      });
      merged.layers.push({
        id: partLayer.id || ('ai_part_' + Date.now()), name: partLayer.name || '副API增绘部件',
        parentId: partLayer.parentId || 'torso', x: Number(partLayer.x) || 0, y: Number(partLayer.y) || 0,
        angle: Number(partLayer.angle) || 0, scaleX: 1, scaleY: 1,
        pivotX: Number(partLayer.pivotX ?? 0.5), pivotY: Number(partLayer.pivotY ?? 0.5),
        blendMode: partLayer.blendMode || 'normal', skipOutline: partLayer.skipOutline, autoAnim: partLayer.autoAnim || '',
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: remapGrid(partLayer.grid || (partLayer.frames && partLayer.frames[0]) || [])
      });
      const norm = Engine.normalizeRig(merged);
      norm.mvuPalette = buildAutoMvuPalette(norm.palette);
      return { creationMode, mode: 'part_patch', rig: norm };
    }

    obj.stageW = Number(obj.stageW) || 32; obj.stageH = Number(obj.stageH) || 32;
    if (Array.isArray(obj.layers)) {
      for (const L of obj.layers) compileLayerVisualToGrid(L, obj.stageW, obj.stageH);
    }
    const chk = Engine.validateRig(obj);
    if (!chk.ok) throw new Error('2.2 Rig 校验失败: ' + chk.errors.join('; '));
    const norm = Engine.normalizeRig(obj);
    if (!norm.layers.length) throw new Error('生成的 Rig 不包含任何图层');
    norm.mvuPalette = buildAutoMvuPalette(norm.palette);
    return { creationMode, mode: 'full_rig', rig: norm };
  }

  async function callSubApiTransport(messages, cfg) {
    if (_hostAdapter && typeof _hostAdapter.transport === 'function') {
      return await _hostAdapter.transport(messages, cfg);
    }
    const mode = cfg.channelMode || 'direct_fetch';
    const temp = Math.max(0, Math.min(1, Number(cfg.temperature) || 0.3));
    const maxTok = Math.max(256, Math.min(8192, Math.floor(Number(cfg.maxTokens) || 2400)));
    const timeoutMs = Math.max(10, Math.min(180, Number(cfg.timeoutSec) || 45)) * 1000;
    const hw = getHostWin();

    if (mode === 'direct_fetch') {
      const endpoint = normalizeOpenAiEndpoint(cfg.apiUrl);
      if (!endpoint) throw new Error('请先填写副 API 接口地址 (Base URL)');
      if (!String(cfg.model || '').trim()) throw new Error('请先填写副 API 模型名称');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort('timeout'), timeoutMs);
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (String(cfg.apiKey || '').trim()) headers.Authorization = `Bearer ${String(cfg.apiKey).trim()}`;
        const resp = await hw.fetch(endpoint, {
          method: 'POST', headers,
          body: JSON.stringify({ model: String(cfg.model).trim(), messages, temperature: temp, max_tokens: maxTok, stream: false }),
          signal: ctrl.signal
        });
        if (!resp.ok) { const txt = await resp.text().catch(() => ''); throw new Error(`HTTP ${resp.status} ${txt.slice(0, 120)}`); }
        const data = await resp.json();
        return String(data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '');
      } finally { clearTimeout(timer); }
    }

    const genRaw = typeof generateRaw === 'function' ? generateRaw : hw.generateRaw;
    if (typeof genRaw !== 'function') throw new Error('当前独立网页未检测到酒馆 generateRaw 接口，请切换为「浏览器直连 fetch」模式');
    const genOpts = { ordered_prompts: messages.map(m => ({ role: m.role, content: m.content })), should_stream: false, max_chat_history: 0 };
    if (mode === 'tavern_proxy') {
      const cleanBase = String(cfg.apiUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      if (!cleanBase || !String(cfg.model || '').trim()) throw new Error('请先填写副 API 接口地址与模型名');
      genOpts.custom_api = { apiurl: cleanBase, key: String(cfg.apiKey || '').trim(), model: String(cfg.model).trim(), source: String(cfg.apiSource || 'openai').trim() || 'openai', max_tokens: maxTok, temperature: temp };
    }
    const rawOut = await Promise.resolve(genRaw(genOpts));
    return typeof rawOut === 'string' ? rawOut : String(rawOut?.text ?? rawOut?.content ?? '');
  }

  // 离线管线几何验算样本（零预设角色/IP，仅用于测试渲染与 1D 编译链路）
  function buildMockLlmResponse(prompt, creationMode = 'character_token', subMode = 'full_rig') {
    const title = String(prompt || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(0, 8);
    if (creationMode === 'world_pack_asset') {
      if (subMode === 'items') {
        const nm = title || '通用道具样本';
        return JSON.stringify({
          assetType: 'items', id: 'item_neutral_' + Date.now().toString(36), label: nm, matchRegex: nm, mode: 'thrown_attack', toneKey: 'CYAN',
          rig: {
            id: 'rig_item_neutral', name: nm, stageW: 16, stageH: 16, outlineMode: 'cq02',
            palette: { O: { hex: '#384252', name: '柔边' }, M: { hex: '#8896a8', name: '外壳' }, A: { hex: '#4dabf7', name: '核心' }, W: { hex: '#f4f8ff', name: '高光' } },
            layers: [
              { id: 'shell', name: '容器外壳', x: 3, y: 3, yRows: ['^O4', '^OM4O', '^OMAA4MO', '^OMAWWA4O', '~mirrorY-1'] },
              { id: 'core_glow', name: '核心发光层', parentId: 'shell', x: 0, y: 0, blendMode: 'add', skipOutline: true, autoAnim: 'pulse_expand', yRows: ['....', '..A.', '.AWA', '..A.'] }
            ]
          }
        });
      }
      if (subMode === 'vfx') {
        const nm = title || '中空脉冲环样本';
        return JSON.stringify({
          assetType: 'vfx', id: 'vfx_neutral_' + Date.now().toString(36), label: nm, matchRegex: nm,
          role: 'trajectory', anchor: 'target', form: '控制', elem: '无', toneKey: 'CYAN',
          rig: {
            id: 'rig_vfx_neutral', name: nm, stageW: 20, stageH: 20, outlineMode: 'none',
            anim: { scaleFrom: 0.75, scaleTo: 1.25, fadeOutAfter: 0.7 },
            palette: { C: { hex: '#4dabf7', name: '环体' }, W: { hex: '#f4faff', name: '亮芯' } },
            layers: [
              { id: 'ring_base', name: '中空脉冲环', x: 4, y: 4, blendMode: 'add', skipOutline: true, autoAnim: 'pulse_expand', yRows: ['^C4', '^CCWWCC', '^CW.4WC', '^C.6C', '~mirrorY-1'] }
            ]
          }
        });
      }
      const nm = title || '通用斜刃样本';
      return JSON.stringify({
        assetType: 'weaponVariants', id: 'wep_neutral_' + Date.now().toString(36), label: nm, matchRegex: nm,
        parentWeaponKey: 'blade_sword', motionPreset: 'melee_sweep', toneKey: 'GOLD',
        rig: {
          id: 'rig_wep_neutral', name: nm, stageW: 24, stageH: 24, outlineMode: 'cq02',
          palette: { O: { hex: '#384252', name: '柔边' }, S: { hex: '#cbd5e1', name: '亮钢' }, M: { hex: '#8896a8', name: '中钢' }, T: { hex: '#d4a246', name: '护手' } },
          layers: [
            { id: 'base_body', name: '基础器型', x: 4, y: 4, pivotX: 0.2, pivotY: 0.8, yRows: ['...........OS', '..........OSM', '~<1*7', '~@L-1:TTTT', '~@L+1:OO', '~<1'] }
          ]
        }
      });
    }

    if (subMode === 'part_patch') {
      return JSON.stringify({
        palette: { T: { hex: '#cbd5e1', name: '亮环' }, O: { hex: '#4a5568', name: '暗边' } },
        layer: {
          id: 'part_hollow_ring_' + Date.now().toString(36), name: '1D·中空环饰样本', parentId: 'torso',
          x: 12, y: -6, angle: 0, pivotX: 0.5, pivotY: 0.5, blendMode: 'normal',
          yRows: ['^..O..', '^OT.TO', '^O...O', '~mirrorY-1']
        }
      });
    }

    const charName = title || '中性素体';
    return JSON.stringify({
      id: 'rig_neutral_' + Date.now().toString(36), name: charName, stageW: 32, stageH: 32, outlineMode: 'none', outlineRatio: 0.20,
      palette: {
        O: { hex: '#4a5568', name: '柔边' }, G: { hex: '#8896a8', name: '素体灰' }, W: { hex: '#e2e8f0', name: '高光' },
        F: { hex: '#f8d8ba', name: '肤色' }, E: { hex: '#4a3d44', name: '眼线' }, K: { hex: '#332233', name: '鞋底' }
      },
      layers: [
        { id: 'legs', name: '双足', parentId: null, x: 12, y: 26, pivotX: 0.5, pivotY: 0.9, yRows: ['^KK..KK', '~='] },
        { id: 'torso', name: '中性躯干', parentId: 'legs', x: -2, y: -7, pivotX: 0.5, pivotY: 0.9, yRows: ['^OGW4GO', '^OG6O', '~=4', '^O8'] },
        { id: 'head', name: '中性头部', parentId: 'torso', x: -1, y: -8, pivotX: 0.5, pivotY: 0.85, yRows: ['^O8', '^OF6O', '^OFEF2EFO', '^OF6O', '~=2', '^O8'] }
      ]
    });
  }

  // v3.2.0 副 API 预留空位管理（严格收拢、默认留空，暂不自动注入 buildPaintMessages）
  const _reservedSlots = { syntaxRuleSlot: '', aestheticRuleSlot: '', isolatedRefSlot: '', decompileHook: null };
  function getReservedSlots() { return { ..._reservedSlots }; }
  function setReservedSlots(patch = {}) {
    if (patch.syntaxRuleSlot !== undefined) _reservedSlots.syntaxRuleSlot = String(patch.syntaxRuleSlot || '');
    if (patch.aestheticRuleSlot !== undefined) _reservedSlots.aestheticRuleSlot = String(patch.aestheticRuleSlot || '');
    if (patch.isolatedRefSlot !== undefined) _reservedSlots.isolatedRefSlot = String(patch.isolatedRefSlot || '');
    if (patch.decompileHook !== undefined) _reservedSlots.decompileHook = typeof patch.decompileHook === 'function' ? patch.decompileHook : null;
    return getReservedSlots();
  }
  function clearReservedSlots() {
    _reservedSlots.syntaxRuleSlot = ''; _reservedSlots.aestheticRuleSlot = ''; _reservedSlots.isolatedRefSlot = ''; _reservedSlots.decompileHook = null;
    return getReservedSlots();
  }

  return {
    PAINTER_VER, DEFAULT_CHAR_CHARTER, DEFAULT_PART_CHARTER, DEFAULT_WORLDPACK_CHARTER,
    setHostAdapter, loadPainterConfig, savePainterConfig, readSharedSubApiConfig,
    getReservedSlots, setReservedSlots, clearReservedSlots,
    buildPaintMessages, extractJsonFromLlmText, parseAndRepairLlmOutput,
    callSubApiTransport, buildMockLlmResponse
  };
})(CQPixelEngine);