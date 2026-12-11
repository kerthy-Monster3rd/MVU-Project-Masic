  function pickFallbackCurrentLoc() {
    const remNodes = Object.values(atlasState.nodes);
    if (remNodes.length === 0) return '';
    remNodes.sort((a, b) => {
      const la = typeof a.lastFloor === 'number' ? a.lastFloor : (typeof a.bornFloor === 'number' ? a.bornFloor : -1);
      const lb = typeof b.lastFloor === 'number' ? b.lastFloor : (typeof b.bornFloor === 'number' ? b.bornFloor : -1);
      if (lb !== la) return lb - la;
      return (typeof b.bornFloor === 'number' ? b.bornFloor : -1) - (typeof a.bornFloor === 'number' ? a.bornFloor : -1);
    });
    return remNodes[0].name;
  }

  function centerOnCurrentLoc() {
    const cur = atlasState.nodes[atlasState.currentLoc];
    if (cur) { mapView.camX = cur.x * GRID_STEP_X; mapView.camY = cur.y * GRID_STEP_Y; mapView.selectedLoc = cur.name; }
    else { mapView.camX = 0; mapView.camY = 0; mapView.selectedLoc = ''; }
    mapView.zoom = 1.0;
    mapView.hasUserPanned = false;
  }

  // A-1: 动态读取 :root 皮肤变量，实现 Canvas 地图底色/连线/高亮与渲染引擎一键同肤
  function readAtlasThemeColors() {
    try {
      const cs = hostWin.getComputedStyle(hostDoc.documentElement);
      const pick = (k, fb) => (cs.getPropertyValue(k) || '').trim() || fb;
      return {
        bg: pick('--mvu-bg', '#050d08'),
        gold: pick('--mvu-gold', '#ffcc00'),
        goldHi: pick('--mvu-gold-hi', '#ffe97d'),
        cyan: pick('--mvu-cyan', '#38f2ff'),
        crimson: pick('--mvu-crimson', '#ff2e55'),
        txt: pick('--mvu-txt', '#f4fce8')
      };
    } catch (_) {
      return { bg: '#050d08', gold: '#ffcc00', goldHi: '#ffe97d', cyan: '#38f2ff', crimson: '#ff2e55', txt: '#f4fce8' };
    }
  }

  function formatMapNodeLabel(rawName, maxLen = 10) {
    const s = String(rawName || '').trim();
    if (s.length <= maxLen) return s;
    const parts = s.split(/[·•]+/).map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      let picked = parts[parts.length - 1];
      for (let i = parts.length - 2; i >= 1; i--) {
        const cand = `${parts[i]}·${picked}`;
        if (cand.length <= maxLen) picked = cand;
        else break;
      }
      return picked.length > maxLen ? `${picked.slice(0, maxLen - 1)}…` : picked;
    }
    return `${s.slice(0, maxLen - 1)}…`;
  }

  function buildMapNodeLabels(nodeList) {
    const labelMap = new Map();
    const counts = new Map();
    for (const n of nodeList) {
      const base = formatMapNodeLabel(n.name, 10);
      labelMap.set(n.name, base);
      counts.set(base, (counts.get(base) || 0) + 1);
    }
    for (const n of nodeList) {
      const base = labelMap.get(n.name);
      if ((counts.get(base) || 0) <= 1) continue;
      const parts = String(n.name || '').trim().split(/[·•]+/).map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2 && parts[0]) {
        const prefix = parts[0].slice(0, 2);
        const combined = `${prefix}·${base}`;
        labelMap.set(n.name, combined.length > 10 ? `${combined.slice(0, 9)}…` : combined);
      }
    }
    return labelMap;
  }

  function drawMap(canvas) {
    if (!extOpen || extMode !== 'atlas' || !canvas || !canvas.isConnected) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 300)), h = Math.max(120, Math.round(rect.height || 220));
    const dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const tc = readAtlasThemeColors();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = tc.bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2, cy = h / 2, z = mapView.zoom;
    const toScr = (gx, gy) => [cx + (gx * GRID_STEP_X - mapView.camX) * z, cy + (gy * GRID_STEP_Y - mapView.camY) * z];

    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = tc.gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const e of atlasState.edges) {
      const a = atlasState.nodes[e.from], b = atlasState.nodes[e.to];
      if (!a || !b) continue;
      const [x1, y1] = toScr(a.x, a.y), [x2, y2] = toScr(b.x, b.y);
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    ctx.restore();

    const nodeList = Object.values(atlasState.nodes);
    const nodeLabels = buildMapNodeLabels(nodeList);
    ctx.textAlign = 'center';
    for (const n of nodeList) {
      const [sx, sy] = toScr(n.x, n.y);
      if (sx < -90 || sx > w + 90 || sy < -40 || sy > h + 40) continue;
      const isCur = n.name === atlasState.currentLoc;
      const isSel = n.name === mapView.selectedLoc;
      const bm = BIOME_META[n.biome] || BIOME_META.landmark;

      if (isSel) {
        ctx.strokeStyle = tc.cyan;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sx, sy, 12.5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = isCur ? tc.gold : (n.danger === 'danger' ? '#2c0b12' : bm.fill);
      ctx.strokeStyle = isCur ? tc.goldHi : (n.danger === 'danger' ? tc.crimson : bm.stroke);
      ctx.lineWidth = isCur ? 2.2 : 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.font = '800 9px monospace';
      ctx.fillStyle = isCur ? tc.bg : (n.danger === 'danger' ? '#ff859d' : bm.stroke);
      ctx.fillText(bm.sym, sx, sy + 3);

      ctx.font = '700 11px monospace';
      ctx.fillStyle = isCur ? tc.gold : (isSel ? tc.cyan : tc.txt);
      const shortLbl = nodeLabels.get(n.name) || n.name;
      ctx.fillText(shortLbl, sx, sy + 22);
    }
  }

  // 事件驱动单帧合批重绘：拖拽/缩放时每帧至多画 1 次，静止后 0 帧空转，手机零耗电
  function requestMapDraw(canvas) {
    if (mapView.rafId || !extOpen || extMode !== 'atlas') return;
    mapView.rafId = hostWin.requestAnimationFrame(() => {
      mapView.rafId = null;
      drawMap(canvas);
    });
  }

  // A-3: 主动释放地图 Canvas 显存缓冲，防移动端高频开关图志弹窗泄漏显存
  function releaseAtlasCanvas() {
    if (!extBackdrop) return;
    for (const cv of extBackdrop.querySelectorAll('canvas')) {
      try { cv.width = 0; cv.height = 0; } catch (_) {}
    }
  }

  function refreshModalOnDataChange() {
    if (!extOpen) return;
    if (extMode === 'atlas' && activeAtlasUI && activeAtlasUI.canvas && activeAtlasUI.canvas.isConnected) {
      if (!mapView.selectedLoc || !atlasState.nodes[mapView.selectedLoc]) {
        mapView.selectedLoc = atlasState.currentLoc || Object.keys(atlasState.nodes)[0] || '';
      }
      activeAtlasUI.renderDetail();
      activeAtlasUI.updateInfo();
      if (activeAtlasUI.rosterTabBtn) {
        activeAtlasUI.rosterTabBtn.textContent = `♟ 角色(${Object.keys(rosterState.chars).length})`;
      }
      requestMapDraw(activeAtlasUI.canvas);
      return;
    }
    openModal(extMode);
  }

  function closeModal() {
    extOpen = false;
    activeAtlasUI = null;
    releaseAtlasCanvas();
    if (extBackdrop) extBackdrop.style.display = 'none';
    if (mapView.rafId) { hostWin.cancelAnimationFrame(mapView.rafId); mapView.rafId = null; }
  }

  function syncAtlasViewport() {
    if (!extBackdrop) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      extBackdrop.style.top = `${Math.round(vv.offsetTop)}px`;
      extBackdrop.style.left = `${Math.round(vv.offsetLeft)}px`;
      extBackdrop.style.width = `${Math.round(vv.width)}px`;
      extBackdrop.style.height = `${Math.round(vv.height)}px`;
    } else {
      extBackdrop.style.top = '0px';
      extBackdrop.style.left = '0px';
      extBackdrop.style.width = '100vw';
      extBackdrop.style.height = '100dvh';
    }
  }

  function buildAtlasShellCSS() {
    let savedPos = null;
    try { savedPos = JSON.parse(hostWin.localStorage.getItem(ATLAS_FAB_POS_KEY) || 'null'); } catch (_) {}
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    let dockPos = 'right:8px;top:52vh;top:52dvh;';
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(vw - 114));
      const top = Math.max(12, Math.min(Math.round(vh - 40), Math.round(vh * yRatio)));
      dockPos = `left:${left}px;top:${top}px;right:auto;`;
    } else if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      dockPos = `left:${Math.min(Math.max(6, savedPos.left), Math.max(6, vw - 112))}px;top:${Math.min(Math.max(12, savedPos.top), Math.max(12, vh - 40))}px;right:auto;`;
    }
    return `
      :host { all:initial; font-family:"JetBrains Mono","PingFang SC",monospace; color:var(--mvu-txt,#f4fce8); font-size:12px; }
      * { box-sizing:border-box; }
      button { transition:transform 0.08s ease,filter 0.08s ease; }
      button:active:not(:disabled) { transform:scale(0.95); filter:brightness(1.22); }
      button:disabled { opacity:0.55; cursor:default; }
      .atlas-dock { position:fixed; ${dockPos} z-index:2147483001; display:flex; align-items:stretch; background:var(--mvu-bg,#050d08); border:1.5px solid var(--mvu-accent,#00ff66); border-radius:3px; overflow:hidden; opacity:0.78; pointer-events:auto; touch-action:none; user-select:none; box-shadow:0 2px 10px rgba(0,0,0,0.45); }
      .atlas-dock:active { opacity:1; }
      .atlas-dock-btn { appearance:none; -webkit-appearance:none; margin:0; min-height:32px; display:inline-flex; align-items:center; gap:3px; border:none; background:transparent; color:var(--mvu-txt,#f4fce8); padding:6px 9px; font-family:inherit; font-size:11px; font-weight:800; line-height:1; cursor:pointer; white-space:nowrap; touch-action:none; }
      .atlas-dock-btn + .atlas-dock-btn { border-left:1px solid rgba(0,255,102,0.35); color:var(--mvu-cyan,#38f2ff); }
      .mvu-atlas-toast-stack { position:fixed; top:calc(54px + env(safe-area-inset-top, 0px)); left:50vw; transform:translateX(-50%); z-index:2147483035; display:flex; flex-direction:column; gap:6px; width:min(90vw,360px); pointer-events:none; }
      .mvu-atlas-toast { pointer-events:auto; background:var(--mvu-toast-bg,rgba(5,14,9,0.96)); border:1.5px solid var(--mvu-gold,#ffcc00); border-left-width:4px; color:var(--mvu-txt,#f4fce8); padding:8px 11px; font-size:11.5px; font-weight:700; box-shadow:0 4px 16px rgba(0,0,0,0.65); }
      .mvu-atlas-toast-success { border-color:var(--mvu-accent,#00ff66); }
      .mvu-atlas-toast-warn { border-color:var(--mvu-gold,#ffcc00); color:var(--mvu-gold-hi,#ffe97d); }
      .mvu-atlas-toast-error { border-color:var(--mvu-crimson,#ff2e55); color:#ffb3c1; }
      .mvu-atlas-toast-info { border-color:var(--mvu-cyan,#38f2ff); }
      .mvu-atlas-toast.out { opacity:0; transition:opacity 0.16s ease; }
    `;
  }

  function clampDockPosition() {
    if (!extDock || !extDock.isConnected || extDock.style.display === 'none') return;
    const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    const dw = extDock.offsetWidth || 108, dh = extDock.offsetHeight || 32;
    let savedPos = null;
    try { savedPos = JSON.parse(hostWin.localStorage.getItem(ATLAS_FAB_POS_KEY) || 'null'); } catch (_) {}
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(w - dw - 6));
      const top = Math.max(12, Math.min(Math.round(h - dh - 16), Math.round(h * yRatio)));
      extDock.style.left = `${left}px`;
      extDock.style.top = `${top}px`;
      extDock.style.right = 'auto';
      return;
    }
    const hasInlineLeft = Boolean(extDock.style.left && extDock.style.left !== 'auto');
    const hasSavedLeft = Boolean(savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number');
    if (!hasInlineLeft && !hasSavedLeft) return;
    const rawLeft = hasInlineLeft ? parseFloat(extDock.style.left) : savedPos.left;
    const rawTop = hasInlineLeft ? parseFloat(extDock.style.top) : savedPos.top;
    const side = (Number.isFinite(rawLeft) ? rawLeft : w) + dw / 2 < w / 2 ? 'left' : 'right';
    const left = side === 'left' ? 6 : Math.max(6, Math.round(w - dw - 6));
    const top = Math.min(Math.max(12, Number.isFinite(rawTop) ? Math.round(rawTop) : Math.round(h * 0.52)), Math.max(12, Math.round(h - dh - 16)));
    extDock.style.left = `${left}px`;
    extDock.style.top = `${top}px`;
    extDock.style.right = 'auto';
  }

  let standaloneDockFallback = false;
  let coreDockProbeTimer = null;
  function syncAtlasDockVisibility() {
    if (!extDock) return;
    const show = Boolean(atlasUiPrefs.showFloatingDock || (standaloneDockFallback && !hostWin.__MVU_CORE__));
    extDock.style.display = show ? 'flex' : 'none';
    if (show) clampDockPosition();
  }

  function bindDockDrag(dock) {
    let dragging = false, moved = false, isTouchDrag = false, lastTouchTs = 0, sx = 0, sy = 0, ol = 0, ot = 0, targetMode = 'atlas';
    const detach = () => {
      hostWin.removeEventListener('mousemove', onMM);
      hostWin.removeEventListener('mouseup', onEnd);
      hostWin.removeEventListener('touchmove', onTM);
      hostWin.removeEventListener('touchend', onEnd);
      hostWin.removeEventListener('touchcancel', onEnd);
      activeDockDragCleanup = null;
    };
    const start = (x, y, isTouch, ev) => {
      if (!isTouch && Date.now() - lastTouchTs < 500) return;
      const btn = ev?.target?.closest?.('[data-dock-mode]');
      targetMode = btn?.getAttribute('data-dock-mode') || 'atlas';
      const r = dock.getBoundingClientRect();
      dragging = true; moved = false; isTouchDrag = Boolean(isTouch); sx = x; sy = y; ol = r.left; ot = r.top;
      if (isTouch) {
        hostWin.addEventListener('touchmove', onTM, { passive: false });
        hostWin.addEventListener('touchend', onEnd);
        hostWin.addEventListener('touchcancel', onEnd);
      } else {
        hostWin.addEventListener('mousemove', onMM);
        hostWin.addEventListener('mouseup', onEnd);
      }
      activeDockDragCleanup = detach;
    };
    const move = (x, y, ev) => {
      if (!dragging) return;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (ev?.cancelable) ev.preventDefault();
      const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      dock.style.left = `${Math.min(Math.max(6, ol + dx), Math.max(6, w - dock.offsetWidth - 6))}px`;
      dock.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, h - dock.offsetHeight - 16))}px`;
      dock.style.right = 'auto';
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
        const r = dock.getBoundingClientRect();
        const side = (r.left + r.width / 2 < w / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, h)));
        try { hostWin.localStorage.setItem(ATLAS_FAB_POS_KEY, JSON.stringify({ side, yRatio })); } catch (_) {}
        clampDockPosition();
      } else {
        openModal(targetMode);
      }
    };
    dock.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true, e), { passive: true });
    dock.addEventListener('mousedown', e => start(e.clientX, e.clientY, false, e));
  }

  function ensureAtlasHostMounted() {
    if (!hostDoc.body) return false;
    if (extRoot && extRoot.isConnected) { syncAtlasDockVisibility(); return true; }
    if (activeDockDragCleanup) activeDockDragCleanup();
    hostDoc.getElementById(EXT_ROOT_ID)?.remove();
    extRoot = hostDoc.createElement('div'); extRoot.id = EXT_ROOT_ID;
    extRoot.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    extShadow = extRoot.attachShadow({ mode: 'open' });
    const st = hostDoc.createElement('style');
    st.textContent = buildAtlasShellCSS();
    extDock = hostDoc.createElement('div');
    extDock.className = 'atlas-dock';
    const dMap = hostDoc.createElement('button'); dMap.type = 'button'; dMap.className = 'atlas-dock-btn'; dMap.setAttribute('data-dock-mode', 'atlas'); dMap.textContent = '🗺️ 地图';
    const dRos = hostDoc.createElement('button'); dRos.type = 'button'; dRos.className = 'atlas-dock-btn'; dRos.setAttribute('data-dock-mode', 'roster'); dRos.textContent = '♟ 角色';
    extDock.append(dMap, dRos);
    syncAtlasDockVisibility();
    bindDockDrag(extDock);
    extBackdrop = hostDoc.createElement('div');
    extBackdrop.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;height:100dvh;box-sizing:border-box;z-index:2147483015;background:rgba(2,7,4,0.86);display:none;align-items:center;justify-content:center;pointer-events:auto;overscroll-behavior:contain;padding:calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) calc(8px + env(safe-area-inset-left, 0px));';
    extBackdrop.addEventListener('click', (e) => { if (Date.now() - extOpenedAt < 350) return; if (e.target === extBackdrop) closeModal(); });
    extShadow.append(st, extDock, extBackdrop);
    hostDoc.body.appendChild(extRoot);
    syncAtlasViewport();
    clampDockPosition();
    return true;
  }

  function openModal(mode = 'atlas') {
    ensureScopeLoaded();
    if (!hydrationReady) hydrateFromChatVarsAsync();
    if (!ensureAtlasHostMounted()) return;
    if (mapView.rafId) { hostWin.cancelAnimationFrame(mapView.rafId); mapView.rafId = null; }
    const prevBody = extBackdrop?.querySelector('[data-mvu-atlas-body]');
    const prevScrollTop = (extOpen && extMode === mode && prevBody) ? prevBody.scrollTop : 0;
    if (!extOpen) extOpenedAt = Date.now();
    extOpen = true; extMode = mode;
    syncAtlasViewport();
    extBackdrop.style.display = 'flex';
    const box = hostDoc.createElement('div');
    box.style.cssText = 'box-sizing:border-box;width:min(calc(100% - 4px),780px);max-width:100%;height:min(calc(100% - 4px),640px);max-height:calc(100% - 4px);overflow:hidden;background:var(--mvu-bg,#050d08);border:1.5px solid var(--mvu-gold,#ffcc00);color:var(--mvu-txt,#f4fce8);display:flex;flex-direction:column;font-family:monospace;font-size:12px;';

    const top = hostDoc.createElement('div');
    top.style.cssText = 'flex-shrink:0;display:flex;justify-content:space-between;align-items:center;gap:6px;padding:8px 10px;background:var(--mvu-panel-alpha,#08150d);border-bottom:1px solid var(--mvu-border,rgba(255,204,0,0.3));font-weight:800;color:var(--mvu-gold-hi,var(--mvu-gold,#ffe97d));';
    const topLeft = hostDoc.createElement('div');
    topLeft.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;';
    if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') {
      const bBack = hostDoc.createElement('button');
      bBack.type = 'button';
      bBack.textContent = '← 返回中枢';
      bBack.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-card,#0c1d13);color:var(--mvu-gold-hi,var(--mvu-gold,#ffe97d));border:1px solid var(--mvu-gold,#ffcc00);padding:6px 10px;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:800;flex-shrink:0;touch-action:manipulation;';
      bBack.addEventListener('click', () => { closeModal(); hostWin.__MVU_CORE__?.openTerminal?.('back'); });
      topLeft.appendChild(bBack);
    }
    const titleSp = hostDoc.createElement('span');
    titleSp.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    titleSp.textContent = '🗺️ 地图与角色志';
    topLeft.appendChild(titleSp);
    const bCls = hostDoc.createElement('button');
    bCls.type = 'button';
    bCls.textContent = '✕ 关闭';
    bCls.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,46,85,0.2);color:#ff9eb0;border:1px solid var(--mvu-crimson,#ff2e55);padding:6px 10px;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:700;flex-shrink:0;touch-action:manipulation;';
    bCls.addEventListener('click', closeModal);
    const topRight = hostDoc.createElement('div');
    topRight.style.cssText = 'display:flex;align-items:center;gap:6px;flex-shrink:0;';
    if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') {
      const bGuide = hostDoc.createElement('button');
      bGuide.type = 'button';
      bGuide.textContent = '⚙️ 总控';
      bGuide.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-card,#0c1d13);color:var(--mvu-cyan,#38f2ff);border:1px solid var(--mvu-cyan,#38f2ff);padding:6px 9px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:700;flex-shrink:0;touch-action:manipulation;';
      bGuide.addEventListener('click', () => { closeModal(); hostWin.__MVU_CORE__?.openTerminal?.('guide'); });
      topRight.appendChild(bGuide);
    }
    topRight.appendChild(bCls);
    top.append(topLeft, topRight);
    box.appendChild(top);

    const tabRail = hostDoc.createElement('div');
    tabRail.style.cssText = 'display:flex;background:var(--mvu-inset,#030805);border-bottom:1px solid rgba(255,204,0,0.22);flex-shrink:0;';
    const bMap = hostDoc.createElement('button'); bMap.textContent = '🗺️ 探索地图';
    const bRos = hostDoc.createElement('button'); bRos.textContent = `♟ 角色(${Object.keys(rosterState.chars).length})`;
    const bSync = hostDoc.createElement('button'); bSync.textContent = '💾 同步世界书';
    const mkTabStyle = (active, accentCyan = false) => active
      ? 'flex:1;min-height:36px;border:none;background:var(--mvu-gold,#ffcc00);color:#050d08;padding:8px 4px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;touch-action:manipulation;'
      : `flex:1;min-height:36px;border:none;background:transparent;color:${accentCyan ? 'var(--mvu-cyan,#38f2ff)' : 'var(--mvu-mid,#9ec4ac)'};padding:8px 4px;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;touch-action:manipulation;`;
    bMap.type = 'button'; bMap.style.cssText = mkTabStyle(extMode === 'atlas');
    bRos.type = 'button'; bRos.style.cssText = mkTabStyle(extMode === 'roster');
    bSync.type = 'button'; bSync.style.cssText = mkTabStyle(false, true);
    bMap.addEventListener('click', () => { if (extMode !== 'atlas') openModal('atlas'); });
    bRos.addEventListener('click', () => { if (extMode !== 'roster') openModal('roster'); });
    bSync.addEventListener('click', async () => {
      bSync.disabled = true; bSync.textContent = '存入中…';
      try {
        await syncWorldbook(true, false);
        refreshModalOnDataChange();
      } finally {
        if (bSync.isConnected) { bSync.disabled = false; bSync.textContent = '💾 同步世界书'; }
      }
    });
    tabRail.append(bMap, bRos, bSync);
    box.appendChild(tabRail);

    const body = hostDoc.createElement('div');
    body.setAttribute('data-mvu-atlas-body', '1');
    body.style.cssText = 'flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:10px;display:flex;flex-direction:column;gap:8px;';

    if (extMode === 'atlas') {
      // A-2: 首次打开地图或尚未手动拖拽过视野时，自动聚焦当前所在地标
      if (!mapView.hasUserPanned && atlasState.currentLoc && atlasState.nodes[atlasState.currentLoc]) {
        centerOnCurrentLoc();
      }
      if (!mapView.selectedLoc || !atlasState.nodes[mapView.selectedLoc]) {
        mapView.selectedLoc = atlasState.currentLoc || Object.keys(atlasState.nodes)[0] || '';
      }
      const ctrl = hostDoc.createElement('div');
      ctrl.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;';
      const mkCtrlBtn = (lbl, fn) => {
        const b = hostDoc.createElement('button'); b.type = 'button'; b.textContent = lbl;
        b.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-card,#0c1d13);color:var(--mvu-accent,#00ff66);border:1px solid var(--mvu-border,rgba(0,255,102,0.5));padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11.5px;touch-action:manipulation;';
        b.addEventListener('click', fn);
        return b;
      };
      const cv = hostDoc.createElement('canvas');
      cv.style.cssText = 'width:100%;height:280px;flex-shrink:0;border:1px solid var(--mvu-border,rgba(0,255,102,0.25));cursor:grab;touch-action:none;user-select:none;';

      const detailCard = hostDoc.createElement('div');
      detailCard.style.cssText = 'background:var(--mvu-card,#0c1d13);border-left:3px solid var(--mvu-cyan,#38f2ff);padding:7px 9px;font-size:11.5px;line-height:1.45;color:var(--mvu-txt,#f4fce8);display:flex;flex-direction:column;gap:6px;';
      const detailText = hostDoc.createElement('div');
      detailText.style.cssText = 'white-space:pre-wrap;';
      const detailActRow = hostDoc.createElement('div');
      detailActRow.style.cssText = 'display:none;justify-content:flex-end;gap:6px;';
      const delLocBtn = hostDoc.createElement('button');
      delLocBtn.type = 'button';
      delLocBtn.textContent = '✕ 移除此地标';
      delLocBtn.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,46,85,0.16);color:#ff9eb0;border:1px solid var(--mvu-crimson,#ff2e55);padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11px;touch-action:manipulation;';
      detailActRow.appendChild(delLocBtn);
      detailCard.append(detailText, detailActRow);

      const info = hostDoc.createElement('div');
      info.style.cssText = 'color:var(--mvu-mid,#9ec4ac);font-size:11px;line-height:1.45;';
      const updateInfoText = () => {
        info.textContent = `当前位置: ${atlasState.currentLoc || '尚未记录'} | 已探索地点: ${Object.keys(atlasState.nodes).length} | ${atlasState.lastWbStatus}`;
      };

      let delLocArmedTarget = '';
      let delLocTimer = null;
      const resetDelLocBtn = () => {
        delLocArmedTarget = '';
        clearTimeout(delLocTimer);
        delLocTimer = null;
        if (delLocBtn.isConnected && !delLocBtn.disabled) delLocBtn.textContent = '✕ 移除此地标';
      };

      const renderSelectedDetail = () => {
        if (delLocArmedTarget && delLocArmedTarget !== mapView.selectedLoc) resetDelLocBtn();
        const nd = atlasState.nodes[mapView.selectedLoc];
        if (!nd) {
          resetDelLocBtn();
          detailText.textContent = '点选地图节点查看地标详情（单指拖动 / 双指缩放）';
          detailActRow.style.display = 'none';
          return;
        }
        const bm = BIOME_META[nd.biome] || BIOME_META.landmark;
        const tags = [
          nd.name === atlasState.currentLoc ? '当前所在' : '',
          bm.label,
          nd.danger === 'danger' ? '⚠曾发生战斗' : '',
          nd.syncedToWb ? '已入世界书' : (nd.wbSkippedGeneric ? '通用地名(仅地图显示)' : '待下轮定稿')
        ].filter(Boolean).join(' · ');
        const desc = nd.summary ? `\n地点笔记：${nd.summary}` : '\n地点笔记：（暂无记录）';
        detailText.textContent = `◈ ${nd.name} [${tags}]\n记录时间：${nd.lastTime || nd.firstTime || '未知'}${desc}`;
        detailActRow.style.display = 'flex';
      };
      delLocBtn.addEventListener('click', async () => {
        if (delLocBtn.disabled) return;
        const targetName = mapView.selectedLoc;
        if (!targetName || !atlasState.nodes[targetName]) return;
        if (delLocArmedTarget !== targetName) {
          delLocArmedTarget = targetName;
          delLocBtn.textContent = '⚠ 再点一次确认移除';
          clearTimeout(delLocTimer);
          delLocTimer = setTimeout(resetDelLocBtn, 3000);
          return;
        }
        resetDelLocBtn();
        const snapScope = getChatScopeKey();
        delLocBtn.disabled = true;
        delLocBtn.textContent = '移除中…';
        try {
          delete atlasState.nodes[targetName];
          atlasState.edges = atlasState.edges.filter(e => e.from !== targetName && e.to !== targetName);
          if (atlasState.currentLoc === targetName) atlasState.currentLoc = pickFallbackCurrentLoc();
          mapView.selectedLoc = atlasState.currentLoc || Object.keys(atlasState.nodes)[0] || '';
          wbStructuralDirty = true;
          lastSyncedPayloadSig = '';
          saveState(false, true);
          renderSelectedDetail();
          updateInfoText();
          requestMapDraw(cv);
          await syncWorldbook(false, true);
          if (!isOwner() || getChatScopeKey() !== snapScope) return;
          if (activeAtlasUI && activeAtlasUI.canvas === cv && cv.isConnected) {
            renderSelectedDetail();
            updateInfoText();
          }
          notify('info', `已移除地标「${targetName}」`);
        } finally {
          if (delLocBtn.isConnected) {
            delLocBtn.disabled = false;
            if (!delLocArmedTarget) delLocBtn.textContent = '✕ 移除此地标';
          }
        }
      });

      const zoomBadge = hostDoc.createElement('span');
      zoomBadge.style.cssText = 'color:var(--mvu-mid,#9ec4ac);font-size:11px;font-weight:700;min-width:38px;text-align:center;';
      const syncZoomBadge = () => { zoomBadge.textContent = `${Math.round(mapView.zoom * 100)}%`; };
      syncZoomBadge();
      const dockToggleBtn = mkCtrlBtn(atlasUiPrefs.showFloatingDock ? '📌 独立浮标:开' : '📌 独立浮标:关', () => {
        atlasUiPrefs.showFloatingDock = !atlasUiPrefs.showFloatingDock;
        saveAtlasUiPrefs(atlasUiPrefs);
        syncAtlasDockVisibility();
        dockToggleBtn.textContent = atlasUiPrefs.showFloatingDock ? '📌 独立浮标:开' : '📌 独立浮标:关';
        notify('info', `地图/角色独立悬浮快捷钮：已${atlasUiPrefs.showFloatingDock ? '显示' : '隐藏'}`);
      });
      ctrl.append(
        mkCtrlBtn('＋ 放大', () => { mapView.zoom = Math.min(2.4, +(mapView.zoom * 1.2).toFixed(2)); syncZoomBadge(); requestMapDraw(cv); }),
        zoomBadge,
        mkCtrlBtn('－ 缩小', () => { mapView.zoom = Math.max(0.45, +(mapView.zoom / 1.2).toFixed(2)); syncZoomBadge(); requestMapDraw(cv); }),
        mkCtrlBtn('⌖ 回到当前', () => { centerOnCurrentLoc(); syncZoomBadge(); renderSelectedDetail(); requestMapDraw(cv); notify('info', atlasState.currentLoc ? `已定位：${atlasState.currentLoc}` : '暂无当前位置记录'); }),
        dockToggleBtn
      );

      const activePointers = new Map();
      let dragging = false, moved = false, pinched = false, activePtrId = null, sx0 = 0, sy0 = 0, lx = 0, ly = 0;
      let pinchStartDist = 0, pinchStartZoom = 1.0;
      const getPinchDist = () => {
        const pts = [...activePointers.values()];
        if (pts.length < 2) return 0;
        return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      };
      cv.addEventListener('pointerdown', (e) => {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        if (activePointers.size === 1) {
          dragging = true; moved = false; pinched = false; activePtrId = e.pointerId;
          sx0 = lx = e.clientX; sy0 = ly = e.clientY;
        } else if (activePointers.size === 2) {
          dragging = false; moved = true; pinched = true; activePtrId = null;
          pinchStartDist = Math.max(10, getPinchDist());
          pinchStartZoom = mapView.zoom;
        }
      });
      cv.addEventListener('pointermove', (e) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size >= 2) {
          const dist = getPinchDist();
          if (pinchStartDist > 0 && dist > 0) {
            mapView.zoom = Math.min(2.4, Math.max(0.45, +(pinchStartZoom * (dist / pinchStartDist)).toFixed(2)));
            syncZoomBadge();
            requestMapDraw(cv);
          }
          return;
        }
        if (!dragging || e.pointerId !== activePtrId) return;
        if (!moved && (Math.abs(e.clientX - sx0) > 6 || Math.abs(e.clientY - sy0) > 6)) moved = true;
        if (!moved) return;
        mapView.hasUserPanned = true;
        mapView.camX -= (e.clientX - lx) / mapView.zoom;
        mapView.camY -= (e.clientY - ly) / mapView.zoom;
        lx = e.clientX; ly = e.clientY;
        requestMapDraw(cv);
      });
      const endDrag = (e) => {
        activePointers.delete(e.pointerId);
        try { cv.releasePointerCapture(e.pointerId); } catch (_) {}
        if (activePointers.size === 1) {
          const [[remainId, pt]] = activePointers.entries();
          dragging = true; moved = true; activePtrId = remainId;
          lx = pt.x; ly = pt.y;
          return;
        }
        const wasClick = !pinched && dragging && !moved && e.type === 'pointerup' && e.pointerId === activePtrId;
        dragging = false; activePtrId = null;
        if (activePointers.size === 0) pinched = false;
        if (wasClick) {
          const rect = cv.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const cx = rect.width / 2, cy = rect.height / 2, z = mapView.zoom;
          let best = null, bestDist = 30;
          for (const n of Object.values(atlasState.nodes)) {
            const nx = cx + (n.x * GRID_STEP_X - mapView.camX) * z;
            const ny = cy + (n.y * GRID_STEP_Y - mapView.camY) * z;
            const dist = Math.hypot(px - nx, py - ny);
            if (dist < bestDist) { bestDist = dist; best = n; }
          }
          if (best) {
            mapView.selectedLoc = best.name;
            renderSelectedDetail();
            requestMapDraw(cv);
          }
        }
      };
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', endDrag);
      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        mapView.zoom = Math.min(2.4, Math.max(0.45, +(mapView.zoom * (e.deltaY < 0 ? 1.1 : 0.9)).toFixed(2)));
        syncZoomBadge();
        requestMapDraw(cv);
      }, { passive: false });

      const legendBar = hostDoc.createElement('div');
      legendBar.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;font-size:10.5px;color:var(--mvu-mid,#9ec4ac);padding:2px 2px 0;';
      legendBar.textContent = '图例：● 金点=当前位置  ● 红框=曾交锋  ○ 蓝圈=已选中  ·  单指拖动 / 双指缩放';
      updateInfoText();
      renderSelectedDetail();
      body.append(ctrl, cv, legendBar, detailCard, info);
      box.appendChild(body);
      releaseAtlasCanvas();
      extBackdrop.replaceChildren(box);
      activeAtlasUI = { canvas: cv, renderDetail: renderSelectedDetail, updateInfo: updateInfoText, rosterTabBtn: bRos };
      requestMapDraw(cv);
      return;
    } else {
      activeAtlasUI = null;
      const chars = Object.values(rosterState.chars);
      const pendingKeys = isPlainObj(rosterState.pendingLore) ? Object.keys(rosterState.pendingLore) : [];
      const rosterTip = hostDoc.createElement('div');
      rosterTip.style.cssText = 'background:var(--mvu-panel-alpha,#08150d);border-left:3px solid var(--mvu-gold,#ffcc00);padding:6px 9px;color:var(--mvu-mid,#9ec4ac);font-size:10.5px;line-height:1.5;';
      rosterTip.textContent = '新登场角色将于下轮发消息时定稿写入专属世界书（防止重抽草稿污染）；启用「📌 永久保留」可锁定档案，回档删楼亦不移除。';
      body.appendChild(rosterTip);
      if (!chars.length) {
        const empty = hostDoc.createElement('div');
        empty.style.cssText = 'color:var(--mvu-mid,#9ec4ac);padding:8px;';
        empty.textContent = '暂无已收录角色（当重要人物首次登场并弹出档案卡时会自动收入，也可点击卡片右上角手动存入）';
        body.appendChild(empty);
      }
      for (const c of chars) {
        const card = hostDoc.createElement('div');
        card.style.cssText = `background:var(--mvu-card,#0c1d13);border-left:3px solid ${c.wbLocked ? 'var(--mvu-gold,#ffcc00)' : 'var(--mvu-accent,#00ff66)'};padding:8px;display:flex;flex-direction:column;gap:5px;`;
        const head = hostDoc.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;';
        const title = hostDoc.createElement('b');
        title.style.color = 'var(--mvu-gold-hi,var(--mvu-gold,#ffe97d))';
        const lockBadge = c.wbLocked ? ' · 📌永久保留' : '';
        const syncBadge = c.syncedToWb ? ' · 已入世界书' : ' · 待下轮定稿';
        title.textContent = `【${c.name}】关键词: ${(c.keywords || []).join(', ')}${lockBadge}${syncBadge}`;
        const btnWrap = hostDoc.createElement('div');
        btnWrap.style.cssText = 'display:flex;gap:5px;flex-shrink:0;';
        const lockBtn = hostDoc.createElement('button');
        lockBtn.type = 'button';
        lockBtn.textContent = c.wbLocked ? '🔓 取消保留' : '📌 永久保留';
        lockBtn.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-inset,#08150d);color:var(--mvu-cyan,#38f2ff);border:1px solid var(--mvu-cyan,#38f2ff);padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11px;touch-action:manipulation;';
        lockBtn.addEventListener('click', async () => {
          if (lockBtn.disabled) return;
          const snapScope = getChatScopeKey();
          const willLock = !c.wbLocked;
          lockBtn.disabled = true;
          lockBtn.textContent = '同步中…';
          try {
            if (!willLock) {
              c.wbLocked = false;
              c.wbLockedFloor = null;
            } else {
              const realLatest = await getLatestFloorId();
              if (!isOwner() || getChatScopeKey() !== snapScope) return;
              c.wbLocked = true;
              c.wbLockedFloor = realLatest >= 0 ? realLatest : atlasState.lastFloorId;
            }
            c.syncedToWb = false;
            wbStructuralDirty = true;
            lastSyncedPayloadSig = '';
            saveState(false, true);
            await syncWorldbook(false, true);
            if (!isOwner() || getChatScopeKey() !== snapScope) return;
            if (extOpen && extMode === 'roster') openModal('roster');
            notify('success', willLock ? `已永久保留「${c.name}」并同步世界书` : `已取消「${c.name}」永久保留`);
          } finally {
            if (lockBtn.isConnected) {
              lockBtn.disabled = false;
              lockBtn.textContent = c.wbLocked ? '🔓 取消保留' : '📌 永久保留';
            }
          }
        });
        const delBtn = hostDoc.createElement('button');
        delBtn.type = 'button'; delBtn.textContent = '✕ 移除';
        delBtn.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,46,85,0.16);color:#ff9eb0;border:1px solid var(--mvu-crimson,#ff2e55);padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11px;touch-action:manipulation;';
        let delCharArmed = false;
        let delCharTimer = null;
        delBtn.addEventListener('click', async () => {
          if (delBtn.disabled) return;
          if (!delCharArmed) {
            delCharArmed = true;
            delBtn.textContent = '⚠ 确认移除?';
            clearTimeout(delCharTimer);
            delCharTimer = setTimeout(() => { delCharArmed = false; if (delBtn.isConnected && !delBtn.disabled) delBtn.textContent = '✕ 移除'; }, 3000);
            return;
          }
          clearTimeout(delCharTimer);
          delCharArmed = false;
          const snapScope = getChatScopeKey();
          const removedName = c.name;
          delBtn.disabled = true;
          delBtn.textContent = '移除中…';
          try {
            delete rosterState.chars[removedName];
            wbStructuralDirty = true;
            lastSyncedPayloadSig = '';
            saveState(false, true);
            emitRosterChanged();
            await syncWorldbook(false, true);
            if (!isOwner() || getChatScopeKey() !== snapScope) return;
            if (extOpen && extMode === 'roster') openModal('roster');
            notify('info', `已移除角色「${removedName}」`);
          } finally {
            if (delBtn.isConnected) {
              delBtn.disabled = false;
              delBtn.textContent = '✕ 移除';
            }
          }
        });
        btnWrap.append(lockBtn, delBtn);
        head.append(title, btnWrap);
        const dossierEl = hostDoc.createElement('div');
        dossierEl.style.cssText = 'white-space:pre-wrap;color:var(--mvu-txt,#f4fce8);font-size:11.5px;line-height:1.45;';
        dossierEl.textContent = c.dossier || '';
        card.append(head, dossierEl);
        if (Array.isArray(c.chronicle) && c.chronicle.length > 0) {
          const chrEl = hostDoc.createElement('div');
          chrEl.style.cssText = 'border-top:1px dashed rgba(255,204,0,0.28);padding-top:5px;color:var(--mvu-cyan,#38f2ff);font-size:11px;white-space:pre-wrap;';
          chrEl.textContent = `【近期经历】\n${c.chronicle.map(ev => `- [${ev.time || '近期'}] ${ev.text}`).join('\n')}`;
          card.appendChild(chrEl);
        }
        body.appendChild(card);
      }
      if (pendingKeys.length > 0) {
        const pCard = hostDoc.createElement('div');
        pCard.style.cssText = 'background:var(--mvu-panel-alpha,#08150d);border-left:3px solid var(--mvu-cyan,#38f2ff);padding:8px;color:var(--mvu-mid,#9ec4ac);font-size:11px;white-space:pre-wrap;';
        pCard.textContent = `⏳ 暂存的角色经历（${pendingKeys.join('、')}）—— 待该角色正式建档后自动合并`;
        body.appendChild(pCard);
      }
    }
    box.appendChild(body);
    releaseAtlasCanvas();
    extBackdrop.replaceChildren(box);
    if (prevScrollTop > 0) body.scrollTop = prevScrollTop;
  }

  function stripMdKeyPrefix(s) {
    return String(s || '')
      .replace(/^(?:[-*+]\s+|[•▪▸▶]\s*)+/, '')
      .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*\1\s*([:：])/, '$2$3')
      .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*([:：])\s*\1/, '$2$3')
      .replace(/^([^\s:*：`|\n]{1,12})\s+([:：])/, '$1$2')
      .trim();
  }

  async function saveChar(rawText, options = {}) {
    const snapScope = ensureScopeLoaded();
    const lines = String(rawText || '').split(/\r?\n/).map(s => stripMdKeyPrefix(s.trim())).filter(Boolean);
    let name = '';
    let rawKeywords = '';
    for (const l of lines) {
      let m;
      if (!name && (m = l.match(/^目标[:：]\s*(.+)$/))) {
        const rawTarget = m[1].replace(/\*\*|__|`/g, '').trim();
        const stripped = rawTarget.replace(/\s*[\[【（(][^\]】）)]*[\]】）)]\s*/g, '').trim();
        if (stripped) {
          name = stripped;
        } else {
          const innerParts = [...rawTarget.matchAll(/[\[【（(]([^\]】）)]+)[\]】）)]/g)]
            .map(x => x[1].trim())
            .filter(t => t && !/^(?:友方|敌方|敌对|中立|阵营|NPC|平民)$/i.test(t));
          name = innerParts[0] || rawTarget.replace(/[\[【（(\]】）)]/g, '').trim();
        }
      } else if ((m = l.match(/^触发词[:：]\s*(.+)$/))) {
        rawKeywords = m[1].replace(/\*\*|__|`/g, '').trim();
      }
    }
    if (!name) name = `角色_${Date.now().toString(36).slice(-4)}`;
    const coreName = parseKeyMeta(name).core || name;
    const existingKey = findRosterCharKey(name, false);
    const targetKey = existingKey || coreName;
    const prev = rosterState.chars[targetKey];
    const keywords = cleanCharKeywords(rawKeywords || prev?.keywords || [], targetKey);
    const nextDossier = lines.join('\n');

    const incomingFloor = typeof options.floorId === 'number' ? options.floorId : null;
    const nextBornFloor = prev && typeof prev.bornFloor === 'number'
      ? (incomingFloor !== null ? Math.min(prev.bornFloor, incomingFloor) : prev.bornFloor)
      : incomingFloor;
    const nextWbLocked = Boolean(prev?.wbLocked || options.manual);
    let nextWbLockedFloor = typeof prev?.wbLockedFloor === 'number' ? prev.wbLockedFloor : null;
    if (options.manual) {
      const realLatest = await getLatestFloorId();
      if (!isOwner() || getChatScopeKey() !== snapScope) return { name: targetKey, keywords, synced: false };
      const fallbackCap = realLatest >= 0 ? realLatest : atlasState.lastFloorId;
      const lockCap = incomingFloor !== null ? incomingFloor : fallbackCap;
      nextWbLockedFloor = nextWbLockedFloor !== null ? Math.max(nextWbLockedFloor, lockCap) : lockCap;
    }

    // 自动提取并合并 pendingLore 中暂存的该角色经历（支持精确核心名与唯一简称合并）
    let pendingList = [];
    if (isPlainObj(rosterState.pendingLore)) {
      const otherCores = Object.keys(rosterState.chars)
        .filter(k => k !== targetKey)
        .map(k => parseKeyMeta(k).core);
      for (const pk of Object.keys(rosterState.pendingLore)) {
        const isExact = pk === coreName || pk === targetKey;
        const isUniqueSub = !isExact && coreName.length >= 2 && pk.length >= 2
          && (coreName.includes(pk) || pk.includes(coreName))
          && !otherCores.some(oc => oc && (oc === pk || oc.includes(pk) || pk.includes(oc)));
        if ((isExact || isUniqueSub) && Array.isArray(rosterState.pendingLore[pk])) {
          pendingList = mergeChronicleEntries(pendingList, rosterState.pendingLore[pk]);
          delete rosterState.pendingLore[pk];
        }
      }
    }
    const nextChronicle = mergeChronicleEntries(prev?.chronicle, pendingList);

    const unchanged = Boolean(
      prev &&
      prev.dossier === nextDossier &&
      JSON.stringify(prev.keywords || []) === JSON.stringify(keywords) &&
      prev.bornFloor === nextBornFloor &&
      Boolean(prev.wbLocked) === nextWbLocked &&
      pendingList.length === 0
    );
    if (unchanged && options.skipWbSync) {
      return { name: targetKey, keywords, synced: Boolean(prev.syncedToWb), unchanged: true };
    }

    let nextRevisions = Array.isArray(prev?.revisions) ? prev.revisions.slice() : [];
    if (prev && nextRevisions.length === 0 && typeof prev.bornFloor === 'number' && prev.dossier) {
      nextRevisions.push({ floorId: prev.bornFloor, dossier: prev.dossier, keywords: Array.isArray(prev.keywords) ? prev.keywords.slice() : [] });
    }
    if (incomingFloor !== null) {
      nextRevisions = upsertRevision(nextRevisions, { floorId: incomingFloor, dossier: nextDossier, keywords: keywords.slice() });
    }

    const latestRev = (incomingFloor !== null && nextRevisions.length > 0) ? nextRevisions[nextRevisions.length - 1] : null;
    const activeDossier = latestRev ? latestRev.dossier : nextDossier;
    const activeKeywords = (latestRev && Array.isArray(latestRev.keywords) && latestRev.keywords.length > 0) ? latestRev.keywords : keywords;

    rosterState.chars[targetKey] = {
      name: targetKey,
      keywords: activeKeywords,
      dossier: activeDossier,
      chronicle: nextChronicle,
      revisions: nextRevisions,
      bornFloor: nextBornFloor,
      wbLocked: nextWbLocked,
      wbLockedFloor: nextWbLockedFloor,
      updatedAt: Date.now(),
      syncedToWb: false
    };
    saveState(false, Boolean(options.manual));
    emitRosterChanged();
    if (options.skipWbSync) {
      return { name: targetKey, keywords, synced: false, deferred: true };
    }
    // 使用 forceAll=false：手动存入的角色已置 wbLocked=true 会立刻同步，同时不击穿当前前沿层其他未定稿地标/角色的防剧透保护
    const wbRes = await syncWorldbookDetailed(false, true);
    if (!isOwner() || getChatScopeKey() !== snapScope) return { name: targetKey, keywords, synced: false };
    const curChar = rosterState.chars[targetKey];
    const synced = Boolean(
      curChar?.syncedToWb ||
      (options.manual && curChar?.wbLocked && wbRes?.syncedOk)
    );
    return { name: targetKey, keywords, synced };
  }

  const getRosterNames = () => { ensureScopeLoaded(); return Object.keys(rosterState.chars || {}); };
  const onPageFlush = () => { if (isOwner()) flushLocalSave(); };
  hostWin.addEventListener('pagehide', onPageFlush);
  hostWin.addEventListener('beforeunload', onPageFlush);

  if (typeof eventOn === 'function' && typeof tavern_events !== 'undefined' && tavern_events.CHAT_CHANGED) {
    const evName = tavern_events.CHAT_CHANGED;
    const onChatChanged = () => {
      if (!isOwner()) return;
      flushLocalSave();
      clearTimeout(chatBackupTimer);
      if (extOpen) closeModal();
      loadState(true);
      const targetScope = loadedScopeKey;
      centerOnCurrentLoc();
      emitRosterChanged();
      hydrateFromChatVarsAsync().then(() => {
        if (isOwner() && getChatScopeKey() === targetScope) syncWorldbook(false, true);
      });
    };
    const maybeUnsub = eventOn(evName, onChatChanged);
    unsubs.push(() => {
      try {
        if (typeof maybeUnsub === 'function') maybeUnsub();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, onChatChanged);
      } catch (_) {}
    });
  }

  let hookedCoreRef = null;
  const coreUnsubs = [];
  function clearCoreHooks() {
    while (coreUnsubs.length) { try { coreUnsubs.pop()(); } catch (_) {} }
    hookedCoreRef = null;
  }
  function tryHookCoreBus() {
    const core = hostWin.__MVU_CORE__;
    if (!core?.on || hookedCoreRef === core) return;
    clearCoreHooks();
    hookedCoreRef = core;
    coreUnsubs.push(core.on('floor_pruned', (p) => {
      if (!isOwner() || !p) return;
      pruneGhost(p.maxFloor, Boolean(p.inclusive), p.scope || 'all');
    }));
    coreUnsubs.push(core.on('floor_shifted', (p) => {
      if (!isOwner() || !p) return;
      shiftFloors(p.fromOldFloor, p.delta, p.delStart ?? null);
    }));
    coreUnsubs.push(core.on('floor_stat_recorded', (p) => {
      if (!isOwner() || !p) return;
      recordStat(p.statData, p.floorId, p.isFrontier !== false, p.prevLoc ?? null, Boolean(p.batchMode));
    }));
    coreUnsubs.push(core.on('char_cards_extracted', async (p) => {
      if (!isOwner() || !p || !Array.isArray(p.cards)) return { changed: false };
      let changed = false;
      for (const rawCard of p.cards) {
        const res = await saveChar(rawCard, { skipWbSync: p.skipWbSync !== false, floorId: p.floorId });
        if (res && !res.unchanged) changed = true;
      }
      return { changed };
    }));
    coreUnsubs.push(core.on('lore_emitted', (p) => {
      if (!isOwner() || !p || !Array.isArray(p.events)) return;
      for (const ev of p.events) appendLore(ev.name, ev.text, p.time, p.floorId);
    }));
    coreUnsubs.push(core.on('wb_sync_requested', async (p) => {
      if (!isOwner()) return false;
      return await syncWorldbook(Boolean(p?.forceAll), p?.silent !== false);
    }));
    coreUnsubs.push(core.on('floor_settled', () => {
      if (!isOwner()) return;
      if (extOpen) refreshModalOnDataChange();
    }));
    if (typeof core.registerTerminalAction === 'function') {
      coreUnsubs.push(core.registerTerminalAction('atlas', {
        label: '🗺️ 地图', slot: 'rail', order: 10,
        onClick: () => openModal('atlas')
      }));
      coreUnsubs.push(core.registerTerminalAction('roster', {
        label: '♟ 角色', slot: 'rail', order: 20,
        onClick: () => openModal('roster')
      }));
    }
    if (typeof core.registerRosterProvider === 'function') {
      coreUnsubs.push(core.registerRosterProvider({ getRosterNames, saveChar }));
    }
    if (typeof core.registerBackupKey === 'function') {
      coreUnsubs.push(core.registerBackupKey(ATLAS_UI_PREFS_KEY, {
        label: '地图与角色志偏好 (Atlas)',
        onImport: (_val, meta) => reloadAtlasUiPrefsFromStorage(meta?.ts || 0)
      }));
    }
    clearTimeout(coreDockProbeTimer);
    coreDockProbeTimer = null;
    standaloneDockFallback = false;
    syncAtlasDockVisibility();
    const snapScope = ensureScopeLoaded();
    Promise.resolve().then(async () => {
      if (!hydrationReady) await hydrateFromChatVarsAsync();
      if (!isOwner() || getChatScopeKey() !== snapScope) return;
      if (Object.keys(atlasState.nodes).length === 0 && (await getLatestFloorId()) === 0) {
        const l0Stat = await core.getStat?.(0);
        if (isOwner() && getChatScopeKey() === snapScope && isPlainObj(l0Stat)) {
          recordStat(l0Stat, 0, true);
        }
      }
    }).catch(() => {});
  }
  function onCoreReady() { if (isOwner()) tryHookCoreBus(); }
  function onSuiteConfigImported(ev) {
    if (!isOwner()) return;
    const keys = ev?.detail?.keys;
    if (!Array.isArray(keys) || keys.includes(ATLAS_UI_PREFS_KEY)) {
      reloadAtlasUiPrefsFromStorage(ev?.detail?.ts || 0);
    }
  }
  function onAtlasVisualViewportChange() {
    if (!isOwner()) return;
    syncAtlasViewport();
    clampDockPosition();
  }
  function onAtlasResize() {
    if (!isOwner()) return;
    syncAtlasViewport();
    clampDockPosition();
    if (extOpen && extMode === 'atlas' && activeAtlasUI?.canvas) {
      requestMapDraw(activeAtlasUI.canvas);
    }
  }
  hostWin.addEventListener('mvu:core-ready', onCoreReady);
  hostWin.addEventListener('mvu:suite-config-imported', onSuiteConfigImported);
  hostWin.addEventListener('resize', onAtlasResize);
  hostWin.addEventListener('orientationchange', onAtlasResize);
  if (hostWin.visualViewport) {
    hostWin.visualViewport.addEventListener('resize', onAtlasVisualViewportChange);
    hostWin.visualViewport.addEventListener('scroll', onAtlasVisualViewportChange);
  }

  hostWin.__MVU_MAP_ATLAS__ = {
    version: EXT_VER,
    recordStat,
    pruneGhost,
    shiftFloors,
    appendLore,
    syncWorldbook,
    clearCurrentScope,
    openModal,
    saveChar,
    getRosterNames,
    onFloorSettled: () => { if (extOpen) refreshModalOnDataChange(); }
  };

  hostWin.__MVU_MAP_ATLAS_CLEANUP__ = () => {
    flushLocalSave();
    clearTimeout(chatBackupTimer);
    clearTimeout(coreDockProbeTimer);
    coreDockProbeTimer = null;
    hydratingScope = '';
    hydrationPromise = null;
    standaloneDockFallback = false;
    if (activeDockDragCleanup) activeDockDragCleanup();
    closeModal();
    hostWin.removeEventListener('pagehide', onPageFlush);
    hostWin.removeEventListener('beforeunload', onPageFlush);
    hostWin.removeEventListener('mvu:core-ready', onCoreReady);
    hostWin.removeEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.removeEventListener('resize', onAtlasResize);
    hostWin.removeEventListener('orientationchange', onAtlasResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onAtlasVisualViewportChange);
      hostWin.visualViewport.removeEventListener('scroll', onAtlasVisualViewportChange);
    }
    clearCoreHooks();
    while (unsubs.length) { try { unsubs.pop()(); } catch (_) {} }
    extRoot?.remove();
    extRoot = null; extShadow = null; extBackdrop = null; extDock = null;
  };

  loadState(true);
  const bootScope = loadedScopeKey;
  hydrateFromChatVarsAsync().then(() => {
    if (isOwner() && getChatScopeKey() === bootScope) syncWorldbook(false, true);
  });
  tryHookCoreBus();
  const mountDockReady = () => {
    if (!isOwner()) return;
    ensureAtlasHostMounted();
    if (!hostWin.__MVU_CORE__) {
      clearTimeout(coreDockProbeTimer);
      coreDockProbeTimer = setTimeout(() => {
        coreDockProbeTimer = null;
        if (!isOwner() || hostWin.__MVU_CORE__) return;
        standaloneDockFallback = true;
        syncAtlasDockVisibility();
      }, 1500);
    }
  };
  if (hostDoc.readyState === 'loading') hostDoc.addEventListener('DOMContentLoaded', mountDockReady, { once: true });
  else setTimeout(mountDockReady, 400);
})();
