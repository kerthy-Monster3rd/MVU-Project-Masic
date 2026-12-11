  /* ==================== 4. 共享样式表 (adoptedStyleSheets 零冗余) ==================== */
  function getSharedCardCSS(themeKey = PREFS.theme) {
    const themeVars = (THEMES[themeKey] || THEMES.hd2d).vars;
    return `
      :host { all: initial; display: block; margin: 6px 0; ${themeVars}
        font-family: "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace;
        font-variant-numeric: tabular-nums; color: var(--txt); font-size: 12px; line-height: 1.42;
      }
      *, *::before, *::after { box-sizing: border-box; }
      .hud-stack { display: flex; flex-direction: column; gap: 6px; }
      .frame { padding: 1.5px; border-radius: 3px; background: linear-gradient(135deg, var(--accent) 0%, var(--gold) 52%, var(--inset) 100%); box-shadow: 0 2px 12px rgba(0,0,0,0.45); }
      .frame.atmo-dusk { background: linear-gradient(135deg, #f59e0b 0%, var(--gold) 52%, #3b1d06 100%); }
      .frame.atmo-night { background: linear-gradient(135deg, var(--cyan) 0%, #6366f1 55%, #070b1a 100%); }
      .frame.war, .frame.atmo-war { background: linear-gradient(135deg, var(--crimson) 0%, var(--gold) 52%, #3a0812 100%); }
      .frame.lvup { background: linear-gradient(135deg, var(--violet) 0%, var(--gold) 52%, #2e1065 100%); }
      .shell { background: var(--bg); border-radius: 2px; overflow: hidden; }
      .head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 10px; background: var(--panel); border-bottom: 1px dashed rgba(255,204,0,0.28); flex-wrap: wrap; }
      .title { font-size: 11.5px; font-weight: 800; color: var(--gold-hi); display: inline-flex; align-items: center; gap: 6px; }
      .gem { width: 6px; height: 6px; background: var(--accent); transform: rotate(45deg); flex-shrink: 0; }
      .frame.atmo-dusk .gem { background: #f59e0b; }
      .frame.atmo-night .gem { background: var(--cyan); }
      .frame.war .gem, .frame.atmo-war .gem { background: var(--crimson); }
      .frame.lvup .gem { background: var(--violet); }
      .body { padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
      .pills { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .pill { display: inline-flex; align-items: center; padding: 1px 6px; background: var(--inset); border: 1px solid rgba(255,255,255,0.14); font-size: 10px; font-weight: 700; color: var(--mid); white-space: nowrap; }
      .pill.g { border-color: var(--accent); color: var(--accent); }
      .pill.r { border-color: var(--crimson); color: #ff859d; }
      .pill.y { border-color: var(--gold); color: var(--gold-hi); }
      .pill.c { border-color: var(--cyan); color: var(--cyan); }
      .pill.v { border-color: var(--violet); color: var(--violet); }
      .row { padding: 5px 8px; background: var(--card); border-left: 3px solid var(--accent); display: flex; flex-direction: column; gap: 2px; }
      .row.foe { border-left-color: var(--crimson); }
      .row.gold { border-left-color: var(--gold); }
      .row.muted { border-left-color: var(--lo); opacity: 0.85; }
      .row-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; font-weight: 700; }
      .sub { font-size: 10.5px; color: var(--mid); word-break: break-word; }
      .track { height: 6px; background: var(--inset); border: 1px solid rgba(255,204,0,0.22); overflow: hidden; margin-top: 2px; }
      .fill { height: 100%; background: var(--accent); transition: width 0.2s ease; }
      .fill.mid { background: var(--gold); }
      .fill.low, .fill.foe { background: var(--crimson); }
      .fill.mp { background: var(--cyan); }
      .btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; min-height: 32px; background: var(--inset); border: 1px solid var(--gold); color: var(--gold-hi); font-family: inherit; font-size: 11px; font-weight: 800; padding: 5px 10px; cursor: pointer; touch-action: manipulation; }
      .btn.ok { border-color: var(--accent); color: var(--accent); }
      .btn:disabled { opacity: 0.55; cursor: default; }
      .folded { display: flex; align-items: center; justify-content: space-between; min-height: 36px; padding: 6px 10px; background: var(--panel); border: 1px dashed rgba(255,204,0,0.28); color: var(--mid); font-size: 11px; cursor: pointer; touch-action: manipulation; }
      .cmd-rail { display: flex; flex-wrap: wrap; background: var(--inset); border-top: 1px solid rgba(255,255,255,0.08); }
      .cmd-btn { flex: 1 1 64px; appearance: none; border: none; border-right: 1px solid rgba(255,255,255,0.06); border-bottom: 1px solid rgba(255,255,255,0.06); background: transparent; color: var(--mid); font-family: inherit; font-size: 11px; font-weight: 700; min-height: 36px; padding: 0 4px; cursor: pointer; touch-action: manipulation; }
      .cmd-btn.active { background: var(--gold); color: #050d08; font-weight: 800; }
      .pixel-stage-slot { position: relative; height: 96px; background: var(--inset); border: 1px solid rgba(255,204,0,0.26); overflow: hidden; cursor: pointer; user-select: none; touch-action: manipulation; }
      .pixel-stage-canvas { width: 100%; height: 100%; display: block; image-rendering: pixelated; }
      .pixel-stage-badge { position: absolute; right: 5px; bottom: 4px; padding: 1px 5px; background: rgba(3,8,5,0.78); border: 1px solid rgba(255,204,0,0.35); color: var(--gold-hi); font-size: 9px; font-weight: 700; pointer-events: none; }
    `;
  }

  const themeSheetCache = new Map();
  const baseSheetSet = new WeakSet();
  const managedSkinSheetSet = new WeakSet();
  const skinSheetCache = new Map();
  const CARD_SKIN_REGISTRY = new Map();
  const SHADOW_MOUNT_LISTENERS = new Set();
  let canAdoptSheets = null;

  function getSharedStyleSheet(themeKey = PREFS.theme) {
    const key = THEMES[themeKey] ? themeKey : 'hd2d';
    if (canAdoptSheets === false) return null;
    if (themeSheetCache.has(key)) return themeSheetCache.get(key);
    try {
      const SheetCtor = hostWin.CSSStyleSheet || CSSStyleSheet;
      if (typeof SheetCtor !== 'function') { canAdoptSheets = false; return null; }
      const sheet = new SheetCtor();
      if (typeof sheet.replaceSync !== 'function') { canAdoptSheets = false; return null; }
      sheet.replaceSync(getSharedCardCSS(key));
      canAdoptSheets = true;
      baseSheetSet.add(sheet);
      themeSheetCache.set(key, sheet);
      return sheet;
    } catch (_) {
      canAdoptSheets = false;
      return null;
    }
  }

  function getSortedActiveCardSkins() {
    const list = [];
    for (const skin of CARD_SKIN_REGISTRY.values()) {
      let enabled = true;
      if (typeof skin.isEnabled === 'function') {
        try { enabled = Boolean(skin.isEnabled()); } catch (_) { enabled = false; }
      }
      if (enabled) list.push(skin);
    }
    list.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || String(a.id).localeCompare(String(b.id)));
    return list;
  }

  function resolveSkinSheetAndCss(skin) {
    let sheet = null;
    let css = '';
    if (typeof skin.getSheet === 'function' && canAdoptSheets !== false) {
      try { sheet = skin.getSheet() || null; } catch (_) { sheet = null; }
    }
    if (typeof skin.getCss === 'function') {
      try { css = String(skin.getCss() || ''); } catch (_) { css = ''; }
    }
    if (!sheet && css && canAdoptSheets !== false) {
      const sig = fnv1a(css);
      const cached = skinSheetCache.get(skin.id);
      if (cached && cached.sig === sig && cached.sheet) {
        sheet = cached.sheet;
      } else {
        try {
          const SheetCtor = hostWin.CSSStyleSheet || CSSStyleSheet;
          if (typeof SheetCtor === 'function') {
            const s = (cached && cached.sheet) ? cached.sheet : new SheetCtor();
            if (typeof s.replaceSync === 'function') {
              s.replaceSync(css);
              sheet = s;
              skinSheetCache.set(skin.id, { sig, sheet: s });
            }
          }
        } catch (_) {
          sheet = null;
        }
      }
    }
    if (sheet) managedSkinSheetSet.add(sheet);
    return { id: skin.id, sheet, css };
  }

  function getActiveExternalCardSkinInfo() {
    const active = getSortedActiveCardSkins();
    if (active.length > 0) {
      const top = active[active.length - 1];
      return {
        id: top.id,
        label: top.label || top.id,
        onOpenSettings: typeof top.onOpenSettings === 'function' ? top.onOpenSettings : null
      };
    }
    try {
      const mono = hostWin.__MVU_MONO_THEATER__;
      if (mono && typeof mono.getPrefs === 'function' && mono.getPrefs()?.enableCardSkin) {
        return {
          id: 'mono_theater',
          label: '黑白木刻像素剧场 · 全卡融合皮肤',
          onOpenSettings: typeof mono.openStudio === 'function' ? () => mono.openStudio() : null
        };
      }
    } catch (_) {}
    return null;
  }

  // 非破坏式同步样式：保留第三方未注册样式表，并按注册顺序无闪烁同步官方皮肤层
  function applyStylesToShadow(shadow, themeKey = PREFS.theme, isFreshMount = false) {
    if (!shadow) return false;
    const baseSheet = getSharedStyleSheet(themeKey);
    const activeSkins = getSortedActiveCardSkins();
    const resolvedSkins = activeSkins.map(resolveSkinSheetAndCss);

    if (baseSheet && 'adoptedStyleSheets' in shadow) {
      try {
        const curSheets = Array.isArray(shadow.adoptedStyleSheets)
          ? shadow.adoptedStyleSheets
          : [...shadow.adoptedStyleSheets];
        const otherExternal = curSheets.filter(s => s && !baseSheetSet.has(s) && !managedSkinSheetSet.has(s));
        const skinSheets = resolvedSkins.map(r => r.sheet).filter(Boolean);
        const nextSheets = [baseSheet, ...otherExternal, ...skinSheets];
        const sameLen = curSheets.length === nextSheets.length;
        const sameAll = sameLen && curSheets.every((s, idx) => s === nextSheets[idx]);
        if (!sameAll) shadow.adoptedStyleSheets = nextSheets;

        // 清理可能残留的降级 <style>
        if (!isFreshMount) {
          shadow.querySelectorAll('style[data-mvu-base-style], style[data-mvu-skin-id]').forEach(n => n.remove());
        }
        // 若存在仅提供 css 且无法构造 CSSStyleSheet 的特殊皮肤，补插降级 <style>
        for (const r of resolvedSkins) {
          if (!r.sheet && r.css) {
            let st = shadow.querySelector(`style[data-mvu-skin-id="${r.id}"]`);
            if (!st) {
              st = el('style', null, r.css);
              st.setAttribute('data-mvu-skin-id', r.id);
              shadow.appendChild(st);
            } else if (st.textContent !== r.css) {
              st.textContent = r.css;
            }
          }
        }
        return true;
      } catch (_) {
        canAdoptSheets = false;
      }
    }

    // 降级 <style> 通道（兼容不支持 adoptedStyleSheets 的旧 WebView）
    const baseCss = getSharedCardCSS(themeKey);
    let baseSt = shadow.querySelector('style[data-mvu-base-style="1"]');
    if (!baseSt) {
      baseSt = el('style', null, baseCss);
      baseSt.setAttribute('data-mvu-base-style', '1');
      shadow.insertBefore(baseSt, shadow.firstChild);
    } else if (baseSt.textContent !== baseCss) {
      baseSt.textContent = baseCss;
    }

    const activeSkinIds = new Set();
    for (const r of resolvedSkins) {
      if (!r.css) continue;
      activeSkinIds.add(r.id);
      let st = shadow.querySelector(`style[data-mvu-skin-id="${r.id}"]`);
      if (!st) {
        st = el('style', null, r.css);
        st.setAttribute('data-mvu-skin-id', r.id);
        shadow.appendChild(st);
      } else if (st.textContent !== r.css) {
        st.textContent = r.css;
      }
    }
    shadow.querySelectorAll('style[data-mvu-skin-id]').forEach(st => {
      if (!activeSkinIds.has(st.getAttribute('data-mvu-skin-id'))) st.remove();
    });
    return false;
  }

  function syncCardSkins(refreshConsole = false) {
    const hosts = hostDoc.querySelectorAll('#chat .mvu-re-host');
    for (const h of hosts) {
      if (!h.shadowRoot) continue;
      if (h.shadowRoot.childNodes.length === 0) continue;
      applyStylesToShadow(h.shadowRoot, PREFS.theme, false);
    }
    if (refreshConsole && consoleOpen) renderConsoleUI();
  }

  function registerCardSkin(id, spec) {
    const sid = String(id || '').trim();
    if (!sid || !isObj(spec)) return () => {};
    const entry = {
      id: sid,
      label: String(spec.label || sid),
      order: Number.isFinite(Number(spec.order)) ? Number(spec.order) : 50,
      isEnabled: typeof spec.isEnabled === 'function' ? spec.isEnabled : null,
      getSheet: typeof spec.getSheet === 'function' ? spec.getSheet : null,
      getCss: typeof spec.getCss === 'function' ? spec.getCss : null,
      onOpenSettings: typeof spec.onOpenSettings === 'function' ? spec.onOpenSettings : null
    };
    CARD_SKIN_REGISTRY.set(sid, entry);
    syncCardSkins(true);
    return () => {
      if (CARD_SKIN_REGISTRY.get(sid) === entry) {
        CARD_SKIN_REGISTRY.delete(sid);
        skinSheetCache.delete(sid);
        syncCardSkins(true);
      }
    };
  }

  function onShadowMounted(cb) {
    if (typeof cb !== 'function') return () => {};
    SHADOW_MOUNT_LISTENERS.add(cb);
    return () => SHADOW_MOUNT_LISTENERS.delete(cb);
  }

  function destroyStagesIn(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const stages = root.querySelectorAll('.pixel-stage-slot');
    for (const stEl of stages) {
      const customCtrl = customStageByEl.get(stEl);
      if (customCtrl) {
        try { customCtrl.destroy(); } catch (_) {}
      }
    }
    const canvases = root.querySelectorAll('canvas.pixel-stage-canvas');
    for (const cv of canvases) {
      const ctrl = stageByCanvas.get(cv);
      if (ctrl) {
        try { ctrl.destroy(); } catch (_) {}
        stageByCanvas.delete(cv);
      }
    }
  }

  function clearShadowSafe(shadow) {
    if (!shadow) return;
    destroyStagesIn(shadow);
    shadow.replaceChildren();
  }

  function sweepDetachedStages() {
    for (const ctrl of [...activeStageControllers]) {
      if (!ctrl.canvas || !ctrl.canvas.isConnected) {
        try { ctrl.destroy(); } catch (_) {}
      }
    }
    for (const customCtrl of [...activeCustomStages]) {
      if (!customCtrl.stage || !customCtrl.stage.isConnected) {
        try { customCtrl.destroy(); } catch (_) {}
      }
    }
  }

  function activateStagesIn(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    for (const cv of root.querySelectorAll('canvas.pixel-stage-canvas')) {
      const ctrl = stageByCanvas.get(cv);
      if (ctrl && typeof ctrl.onMounted === 'function') {
        try { ctrl.onMounted(); } catch (_) {}
      }
    }
  }

  function mountShadowContent(shadow, ...nodes) {
    destroyStagesIn(shadow);
    // 兼容未升级至 registerCardSkin 的旧版内联 <style> 皮肤，在降级通道下防止被 replaceChildren 误删
    const legacyExternalStyles = [];
    for (const st of shadow.querySelectorAll('style')) {
      if (!st.hasAttribute('data-mvu-base-style') && !st.hasAttribute('data-mvu-skin-id')) {
        legacyExternalStyles.push(st);
      }
    }
    shadow.replaceChildren(...nodes.filter(Boolean), ...legacyExternalStyles);
    applyStylesToShadow(shadow, PREFS.theme, true);
    activateStagesIn(shadow);
    if (SHADOW_MOUNT_LISTENERS.size > 0) {
      const meta = { host: shadow.host || null, ruleId: shadow.host?.dataset?.ruleId || '' };
      for (const cb of [...SHADOW_MOUNT_LISTENERS]) {
        try { cb(shadow, meta); } catch (_) {}
      }
    }
  }

