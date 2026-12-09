  /* ==================== 5. 核心终端 UI & 可拖拽悬浮球 ==================== */

  const uiState = {
    open: false,
    mainMode: 'editor',
    selectedFloorId: -1,
    floorList: [],
    originalData: null,
    draftData: null,
    activeTab: '主角',
    autoSanitizeOnSave: true,
    pendingFloorSwitch: null,
    _lastRenderKey: ''
  };
  let rootHostEl = null, shadowRoot = null, fabEl = null, backdropEl = null, modalOpenedAt = 0;
  let cachedFabPos = loadJsonStorage(FAB_POS_KEY, null);
  let lastFabClampW = 0, lastFabClampH = 0;
  let activeDragCleanup = null;
  let cleanupListeners = [];

  function computeDiffs(orig, draft, prefix = [], out = []) {
    if (orig === undefined && draft === undefined) return out;
    if (isPlainObj(orig) && isPlainObj(draft)) {
      for (const k of new Set([...Object.keys(orig), ...Object.keys(draft)])) {
        const hasO = Object.prototype.hasOwnProperty.call(orig, k);
        const hasD = Object.prototype.hasOwnProperty.call(draft, k);
        if (hasO && !hasD) out.push({ type: 'del', path: [...prefix, k] });
        else if (!hasO && hasD) out.push({ type: 'add', path: [...prefix, k] });
        else computeDiffs(orig[k], draft[k], [...prefix, k], out);
      }
      return out;
    }
    if (JSON.stringify(orig) !== JSON.stringify(draft)) out.push({ type: 'mod', path: prefix });
    return out;
  }

  function buildCoreCSS() {
    const savedPos = cachedFabPos;
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    let fabPosCss = 'right:8px;top:44vh;top:44dvh;';
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(vw - 88));
      const top = Math.max(12, Math.min(Math.round(vh - 40), Math.round(vh * yRatio)));
      fabPosCss = `left:${left}px;top:${top}px;right:auto;`;
    } else if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      fabPosCss = `left:${Math.min(Math.max(6, savedPos.left), Math.max(6, vw - 86))}px;top:${Math.min(Math.max(12, savedPos.top), Math.max(12, vh - 40))}px;right:auto;`;
    }
    return `
      :host { all: initial; --bg:var(--mvu-bg,#050d08); --panel:var(--mvu-panel-alpha,#08150d); --card:var(--mvu-card,#0c1d13); --inset:var(--mvu-inset,#030805); --gold:var(--mvu-gold,#ffcc00); --gold-hi:var(--mvu-gold-hi,var(--mvu-gold,#ffe97d)); --green:var(--mvu-accent,#00ff66); --cyan:var(--mvu-cyan,#38f2ff); --crimson:var(--mvu-crimson,#ff2e55); --txt:var(--mvu-txt,#f4fce8); --mid:var(--mvu-mid,#9ec4ac); --border:var(--mvu-border,rgba(0,255,102,0.35)); --toast-bg:var(--mvu-toast-bg,rgba(5,14,9,0.96)); font-family:"JetBrains Mono","PingFang SC",monospace; color:var(--txt); font-size:12px; }
      * { box-sizing:border-box; }
      .fab { appearance:none; -webkit-appearance:none; margin:0; position:fixed; ${fabPosCss} z-index:2147483001; display:inline-flex; align-items:center; gap:5px; padding:6px 10px; background:var(--bg); color:var(--gold-hi); border:1.5px solid var(--gold); border-radius:3px; font-family:inherit; font-size:11.5px; font-weight:800; line-height:1; white-space:nowrap; cursor:pointer; touch-action:none; pointer-events:auto; user-select:none; }
      .fab-ico, .fab-lbl, .fab .badge { display:inline-flex; align-items:center; line-height:1; }
      .fab-ico { font-size:11px; }
      .fab .badge { padding-left:5px; border-left:1px solid rgba(255,204,0,0.35); color:var(--txt); font-weight:700; }
      .fab.standby { opacity:0.25; }
      .backdrop { position:fixed; top:0; left:0; width:100vw; height:100vh; height:100dvh; z-index:2147483010; background:rgba(2,7,4,0.84); display:none; align-items:center; justify-content:center; pointer-events:auto; padding:calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) calc(8px + env(safe-area-inset-left, 0px)); overscroll-behavior:contain; }
      .backdrop.open { display:flex; }
      .dialog { width:min(calc(100% - 4px),820px); max-width:100%; height:min(calc(100% - 4px),88dvh); max-height:calc(100% - 4px); background:var(--bg); border:1.5px solid var(--gold); display:flex; flex-direction:column; overflow:hidden; }
      .hdr { flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; padding:8px 10px; background:var(--panel); border-bottom:1px solid rgba(255,204,0,0.3); font-weight:800; color:var(--gold-hi); }
      .rail { flex-shrink:0; display:flex; flex-wrap:wrap; background:var(--inset); border-bottom:1px solid rgba(255,204,0,0.2); }
      .fab:active { transform:scale(0.95); filter:brightness(1.2); opacity:1; }
      .rbtn { flex:1 1 56px; min-height:36px; border:none; background:transparent; color:var(--mid); padding:8px 3px; font-family:inherit; font-size:11.5px; font-weight:700; white-space:nowrap; cursor:pointer; touch-action:manipulation; transition:transform 0.08s ease,filter 0.08s ease; }
      .rbtn:active { transform:scale(0.95); filter:brightness(1.25); }
      .rbtn.active { background:var(--gold); color:#050d08; font-weight:800; }
      .body { flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; padding:10px; display:flex; flex-direction:column; gap:8px; }
      .card { background:var(--card); border-left:3px solid var(--green); padding:8px; display:flex; flex-direction:column; gap:6px; min-width:0; }
      .card.subgrp { border-left-color:var(--cyan); }
      .card.addbox { border-left-color:var(--gold); background:var(--panel); }
      .btn { appearance:none; min-height:32px; display:inline-flex; align-items:center; justify-content:center; background:var(--panel); color:var(--txt); border:1px solid var(--border); padding:6px 10px; font-family:inherit; font-size:11.5px; font-weight:700; line-height:1.25; cursor:pointer; touch-action:manipulation; transition:transform 0.08s ease,filter 0.08s ease; }
      .btn:active:not(:disabled) { transform:scale(0.95); filter:brightness(1.22); }
      .btn:disabled { opacity:0.55; cursor:default; }
      .btn.gold { background:var(--gold); color:#050d08; border-color:var(--gold); font-weight:800; }
      .btn.on { background:var(--green); color:#050d08; border-color:var(--green); font-weight:800; }
      .btn.cyan { background:rgba(56,242,255,0.12); color:var(--cyan); border-color:var(--cyan); }
      .btn.red { background:rgba(255,46,85,0.2); color:#ff9eb0; border-color:var(--crimson); }
      .adv-fold { background:var(--card); border-left:3px solid var(--cyan); padding:8px; }
      .adv-fold summary { cursor:pointer; font-weight:800; color:var(--cyan); font-size:11.5px; user-select:none; }
      .adv-fold-body { margin-top:8px; display:flex; flex-direction:column; gap:8px; }
      .inp, .ta, .sel { width:100%; max-width:100%; min-width:0; background:var(--inset); color:var(--txt); border:1px solid var(--border); padding:6px 8px; font-family:inherit; font-size:16px; line-height:1.35; touch-action:manipulation; }
      .sel.compact { width:auto; max-width:100%; padding:4px 8px; font-size:16px; border-color:var(--gold); color:var(--gold-hi); }
      .row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; min-width:0; }
      .act-zone { display:flex; flex-direction:column; gap:6px; }
      .act-zone.mode-zone { margin-top:2px; padding-top:7px; border-top:1px dashed rgba(255,204,0,0.22); }
      .act-zone-lbl { font-size:10.5px; font-weight:800; color:var(--mid); letter-spacing:0.3px; }
      .chk-lbl { display:inline-flex; align-items:center; gap:6px; font-size:11px; color:var(--txt); cursor:pointer; }
      .chk-lbl input { width:16px; height:16px; margin:0; flex-shrink:0; }
      .foot { flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:var(--panel); border-top:1px solid rgba(255,204,0,0.3); flex-wrap:wrap; }
      .mvu-toast-stack { position:fixed; top:calc(54px + env(safe-area-inset-top, 0px)); left:50vw; transform:translateX(-50%); z-index:2147483035; display:flex; flex-direction:column; gap:6px; width:min(92vw,380px); pointer-events:none; }
      .mvu-toast { pointer-events:auto; background:var(--toast-bg); border:1.5px solid var(--gold); border-left-width:4px; padding:8px 11px; font-size:11.5px; font-weight:700; box-shadow:0 4px 16px rgba(0,0,0,0.65); }
      .mvu-toast-success { border-color:var(--green); color:var(--txt); }
      .mvu-toast-warn { border-color:var(--gold); color:var(--gold-hi); }
      .mvu-toast-error { border-color:var(--crimson); color:#ffb3c1; }
      .mvu-toast-info { border-color:var(--cyan); color:var(--txt); }
      .mvu-toast-out { opacity:0; transition:opacity 0.16s ease; }
      .sub-note { font-size:10.5px; color:var(--mid); line-height:1.48; }
      .opt-row { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:5px 0; border-bottom:1px dashed rgba(255,255,255,0.06); }
      .opt-row:last-child { border-bottom:none; }
      .opt-info { display:flex; flex-direction:column; gap:2px; flex:1; min-width:0; }
      .opt-lbl { color:var(--txt); font-weight:700; font-size:11.5px; }
      .opt-sub { color:var(--mid); font-size:10.5px; line-height:1.42; }
      .diag-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:6px; }
      .diag-item { background:var(--inset); border:1px solid rgba(255,255,255,0.1); padding:6px 8px; display:flex; flex-direction:column; gap:3px; }
      .diag-item.ok { border-color:rgba(0,255,102,0.38); }
      .diag-item.warn { border-color:rgba(255,204,0,0.42); }
      .diag-top { display:flex; justify-content:space-between; align-items:center; font-weight:800; font-size:11px; }
      .diag-ok { color:var(--green); }
      .diag-warn { color:var(--gold-hi); }
      .btn.unsaved { box-shadow:0 0 0 1px var(--green), 0 0 10px rgba(0,255,102,0.28); }
      .guide-hero { background:var(--panel); border:1px solid rgba(255,204,0,0.34); border-left:3px solid var(--gold); padding:10px 11px; display:flex; flex-direction:column; gap:6px; }
      .guide-hero-title { color:var(--gold-hi); font-size:12.5px; font-weight:800; letter-spacing:0.4px; }
      .guide-hero-sub { color:var(--mid); font-size:11px; line-height:1.58; }
      .hub-nav-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(138px,1fr)); gap:5px; margin-top:2px; }
      .hub-nav-item { appearance:none; text-align:left; background:var(--inset); border:1px solid rgba(255,255,255,0.1); padding:6px 8px; display:flex; flex-direction:column; gap:2px; cursor:pointer; font-family:inherit; touch-action:manipulation; transition:border-color 0.12s ease, transform 0.08s ease; }
      .hub-nav-item:active { transform:scale(0.97); }
      .hub-nav-item.here { border-color:rgba(255,204,0,0.52); background:rgba(255,204,0,0.06); cursor:default; }
      .hub-nav-k { color:var(--gold-hi); font-size:11px; font-weight:800; }
      .hub-nav-v { color:var(--mid); font-size:10px; line-height:1.38; }
      .hub-mod { background:var(--card); border:1px solid rgba(255,255,255,0.08); border-left:3px solid var(--gold); padding:8px 9px; display:flex; flex-direction:column; gap:6px; }
      .hub-mod-head { display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; }
      .hub-mod-title { color:var(--gold-hi); font-size:12px; font-weight:800; letter-spacing:0.25px; }
      .hub-pills { display:flex; align-items:center; gap:4px; flex-wrap:wrap; }
      .hub-pill { display:inline-flex; align-items:center; padding:1px 6px; background:var(--inset); border:1px solid rgba(255,255,255,0.14); font-size:10px; font-weight:700; color:var(--mid); white-space:nowrap; }
      .hub-pill.ok { border-color:rgba(0,255,102,0.45); color:var(--green); }
      .hub-pill.cyan { border-color:rgba(56,242,255,0.45); color:var(--cyan); }
      .hub-pill.warn { border-color:rgba(255,204,0,0.48); color:var(--gold-hi); }
      .hub-fold { background:var(--inset); border:1px solid rgba(255,255,255,0.07); border-left:2px solid var(--gold); padding:6px 8px; }
      .hub-fold[open] { border-left-color:var(--green); }
      .hub-fold.ctrl { background:var(--panel); border-color:rgba(56,242,255,0.22); border-left:2px solid var(--cyan); }
      .hub-fold.ctrl[open] { border-left-color:var(--cyan); }
      .hub-fold summary { cursor:pointer; font-weight:800; font-size:11px; color:var(--txt); user-select:none; list-style:none; display:flex; justify-content:space-between; align-items:center; gap:6px; }
      .hub-fold.ctrl summary { color:var(--cyan); }
      .hub-fold summary::-webkit-details-marker { display:none; }
      .hub-fold summary::after { content:'▸ 展开'; font-size:10px; color:var(--mid); font-weight:700; flex-shrink:0; }
      .hub-fold.ctrl summary::after { content:'▸ 调节'; color:var(--cyan); }
      .hub-fold[open] summary::after { content:'▾ 收起'; color:var(--green); }
      .guide-body { margin-top:7px; padding-top:7px; border-top:1px dashed rgba(255,204,0,0.2); display:flex; flex-direction:column; gap:7px; font-size:11.5px; line-height:1.64; color:var(--txt); }
      .ctrl-body { margin-top:7px; padding-top:7px; border-top:1px dashed rgba(56,242,255,0.22); display:flex; flex-direction:column; gap:6px; }
      .guide-p { margin:0; }
      .guide-list { margin:0; padding-left:16px; display:flex; flex-direction:column; gap:5px; }
      .guide-list li { line-height:1.58; }
      .guide-box { background:var(--bg); border-left:2px solid var(--cyan); padding:7px 9px; font-size:11px; line-height:1.56; color:var(--txt); }
      .guide-box.warn { border-left-color:var(--gold); color:var(--gold-hi); }
      .guide-box.danger { border-left-color:var(--crimson); color:#ffb3c1; }
      .guide-kv { display:grid; grid-template-columns:86px 1fr; gap:5px 8px; background:var(--bg); padding:7px 9px; font-size:11px; line-height:1.52; }
      .guide-k { color:var(--gold-hi); font-weight:800; }
      .guide-v { color:var(--txt); }
      .guide-hl { color:var(--cyan); font-weight:800; }
      .guide-em { color:var(--gold-hi); font-weight:800; }
      .ctrl-sec-note { font-size:10.5px; color:var(--mid); line-height:1.46; }
    `;
  }

  function syncBackdropViewport() {
    if (!uiState.open || !backdropEl) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      backdropEl.style.top = `${Math.round(vv.offsetTop)}px`;
      backdropEl.style.left = `${Math.round(vv.offsetLeft)}px`;
      backdropEl.style.width = `${Math.round(vv.width)}px`;
      backdropEl.style.height = `${Math.round(vv.height)}px`;
    } else {
      backdropEl.style.top = '0px';
      backdropEl.style.left = '0px';
      backdropEl.style.width = '100vw';
      backdropEl.style.height = '100dvh';
    }
  }

  function clampFabPosition(force = false) {
    if (!fabEl || !fabEl.isConnected || fabEl.style.display === 'none') return;
    const w = Math.round(hostWin.visualViewport?.width || hostWin.innerWidth || 360);
    const h = Math.round(hostWin.visualViewport?.height || hostWin.innerHeight || 640);
    if (!force && w === lastFabClampW && h === lastFabClampH) return;
    lastFabClampW = w;
    lastFabClampH = h;
    const fw = fabEl.offsetWidth || 86, fh = fabEl.offsetHeight || 30;
    const savedPos = cachedFabPos;
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
      const top = Math.max(12, Math.min(Math.round(h - fh - 16), Math.round(h * yRatio)));
      fabEl.style.left = `${left}px`;
      fabEl.style.top = `${top}px`;
      fabEl.style.right = 'auto';
      return;
    }
    const hasInlineLeft = Boolean(fabEl.style.left && fabEl.style.left !== 'auto');
    const hasSavedLeft = Boolean(savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number');
    if (!hasInlineLeft && !hasSavedLeft) return;
    const rawLeft = hasInlineLeft ? parseFloat(fabEl.style.left) : savedPos.left;
    const rawTop = hasInlineLeft ? parseFloat(fabEl.style.top) : savedPos.top;
    const side = (Number.isFinite(rawLeft) ? rawLeft : w) + fw / 2 < w / 2 ? 'left' : 'right';
    const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
    const top = Math.min(Math.max(12, Number.isFinite(rawTop) ? Math.round(rawTop) : Math.round(h * 0.44)), Math.max(12, Math.round(h - fh - 16)));
    fabEl.style.left = `${left}px`;
    fabEl.style.top = `${top}px`;
    fabEl.style.right = 'auto';
  }

  function bindFabDrag(fab) {
    let dragging = false, moved = false, isTouchDrag = false, lastTouchTs = 0, sx = 0, sy = 0, ol = 0, ot = 0;
    const detach = () => {
      hostWin.removeEventListener('mousemove', onMM);
      hostWin.removeEventListener('mouseup', onEnd);
      hostWin.removeEventListener('touchmove', onTM);
      hostWin.removeEventListener('touchend', onEnd);
      hostWin.removeEventListener('touchcancel', onEnd);
      activeDragCleanup = null;
    };
    const start = (x, y, isTouch) => {
      if (!isTouch && Date.now() - lastTouchTs < 500) return;
      const r = fab.getBoundingClientRect();
      dragging = true; moved = false; isTouchDrag = Boolean(isTouch); sx = x; sy = y; ol = r.left; ot = r.top;
      if (isTouch) {
        hostWin.addEventListener('touchmove', onTM, { passive: false });
        hostWin.addEventListener('touchend', onEnd);
        hostWin.addEventListener('touchcancel', onEnd);
      } else {
        hostWin.addEventListener('mousemove', onMM);
        hostWin.addEventListener('mouseup', onEnd);
      }
      activeDragCleanup = detach;
    };
    const move = (x, y, ev) => {
      if (!dragging) return;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (ev?.cancelable) ev.preventDefault();
      const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      fab.style.left = `${Math.min(Math.max(6, ol + dx), Math.max(6, w - fab.offsetWidth - 6))}px`;
      fab.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, h - fab.offsetHeight - 16))}px`;
      fab.style.right = 'auto';
    };
    const onMM = (e) => move(e.clientX, e.clientY, e);
    const onTM = (e) => e.touches[0] && move(e.touches[0].clientX, e.touches[0].clientY, e);
    const onEnd = (ev) => {
      if (!dragging) return;
      dragging = false;
      detach();
      if (isTouchDrag) {
        lastTouchTs = Date.now();
        if (!moved && ev?.cancelable) ev.preventDefault();
      }
      if (moved) {
        const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
        const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
        const r = fab.getBoundingClientRect();
        const side = (r.left + r.width / 2 < w / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, h)));
        cachedFabPos = { side, yRatio };
        saveJsonStorage(FAB_POS_KEY, cachedFabPos);
        clampFabPosition(true);
      } else {
        openModal('editor');
      }
    };
    fab.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    fab.addEventListener('mousedown', e => start(e.clientX, e.clientY, false));
  }

  function ensureMountedUI() {
    if (!hostDoc.body) return false;
    if (rootHostEl && rootHostEl.isConnected) return true;
    hostDoc.getElementById(ROOT_ID)?.remove();
    rootHostEl = hostDoc.createElement('div');
    rootHostEl.id = ROOT_ID;
    rootHostEl.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    shadowRoot = rootHostEl.attachShadow({ mode: 'open' });
    const st = hostDoc.createElement('style');
    st.textContent = buildCoreCSS();
    fabEl = hostDoc.createElement('button');
    fabEl.className = 'fab';
    fabEl.type = 'button';
    fabEl.style.display = CONFIG.showFloatingBall ? 'inline-flex' : 'none';
    fabEl.innerHTML = '<span class="fab-ico">◈</span><span class="fab-lbl">菜单</span><span class="badge">待机</span>';
    bindFabDrag(fabEl);
    backdropEl = hostDoc.createElement('div');
    backdropEl.className = 'backdrop';
    backdropEl.innerHTML = '<div class="dialog"></div>';
    backdropEl.addEventListener('click', (e) => {
      if (Date.now() - modalOpenedAt < 350) return;
      if (e.target === backdropEl) { uiState.open = false; backdropEl.classList.remove('open'); }
    });
    shadowRoot.append(st, fabEl, backdropEl);
    hostDoc.body.appendChild(rootHostEl);
    syncBackdropViewport();
    clampFabPosition(true);
    return true;
  }

  async function updateFabBadge() {
    if (!fabEl || !fabEl.isConnected) return;
    const myToken = chatSessionToken;
    fabEl.style.display = CONFIG.showFloatingBall ? 'inline-flex' : 'none';
    const b = fabEl.querySelector('.badge');
    if (!b) return;
    const { floorId, statData } = await findLatestStatFast();
    if (!isSessionAlive(myToken) || !fabEl || !fabEl.isConnected || !b.isConnected) return;
    const ok = Boolean(statData || lastInitVarSource);
    b.textContent = ok ? (floorId === 0 ? '开场' : (floorId > 0 ? `${floorId}楼` : '就绪')) : '待机';
    fabEl.classList.toggle('standby', Boolean(CONFIG.silentOnNonMvu && !ok));
    clampFabPosition(true);
  }

  async function saveDraftToFloor(floorId) {
    if (!isPlainObj(uiState.draftData) || floorId == null || floorId < 0) return notify('warn', '暂无可保存变量');
    const myToken = chatSessionToken;
    const draftSnap = deepClone(uiState.draftData);
    const origSnap = deepClone(uiState.originalData || {});
    const autoSan = Boolean(uiState.autoSanitizeOnSave);

    return enqueueEngineTask(async () => {
      if (!isSessionAlive(myToken)) return;
      const diffs = computeDiffs(origSnap, draftSnap);
      const touched = new Set(diffs.map(d => d.path.join('.')));
      const manualMeta = { levelUp: null };
      const nextStat = autoSan
        ? sanitizeData(deepClone(draftSnap), touched, origSnap, null, null, manualMeta, null, true)
        : deepClone(draftSnap);
      const curVars = (await getVariables({ type: 'message', message_id: floorId })) || {};
      if (!isSessionAlive(myToken)) return;

      let prevFloorStat = null;
      let prevFloorLoc = null;
      if (floorId > 0) {
        const prevFast = await findLatestStatFast(floorId - 1);
        if (!isSessionAlive(myToken)) return;
        prevFloorStat = isPlainObj(prevFast?.statData) ? prevFast.statData : null;
        prevFloorLoc = String(prevFloorStat?.['环境']?.['地点'] || '').trim() || null;
      }

      let effectiveLevelUp = manualMeta.levelUp;
      if (!effectiveLevelUp && prevFloorStat && isPlainObj(curVars.__mvu_turn_delta?.levelUp)) {
        const prevRoleKey = findRoleLevelKey(prevFloorStat['主角']);
        const nextRoleKey = findRoleLevelKey(nextStat['主角']);
        const prevLvl = getLevelFromRole(prevRoleKey ? prevFloorStat['主角'][prevRoleKey] : '');
        const nextLvl = getLevelFromRole(nextRoleKey ? nextStat['主角'][nextRoleKey] : '');
        if (nextLvl > prevLvl && curVars.__mvu_turn_delta.levelUp.toLvl === nextLvl) {
          effectiveLevelUp = curVars.__mvu_turn_delta.levelUp;
        }
      }
      const nextTurnDelta = (floorId > 0 && prevFloorStat)
        ? computeTurnDelta(prevFloorStat, nextStat, effectiveLevelUp)
        : null;

      const nextVars = { ...curVars, stat_data: nextStat, __mvu_floor_id: floorId };
      if (prevFloorStat) nextVars.__mvu_parent_sig = computeStatSig(prevFloorStat);
      if (nextTurnDelta) nextVars.__mvu_turn_delta = nextTurnDelta;
      else delete nextVars.__mvu_turn_delta;
      await replaceVariables(nextVars, { type: 'message', message_id: floorId });
      if (!isSessionAlive(myToken)) return;

      const actualLatestAi = await getLatestAiFloorId();
      if (!isSessionAlive(myToken)) return;
      const isFrontier = actualLatestAi < 0 || floorId >= actualLatestAi;
      if (isFrontier) {
        syncChatStatMemoryFast(null, nextStat);
        // 仅清理本层地图幽灵点（scope='map_only'），防止手动微调变量时误删本层角色侦测卡与经历
        dispatchPruneGhost(floorId, true, 'map_only');
      } else {
        // C-2: 历史层手动保存先清理后续楼层状态及本层旧地图修订，确保新地标/简记可被 recordStat 正常写入
        dispatchPruneGhost(floorId, false);
        dispatchPruneGhost(floorId, true, 'map_only');
      }
      dispatchRecordStat(nextStat, floorId, isFrontier, prevFloorLoc, !isFrontier);
      if (isFrontier && !hasCoreListeners('floor_pruned')) {
        // 仅在挂载无总线的旧版扩展（不支持 map_only）时，幂等回填本层角色卡与经历以防丢失
        try {
          const msgs = await getChatMessages(floorId);
          const rawMsg = msgs?.[0]?.message || '';
          if (rawMsg) {
            const charCards = extractCharCards(rawMsg);
            if (charCards.length > 0) await dispatchSaveCharCards(charCards, floorId, true);
            const loreEvents = extractLoreEventsFromMessage(rawMsg);
            if (loreEvents.length > 0) {
              const curTime = String(nextStat?.['环境']?.['时间'] || '').trim();
              dispatchLoreEvents(loreEvents, curTime, floorId);
            }
          }
        } catch (_) {}
      }
      let cascaded = 0;
      if (!isSessionAlive(myToken)) return;
      if (!isFrontier) {
        cascaded = await recalcSubsequentAiFloors(floorId, myToken, nextStat);
        if (cascaded === 0 && isSessionAlive(myToken)) {
          syncChatStatMemoryFast(null, nextStat);
          await syncLatestStatToChatVar(nextStat, null, myToken);
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
          if (isSessionAlive(myToken)) dispatchFloorSettled(floorId, nextStat);
        }
      } else {
        await syncLatestStatToChatVar(nextStat, null, myToken);
        if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
        if (isSessionAlive(myToken)) dispatchFloorSettled(floorId, nextStat);
      }
      if (!isSessionAlive(myToken)) return;
      broadcastHudUpdate(floorId);
      updateFabBadge();
      notify('success', cascaded > 0 ? `已保存第 ${floorId} 楼，并同步更新了后续 ${cascaded} 楼状态` : `已保存第 ${floorId} 楼状态`);
      if (uiState.open && uiState.selectedFloorId === floorId) {
        await loadFloorIntoEditor(floorId);
      }
    });
  }

  function hasPendingJsonEdit() {
    if (uiState.mainMode !== 'editor' || uiState.activeTab !== '__JSON__' || !backdropEl) return false;
    const ta = backdropEl.querySelector('.mvu-json-ta');
    if (!ta || !isPlainObj(uiState.draftData)) return false;
    return ta.value !== JSON.stringify(uiState.draftData, null, 2);
  }

  function commitPendingJsonDraft(silent = false) {
    if (uiState.mainMode !== 'editor' || uiState.activeTab !== '__JSON__' || !backdropEl) return true;
    const ta = backdropEl.querySelector('.mvu-json-ta');
    if (!ta) return true;
    try {
      const parsed = JSON.parse(ta.value);
      if (!isPlainObj(parsed)) {
        if (!silent) notify('error', '高级源码根节点须为 JSON 对象');
        return false;
      }
      uiState.draftData = parsed;
      return true;
    } catch (e) {
      if (!silent) notify('error', `高级源码 JSON 格式错误: ${e.message}`);
      return false;
    }
  }

  function isDraftDirty() {
    if (!isPlainObj(uiState.draftData)) return false;
    if (hasPendingJsonEdit()) {
      const ta = backdropEl?.querySelector('.mvu-json-ta');
      try {
        const parsed = JSON.parse(ta.value);
        if (!isPlainObj(parsed)) return true;
        return computeDiffs(uiState.originalData || {}, parsed).length > 0;
      } catch (_) {
        return true;
      }
    }
    return computeDiffs(uiState.originalData || {}, uiState.draftData).length > 0;
  }

  let editorLoadSeq = 0;

  async function loadFloorIntoEditor(floorId, opts = {}) {
    const myToken = chatSessionToken;
    const seq = ++editorLoadSeq;
    const prevHasActive = Boolean(isPlainObj(uiState.originalData) || lastInitVarSource);
    const floorList = await getAiFloorList(60);
    if (!isSessionAlive(myToken) || seq !== editorLoadSeq) return;
    if (!floorList.includes(floorId) && floorId >= 0) floorList.unshift(floorId);
    let stat = isPlainObj(opts?.explicitStat) ? deepClone(opts.explicitStat) : null;
    if (!stat) {
      try {
        const v = await getVariables({ type: 'message', message_id: floorId });
        if (!isSessionAlive(myToken) || seq !== editorLoadSeq) return;
        if (v && isPlainObj(v.stat_data)) stat = deepClone(v.stat_data);
      } catch (_) {}
    }
    if (!isSessionAlive(myToken) || seq !== editorLoadSeq) return;
    uiState.pendingFloorSwitch = null;
    uiState.selectedFloorId = floorId;
    uiState.floorList = floorList;
    uiState.originalData = stat ? deepClone(stat) : null;
    uiState.draftData = stat ? deepClone(stat) : null;
    const keys = Object.keys(uiState.draftData || {});
    if (uiState.activeTab !== '__JSON__' && !keys.includes(uiState.activeTab)) uiState.activeTab = keys[0] || '__JSON__';
    const nextHasActive = Boolean(isPlainObj(uiState.originalData) || lastInitVarSource);
    if (opts?.silentInConsole && uiState.mainMode === 'console' && prevHasActive === nextHasActive) return;
    renderModal();
  }

  function syncUnsavedSaveBtn() {
    if (!backdropEl) return;
    const sv = backdropEl.querySelector('.mvu-save-btn');
    if (!sv || sv.disabled) return;
    const dirty = isDraftDirty();
    if (!dirty && uiState.pendingFloorSwitch !== null) uiState.pendingFloorSwitch = null;
    sv.textContent = dirty ? '💾 保存修改 · 有未保存改动' : '💾 保存修改';
    sv.classList.toggle('unsaved', dirty);
  }

  function bindTwoStepAction(btn, normalText, confirmText, actionFn, needConfirmFn = () => true, timeoutMs = 3200) {
    let armed = false;
    let timer = null;
    const reset = () => {
      armed = false;
      clearTimeout(timer);
      timer = null;
      if (btn.isConnected && !btn.disabled) {
        btn.textContent = normalText;
        btn.classList.remove('red');
      }
    };
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      if (!needConfirmFn()) {
        await actionFn();
        return;
      }
      if (!armed) {
        armed = true;
        btn.textContent = confirmText;
        btn.classList.add('red');
        clearTimeout(timer);
        timer = setTimeout(reset, timeoutMs);
        return;
      }
      reset();
      await actionFn();
    });
  }

  function appendFieldEditorCard(container, parentObj, fieldKey, displayLabel = null, extraClass = '', allowDelete = true) {
    const v = parentObj[fieldKey];
    const c = hostDoc.createElement('div');
    c.className = `card${extraClass ? ' ' + extraClass : ''}`;
    const top = hostDoc.createElement('div');
    top.className = 'row';
    top.style.justifyContent = 'space-between';
    const lbl = hostDoc.createElement('b');
    lbl.textContent = displayLabel || fieldKey;
    top.appendChild(lbl);
    if (allowDelete) {
      const del = hostDoc.createElement('button');
      del.className = 'btn red';
      del.type = 'button';
      del.textContent = '✕';
      bindTwoStepAction(del, '✕', '确认删除?', () => {
        delete parentObj[fieldKey];
        renderModal();
        notify('info', `已从草稿移除「${fieldKey}」，请点底部保存生效`);
      }, () => true, 2600);
      top.appendChild(del);
    }
    c.appendChild(top);
    if (typeof v === 'number') {
      const row = hostDoc.createElement('div'); row.className = 'row';
      const m1 = hostDoc.createElement('button'); m1.className = 'btn'; m1.type = 'button'; m1.textContent = '-1';
      const inp = hostDoc.createElement('input'); inp.type = 'number'; inp.className = 'inp'; inp.style.width = '90px'; inp.value = String(v);
      const p1 = hostDoc.createElement('button'); p1.className = 'btn'; p1.type = 'button'; p1.textContent = '+1';
      // 局部更新数值与输入框，不重绘整棵弹窗，彻底消除手机端微调跳回顶部问题
      m1.addEventListener('click', () => {
        const cur = Number(parentObj[fieldKey]);
        const next = (Number.isNaN(cur) ? 0 : cur) - 1;
        parentObj[fieldKey] = next;
        inp.value = String(next);
        syncUnsavedSaveBtn();
      });
      p1.addEventListener('click', () => {
        const cur = Number(parentObj[fieldKey]);
        const next = (Number.isNaN(cur) ? 0 : cur) + 1;
        parentObj[fieldKey] = next;
        inp.value = String(next);
        syncUnsavedSaveBtn();
      });
      inp.addEventListener('input', () => {
        const rawVal = inp.value.trim();
        if (rawVal === '') return;
        const n = Number(rawVal);
        if (Number.isFinite(n)) { parentObj[fieldKey] = n; syncUnsavedSaveBtn(); }
      });
      inp.addEventListener('blur', () => {
        const rawVal = inp.value.trim();
        if (rawVal === '' || !Number.isFinite(Number(rawVal))) {
          inp.value = String(parentObj[fieldKey] ?? 0);
        }
      });
      row.append(m1, inp, p1); c.appendChild(row);
    } else {
      const inp = hostDoc.createElement('input'); inp.className = 'inp'; inp.value = String(v ?? '');
      inp.addEventListener('input', () => { parentObj[fieldKey] = inp.value; syncUnsavedSaveBtn(); });
      c.appendChild(inp);
    }
    container.appendChild(c);
  }

  function appendAddFieldCard(container, tabName, sectionObj) {
    if (!isPlainObj(sectionObj) || FIXED_STRUCT_ROOTS.has(tabName)) return;
    const box = hostDoc.createElement('div');
    box.className = 'card addbox';
    const title = hostDoc.createElement('b');
    title.style.color = 'var(--gold-hi)';
    title.textContent = tabName === '战斗' ? '＋ 新增参战单位' : `＋ 新增「${tabName}」条目`;
    box.appendChild(title);

    const row1 = hostDoc.createElement('div');
    row1.className = 'row';

    let sideSel = null;
    if (tabName === '战斗') {
      sideSel = hostDoc.createElement('select');
      sideSel.className = 'sel compact';
      ['敌方', '友方'].forEach(s => {
        const o = hostDoc.createElement('option');
        o.value = s; o.textContent = s;
        sideSel.appendChild(o);
      });
      row1.appendChild(sideSel);
    }

    const keyInp = hostDoc.createElement('input');
    keyInp.className = 'inp';
    keyInp.style.flex = '1';
    keyInp.placeholder = tabName === '道具'
      ? '道具名(简述≤12字)'
      : (tabName === '战斗' ? '单位名称' : '条目名称（勿含英文 . [ ] 引号）');
    row1.appendChild(keyInp);

    const isInv = CONFIG.inventoryKeys.includes(tabName);
    let typeSel = null;
    if (!isInv && tabName !== '战斗') {
      typeSel = hostDoc.createElement('select');
      typeSel.className = 'sel compact';
      [['str', '文本'], ['num', '数字']].forEach(([v, lbl]) => {
        const o = hostDoc.createElement('option');
        o.value = v; o.textContent = lbl;
        typeSel.appendChild(o);
      });
      row1.appendChild(typeSel);
    }
    box.appendChild(row1);

    const row2 = hostDoc.createElement('div');
    row2.className = 'row';
    const valInp = hostDoc.createElement('input');
    valInp.className = 'inp';
    valInp.style.flex = '1';
    if (isInv) {
      valInp.type = 'number';
      valInp.value = '1';
      valInp.placeholder = '数量';
    } else if (tabName === '战斗') {
      valInp.placeholder = 'HP:20/20 | AC:12 | 动作:攻击(命中+3|1d6+1|vsAC) | 状态:戒备';
    } else if (tabName === '角色') {
      valInp.placeholder = '友方 | 平民 | 好感:0 | 状态:在场';
    } else if (tabName === '状态Buff') {
      valInp.placeholder = '效果说明 + 标签，如 (负面)/(永久)/(护盾)';
    } else {
      valInp.placeholder = '条目内容';
    }
    if (typeSel) {
      typeSel.addEventListener('change', () => {
        valInp.type = typeSel.value === 'num' ? 'number' : 'text';
        if (typeSel.value === 'num' && !valInp.value) valInp.value = '0';
      });
    }

    const addBtn = hostDoc.createElement('button');
    addBtn.className = 'btn gold';
    addBtn.type = 'button';
    addBtn.textContent = '＋ 添加';
    addBtn.addEventListener('click', () => {
      const k = keyInp.value.trim();
      if (!k || FORBIDDEN_KEYS.has(k) || /[.\[\]'"\\]/.test(k)) {
        notify('warn', '名称不能为空，且不可包含英文 . [ ] 引号或反斜杠');
        return;
      }
      if (tabName === '战斗') {
        const side = sideSel.value;
        if (!isPlainObj(sectionObj[side])) sectionObj[side] = {};
        sectionObj[side][k] = valInp.value.trim() || 'HP:10/10 | AC:10 | 状态:戒备';
      } else if (isInv) {
        const n = Number(valInp.value);
        if (Number.isNaN(n) || n <= 0) { notify('warn', '道具数量须为大于 0 的数字'); return; }
        sectionObj[k] = n;
      } else if (typeSel && typeSel.value === 'num') {
        const n = Number(valInp.value);
        if (Number.isNaN(n)) { notify('warn', '请输入有效数字'); return; }
        sectionObj[k] = n;
      } else {
        sectionObj[k] = valInp.value.trim();
      }
      renderModal();
    });
    row2.append(valInp, addBtn);
    box.appendChild(row2);
    container.appendChild(box);
  }

  async function resolveBestEditorFloorId() {
    const fast = await findLatestStatFast();
    if (fast?.statData && fast.floorId >= 0) return fast.floorId;
    return Math.max(0, await getLatestAiFloorId());
  }

  function normalizeMainMode(mode) {
    return (mode === 'console' || mode === 'ops' || mode === 'guide') ? 'console' : 'editor';
  }

