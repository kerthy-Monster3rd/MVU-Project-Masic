/* ==================== 站内统一二次确认 & 提醒弹窗 (MVU_DIALOG) ==================== */
const MVU_ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escHtml(v) { return String(v ?? '').replace(/[&<>"']/g, ch => MVU_ESC_MAP[ch]); }
function safeCssHex(v, fb = '#888888') { const s = String(v || '').trim(); return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fb; }

const MVU_DIALOG = (() => {
  let _resolver = null;
  let _doc = null;
  const getDoc = () => _doc || (typeof document !== 'undefined' ? document : null);
  function setDocument(d) { _doc = d || null; }
  function show({ title = '提示', message = '', confirmText = '确定', cancelText = '取消', danger = false, alertOnly = false, promptMode = false, defaultValue = '', placeholder = '', selectOptions = null }) {
    return new Promise((resolve) => {
      const doc = getDoc();
      if (!doc) { resolve(promptMode ? defaultValue : true); return; }
      const mask = doc.getElementById('mvu-dialog-mask');
      const box = doc.getElementById('mvu-dialog-box');
      const elTitle = doc.getElementById('mvu-dialog-title');
      const elBody = doc.getElementById('mvu-dialog-body');
      const elInput = doc.getElementById('mvu-dialog-input');
      const elSelect = doc.getElementById('mvu-dialog-select');
      const btnCancel = doc.getElementById('mvu-dialog-cancel');
      const btnOk = doc.getElementById('mvu-dialog-ok');
      if (!mask || !box || !btnOk) { resolve(promptMode ? defaultValue : true); return; }
      _resolver = resolve;
      box.classList.toggle('danger', Boolean(danger));
      elTitle.textContent = title;
      elBody.textContent = message;
      elBody.style.display = message ? 'block' : 'none';
      if (elInput) {
        elInput.style.display = promptMode ? 'block' : 'none';
        elInput.value = defaultValue || '';
        elInput.placeholder = placeholder || '';
      }
      if (elSelect) {
        if (Array.isArray(selectOptions) && selectOptions.length) {
          elSelect.innerHTML = selectOptions.map(o => '<option value="' + escHtml(o.value) + '">' + escHtml(o.label) + '</option>').join('');
          elSelect.style.display = 'block';
        } else {
          elSelect.style.display = 'none';
        }
      }
      btnOk.textContent = confirmText;
      btnOk.className = 'btn sm ' + (danger ? 'danger' : 'gold');
      btnCancel.textContent = cancelText;
      btnCancel.style.display = alertOnly ? 'none' : 'inline-flex';
      const close = (val) => {
        mask.classList.remove('open');
        btnOk.onclick = null; btnCancel.onclick = null; mask.onclick = null;
        const r = _resolver; _resolver = null;
        if (r) r(val);
      };
      btnOk.onclick = () => {
        if (Array.isArray(selectOptions) && selectOptions.length && promptMode) {
          close({ slot: elSelect.value, text: elInput.value.trim() });
        } else if (promptMode) {
          close(elInput.value.trim());
        } else {
          close(true);
        }
      };
      btnCancel.onclick = () => close(promptMode ? null : false);
      mask.onclick = (e) => { if (e.target === mask) close(alertOnly ? true : (promptMode ? null : false)); };
      mask.classList.add('open');
      if (promptMode && elInput) setTimeout(() => elInput.focus(), 40);
    });
  }
  return {
    setDocument,
    confirm: (opts) => show({ ...opts, alertOnly: false }),
    alert: (opts) => show({ ...opts, confirmText: opts.confirmText || '知道了', alertOnly: true }),
    prompt: (opts) => show({ ...opts, promptMode: true, alertOnly: false })
  };
})();

/* ==================== UI MODULE A: CQ_FREE_DRAW_STUDIO (v2.2 · 多帧/发光混合/双向保存) ==================== */
/* 仅依赖 CQPixelEngine v2.2+，零耦合于战斗或角色解析器，支持单帧/多帧特效与角色骨骼自由精修 */

const CQ_FREE_DRAW_STUDIO = ((Engine) => {
  'use strict';

  let _renderer = null; let _pointerUpHandler = null; let _doc = null; let _win = null;
  const resolveHostWin = (preferredWin) => {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin(preferredWin);
    }
    if (preferredWin && typeof preferredWin === 'object') {
      try { if (preferredWin.top && preferredWin.top.localStorage) return preferredWin.top; } catch (_) {}
      return preferredWin;
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  };
  const getDoc = () => _doc || (typeof document !== 'undefined' ? document : null);
  const getWin = () => _win || (_doc && _doc.defaultView) || resolveHostWin();
  const getEngine = () => {
    if (!Engine) {
      const hw = resolveHostWin();
      Engine = (hw && hw.CQPixelEngine) || (typeof globalThis !== 'undefined' && globalThis.CQPixelEngine) || null;
    }
    if (!Engine) throw new Error('[CQ_FREE_DRAW_STUDIO] 缺少 CQPixelEngine');
    return Engine;
  };
  const getRenderer = () => {
    if (!_renderer) {
      _renderer = getEngine().createRenderer({
        createCanvas: (w, h) => {
          const d = getDoc();
          if (!d || typeof d.createElement !== 'function') return null;
          const c = d.createElement('canvas'); c.width = w; c.height = h; return c;
        }
      });
    }
    return _renderer;
  };
  let callbacks = { onCommitCharacter: null, onCommitWorldAsset: null, onSaveAsBonePart: null, onDeleteDrawing: null, onToast: null };

  const st = {
    rig: null,
    meta: { uid: null, label: '自由绘图', targetKind: 'character', packId: null, slotType: null, entryId: null, matchRegex: '', parentWeaponKey: 'blade_sword', motionPreset: 'melee_sweep', role: 'trajectory', anchor: 'target', mode: 'thrown_attack' },
    selectedLayerId: null,
    activeFrameIdx: 0,
    playingAnim: false,
    playTimer: null,
    tool: 'pencil',
    activeKey: 'W',
    mirrorX: false,
    showGrid: true,
    viewMode: 'assembled',
    zoomMode: 'fit',
    zoom: 10,
    bgMode: 'checker',
    outlineMode: 'cq02',
    outlineRatio: 0.20,
    renderP: 20,
    initialRigSnapshot: null,
    initialLayerTfs: {},
    history: [],
    redo: [],
    isDown: false,
    dirty: false,
    dragStart: null,
    lineStart: null
  };
  let elCanvas, ctx, elWrap, elLayerList, elPalGrid, elProbe, elMetaTitle;
  let _wrapResizeObs = null;
  let _wrapResizeHandler = null;
  let _wrapResizeTimer = null;

  function computeEffectiveZoom(gridW, gridH) {
    if (st.zoomMode !== 'fit') return Math.max(4, Math.min(18, Number(st.zoom) || 10));
    const gw = Math.max(8, Number(gridW) || 24);
    const gh = Math.max(8, Number(gridH) || 24);
    const winObj = getWin();
    const wrapW = (elWrap && elWrap.clientWidth > 60)
      ? Math.max(120, elWrap.clientWidth - 24)
      : Math.max(160, Math.min(460, ((winObj && winObj.innerWidth) || 375) - 56));
    const maxWZoom = Math.floor(wrapW / gw);
    const wrapH = (elWrap && elWrap.clientHeight > 120)
      ? Math.max(140, elWrap.clientHeight - 24)
      : 320;
    const maxHZoom = Math.floor(wrapH / gh);
    const fit = Math.min(maxWZoom, maxHZoom);
    return Math.max(4, Math.min(12, fit || 6));
  }

  function toast(msg, isErr = false) {
    if (typeof callbacks.onToast === 'function') callbacks.onToast(msg, isErr);
  }

  function makeBlankRig(name = '自由创作 24×24', size = 24) {
    return getEngine().normalizeRig({
      id: 'free_' + Date.now(), name, stageW: size, stageH: size, outlineMode: 'cq02', outlineRatio: 0.20,
      palette: {
        W: { hex: '#fff8e6', name: '古卷象牙白', group: '基础' },
        L: { hex: '#d9cbb4', name: '暖羊皮灰', group: '基础' },
        G: { hex: '#86735c', name: '青铜褐灰', group: '基础' },
        K: { hex: '#281f1a', name: '暖深墨', group: '基础' },
        F: { hex: '#ffe4c4', name: '暖肤亮部', group: '基础' },
        R: { hex: '#d44448', name: '蜡封绯红', group: '基础' },
        O: { hex: '#e69b3a', name: '烛火琥珀', group: '基础' },
        Y: { hex: '#f5d466', name: '鎏金高光', group: '基础' },
        V: { hex: '#44a86e', name: '药草翠绿', group: '基础' },
        C: { hex: '#44a8c4', name: '秘术苍青', group: '基础' },
        P: { hex: '#986cd6', name: '星象暮紫', group: '基础' }
      },
      layers: [{
        id: 'main_layer', name: '主图层', parentId: null, x: 2, y: 2, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
        blendMode: 'normal', skipOutline: false,
        grid: Array.from({ length: Math.max(8, size - 4) }, () => '.'.repeat(Math.max(8, size - 4)))
      }]
    });
  }

  function getSelLayer() {
    if (!st.rig || !st.rig.layers.length) return null;
    return st.rig.layers.find(l => l.id === st.selectedLayerId) || st.rig.layers[st.rig.layers.length - 1];
  }

  function getFrameCount(layer) {
    return (layer && Array.isArray(layer.frames) && layer.frames.length > 0) ? layer.frames.length : 1;
  }

  function stopPlay() {
    if (st.playTimer) { clearInterval(st.playTimer); st.playTimer = null; }
    st.playingAnim = false;
  }

  function pushHist() {
    if (!st.rig) return;
    st.history.push(getEngine().clone({ rig: st.rig, selectedLayerId: st.selectedLayerId, activeFrameIdx: st.activeFrameIdx }));
    if (st.history.length > 35) st.history.shift();
    st.redo = [];
    syncUndoBtns();
  }

  function syncUndoBtns() {
    const u = getDoc().getElementById('fd-undo'), r = getDoc().getElementById('fd-redo');
    if (u) u.disabled = st.history.length === 0;
    if (r) r.disabled = st.redo.length === 0;
  }

  function render() {
    if (!st.rig || !elCanvas || !ctx) return;
    const sel = getSelLayer();
    const isoGrid = (st.viewMode === 'isolated' && sel)
      ? getEngine().resolveLayerGrid(sel, { frameIndex: st.activeFrameIdx })
      : null;
    const gridW = (isoGrid && isoGrid[0] && isoGrid[0].length) || st.rig.stageW || 24;
    const gridH = (isoGrid && isoGrid.length) || st.rig.stageH || 24;
    const effZoom = computeEffectiveZoom(gridW, gridH);
    const dpr = Math.min(2, Math.max(1, getWin().devicePixelRatio || 1));
    const P = Math.max(12, Math.round(effZoom * dpr));
    st.renderP = P;
    const comp = getRenderer().renderToCanvas(st.rig, {
      pixelScale: P,
      isolatedLayer: st.viewMode === 'isolated' ? sel : null,
      outlineMode: st.outlineMode,
      outlineRatio: st.outlineRatio,
      frameIndex: st.activeFrameIdx
    });
    if (!comp) return;
    elCanvas.width = comp.width;
    elCanvas.height = comp.height;
    elCanvas.style.width = Math.round(comp.width * (effZoom / P)) + 'px';
    elCanvas.style.height = Math.round(comp.height * (effZoom / P)) + 'px';
    ctx.clearRect(0, 0, elCanvas.width, elCanvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(comp, 0, 0);

    if (st.showGrid && P >= 8) {
      ctx.save();
      ctx.strokeStyle = st.bgMode === '#ffffff' ? 'rgba(0,0,0,0.14)' : 'rgba(255,240,200,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= elCanvas.width; x += P) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, elCanvas.height); }
      for (let y = 0; y <= elCanvas.height; y += P) { ctx.moveTo(0, y + 0.5); ctx.lineTo(elCanvas.width, y + 0.5); }
      ctx.stroke();
      ctx.restore();
    }
  }

  function syncFrameUI() {
    const sel = getSelLayer();
    const fCnt = getFrameCount(sel);
    if (st.activeFrameIdx >= fCnt) st.activeFrameIdx = Math.max(0, fCnt - 1);
    const ind = getDoc()?.getElementById('fd-frame-indicator');
    if (ind) ind.textContent = `F${st.activeFrameIdx + 1}/${fCnt}`;
    const playBtn = getDoc()?.getElementById('fd-frame-play');
    if (playBtn) {
      playBtn.textContent = st.playingAnim ? '⏹ 停' : '▶ 播';
      playBtn.classList.toggle('danger', st.playingAnim);
      playBtn.classList.toggle('gold', !st.playingAnim);
    }
    const aaSel = getDoc()?.getElementById('fd-autoanim');
    if (aaSel && sel) aaSel.value = sel.autoAnim || 'none';
  }

  function syncLayerUI() {
    if (!st.rig || !elLayerList) return;
    elLayerList.innerHTML = '';
    for (let i = st.rig.layers.length - 1; i >= 0; i--) {
      const L = st.rig.layers[i];
      const gw = L.grid[0] ? L.grid[0].length : 0, gh = L.grid.length;
      const fCnt = getFrameCount(L);
      const blendTag = L.blendMode && L.blendMode !== 'normal' ? ` · ${L.blendMode.toUpperCase()}` : '';
      const row = getDoc().createElement('div');
      row.className = 'item-row' + (L.id === st.selectedLayerId ? ' selected' : '');
      row.innerHTML = `
        <div class="item-main">
          <div class="item-name">${escHtml(L.name)}${fCnt > 1 ? ' <span class="tag cyan">' + fCnt + '帧</span>' : ''}</div>
          <div class="item-sub">${gw}×${gh} · ${Number(L.angle || 0).toFixed(1)}°${escHtml(blendTag)}${L.parentId ? ' · 挂:' + escHtml(L.parentId) : ''}</div>
        </div>
        <div class="row" style="flex-wrap:nowrap;">
          <button type="button" class="btn sm" data-act="vis">${L.visible ? '👁' : '✕'}</button>
          <button type="button" class="btn sm danger" data-act="del" ${st.rig.layers.length <= 1 ? 'disabled' : ''}>🗑</button>
        </div>
      `;
      row.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b) {
          e.stopPropagation();
          if (b.dataset.act === 'vis') { pushHist(); L.visible = !L.visible; syncLayerUI(); render(); }
          if (b.dataset.act === 'del' && st.rig.layers.length > 1) {
            pushHist(); st.rig.layers.splice(i, 1);
            if (st.selectedLayerId === L.id) st.selectedLayerId = st.rig.layers[Math.min(i, st.rig.layers.length - 1)].id;
            syncAllUI(); render(); toast(`已删除图层「${L.name}」`);
          }
          return;
        }
        st.selectedLayerId = L.id;
        st.activeFrameIdx = 0;
        syncLayerUI(); syncTfUI(); syncFrameUI(); render();
      });
      elLayerList.appendChild(row);
    }
  }

  function syncTfUI() {
    const sel = getSelLayer();
    if (!sel) return;
    getDoc().getElementById('fd-tf-name').textContent = sel.name;
    getDoc().getElementById('fd-x').value = Number(sel.x || 0).toFixed(1);
    getDoc().getElementById('fd-y').value = Number(sel.y || 0).toFixed(1);
    getDoc().getElementById('fd-a').value = Number(sel.angle || 0).toFixed(1);
    getDoc().getElementById('fd-s').value = Number(sel.scaleX || 1).toFixed(2);
    getDoc().getElementById('fd-flipx').classList.toggle('active', !!sel.flipX);
    const blendSel = getDoc().getElementById('fd-blend');
    if (blendSel) blendSel.value = sel.blendMode || 'normal';
    const isoBtn = getDoc().getElementById('fd-iso');
    isoBtn.textContent = st.viewMode === 'isolated' ? '返回总装' : '单部件平铺';
    isoBtn.classList.toggle('gold', st.viewMode === 'isolated');
  }

  function syncPalUI() {
    if (!st.rig || !elPalGrid) return;
    elPalGrid.innerHTML = '';
    for (const [k, v] of Object.entries(st.rig.palette || {})) {
      const hex = typeof v === 'string' ? v : v.hex;
      const btn = getDoc().createElement('button');
      btn.type = 'button';
      btn.className = 'pal-chip' + (k === st.activeKey ? ' active' : '');
      btn.title = `${k}: ${typeof v === 'string' ? hex : v.name}`;
      btn.innerHTML = `<span class="dot" style="background:${safeCssHex(hex)}"></span>${escHtml(k)}`;
      btn.addEventListener('click', () => {
        st.activeKey = k;
        if (st.tool === 'eraser' || st.tool === 'move') setTool('pencil');
        syncPalUI();
      });
      elPalGrid.appendChild(btn);
    }
  }

  function setTool(t) {
    st.tool = t;
    getDoc().querySelectorAll('[data-fd-tool]').forEach(b => b.classList.toggle('active', b.dataset.fdTool === t));
  }

  function syncBg() {
    elWrap.classList.remove('bg-checker');
    elWrap.style.background = '';
    if (st.bgMode === 'checker') elWrap.classList.add('bg-checker');
    else elWrap.style.background = st.bgMode;
    getDoc().querySelectorAll('[data-fd-bg]').forEach(b => b.classList.toggle('active', b.dataset.fdBg === st.bgMode));
  }

  function syncAllUI() {
    if (elMetaTitle && st.rig) {
      const tag = st.meta.targetKind === 'world_asset' ? '[世界资产] ' : '[角色画布] ';
      elMetaTitle.textContent = `${tag}${st.meta.label || st.rig.name} (${st.rig.stageW}×${st.rig.stageH})`;
    }
    getDoc().querySelectorAll('[data-fd-outline]').forEach(b => b.classList.toggle('active', b.dataset.fdOutline === st.outlineMode));
    syncLayerUI(); syncTfUI(); syncFrameUI(); syncPalUI(); syncUndoBtns(); syncBg(); setTool(st.tool);
  }

  function getXY(ev) {
    const rect = elCanvas.getBoundingClientRect();
    return { mx: (ev.clientX - rect.left) * (elCanvas.width / rect.width), my: (ev.clientY - rect.top) * (elCanvas.height / rect.height) };
  }

  function paintCell(sel, c, r, key) {
    const E = getEngine();
    const fIdx = Array.isArray(sel.frames) ? st.activeFrameIdx : undefined;
    let chg = E.setPixel(sel, c, r, key, fIdx);
    if (st.mirrorX) {
      const g = E.resolveLayerGrid(sel, { frameIndex: st.activeFrameIdx });
      const gw = g[0] ? g[0].length : 0;
      if (E.setPixel(sel, gw - 1 - c, r, key, fIdx)) chg = true;
    }
    return chg;
  }

  function applyTool(mx, my, isFirst) {
    const E = getEngine();
    const sel = getSelLayer();
    if (!sel) return;
    const fOpts = { frameIndex: st.activeFrameIdx };
    if (st.tool === 'picker') {
      const hit = E.hitTest(st.rig, mx, my, st.renderP, { isolatedLayer: st.viewMode === 'isolated' ? sel : null, ...fOpts });
      if (hit && hit.ch !== '.' && st.rig.palette[hit.ch]) {
        st.activeKey = hit.ch; st.selectedLayerId = hit.layer.id;
        syncAllUI(); toast(`已吸取色阶 [${hit.ch}]`);
      }
      return;
    }
    if (st.tool === 'move' || st.tool === 'line') return;
    const cell = E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, fOpts);
    if (!cell) return;
    const fIdx = Array.isArray(sel.frames) ? st.activeFrameIdx : undefined;
    if (st.tool === 'pencil') {
      if (isFirst && !st.dirty) { pushHist(); st.dirty = true; }
      if (paintCell(sel, cell.c, cell.r, st.activeKey)) render();
    } else if (st.tool === 'eraser') {
      if (isFirst && !st.dirty) { pushHist(); st.dirty = true; }
      if (paintCell(sel, cell.c, cell.r, '.')) render();
    } else if (st.tool === 'fill' && isFirst) {
      pushHist();
      if (E.floodFill(sel, cell.c, cell.r, st.activeKey, fIdx)) render();
    }
  }

  function loadRig(rigObj, meta = {}) {
    const E = getEngine();
    stopPlay();
    st.rig = E.normalizeRig(rigObj || makeBlankRig());
    st.initialRigSnapshot = E.clone(st.rig);
    st.initialLayerTfs = {};
    for (const L of st.rig.layers) st.initialLayerTfs[L.id] = { x: L.x, y: L.y, angle: L.angle, scaleX: L.scaleX, scaleY: L.scaleY, flipX: L.flipX, blendMode: L.blendMode || 'normal' };
    st.meta = {
      uid: meta.uid || null, label: meta.label || st.rig.name || '自由绘图',
      targetKind: meta.targetKind || 'character',
      packId: meta.packId || null, slotType: meta.slotType || null, entryId: meta.entryId || null,
      matchRegex: meta.matchRegex || '', parentWeaponKey: meta.parentWeaponKey || 'blade_sword',
      motionPreset: meta.motionPreset || 'melee_sweep', role: meta.role || 'trajectory',
      anchor: meta.anchor || 'target', mode: meta.mode || 'thrown_attack', toneKey: meta.toneKey || 'GOLD'
    };
    st.selectedLayerId = st.rig.layers.length ? st.rig.layers[st.rig.layers.length - 1].id : null;
    st.activeFrameIdx = 0;
    st.activeKey = Object.keys(st.rig.palette || {})[0] || 'W';
    st.outlineMode = st.rig.outlineMode || 'cq02';
    st.outlineRatio = st.rig.outlineRatio || 0.20;
    st.viewMode = 'assembled';
    st.history = []; st.redo = [];
    syncAllUI(); render();
  }

  function init(opts = {}) {
    const E = getEngine();
    dispose();
    _doc = (opts && opts.document) || (typeof document !== 'undefined' ? document : null);
    _win = (_doc && _doc.defaultView) || resolveHostWin();
    callbacks = { ...callbacks, ...opts };
    elCanvas = getDoc().getElementById('fd-canvas');
    ctx = elCanvas.getContext('2d');
    elWrap = getDoc().getElementById('fd-board-wrap');
    elLayerList = getDoc().getElementById('fd-layer-list');
    elPalGrid = getDoc().getElementById('fd-pal-grid');
    elProbe = getDoc().getElementById('fd-probe');
    elMetaTitle = getDoc().getElementById('fd-rig-title');

    elCanvas.addEventListener('pointerdown', (ev) => {
      stopPlay();
      elCanvas.setPointerCapture(ev.pointerId);
      const { mx, my } = getXY(ev);
      st.isDown = true; st.dirty = false;
      const sel = getSelLayer();
      if (st.tool === 'move' && st.viewMode === 'assembled' && sel) {
        pushHist(); st.dragStart = { mx, my, origX: sel.x, origY: sel.y };
      } else if (st.tool === 'line' && sel) {
        st.lineStart = E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, { frameIndex: st.activeFrameIdx });
      } else { applyTool(mx, my, true); }
    });

    elCanvas.addEventListener('pointermove', (ev) => {
      const { mx, my } = getXY(ev);
      const sel = getSelLayer();
      const cell = sel ? E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, { frameIndex: st.activeFrameIdx }) : null;
      if (elProbe) elProbe.textContent = cell ? `[${sel.name} F${st.activeFrameIdx + 1}] (${cell.c}, ${cell.r})` : `舞台 (${(mx / st.renderP).toFixed(1)}, ${(my / st.renderP).toFixed(1)})`;
      if (!st.isDown) return;
      if (st.tool === 'move' && st.dragStart && sel && st.viewMode === 'assembled') {
        sel.x = Number((st.dragStart.origX + (mx - st.dragStart.mx) / st.renderP).toFixed(2));
        sel.y = Number((st.dragStart.origY + (my - st.dragStart.my) / st.renderP).toFixed(2));
        syncTfUI(); render();
      } else { applyTool(mx, my, false); }
    });

    _pointerUpHandler = (ev) => {
      if (st.isDown && st.tool === 'line' && st.lineStart) {
        const sel = getSelLayer();
        const { mx, my } = getXY(ev);
        const end = sel ? E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, { frameIndex: st.activeFrameIdx }) : null;
        if (sel && end) {
          pushHist();
          const fIdx = Array.isArray(sel.frames) ? st.activeFrameIdx : undefined;
          E.drawLine(sel, st.lineStart.c, st.lineStart.r, end.c, end.r, st.activeKey, fIdx);
          if (st.mirrorX) {
            const g = E.resolveLayerGrid(sel, { frameIndex: st.activeFrameIdx });
            const gw = g[0] ? g[0].length : 0;
            E.drawLine(sel, gw - 1 - st.lineStart.c, st.lineStart.r, gw - 1 - end.c, end.r, st.activeKey, fIdx);
          }
          render();
        }
      }
      st.isDown = false; st.dragStart = null; st.lineStart = null; st.dirty = false;
    };
    getWin().addEventListener('pointerup', _pointerUpHandler);

    getDoc().querySelectorAll('[data-fd-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.fdTool)));
    getDoc().querySelectorAll('[data-fd-bg]').forEach(b => b.addEventListener('click', () => { st.bgMode = b.dataset.fdBg; syncBg(); render(); }));
    getDoc().querySelectorAll('[data-fd-outline]').forEach(b => b.addEventListener('click', () => {
      st.outlineMode = b.dataset.fdOutline;
      if (st.rig) st.rig.outlineMode = st.outlineMode;
      syncAllUI(); render();
    }));

    getDoc().getElementById('fd-mirror').addEventListener('click', (e) => {
      st.mirrorX = !st.mirrorX; e.currentTarget.classList.toggle('active', st.mirrorX);
      e.currentTarget.textContent = st.mirrorX ? '镜像:开' : '镜像:关';
    });
    getDoc().getElementById('fd-grid').addEventListener('click', (e) => {
      st.showGrid = !st.showGrid; e.currentTarget.classList.toggle('active', st.showGrid); render();
    });
    getDoc().getElementById('fd-iso').addEventListener('click', () => {
      st.viewMode = st.viewMode === 'assembled' ? 'isolated' : 'assembled'; syncTfUI(); render();
    });
    getDoc().getElementById('fd-undo').addEventListener('click', () => {
      if (!st.history.length) return;
      st.redo.push(E.clone({ rig: st.rig, selectedLayerId: st.selectedLayerId, activeFrameIdx: st.activeFrameIdx }));
      const prev = st.history.pop();
      st.rig = prev.rig; st.selectedLayerId = prev.selectedLayerId; st.activeFrameIdx = prev.activeFrameIdx || 0;
      syncAllUI(); render();
    });
    getDoc().getElementById('fd-redo').addEventListener('click', () => {
      if (!st.redo.length) return;
      st.history.push(E.clone({ rig: st.rig, selectedLayerId: st.selectedLayerId, activeFrameIdx: st.activeFrameIdx }));
      const nxt = st.redo.pop();
      st.rig = nxt.rig; st.selectedLayerId = nxt.selectedLayerId; st.activeFrameIdx = nxt.activeFrameIdx || 0;
      syncAllUI(); render();
    });

    const bindNum = (id, fn) => {
      getDoc().getElementById(id).addEventListener('change', (e) => {
        const sel = getSelLayer(); const v = Number(e.target.value);
        if (!sel || Number.isNaN(v)) return;
        pushHist(); fn(sel, v); syncLayerUI(); render();
      });
    };
    bindNum('fd-x', (s, v) => { s.x = v; });
    bindNum('fd-y', (s, v) => { s.y = v; });
    bindNum('fd-a', (s, v) => { s.angle = v; });
    bindNum('fd-s', (s, v) => { s.scaleX = v; s.scaleY = v; });
    getDoc().getElementById('fd-flipx').addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel) return;
      pushHist(); sel.flipX = !sel.flipX; syncTfUI(); render();
    });
    getDoc().getElementById('fd-blend').addEventListener('change', (e) => {
      const sel = getSelLayer(); if (!sel) return;
      pushHist();
      sel.blendMode = e.target.value;
      sel.skipOutline = sel.blendMode === 'add';
      syncLayerUI(); render();
      toast(`图层混合模式已切换为 ${sel.blendMode.toUpperCase()}`);
    });

    getDoc().getElementById('fd-add-layer').addEventListener('click', () => {
      if (!st.rig) return;
      pushHist();
      const id = 'part_' + Date.now();
      st.rig.layers.push({
        id, name: '新部件 ' + (st.rig.layers.length + 1), parentId: null, x: 4, y: 4, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
        blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: Array.from({ length: 16 }, () => '.'.repeat(16))
      });
      st.selectedLayerId = id; st.activeFrameIdx = 0;
      syncAllUI(); render(); toast('已新建 16×16 图层');
    });

    getDoc().getElementById('fd-add-color').addEventListener('click', () => {
      if (!st.rig) return;
      const hex = getDoc().getElementById('fd-new-hex').value;
      const pool = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let key = null;
      for (const ch of pool) if (!st.rig.palette[ch] && ch !== '.') { key = ch; break; }
      if (!key) { toast('色板键位已满', true); return; }
      pushHist();
      st.rig.palette[key] = { hex, name: '自定义 ' + hex, group: '自定义' };
      st.activeKey = key; syncPalUI(); toast(`已新增色阶 [${key}] ${hex}`);
    });

    getDoc().getElementById('fd-new-blank').addEventListener('click', () => {
      loadRig(makeBlankRig('自由创作 ' + new Date().toTimeString().slice(0, 5), 24), { uid: null, label: '新建自由画布' });
      toast('已新建 24×24 空白画布');
    });
    getDoc().getElementById('fd-del-drawing').addEventListener('click', () => {
      if (typeof callbacks.onDeleteDrawing === 'function') callbacks.onDeleteDrawing(st.meta);
    });
    getDoc().getElementById('fd-save-char').addEventListener('click', () => {
      if (!st.rig) return;
      if (typeof callbacks.onCommitCharacter === 'function') callbacks.onCommitCharacter(E.clone(st.rig), st.meta);
    });

    getDoc().getElementById('fd-reset-tf').addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel) return;
      pushHist();
      const orig = st.initialLayerTfs[sel.id] || { x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1, flipX: false, blendMode: 'normal' };
      Object.assign(sel, orig, { skipOutline: orig.blendMode === 'add' });
      syncTfUI(); syncLayerUI(); render();
      toast('↺ 已重置当前图层变换与混合模式');
    });
    getDoc().getElementById('fd-revert-orig').addEventListener('click', async () => {
      if (!st.initialRigSnapshot) return;
      const ok = await MVU_DIALOG.confirm({
        title: '↺ 确认还原初始原图',
        message: '将丢弃当前画布中未保存的全部像素修改，退回打开时的初始状态。确定继续吗？',
        confirmText: '确认还原',
        danger: true
      });
      if (!ok) return;
      stopPlay(); pushHist();
      st.rig = E.clone(st.initialRigSnapshot);
      st.selectedLayerId = st.rig.layers.length ? st.rig.layers[st.rig.layers.length - 1].id : null;
      st.activeFrameIdx = 0;
      syncAllUI(); render();
      toast('↺ 已还原整个画布至打开前的初始原图');
    });
    getDoc().getElementById('fd-save-bone-part').addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel || !st.rig) return;
      if (typeof callbacks.onSaveAsBonePart === 'function') callbacks.onSaveAsBonePart(E.clone(sel), E.clone(st.rig.palette || {}));
    });
    getDoc().getElementById('fd-save-world').addEventListener('click', () => {
      if (!st.rig) return;
      if (typeof callbacks.onCommitWorldAsset === 'function') callbacks.onCommitWorldAsset(E.clone(st.rig), st.meta);
    });

    getDoc().getElementById('fd-frame-prev')?.addEventListener('click', () => {
      const sel = getSelLayer(); const cnt = getFrameCount(sel); if (cnt <= 1) return;
      stopPlay(); st.activeFrameIdx = (st.activeFrameIdx - 1 + cnt) % cnt; syncFrameUI(); render();
    });
    getDoc().getElementById('fd-frame-next')?.addEventListener('click', () => {
      const sel = getSelLayer(); const cnt = getFrameCount(sel); if (cnt <= 1) return;
      stopPlay(); st.activeFrameIdx = (st.activeFrameIdx + 1) % cnt; syncFrameUI(); render();
    });
    getDoc().getElementById('fd-frame-add')?.addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel) return;
      stopPlay(); pushHist();
      if (!Array.isArray(sel.frames) || !sel.frames.length) sel.frames = [E.clone(sel.grid)];
      const curGrid = sel.frames[st.activeFrameIdx] || sel.grid;
      sel.frames.splice(st.activeFrameIdx + 1, 0, E.clone(curGrid));
      sel.fps = sel.fps || 8;
      st.activeFrameIdx += 1;
      syncAllUI(); render(); toast(`已新增第 ${st.activeFrameIdx + 1} 帧`);
    });
    getDoc().getElementById('fd-frame-play')?.addEventListener('click', () => {
      const sel = getSelLayer(); const cnt = getFrameCount(sel);
      if (cnt <= 1) { toast('当前图层仅 1 帧，可点「+帧」或「一键合成帧」', true); return; }
      if (st.playingAnim) { stopPlay(); syncFrameUI(); return; }
      st.playingAnim = true; syncFrameUI();
      const interval = Math.max(60, Math.round(1000 / Math.max(1, Number(sel.fps) || 8)));
      st.playTimer = setInterval(() => {
        const s2 = getSelLayer(); const c2 = getFrameCount(s2);
        if (c2 <= 1) { stopPlay(); syncFrameUI(); return; }
        st.activeFrameIdx = (st.activeFrameIdx + 1) % c2;
        syncFrameUI(); render();
      }, interval);
    });
    getDoc().getElementById('fd-autoanim-apply')?.addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel || !st.rig) return;
      const preset = getDoc().getElementById('fd-autoanim')?.value || 'none';
      stopPlay(); pushHist();
      if (preset === 'none') {
        E.restoreBaseGrid(sel);
        st.activeFrameIdx = 0;
        syncAllUI(); render(); toast('已还原为单帧静态图层');
        return;
      }
      if (!sel.baseGrid) sel.baseGrid = E.clone(sel.grid);
      const frames = E.synthesizeFrames(sel, preset, { frameCount: 4, palette: st.rig.palette });
      if (frames && frames.length) {
        sel.autoAnim = preset;
        sel.frames = frames;
        sel.fps = sel.fps || 8;
        st.activeFrameIdx = 0;
        syncAllUI(); render(); toast(`✓ 已按「${preset}」合成 ${frames.length} 帧动效`);
      }
    });

    getDoc().querySelectorAll('[data-fd-zoom]').forEach(b => b.addEventListener('click', () => {
      const zVal = String(b.dataset.fdZoom || '').trim().toLowerCase();
      if (zVal === 'fit') {
        st.zoomMode = 'fit';
      } else {
        st.zoomMode = 'fixed';
        st.zoom = Number(zVal) || 10;
      }
      getDoc().querySelectorAll('[data-fd-zoom]').forEach(x => x.classList.toggle('active', x === b));
      render();
    }));

    const scheduleFitRender = () => {
      if (st.zoomMode !== 'fit') return;
      if (_wrapResizeTimer) clearTimeout(_wrapResizeTimer);
      _wrapResizeTimer = setTimeout(() => { _wrapResizeTimer = null; if (st.zoomMode === 'fit') render(); }, 100);
    };
    const wObj = getWin();
    if (elWrap && wObj && typeof wObj.ResizeObserver === 'function') {
      try {
        _wrapResizeObs = new wObj.ResizeObserver(scheduleFitRender);
        _wrapResizeObs.observe(elWrap);
      } catch (_) { _wrapResizeObs = null; }
    } else if (wObj && typeof wObj.addEventListener === 'function') {
      _wrapResizeHandler = scheduleFitRender;
      try { wObj.addEventListener('resize', _wrapResizeHandler); } catch (_) {}
    }
    loadRig(makeBlankRig('自由创作 24×24', 24));
  }

  function dispose() {
    stopPlay();
    if (_wrapResizeTimer) { try { clearTimeout(_wrapResizeTimer); } catch (_) {} _wrapResizeTimer = null; }
    if (_wrapResizeObs) { try { _wrapResizeObs.disconnect(); } catch (_) {} _wrapResizeObs = null; }
    if (_wrapResizeHandler) { try { getWin().removeEventListener('resize', _wrapResizeHandler); } catch (_) {} _wrapResizeHandler = null; }
    if (_pointerUpHandler) { try { getWin().removeEventListener('pointerup', _pointerUpHandler); } catch (_) {} _pointerUpHandler = null; }
    if (_renderer) { try { if (typeof _renderer.dispose === 'function') _renderer.dispose(); } catch (_) {} _renderer = null; }
  }

  return { init, loadRig, render, stopPlay, dispose, makeBlankRig, getRig: () => (st.rig ? getEngine().clone(st.rig) : null), getMeta: () => ({ ...st.meta }) };
})(typeof CQPixelEngine !== 'undefined' ? CQPixelEngine : null);
