  /* ==================== 9. 移动端防越界 Shadow DOM UI ==================== */

  let extRoot = null, extShadow = null, extBackdrop = null, extFab = null, statusPill = null, pauseChip = null;
  let modalOpen = false, modalOpenedAt = 0;
  let activeDragCleanup = null;
  let pillHideTimer = null;
  let pillClickHandler = null;
  let standaloneFabFallback = false;
  let coreProbeTimer = null;
  let uiSelectedFloor = -1;
  let uiOverrideHint = '';
  let uiRangeStart = -1;
  let uiPurgeAtlas = false;
  let uiPurgeTags = false;
  let uiActiveSection = 'main';
  let uiShowApiKey = false;
  const uiFoldState = {
    channel: null,      // null 表示自动判定（未测通展开，测通后收起）
    mainAdv: false,
    promptAdv: false,
    promptBuiltin: false
  };

  function showToast(level, msg) {
    if (!extShadow) return false;
    let stack = extShadow.querySelector('.sub-toast-stack');
    if (!stack) {
      stack = el('div', 'sub-toast-stack');
      extShadow.appendChild(stack);
    }
    const safe = ['success', 'warn', 'error', 'info'].includes(level) ? level : 'info';
    const ico = safe === 'success' ? '✓' : (safe === 'error' ? '✕' : (safe === 'warn' ? '⚠' : '⚡'));
    const item = el('div', `sub-toast sub-toast-${safe}`, `${ico} ${msg}`);
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('out');
      setTimeout(() => item.remove(), 180);
    }, safe === 'error' ? 3800 : 2500);
    return true;
  }

  function notify(level, msg) {
    console.log(`[MVU-SubAPI ${level}]`, msg);
    if (modalOpen && showToast(level, msg)) return;
    const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
    if (t && typeof t[level] === 'function') { t[level](`副API编译: ${msg}`); return; }
    showToast(level, msg);
  }

  async function copyTextWithFallback(text, fallbackHostEl = null) {
    const val = String(text ?? '');
    try {
      if (hostWin.navigator?.clipboard?.writeText) {
        await hostWin.navigator.clipboard.writeText(val);
        return { ok: true, method: 'clipboard' };
      }
    } catch (_) {}
    try {
      const ta = hostDoc.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', 'readonly');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;font-size:16px;opacity:0;';
      hostDoc.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, val.length);
      const copied = Boolean(hostDoc.execCommand && hostDoc.execCommand('copy'));
      ta.remove();
      if (copied) return { ok: true, method: 'execCommand' };
    } catch (_) {}
    if (fallbackHostEl && fallbackHostEl.isConnected) {
      let box = fallbackHostEl.querySelector('.sub-copy-fallback');
      if (!box) {
        box = el('textarea', 'ta sub-copy-fallback');
        box.readOnly = true;
        box.style.minHeight = '54px';
        fallbackHostEl.appendChild(box);
      }
      box.value = val;
      box.style.display = 'block';
      box.focus();
      box.select();
    }
    return { ok: false, method: 'manual' };
  }

  function showStatusPill(text, tone = 'working', autoHideMs = 0, onClick = null) {
    if (!ensureMounted() || !statusPill) return;
    clearTimeout(pillHideTimer);
    pillHideTimer = null;
    pillClickHandler = typeof onClick === 'function' ? onClick : null;
    statusPill.className = `sub-pill-bar ${tone}${pillClickHandler ? ' clickable' : ''}`;
    statusPill.textContent = text;
    statusPill.style.display = 'inline-flex';
    if (autoHideMs > 0) {
      pillHideTimer = setTimeout(hideStatusPill, autoHideMs);
    }
  }

  function hideStatusPill() {
    clearTimeout(pillHideTimer);
    pillHideTimer = null;
    pillClickHandler = null;
    if (statusPill) statusPill.style.display = 'none';
  }

  function syncPausedChip() {
    if (!pauseChip) return;
    const show = Boolean(CFG.enabled && CFG.paused && inFlightCount === 0);
    pauseChip.style.display = show ? 'inline-flex' : 'none';
  }

  function applyViewportRect(elNode) {
    if (!elNode) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      elNode.style.top = `${Math.round(vv.offsetTop)}px`;
      elNode.style.left = `${Math.round(vv.offsetLeft)}px`;
      elNode.style.width = `${Math.round(vv.width)}px`;
      elNode.style.height = `${Math.round(vv.height)}px`;
    } else {
      elNode.style.top = '0px';
      elNode.style.left = '0px';
      elNode.style.width = '100vw';
      elNode.style.height = '100dvh';
    }
  }

  function syncBackdropViewport() {
    if (modalOpen && extBackdrop) applyViewportRect(extBackdrop);
    const dryMask = extShadow?.querySelector('.sub-dry-mask');
    if (dryMask) applyViewportRect(dryMask);
  }

  function applyFabPosition() {
    if (!extFab || !extFab.isConnected || extFab.style.display === 'none') return;
    const saved = loadJsonStorage(FAB_POS_KEY, { side: 'right', yRatio: 0.72 });
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    const fw = extFab.offsetWidth || 72;
    const fh = extFab.offsetHeight || 30;
    const side = saved?.side === 'left' ? 'left' : 'right';
    const yRatio = typeof saved?.yRatio === 'number' && Number.isFinite(saved.yRatio)
      ? Math.max(0.06, Math.min(0.92, saved.yRatio))
      : 0.72;
    const left = side === 'left' ? 8 : Math.max(8, Math.round(vw - fw - 8));
    const top = Math.max(12, Math.min(Math.round(vh - fh - 16), Math.round(vh * yRatio)));
    extFab.style.left = `${left}px`;
    extFab.style.top = `${top}px`;
    extFab.style.right = 'auto';
  }

  function syncFabVisibility() {
    if (!extFab) return;
    const show = Boolean(CFG.showFloatingBall || (standaloneFabFallback && !hostWin.__MVU_CORE__));
    extFab.style.display = show ? 'inline-flex' : 'none';
    if (show) {
      extFab.textContent = CFG.enabled ? (CFG.paused ? '⏸ 副API' : '⚡ 副API·开') : '⚡ 副API';
      applyFabPosition();
    }
    syncPausedChip();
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
      const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      fab.style.left = `${Math.min(Math.max(8, ol + dx), Math.max(8, vw - fab.offsetWidth - 8))}px`;
      fab.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, vh - fab.offsetHeight - 16))}px`;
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
        const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
        const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
        const r = fab.getBoundingClientRect();
        const side = (r.left + r.width / 2 < vw / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, vh)));
        saveJsonStorage(FAB_POS_KEY, { side, yRatio });
        applyFabPosition();
      } else {
        openModal();
      }
    };
    fab.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    fab.addEventListener('mousedown', e => start(e.clientX, e.clientY, false));
  }

  function buildCSS() {
    return `
      :host {
        all: initial;
        --bg: var(--mvu-bg, #050d08);
        --panel: var(--mvu-panel-alpha, #08150d);
        --card: var(--mvu-card, #0c1d13);
        --inset: var(--mvu-inset, #030805);
        --gold: var(--mvu-gold, #ffcc00);
        --gold-hi: var(--mvu-gold-hi, var(--mvu-gold, #ffe97d));
        --green: var(--mvu-accent, #00ff66);
        --cyan: var(--mvu-cyan, #38f2ff);
        --crimson: var(--mvu-crimson, #ff2e55);
        --txt: var(--mvu-txt, #f4fce8);
        --mid: var(--mvu-mid, #9ec4ac);
        --border: var(--mvu-border, rgba(0,255,102,0.35));
        --toast-bg: var(--mvu-toast-bg, rgba(5,14,9,0.96));
        font-family: "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace;
        color: var(--txt);
        font-size: 12px;
      }
      *, *::before, *::after { box-sizing: border-box; }
      .sub-fab {
        appearance: none; -webkit-appearance: none; margin: 0;
        position: fixed; z-index: 2147483002;
        display: none; align-items: center; gap: 4px;
        padding: 6px 9px; background: var(--bg); color: var(--cyan);
        border: 1.5px solid var(--cyan); border-radius: 3px;
        font-family: inherit; font-size: 11px; font-weight: 800; line-height: 1;
        white-space: nowrap; cursor: pointer; opacity: 0.78;
        pointer-events: auto; touch-action: none; user-select: none;
        box-shadow: 0 2px 10px rgba(0,0,0,0.45);
      }
      .sub-fab:active { opacity: 1; transform: scale(0.95); }
      .sub-pill-bar {
        position: fixed;
        top: calc(50px + env(safe-area-inset-top, 0px));
        left: 50vw; transform: translateX(-50%);
        z-index: 2147483028;
        display: none; align-items: center; gap: 6px;
        max-width: calc(100vw - 24px);
        padding: 6px 12px; border-radius: 999px;
        background: var(--toast-bg); border: 1.5px solid var(--cyan);
        color: var(--txt); font-size: 11.5px; font-weight: 800;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        box-shadow: 0 4px 16px rgba(0,0,0,0.55);
        pointer-events: auto;
      }
      .sub-pill-bar.ok { border-color: var(--green); color: var(--green); }
      .sub-pill-bar.err { border-color: var(--crimson); color: #ffb3c1; }
      .sub-pill-bar.clickable { cursor: pointer; }
      .sub-pause-chip {
        position: fixed;
        top: calc(50px + env(safe-area-inset-top, 0px));
        right: 10px;
        z-index: 2147483004;
        display: none; align-items: center; gap: 4px;
        padding: 5px 10px; border-radius: 999px;
        background: var(--toast-bg); border: 1.5px solid var(--gold);
        color: var(--gold-hi); font-family: inherit; font-size: 11px; font-weight: 800;
        cursor: pointer; opacity: 0.88; pointer-events: auto; touch-action: manipulation;
        box-shadow: 0 2px 10px rgba(0,0,0,0.5);
      }
      .sub-pause-chip:active { opacity: 1; transform: scale(0.96); }
      .sub-backdrop {
        position: fixed; top: 0; left: 0; width: 100vw; height: 100dvh;
        z-index: 2147483018;
        background: rgba(2,7,4,0.86);
        display: none; align-items: center; justify-content: center;
        padding: calc(8px + env(safe-area-inset-top, 0px)) 8px calc(8px + env(safe-area-inset-bottom, 0px));
        pointer-events: auto; overscroll-behavior: contain;
      }
      .sub-backdrop.open { display: flex; }
      .sub-dlg {
        width: min(calc(100% - 4px), 560px); max-width: 100%;
        height: min(calc(100% - 4px), 680px); max-height: calc(100% - 4px);
        background: var(--bg); border: 1.5px solid var(--cyan);
        display: flex; flex-direction: column; overflow: hidden;
      }
      .sub-hdr {
        flex-shrink: 0; display: flex; justify-content: space-between; align-items: center;
        gap: 6px; padding: 8px 10px; background: var(--panel);
        border-bottom: 1px solid rgba(56,242,255,0.3); font-weight: 800; color: var(--cyan);
        min-width: 0;
      }
      .sub-hdr-left { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }
      .sub-hdr-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .sub-rail {
        flex-shrink: 0; display: flex; background: var(--inset);
        border-bottom: 1px solid rgba(56,242,255,0.2);
      }
      .sub-rbtn {
        flex: 1 1 0; min-width: 0; border: none; background: transparent;
        color: var(--mid); padding: 9px 4px; font-family: inherit; font-size: 11.5px;
        font-weight: 700; white-space: nowrap; cursor: pointer; touch-action: manipulation;
      }
      .sub-rbtn.active { background: var(--cyan); color: #041016; font-weight: 800; }
      .sub-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
        overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
        padding: 10px; display: flex; flex-direction: column; gap: 9px;
      }
      .card {
        background: var(--card); border-left: 3px solid var(--cyan);
        padding: 8px 9px; display: flex; flex-direction: column; gap: 6px;
        min-width: 0; overflow-wrap: anywhere;
      }
      .card.gold { border-left-color: var(--gold); }
      .card.ok { border-left-color: var(--green); }
      .card.warn { border-left-color: var(--gold); background: rgba(255,204,0,0.06); }
      .card.danger { border-left-color: var(--crimson); }
      .card-title { font-weight: 800; color: var(--gold-hi); font-size: 12px; display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
      .step-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 2px; font-size: 10px; font-weight: 800; background: var(--inset); border: 1px solid rgba(255,255,255,0.16); color: var(--mid); }
      .step-pill.ok { border-color: rgba(0,255,102,0.5); color: var(--green); }
      .step-pill.warn { border-color: rgba(255,204,0,0.55); color: var(--gold-hi); }
      .step-pill.err { border-color: rgba(255,46,85,0.55); color: #ff9eb0; }
      .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; min-width: 0; }
      .row-nowrap { display: flex; gap: 6px; align-items: center; min-width: 0; }
      .opt-row {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        padding: 4px 0; border-bottom: 1px dashed rgba(255,255,255,0.07); min-width: 0;
      }
      .opt-row:last-child { border-bottom: none; }
      .opt-info { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-width: 0; }
      .opt-lbl { font-weight: 700; color: var(--txt); font-size: 11.5px; }
      .opt-sub, .sub-note { font-size: 10.5px; color: var(--mid); line-height: 1.48; overflow-wrap: anywhere; }
      .btn {
        appearance: none; min-height: 32px; display: inline-flex; align-items: center; justify-content: center;
        background: var(--panel); color: var(--txt);
        border: 1px solid var(--border); padding: 6px 9px;
        font-family: inherit; font-size: 11.5px; font-weight: 700; line-height: 1.25;
        cursor: pointer; touch-action: manipulation;
        white-space: normal; text-align: center; max-width: 100%; flex-shrink: 0;
      }
      .btn:active:not(:disabled) { transform: scale(0.96); filter: brightness(1.18); }
      .btn:disabled { opacity: 0.5; cursor: default; }
      .btn.on { background: var(--green); color: #050d08; border-color: var(--green); font-weight: 800; }
      .btn.gold { background: var(--gold); color: #050d08; border-color: var(--gold); font-weight: 800; }
      .btn.cyan { background: rgba(56,242,255,0.14); color: var(--cyan); border-color: var(--cyan); }
      .btn.red { background: rgba(255,46,85,0.2); color: #ff9eb0; border-color: var(--crimson); }
      .inp, .sel, .ta {
        width: 100%; max-width: 100%; min-width: 0;
        background: var(--inset); color: var(--txt);
        border: 1px solid var(--border); padding: 6px 8px;
        font-family: inherit; font-size: 16px; line-height: 1.35;
        touch-action: manipulation;
      }
      .sel.compact { width: auto; max-width: 100%; }
      .ta { min-height: 92px; resize: vertical; }
      .sub-dry-ta { min-height: 160px; font-size: 16px; line-height: 1.45; }
      .diag-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 6px; }
      .diag-box { background: var(--inset); border: 1px solid rgba(255,255,255,0.12); padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .diag-box.ok { border-color: rgba(0,255,102,0.42); }
      .diag-box.warn { border-color: rgba(255,204,0,0.52); }
      .diag-top { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-weight: 800; font-size: 11px; }
      .rx-guide-box { background: var(--inset); border: 1px dashed rgba(255,204,0,0.52); border-left: 3px solid var(--gold); padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; }
      .rx-guide-box.subtle { border-color: rgba(56,242,255,0.32); border-left-color: var(--cyan); }
      .ok-txt { color: var(--green); }
      .warn-txt { color: var(--gold-hi); }
      .err-txt { color: #ff9eb0; }
      .fold { background: var(--panel); border: 1px solid rgba(255,255,255,0.08); border-left: 2px solid var(--cyan); padding: 7px 8px; min-width: 0; }
      .fold summary { cursor: pointer; font-weight: 800; color: var(--cyan); font-size: 11.5px; user-select: none; }
      .fold-body { margin-top: 8px; display: flex; flex-direction: column; gap: 7px; min-width: 0; }
      .sub-pre {
        margin: 0; padding: 7px 8px; background: var(--inset);
        border: 1px solid rgba(255,255,255,0.1); color: var(--txt);
        font-family: inherit; font-size: 11px; line-height: 1.45;
        white-space: pre-wrap; word-break: break-word; max-height: 220px; overflow: auto;
      }
      .chk-lbl { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--txt); cursor: pointer; }
      .chk-lbl input { width: 16px; height: 16px; margin: 0; flex-shrink: 0; }
      .sub-dry-mask {
        position: fixed; top: 0; left: 0; width: 100vw; height: 100dvh; z-index: 2147483032;
        background: rgba(2,7,4,0.88); display: flex; align-items: center; justify-content: center;
        padding: calc(10px + env(safe-area-inset-top, 0px)) calc(10px + env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px)) calc(10px + env(safe-area-inset-left, 0px));
        pointer-events: auto; overscroll-behavior: contain;
      }
      .sub-dry-card {
        width: min(calc(100% - 4px), 520px); max-width: 100%; max-height: calc(100% - 4px);
        overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
        background: var(--bg); border: 1.5px solid var(--gold); padding: 10px;
        display: flex; flex-direction: column; gap: 8px;
      }
      .sub-dry-head { font-weight: 800; color: var(--gold-hi); font-size: 12px; }
      .sub-toast-stack {
        position: fixed; top: calc(88px + env(safe-area-inset-top, 0px));
        left: 50vw; transform: translateX(-50%); z-index: 2147483036;
        display: flex; flex-direction: column; gap: 6px;
        width: min(calc(100vw - 24px), 380px); pointer-events: none;
      }
      .sub-toast {
        pointer-events: auto; background: var(--toast-bg);
        border: 1.5px solid var(--gold); border-left-width: 4px;
        padding: 8px 11px; font-size: 11.5px; font-weight: 700;
        box-shadow: 0 4px 16px rgba(0,0,0,0.65); overflow-wrap: anywhere;
      }
      .sub-toast-success { border-color: var(--green); }
      .sub-toast-warn { border-color: var(--gold); color: var(--gold-hi); }
      .sub-toast-error { border-color: var(--crimson); color: #ffb3c1; }
      .sub-toast-info { border-color: var(--cyan); }
      .sub-toast.out { opacity: 0; transition: opacity 0.16s ease; }
    `;
  }

  function ensureMounted() {
    if (!hostDoc.body) return false;
    if (extRoot && extRoot.isConnected) { syncFabVisibility(); return true; }
    if (activeDragCleanup) activeDragCleanup();
    hostDoc.getElementById(EXT_ROOT_ID)?.remove();
    extRoot = hostDoc.createElement('div');
    extRoot.id = EXT_ROOT_ID;
    extRoot.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    extShadow = extRoot.attachShadow({ mode: 'open' });

    const st = el('style', null, buildCSS());
    extFab = el('button', 'sub-fab', '⚡ 副API');
    extFab.type = 'button';
    bindFabDrag(extFab);

    statusPill = el('div', 'sub-pill-bar', '');
    statusPill.addEventListener('click', () => {
      if (typeof pillClickHandler === 'function') {
        const fn = pillClickHandler;
        fn();
      }
    });

    pauseChip = el('button', 'sub-pause-chip', '⏸ 副AI已暂停 · 点此恢复');
    pauseChip.type = 'button';
    pauseChip.addEventListener('click', () => {
      CFG.paused = false;
      saveConfig(true);
      syncFabVisibility();
      syncCoreTerminalAction();
      if (modalOpen) renderModal();
      notify('success', '已恢复副 AI 自动记账');
    });

    extBackdrop = el('div', 'sub-backdrop');
    extBackdrop.addEventListener('click', (e) => {
      if (Date.now() - modalOpenedAt < 350) return;
      if (e.target === extBackdrop) closeModal();
    });

    extShadow.append(st, extFab, statusPill, pauseChip, extBackdrop);
    hostDoc.body.appendChild(extRoot);
    syncFabVisibility();
    syncBackdropViewport();
    return true;
  }

  function bindTwoStepBtn(btn, normalTxt, confirmTxtOrFn, actionFn, timeoutMs = 3200) {
    let armed = false, timer = null;
    const reset = () => {
      armed = false; clearTimeout(timer); timer = null;
      if (btn.isConnected && !btn.disabled) { btn.textContent = normalTxt; btn.classList.remove('red'); }
    };
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      if (!armed) {
        armed = true;
        btn.textContent = typeof confirmTxtOrFn === 'function' ? confirmTxtOrFn() : confirmTxtOrFn;
        btn.classList.add('red');
        clearTimeout(timer);
        timer = setTimeout(reset, timeoutMs);
        return;
      }
      reset();
      await actionFn();
    });
  }

  function createPersistentFold(stateKey, summaryText, defaultOpen = false) {
    const det = el('details', 'fold');
    const isOpen = uiFoldState[stateKey] === null || uiFoldState[stateKey] === undefined
      ? Boolean(defaultOpen)
      : Boolean(uiFoldState[stateKey]);
    if (isOpen) det.open = true;
    det.addEventListener('toggle', () => { uiFoldState[stateKey] = det.open; });
    det.appendChild(el('summary', null, summaryText));
    return det;
  }

  function closeModal() {
    saveConfig(true);
    modalOpen = false;
    if (extBackdrop) extBackdrop.classList.remove('open');
  }

  async function openModal(section = null) {
    if (!ensureMounted()) return;
    if (section) uiActiveSection = section;
    modalOpen = true;
    modalOpenedAt = Date.now();
    syncBackdropViewport();
    extBackdrop.classList.add('open');
    await scanWorldbooksReadOnly();
    const metaList = await getAiFloorMetaList(60);
    lastAiFloorMetaList = metaList;
    const ids = metaList.map(x => x.floorId);
    if (ids.length > 0 && (uiSelectedFloor < 1 || !ids.includes(uiSelectedFloor))) {
      uiSelectedFloor = ids[0];
    }
    if (ids.length > 0 && (uiRangeStart < 1 || !ids.includes(uiRangeStart))) {
      uiRangeStart = ids[Math.min(ids.length - 1, 4)];
    }
    renderModal(metaList);
  }

  function renderModal(cachedMetaList = null) {
    if (!modalOpen || !extBackdrop) return;
    if (Array.isArray(cachedMetaList)) lastAiFloorMetaList = cachedMetaList;
    const prevBody = extBackdrop.querySelector('.sub-body');
    const prevScroll = prevBody ? prevBody.scrollTop : 0;

    const dlg = el('div', 'sub-dlg');
    const hdr = el('div', 'sub-hdr');
    const hdrLeft = el('div', 'sub-hdr-left');
    if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') {
      const bBack = el('button', 'btn gold', '← 返回中枢');
      bBack.type = 'button';
      bBack.addEventListener('click', () => { closeModal(); hostWin.__MVU_CORE__?.openTerminal?.('back'); });
      hdrLeft.appendChild(bBack);
    }
    hdrLeft.appendChild(el('span', 'sub-hdr-title', `⚡ 副API编译 v${EXT_VER}`));
    const bClose = el('button', 'btn red', '✕ 关闭');
    bClose.type = 'button';
    bClose.addEventListener('click', closeModal);
    hdr.append(hdrLeft, bClose);
    dlg.appendChild(hdr);

    const rail = el('div', 'sub-rail');
    [
      ['main', '⚡ 配置总览'],
      ['ops', '🔁 重编清理'],
      ['prompts', '📝 提示词'],
      ['logs', `📜 记录(${blackboxLogs.length})`]
    ].forEach(([id, lbl]) => {
      const b = el('button', `sub-rbtn${uiActiveSection === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', async () => {
        saveConfig(true);
        uiActiveSection = id;
        if (id === 'ops') {
          const list = await getAiFloorMetaList(60);
          renderModal(list);
        } else {
          renderModal();
        }
      });
      rail.appendChild(b);
    });
    dlg.appendChild(rail);

    const body = el('div', 'sub-body');

    if (uiActiveSection === 'main') {
      renderMainTab(body);
    } else if (uiActiveSection === 'ops') {
      renderOpsTab(body, lastAiFloorMetaList);
    } else if (uiActiveSection === 'prompts') {
      renderPromptsTab(body);
    } else {
      renderLogsTab(body);
    }

    dlg.appendChild(body);
    extBackdrop.replaceChildren(dlg);
    if (prevScroll > 0) body.scrollTop = prevScroll;
  }

  function renderMainTab(body) {
    const scan = lastWbScan || { hasDslCore: false, matchedDomains: [], conflicts: [], dualManagedBooks: [] };
    const rxScan = lastRegexScan || { readable: false, d2Enabled: null, d0Enabled: null, dualAligned: null };
    const hasCore = Boolean(hostWin.__MVU_CORE__);
    const chanReady = isChannelReadySync();
    const chanTestedOk = lastTestStatus.ok === true;
    const wbClean = scan.conflicts.length === 0;

    const addToggle = (box, key, lbl, sub, onChg = null) => {
      const row = el('div', 'opt-row');
      const info = el('div', 'opt-info', null, [el('span', 'opt-lbl', lbl), el('span', 'opt-sub', sub)]);
      const b = el('button', `btn${CFG[key] ? ' on' : ''}`, CFG[key] ? '● 开启' : '○ 关闭');
      b.type = 'button';
      b.addEventListener('click', () => {
        const nextVal = !CFG[key];
        CFG[key] = nextVal;
        saveConfig(true);
        if (typeof onChg === 'function') onChg(nextVal);
        renderModal();
        notify('info', `${lbl}：已${nextVal ? '开启' : '关闭'}`);
      });
      row.append(info, b);
      box.appendChild(row);
    };

    /* ---- Step 1：独立副 API 渠道（测通后可折叠为绿灯摘要） ---- */
    const step1Card = el('div', `card ${chanTestedOk ? 'ok' : (chanReady ? '' : 'warn')}`);
    const step1Title = el('div', 'card-title');
    const step1BadgeTxt = chanTestedOk
      ? `● 畅通 (${lastTestStatus.text})`
      : (lastTestStatus.ok === false
        ? '✕ 连接异常'
        : (CFG.channelMode === 'tavern_profile' ? '● 复用酒馆连接' : (chanReady ? '○ 待测通' : '⚠ 未填配置')));
    const step1BadgeCls = chanTestedOk ? 'ok' : (lastTestStatus.ok === false ? 'err' : (CFG.channelMode === 'tavern_profile' ? 'ok' : 'warn'));
    step1Title.append(
      el('span', null, '① 独立副 API 渠道（零改动主 API）'),
      el('span', `step-pill ${step1BadgeCls}`, step1BadgeTxt)
    );
    step1Card.appendChild(step1Title);

    const defaultChanOpen = !chanTestedOk && CFG.channelMode !== 'tavern_profile';
    const chanSummaryTxt = CFG.channelMode === 'tavern_profile'
      ? '渠道摘要：复用酒馆当前预设（点击展开切换）'
      : `渠道摘要：${CFG.model || '未填模型'} · ${CFG.channelMode === 'direct_fetch' ? '浏览器直连' : '酒馆后端转发'}（点击展开修改）`;
    const chanFold = createPersistentFold('channel', chanSummaryTxt, defaultChanOpen);
    const chanBody = el('div', 'fold-body');

    const modeSel = el('select', 'sel');
    [
      ['tavern_proxy', '酒馆后端转发（手机推荐 · 零跨域 CORS）'],
      ['direct_fetch', '浏览器直连 OpenAI 兼容（极速 · 需接口允许跨域）'],
      ['tavern_profile', '复用酒馆当前 API 连接（免填 Key · 走 quiet 请求）']
    ].forEach(([v, lbl]) => {
      const o = el('option', null, lbl); o.value = v;
      if (CFG.channelMode === v) o.selected = true;
      modeSel.appendChild(o);
    });
    modeSel.addEventListener('change', () => {
      CFG.channelMode = modeSel.value;
      saveConfig(true);
      uiFoldState.channel = true;
      renderModal();
    });
    chanBody.appendChild(modeSel);

    if (CFG.channelMode !== 'tavern_profile') {
      if (CFG.channelMode === 'tavern_proxy') {
        const srcRow = el('div', 'opt-row');
        srcRow.appendChild(el('div', 'opt-info', null, [el('span', 'opt-lbl', '接口协议类型'), el('span', 'opt-sub', '绝大多数中转站/DeepSeek/硅基流动选 openai')]));
        const srcSel = el('select', 'sel compact');
        [['openai', 'OpenAI 兼容'], ['claude', 'Claude'], ['makersuite', 'Google AI Studio'], ['custom', 'Custom']].forEach(([v, l]) => {
          const o = el('option', null, l); o.value = v;
          if (CFG.apiSource === v) o.selected = true;
          srcSel.appendChild(o);
        });
        srcSel.addEventListener('change', () => { CFG.apiSource = srcSel.value; saveConfig(true); });
        srcRow.appendChild(srcSel);
        chanBody.appendChild(srcRow);
      }

      const urlInp = el('input', 'inp');
      urlInp.placeholder = '接口地址，例如 https://api.openai.com/v1';
      urlInp.value = CFG.apiUrl || '';
      urlInp.addEventListener('input', () => { CFG.apiUrl = urlInp.value.trim(); saveConfig(false); });
      urlInp.addEventListener('change', () => { CFG.apiUrl = urlInp.value.trim(); saveConfig(true); });

      const keyWrap = el('div', 'row-nowrap');
      const keyInp = el('input', 'inp');
      keyInp.type = uiShowApiKey ? 'text' : 'password';
      keyInp.style.flex = '1';
      keyInp.placeholder = 'API Key（仅存于本机浏览器 localStorage）';
      keyInp.value = CFG.apiKey || '';
      keyInp.addEventListener('input', () => { CFG.apiKey = keyInp.value.trim(); saveConfig(false); });
      keyInp.addEventListener('change', () => { CFG.apiKey = keyInp.value.trim(); saveConfig(true); });
      const keyVisBtn = el('button', 'btn', uiShowApiKey ? '🙈 隐藏' : '👁 显示');
      keyVisBtn.type = 'button';
      keyVisBtn.addEventListener('click', () => {
        uiShowApiKey = !uiShowApiKey;
        keyInp.type = uiShowApiKey ? 'text' : 'password';
        keyVisBtn.textContent = uiShowApiKey ? '🙈 隐藏' : '👁 显示';
      });
      keyWrap.append(keyInp, keyVisBtn);

      const modInp = el('input', 'inp');
      modInp.placeholder = '副模型名，例如 gemini-2.5-flash / deepseek-chat';
      modInp.value = CFG.model || '';
      modInp.addEventListener('input', () => { CFG.model = modInp.value.trim(); saveConfig(false); });
      modInp.addEventListener('change', () => { CFG.model = modInp.value.trim(); saveConfig(true); });

      chanBody.append(
        el('div', 'sub-note', '接口地址 (Base URL)'), urlInp,
        el('div', 'sub-note', 'API Key'), keyWrap,
        el('div', 'sub-note', '副模型名称 (Model)'), modInp
      );
    }

    const testRow = el('div', 'row');
    const bTest = el('button', 'btn cyan', '⚡ 测试渠道连通性');
    bTest.type = 'button';
    bTest.addEventListener('click', async () => {
      saveConfig(true);
      bTest.disabled = true; bTest.textContent = '探测中…';
      const t0 = Date.now();
      try {
        const res = await callSubApiRaw([
          { role: 'system', content: 'You are a connection probe. Reply strictly with <UpdateVariable></UpdateVariable>.' },
          { role: 'user', content: 'ping' }
        ]);
        const ms = ((Date.now() - t0) / 1000).toFixed(2);
        const okTag = /UpdateVariable/i.test(res.text);
        lastTestStatus = { ok: true, text: `${ms}s${okTag ? ' · 标签合规' : ''}` };
        uiFoldState.channel = false;
        notify('success', `副 API 连通成功，耗时 ${ms}s`);
      } catch (err) {
        const reason = diagnoseNetworkError(err, CFG.channelMode);
        lastTestStatus = { ok: false, text: reason };
        uiFoldState.channel = true;
        notify('error', reason);
      } finally {
        if (bTest.isConnected) { bTest.disabled = false; bTest.textContent = '⚡ 测试渠道连通性'; }
        if (modalOpen) renderModal();
      }
    });
    testRow.appendChild(bTest);
    chanBody.appendChild(testRow);
    chanFold.appendChild(chanBody);
    step1Card.appendChild(chanFold);
    body.appendChild(step1Card);

    /* ---- Step 2：双模世界书与正则核对 ---- */
    const step2AllOk = hasCore && wbClean && (rxScan.readable ? rxScan.dualAligned : true);
    const step2Card = el('div', `card ${step2AllOk ? 'ok' : 'warn'}`);
    const step2Title = el('div', 'card-title');
    step2Title.append(
      el('span', null, '② 双模防冲突体检（世界书 + 原生正则）'),
      el('span', `step-pill ${wbClean ? 'ok' : 'warn'}`, wbClean ? '● 世界书干净' : `⚠ ${scan.conflicts.length}条法典仍开着`)
    );
    step2Card.appendChild(step2Title);

    const grid = el('div', 'diag-grid');
    const addDiag = (title, ok, badge, sub) => {
      const d = el('div', `diag-box ${ok ? 'ok' : 'warn'}`);
      d.append(
        el('div', 'diag-top', null, [el('span', null, title), el('span', ok ? 'ok-txt' : 'warn-txt', badge)]),
        el('div', 'sub-note', sub)
      );
      grid.appendChild(d);
    };
    addDiag('核心引擎', hasCore, hasCore ? '● 已连接' : '○ 未连接', hasCore ? `v${hostWin.__MVU_CORE__.version}` : '请确认已启用 MVU 核心引擎');
    addDiag('世界书法典', scan.hasDslCore, scan.hasDslCore ? '● 已随动' : '○ 兜底',
      scan.hasDslCore ? `已命中：${scan.matchedDomains.join(' + ')}` : (CFG.useFallbackDsl ? '自动使用内置微型兜底法典' : '未检测到 [MVU_DSL_CORE]'));
    addDiag('主AI隔离', wbClean, wbClean ? '● 干净' : `⚠ ${scan.conflicts.length}条开着`,
      wbClean ? '主 AI 不再看到旧代码法典' : '主 AI 仍在看旧代码法典，易重复记账');
    if (rxScan.readable) {
      addDiag('原生正则', Boolean(rxScan.dualAligned), rxScan.dualAligned ? '● 已对齐' : '⚠ 待切换',
        `D2+:${rxScan.d2Enabled ? '开' : '关'} ｜ D0+:${rxScan.d0Enabled ? '开' : '关'}（双模需 关D2+/开D0+）`);
    } else {
      addDiag('原生正则', true, 'ℹ 手动核对', '双模请在酒馆正则：关 D2+、开 D0+');
    }
    step2Card.appendChild(grid);

    if (!rxScan.readable || !rxScan.dualAligned) {
      const rxNeedAction = Boolean(rxScan.readable && !rxScan.dualAligned);
      const rxBox = el('div', `rx-guide-box${rxNeedAction ? '' : ' subtle'}`);
      const d2StatusTxt = rxScan.readable ? (rxScan.d2Enabled ? '（当前:开 → 请关闭）' : '（当前:关 ✓）') : '（请关闭）';
      const d0StatusTxt = rxScan.readable ? (rxScan.d0Enabled ? '（当前:开 ✓）' : '（当前:关 → 请开启）') : '（请开启）';
      rxBox.append(
        el('div', 'opt-lbl', rxNeedAction ? '⚠ 双模原生正则尚未对齐（请去酒馆「正则」面板切换以下 2 条）' : 'ℹ 双模原生正则快速核对（酒馆「正则」面板）'),
        el('div', 'sub-note', `1) 关：剥离历史变量 (D2+·单模开/双模关) ${d2StatusTxt}`),
        el('div', 'sub-note', `2) 开：双模提示词去噪 · 剥离全部变量 (D0+·双模开) ${d0StatusTxt}`)
      );
      const copySearchKey = async (kw, lbl) => {
        const res = await copyTextWithFallback(kw, rxBox);
        if (res.ok) {
          notify('success', `已复制「${kw}」，请粘贴到酒馆正则搜索框即可定位 ${lbl}`);
        } else {
          notify('warn', `当前非 HTTPS 环境不支持自动复制，已在下方展开并全选「${kw}」请长按复制`);
        }
      };
      const rxRow = el('div', 'row');
      const bCopyD2 = el('button', 'btn', '📋 复制 D2+ 搜索词');
      bCopyD2.type = 'button';
      bCopyD2.addEventListener('click', () => copySearchKey('剥离历史变量', 'D2+ 规则'));
      const bCopyD0 = el('button', 'btn cyan', '📋 复制 D0+ 搜索词');
      bCopyD0.type = 'button';
      bCopyD0.addEventListener('click', () => copySearchKey('剥离全部变量', 'D0+ 规则'));
      rxRow.append(bCopyD2, bCopyD0);
      rxBox.appendChild(rxRow);
      step2Card.appendChild(rxBox);
    }

    if (scan.dualManagedBooks.length > 0) {
      const bookTxt = scan.dualManagedBooks.join('、');
      step2Card.appendChild(el('div', 'sub-note',
        scan.conflicts.length > 0
          ? `⚠ 《${bookTxt}》仍有 ${scan.conflicts.length} 条主 AI 代码法典开启；点击下方辅助一键关灯（注意：同步影响绑定该世界书的其他对话）。`
          : `✓ 《${bookTxt}》世界书已对齐双模。请确认酒馆正则面板已「关」[剥离历史变量 D2+]、「开」[双模剥离全部变量 D0+]。`
      ));
      const wbRow = el('div', 'row');
      const bToDual = el('button', 'btn gold', '⚡ 一键关灯切双模');
      bToDual.type = 'button';
      bindTwoStepBtn(bToDual, '⚡ 一键关灯切双模', `⚠ 确认修改《${bookTxt.slice(0, 12)}》?`, () => alignWorldbookForMode(true));
      const bToSingle = el('button', 'btn', '↩ 恢复单模开关');
      bToSingle.type = 'button';
      bindTwoStepBtn(bToSingle, '↩ 恢复单模开关', '⚠ 确认恢复单模开关?', () => alignWorldbookForMode(false));
      const bRescan = el('button', 'btn cyan', '↻ 重新体检');
      bRescan.type = 'button';
      bRescan.addEventListener('click', async () => { await scanWorldbooksReadOnly(); renderModal(); notify('info', '世界书与正则体检已刷新'); });
      wbRow.append(bToDual, bToSingle, bRescan);
      step2Card.appendChild(wbRow);
    } else {
      const wbRow = el('div', 'row');
      const bRescan = el('button', 'btn cyan', '↻ 重新体检');
      bRescan.type = 'button';
      bRescan.addEventListener('click', async () => { await scanWorldbooksReadOnly(); renderModal(); notify('info', '世界书与正则体检已刷新'); });
      wbRow.appendChild(bRescan);
      step2Card.appendChild(wbRow);
    }
    body.appendChild(step2Card);

    /* ---- Step 3：启用双模记账与高频操作 ---- */
    const step3Card = el('div', 'card gold');
    const step3Title = el('div', 'card-title');
    step3Title.append(
      el('span', null, '③ 开启副 AI 自动记账与快捷控制'),
      el('span', `step-pill ${CFG.enabled ? (CFG.paused ? 'warn' : 'ok') : ''}`, CFG.enabled ? (CFG.paused ? '⏸ 已暂停' : '● 运行中') : '○ 未开启')
    );
    step3Card.appendChild(step3Title);

    addToggle(step3Card, 'enabled', '副 AI 自动记账（双模总开关）', '开启后主 AI 专心写故事，副 AI 后台默默编译变量并回写落盘', (nextVal) => {
      syncFabVisibility();
      syncCoreTerminalAction();
      if (nextVal) {
        if (!isChannelReadySync()) {
          notify('warn', '已开启总开关，但尚未填全副 API 地址/模型，请先在步骤 ① 补全并测通');
        } else if (scan.conflicts.length > 0) {
          notify('warn', `已开启总开关，但世界书仍有 ${scan.conflicts.length} 条主 AI 代码法典未关，建议在步骤 ② 点「一键关灯切双模」`);
        }
      }
    });
    addToggle(step3Card, 'paused', '⏸ 临时暂停自动记账（连抽 Swipe 省钱）', '挑文风时开启不扣副 API 费用（屏幕右上角会挂恢复胶囊），挑中后点下方「重编最新楼」一次结算', () => {
      syncFabVisibility();
      syncCoreTerminalAction();
    });

    const fastRow = el('div', 'row');
    const bNow = el('button', 'btn gold', '⚡ 重编最新楼');
    bNow.type = 'button';
    bNow.disabled = batchRunning;
    bNow.addEventListener('click', async () => {
      const list = await getAiFloorList(5);
      if (!list.length) return notify('warn', '当前对话暂无 AI 楼层');
      enqueueCompile(() => compileFloorCore(list[0], { manual: true, forceOverwrite: true, token: sessionToken }));
    });
    const bBackfill = el('button', 'btn cyan', '🔍 一键补漏(近20楼)');
    bBackfill.type = 'button';
    bBackfill.disabled = batchRunning;
    bBackfill.addEventListener('click', () => backfillMissingFloors(20));
    fastRow.append(bNow, bBackfill);
    if (batchRunning) {
      const bStop = el('button', 'btn red', '⏹ 中止批量');
      bStop.type = 'button';
      bStop.addEventListener('click', () => { batchAbortFlag = true; activeAbortCtrl?.abort('user_stop'); });
      fastRow.appendChild(bStop);
    }
    step3Card.appendChild(fastRow);

    const adv = createPersistentFold('mainAdv', '⚙️ 编译参数、回看窗口与浮标选项', false);
    const advBody = el('div', 'fold-body');

    const addNumRow = (key, lbl, sub, min, max, step = 1) => {
      const row = el('div', 'opt-row');
      row.appendChild(el('div', 'opt-info', null, [el('span', 'opt-lbl', lbl), el('span', 'opt-sub', sub)]));
      const inp = el('input', 'inp');
      inp.type = 'number'; inp.min = String(min); inp.max = String(max); inp.step = String(step);
      inp.style.width = '86px'; inp.style.flexShrink = '0';
      inp.value = String(CFG[key]);
      inp.addEventListener('change', () => {
        const n = Number(inp.value);
        if (Number.isFinite(n)) {
          CFG[key] = Math.max(min, Math.min(max, n));
          inp.value = String(CFG[key]);
          saveConfig(true);
        }
      });
      row.appendChild(inp);
      advBody.appendChild(row);
    };

    addNumRow('lookbackTurns', '回看前文轮数 (0~3)', '默认 0 最省钱吃缓存；意识流卡常跨轮结算可调 1~2', 0, 3, 1);
    addNumRow('temperature', '编译温度 (0~1)', '推荐 0 保证确定性输出', 0, 1, 0.1);
    addNumRow('maxTokens', '最大输出 Token', '常规 1024；带内置思考链的小模型建议 2048', 256, 8192, 128);
    addNumRow('timeoutSec', '超时上限 (秒)', '网络较慢或思考模型可调至 45~60 秒', 10, 180, 5);
    addToggle(advBody, 'dryRunConfirm', '🧪 预演确认模式（支持原地微调）', '编译完先弹窗核对与编辑代码，点确认才写入楼层');
    addToggle(advBody, 'silentOnNonMvu', '非 MVU 纯叙事卡自动静默跳过', '未启用账本且未绑 MVU 世界书时绝不消耗副 API 费用');
    addToggle(advBody, 'includeGlobalWb', '扫描全局世界书（默认关防串题材）', '仅当你的 MVU 规则书放在全局世界书时开启', () => { scanWorldbooksReadOnly().catch(() => {}); });
    addToggle(advBody, 'showFloatingBall', '屏幕显示「⚡ 副API」独立浮标', '平时已集成在「⚙️ 总控」顶部，按需开启独立浮标', () => syncFabVisibility());

    adv.appendChild(advBody);
    step3Card.appendChild(adv);
    body.appendChild(step3Card);
  }

  function renderOpsTab(body, metaListArg) {
    const metaList = Array.isArray(metaListArg) ? metaListArg : [];
    const fmtFloorOpt = (item, idx) => {
      const latestTag = idx === 0 ? '(最新)' : '';
      const statusTag = item.hasTag ? '✓已编' : '⚠缺变量';
      return `第${item.floorId}楼${latestTag} [${statusTag}] · ${item.preview}`;
    };

    const c1 = el('div', 'card gold');
    c1.appendChild(el('div', 'card-title', '🔁 单楼重编与自然语言纠偏'));
    c1.appendChild(el('div', 'sub-note', '手改了某楼正文，或副 AI 漏算某件物品时使用。重编历史中间楼后，核心引擎会自动顺延重算后续全部楼层。'));

    const fSel = el('select', 'sel');
    if (metaList.length === 0) {
      fSel.appendChild(el('option', null, '（当前对话暂无可编译 AI 楼层）'));
    } else {
      metaList.forEach((item, idx) => {
        const o = el('option', null, fmtFloorOpt(item, idx));
        o.value = String(item.floorId);
        if (item.floorId === uiSelectedFloor) o.selected = true;
        fSel.appendChild(o);
      });
    }
    fSel.addEventListener('change', () => { uiSelectedFloor = Number(fSel.value); });

    const hintRow = el('div', 'row-nowrap');
    const hintInp = el('input', 'inp');
    hintInp.style.flex = '1';
    hintInp.placeholder = '可选纠偏口令（例：少扣1瓶红药，且林默已离场）';
    hintInp.value = uiOverrideHint;
    hintInp.addEventListener('input', () => { uiOverrideHint = hintInp.value; });
    const bClearHint = el('button', 'btn', '✕');
    bClearHint.type = 'button';
    bClearHint.title = '清空纠偏口令';
    bClearHint.addEventListener('click', () => { uiOverrideHint = ''; hintInp.value = ''; });
    hintRow.append(hintInp, bClearHint);

    const r1 = el('div', 'row');
    const bRecompile = el('button', 'btn gold', '⚡ 重编此楼');
    bRecompile.type = 'button';
    bRecompile.disabled = batchRunning || metaList.length === 0;
    bRecompile.addEventListener('click', () => {
      const target = uiSelectedFloor > 0 ? uiSelectedFloor : metaList[0].floorId;
      const hint = uiOverrideHint.trim();
      enqueueCompile(() => compileFloorCore(target, {
        manual: true,
        forceOverwrite: true,
        overrideHint: hint,
        clearHintOnSuccess: true,
        token: sessionToken
      }));
    });

    const bWithdraw = el('button', 'btn red', '↩ 撤回此楼变量');
    bWithdraw.type = 'button';
    bWithdraw.disabled = batchRunning || metaList.length === 0;
    bindTwoStepBtn(bWithdraw, '↩ 撤回此楼变量', () => `⚠ 确认移除第 ${uiSelectedFloor > 0 ? uiSelectedFloor : metaList[0].floorId} 楼变量?`, () => {
      const target = uiSelectedFloor > 0 ? uiSelectedFloor : metaList[0].floorId;
      return withdrawFloorVariables(target);
    });
    r1.append(bRecompile, bWithdraw);
    c1.append(fSel, hintRow, r1);
    body.appendChild(c1);

    const c2 = el('div', 'card');
    c2.appendChild(el('div', 'card-title', '📦 串行补漏与区间重编'));
    c2.appendChild(el('div', 'sub-note', '严格从早到晚逐楼等待核心落盘后再编下一楼，确保数值链条严丝合缝。'));
    const r2 = el('div', 'row');
    const bMiss20 = el('button', 'btn cyan', '🔍 补漏近 20 楼');
    bMiss20.type = 'button'; bMiss20.disabled = batchRunning;
    bMiss20.addEventListener('click', () => backfillMissingFloors(20));

    const bMiss50 = el('button', 'btn', '🔍 补漏近 50 楼');
    bMiss50.type = 'button'; bMiss50.disabled = batchRunning;
    bMiss50.addEventListener('click', () => backfillMissingFloors(50));
    r2.append(bMiss20, bMiss50);

    const rangeSel = el('select', 'sel');
    if (metaList.length === 0) {
      rangeSel.appendChild(el('option', null, '（无可重编楼层）'));
    } else {
      const ascList = metaList.slice().reverse();
      ascList.forEach((item) => {
        const idxDesc = metaList.indexOf(item);
        const o = el('option', null, `从 ${fmtFloorOpt(item, idxDesc)} 起`);
        o.value = String(item.floorId);
        if (item.floorId === uiRangeStart) o.selected = true;
        rangeSel.appendChild(o);
      });
    }
    rangeSel.addEventListener('change', () => { uiRangeStart = Number(rangeSel.value); });

    const rRange = el('div', 'row');
    const bRange = el('button', 'btn gold', '🔁 从选定楼起全量重编');
    bRange.type = 'button'; bRange.disabled = batchRunning || metaList.length === 0;
    bindTwoStepBtn(bRange, '🔁 从选定楼起全量重编', () => {
      const startFid = uiRangeStart > 0 ? uiRangeStart : metaList[metaList.length - 1].floorId;
      return `⚠ 确认重编 L${startFid}~最新?`;
    }, () => {
      const startFid = uiRangeStart > 0 ? uiRangeStart : metaList[metaList.length - 1].floorId;
      return recompileRangeFrom(startFid);
    });
    rRange.appendChild(bRange);
    if (batchRunning) {
      const bAbort = el('button', 'btn red', '⏹ 立即中止批量');
      bAbort.type = 'button';
      bAbort.addEventListener('click', () => { batchAbortFlag = true; activeAbortCtrl?.abort('user_stop'); });
      rRange.appendChild(bAbort);
    }
    c2.append(r2, el('div', 'sub-note', '区间重编起始楼层（仅列有效 AI 楼层）：'), rangeSel, rRange);
    body.appendChild(c2);

    const c3 = el('div', 'card danger');
    c3.appendChild(el('div', 'card-title', '🧹 清理正文标签与清空本局账本'));
    c3.appendChild(el('div', 'sub-note', '精准键级清理，绝不删除剧情文字，也不误伤第三方变量。注意：单独剥离正文标签后，后续若编辑历史楼层将无法依据旧标签级联重算，建议仅在弃用变量或全量重编前使用。'));

    const rStrip = el('div', 'row');
    const bStripAll = el('button', 'btn', '🧹 仅剥离全对话变量标签');
    bStripAll.type = 'button';
    bindTwoStepBtn(bStripAll, '🧹 仅剥离全对话变量标签', '⚠ 剥离后历史楼失重算力，确认?', () => stripBodyTagsAll(0));
    rStrip.appendChild(bStripAll);
    c3.appendChild(rStrip);

    const chk1 = el('label', 'chk-lbl');
    const c1Box = el('input'); c1Box.type = 'checkbox'; c1Box.checked = uiPurgeAtlas;
    c1Box.addEventListener('change', () => { uiPurgeAtlas = c1Box.checked; });
    chk1.append(c1Box, el('span', null, '同步清空本局地图、角色志内存与世界书托管条目（默认不选）'));

    const chk2 = el('label', 'chk-lbl');
    const c2Box = el('input'); c2Box.type = 'checkbox'; c2Box.checked = uiPurgeTags;
    c2Box.addEventListener('change', () => { uiPurgeTags = c2Box.checked; });
    chk2.append(c2Box, el('span', null, '同步剥离全对话正文 <UpdateVariable> 标签（默认不选）'));

    const bPurge = el('button', 'btn red', '🗑 彻底清空本局 MVU 账本');
    bPurge.type = 'button';
    bindTwoStepBtn(bPurge, '🗑 彻底清空本局 MVU 账本', '⚠ 再点一次彻底清零本局数值!', () => purgeChatMvuState({ alsoAtlas: uiPurgeAtlas, alsoStripTags: uiPurgeTags }));

    c3.append(chk1, chk2, el('div', 'row', null, [bPurge]));
    body.appendChild(c3);
  }

  function renderPromptsTab(body) {
    const c1 = el('div', 'card gold');
    c1.appendChild(el('div', 'card-title', '📝 给副 AI 的额外叮嘱（最简入口 · 吃满缓存）'));
    c1.appendChild(el('div', 'sub-note', '日常留空即可。若有特殊题材约定（例：“本局灵石直接折算入金钱”、“不要记录消耗品箭头”），直接写在这里即可长期生效。'));
    const extraTa = el('textarea', 'ta');
    extraTa.placeholder = '例：本局中所有银币按 1:10 折算为主角.金钱；未消耗完毕的卷轴不移除。';
    extraTa.value = CFG.extraNote || '';
    extraTa.addEventListener('input', () => { CFG.extraNote = extraTa.value; saveConfig(false); });
    extraTa.addEventListener('change', () => { CFG.extraNote = extraTa.value; saveConfig(true); notify('success', '已保存额外叮嘱'); });
    c1.appendChild(extraTa);

    const previewBtn = el('button', 'btn cyan', '👁 预览完整副提示词');
    previewBtn.type = 'button';
    const previewBox = el('pre', 'sub-pre');
    previewBox.style.display = 'none';
    previewBtn.addEventListener('click', async () => {
      saveConfig(true);
      if (previewBox.style.display !== 'none') { previewBox.style.display = 'none'; previewBtn.textContent = '👁 预览完整副提示词'; return; }
      const list = await getAiFloorList(5);
      const sampleFloor = list[0] || 0;
      const built = await buildCompilerMessages(sampleFloor);
      const totalChars = built.messages.reduce((s, m) => s + m.content.length, 0);
      previewBox.textContent = `【命中法典】${built.dslSourceTag} | 【消息段数】${built.messages.length} | 【总字数】约 ${totalChars} 字\n\n` +
        built.messages.map((m, i) => `===== [${i + 1}] ROLE: ${m.role.toUpperCase()} =====\n${m.content}`).join('\n\n');
      previewBox.style.display = 'block';
      previewBtn.textContent = '▾ 收起完整提示词预览';
    });
    c1.appendChild(el('div', 'row', null, [previewBtn]), previewBox);
    body.appendChild(c1);

    const adv = createPersistentFold('promptAdv', `🔧 进阶：副提示词语义槽位编排（${CFG.customPrompts.length} 条自定义块）`, false);
    const advBody = el('div', 'fold-body');

    const mkMiniToggle = (key, lbl, sub) => {
      const r = el('div', 'opt-row');
      r.appendChild(el('div', 'opt-info', null, [el('span', 'opt-lbl', lbl), el('span', 'opt-sub', sub)]));
      const b = el('button', `btn${CFG[key] ? ' on' : ''}`, CFG[key] ? '● 开' : '○ 关');
      b.type = 'button';
      b.addEventListener('click', () => { CFG[key] = !CFG[key]; saveConfig(true); renderModal(); });
      r.appendChild(b);
      advBody.appendChild(r);
    };
    mkMiniToggle('autoLoadWbDsl', '自动载入世界书 DSL 法典', '扫描 [MVU_DSL_CORE] 与开启态 GM 对应的同名 [MVU_DSL_EXT_*]');
    mkMiniToggle('useFallbackDsl', '无 MVU 世界书时启用微型兜底法典', '脱离 MVU 规则集跑野卡时仍能稳定编译');
    mkMiniToggle('enableAnomalyPatch', '启用离谱/异质造物判别坍缩补丁', '强制压平多体召唤、复合特效与跨体系机制至核心单一路径');
    mkMiniToggle('enablePrefill', '启用 Assistant 预填 (<UpdateVariable>)', '默认关；部分非思考模型开启可进一步杜绝废话');

    const SLOT_OPTS = [
      ['slot1_head', '槽位1 · 前置宪章(法典前·静态)'],
      ['slot2_after_dsl', '槽位2 · 规则补丁(法典后·静态)'],
      ['slot3_before_scene', '槽位3 · 本轮前文(剧情前·动态)'],
      ['slot4_tail', '槽位4 · 贴脸尾锚(绝对末尾·最强)']
    ];

    const addBtn = el('button', 'btn gold', '+ 新增独立提示词挂载块');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      CFG.customPrompts.push({
        id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: `自定义规则 #${CFG.customPrompts.length + 1}`,
        enabled: true,
        role: 'system',
        slot: 'slot2_after_dsl',
        content: ''
      });
      saveConfig(true);
      renderModal();
    });
    advBody.appendChild(el('div', 'row', null, [addBtn]));

    CFG.customPrompts.forEach((cp, idx) => {
      const box = el('div', 'card');
      const nameInp = el('input', 'inp');
      nameInp.placeholder = '模块名称'; nameInp.value = cp.name || '';
      nameInp.addEventListener('input', () => { cp.name = nameInp.value.trim(); saveConfig(false); });
      nameInp.addEventListener('change', () => { cp.name = nameInp.value.trim(); saveConfig(true); });

      const roleSel = el('select', 'sel compact');
      [['system', 'System'], ['user', 'User'], ['assistant', 'Assistant']].forEach(([v, l]) => {
        const o = el('option', null, l); o.value = v; if (cp.role === v) o.selected = true; roleSel.appendChild(o);
      });
      roleSel.addEventListener('change', () => { cp.role = roleSel.value; saveConfig(true); });

      const slotSel = el('select', 'sel');
      SLOT_OPTS.forEach(([v, l]) => {
        const o = el('option', null, l); o.value = v; if (cp.slot === v) o.selected = true; slotSel.appendChild(o);
      });
      slotSel.addEventListener('change', () => { cp.slot = slotSel.value; saveConfig(true); });

      const contentTa = el('textarea', 'ta');
      contentTa.placeholder = '输入注入副 API 的规则或指令内容…';
      contentTa.value = cp.content || '';
      contentTa.addEventListener('input', () => { cp.content = contentTa.value; saveConfig(false); });
      contentTa.addEventListener('change', () => { cp.content = contentTa.value; saveConfig(true); });

      const actRow = el('div', 'row');
      const bEn = el('button', `btn${cp.enabled ? ' on' : ''}`, cp.enabled ? '● 启用' : '○ 关闭');
      bEn.type = 'button';
      bEn.addEventListener('click', () => { cp.enabled = !cp.enabled; saveConfig(true); renderModal(); });
      const bUp = el('button', 'btn', '↑'); bUp.type = 'button'; bUp.disabled = idx === 0;
      bUp.addEventListener('click', () => { [CFG.customPrompts[idx - 1], CFG.customPrompts[idx]] = [CFG.customPrompts[idx], CFG.customPrompts[idx - 1]]; saveConfig(true); renderModal(); });
      const bDn = el('button', 'btn', '↓'); bDn.type = 'button'; bDn.disabled = idx === CFG.customPrompts.length - 1;
      bDn.addEventListener('click', () => { [CFG.customPrompts[idx + 1], CFG.customPrompts[idx]] = [CFG.customPrompts[idx], CFG.customPrompts[idx + 1]]; saveConfig(true); renderModal(); });
      const bDel = el('button', 'btn red', '✕ 删除'); bDel.type = 'button';
      bindTwoStepBtn(bDel, '✕ 删除', '确认删除?', () => { CFG.customPrompts.splice(idx, 1); saveConfig(true); renderModal(); });
      actRow.append(roleSel, bEn, bUp, bDn, bDel);

      box.append(nameInp, slotSel, contentTa, actRow);
      advBody.appendChild(box);
    });

    const builtFold = createPersistentFold('promptBuiltin', '🛡️ 编辑内置工程化人设与尾锚（建议保持默认）', false);
    const bfBody = el('div', 'fold-body');
    const mkBuiltinEdit = (key, title) => {
      bfBody.appendChild(el('div', 'sub-note', title));
      const ta = el('textarea', 'ta');
      ta.value = CFG[key] || '';
      ta.addEventListener('input', () => { CFG[key] = ta.value; saveConfig(false); });
      ta.addEventListener('change', () => { CFG[key] = ta.value; saveConfig(true); notify('success', `已更新 ${title}`); });
      bfBody.appendChild(ta);
    };
    mkBuiltinEdit('charterPrompt', '槽位1 · 核心编译器宪章');
    mkBuiltinEdit('anomalyPatchPrompt', '槽位2 · 离谱/异质造物坍缩补丁');
    mkBuiltinEdit('tailLockPrompt', '槽位4 · 贴脸尾锚锁');
    const bReset = el('button', 'btn red', '↺ 恢复全部默认工程提示词');
    bReset.type = 'button';
    bindTwoStepBtn(bReset, '↺ 恢复全部默认工程提示词', '⚠ 确认恢复默认?', () => {
      CFG.charterPrompt = DEFAULT_CHARTER_PROMPT;
      CFG.anomalyPatchPrompt = DEFAULT_ANOMALY_PATCH_PROMPT;
      CFG.tailLockPrompt = DEFAULT_TAIL_LOCK_PROMPT;
      saveConfig(true);
      renderModal();
      notify('success', '已恢复默认工程化副提示词');
    });
    bfBody.appendChild(el('div', 'row', null, [bReset]));
    builtFold.appendChild(bfBody);
    advBody.appendChild(builtFold);

    adv.appendChild(advBody);
    body.appendChild(adv);
  }

  function renderLogsTab(body) {
    const topCard = el('div', 'card');
    topCard.appendChild(el('div', 'card-title', '📜 副 API 编译黑匣子（内存保留近 10 轮）'));
    topCard.appendChild(el('div', 'sub-note', '双模下 <UpdateVariable> 在正文自动隐身，可在此查看每轮编译出的实际指令、命中法典与耗时。'));
    body.appendChild(topCard);

    if (blackboxLogs.length === 0) {
      body.appendChild(el('div', 'card', '（本会话暂无副 API 编译记录）'));
      return;
    }

    for (const log of blackboxLogs) {
      const card = el('div', `card ${log.ok ? 'gold' : 'danger'}`);
      const head = el('div', 'card-title');
      head.append(
        el('span', null, `${log.ok ? '✓' : '✕'} 第 ${log.floorId} 楼 · ${log.ts}`),
        el('span', 'sub-note', `${log.model} | 法典:${log.dsl} | ${(log.elapsedMs / 1000).toFixed(1)}s | ${log.calls}条`)
      );
      const pre = el('pre', 'sub-pre', log.script || '');
      const r = el('div', 'row');
      const bCopy = el('button', 'btn', '📋 复制');
      bCopy.type = 'button';
      bCopy.addEventListener('click', async () => {
        const res = await copyTextWithFallback(log.script || '', card);
        if (res.ok) notify('success', '已复制到剪贴板');
        else notify('warn', '当前非 HTTPS 环境不支持自动复制，已在下方展开并全选请长按复制');
      });
      const bRerun = el('button', 'btn cyan', '↻ 重编此楼');
      bRerun.type = 'button';
      bRerun.addEventListener('click', () => {
        enqueueCompile(() => compileFloorCore(log.floorId, { manual: true, forceOverwrite: true, token: sessionToken }));
      });
      r.append(bCopy, bRerun);
      card.append(head, pre, r);
      body.appendChild(card);
    }
  }

