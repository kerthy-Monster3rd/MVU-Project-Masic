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
