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
    releaseCanvas,
    mapToCell,
    hitTest,
    setPixel,
    drawLine,
    drawRect,
    drawEllipse,
    floodFill,
    trimGrid,
    extractConnectedComponent,
    extractMaskToLayer,
    splitByComponents,
    convertLayerGridToMatrix,
    // v2.5.0 Foundation Extensions
    rgbToHsl,
    hslToRgb,
    deriveCQRamp,
    classifyPaletteSemantics,
    computeRigBounds,
    autoFitRigStage,
    rasterizePrimitivesToGrid,
    cleanupVectorGrid,
    applyInternalSelout,
    computeFrameCacheKey
  };
}));
