/* ==================== UI FRONTEND SHELL · 纯通用 1D 可挂载前端控制器 ==================== */
const MVU_WORKSHOP_FRONTEND = (() => {
  'use strict';
  const FRONTEND_VER = '10.0.0-unified-frontend';
  let _mounted = false;
  let _rootEl = null;
  let _styleEl = null;
  let _shellCleanup = null;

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
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }

  function assertDependencies() {
    const missing = [];
    if (typeof MONO_KERNEL === 'undefined') missing.push('MONO_KERNEL (L1)');
    if (typeof WORLD_ADAPTERS === 'undefined') missing.push('WORLD_ADAPTERS (L1)');
    if (typeof MVU_ASSET_BRIDGE === 'undefined') missing.push('MVU_ASSET_BRIDGE (L1)');
    if (typeof CQPixelEngine === 'undefined') missing.push('CQPixelEngine (02-paint-engine-bundle.js)');
    if (typeof MVU_CHARACTER_RIG_LIB === 'undefined') missing.push('MVU_CHARACTER_RIG_LIB (02-paint-engine-bundle.js)');
    if (typeof MVU_CARD_ADAPTER === 'undefined') missing.push('MVU_CARD_ADAPTER (02-paint-engine-bundle.js)');
    if (typeof MVU_SUBAPI_PAINTER === 'undefined') missing.push('MVU_SUBAPI_PAINTER (02-paint-engine-bundle.js)');
    if (typeof MVU_SEMANTIC_CODEC === 'undefined') missing.push('MVU_SEMANTIC_CODEC (02-paint-engine-bundle.js)');
    if (typeof MVU_PART_LIB === 'undefined') missing.push('MVU_PART_LIB (02-paint-engine-bundle.js)');
    if (typeof MVU_CHAR_COMPILER === 'undefined') missing.push('MVU_CHAR_COMPILER (02-paint-engine-bundle.js)');
    if (typeof MVU_IMAGE_TO_RIG === 'undefined') missing.push('MVU_IMAGE_TO_RIG (02-paint-engine-bundle.js)');
    if (missing.length > 0) {
      throw new Error('[MVU_WORKSHOP_FRONTEND] 缺少前置依赖，请先加载 00-shared-atomic-kernel.js 与 02-paint-engine-bundle.js: ' + missing.join(', '));
    }
  }

  function unmount() {
    if (typeof _shellCleanup === 'function') { try { _shellCleanup(); } catch (_) {} _shellCleanup = null; }
    try { if (typeof MVU_DIALOG !== 'undefined' && typeof MVU_DIALOG.setDocument === 'function') MVU_DIALOG.setDocument(null); } catch (_) {}
    try { if (typeof CQ_FREE_DRAW_STUDIO !== 'undefined' && typeof CQ_FREE_DRAW_STUDIO.dispose === 'function') CQ_FREE_DRAW_STUDIO.dispose(); } catch (_) {}
    try { if (typeof CHARACTER_MODULE !== 'undefined' && typeof CHARACTER_MODULE.clearCache === 'function') CHARACTER_MODULE.clearCache(); } catch (_) {}
    try { if (_rootEl && _rootEl.parentNode) _rootEl.parentNode.removeChild(_rootEl); } catch (_) {}
    try { if (_styleEl && _styleEl.parentNode) _styleEl.parentNode.removeChild(_styleEl); } catch (_) {}
    _rootEl = null;
    _styleEl = null;
    _mounted = false;
  }

  function bootWorkshopShell(docIn) {
    const doc = docIn || (typeof document !== 'undefined' ? document : null);
    const win = resolveHostWin((doc && doc.defaultView) || null);
    const K = MONO_KERNEL, WA = WORLD_ADAPTERS, Bridge = MVU_ASSET_BRIDGE;
    const RigLib = MVU_CHARACTER_RIG_LIB, CardAdapter = MVU_CARD_ADAPTER;
    const P = typeof MVU_CHARACTER_PARSER !== 'undefined' ? MVU_CHARACTER_PARSER : null;
    const M = typeof CHARACTER_MODULE !== 'undefined' ? CHARACTER_MODULE : null;
    const CbtMod = typeof COMBAT_MODULE !== 'undefined' ? COMBAT_MODULE : null;
    const CbtParser = typeof MVU_COMBAT_PARSER !== 'undefined' ? MVU_COMBAT_PARSER : null;
    const ChkMod = typeof CHECK_MODULE !== 'undefined' ? CHECK_MODULE : null;
    const LootMod = typeof LOOT_MODULE !== 'undefined' ? LOOT_MODULE : null;
    const VigMod = typeof VIGNETTE_MODULE !== 'undefined' ? VIGNETTE_MODULE : null;
    const FreeDraw = CQ_FREE_DRAW_STUDIO, SubPainter = MVU_SUBAPI_PAINTER;
    const Codec = MVU_SEMANTIC_CODEC;

    // 仅在 paletteId 缺失或非法时兜底至默认全彩皮肤，绝不覆盖 05 已加载的用户偏好
    if (K && K.prefs) {
      const curPal = K.prefs.paletteId;
      const normPal = typeof K.normalizePaletteId === 'function'
        ? K.normalizePaletteId(curPal)
        : (curPal && K.PALETTES && K.PALETTES[curPal] ? curPal : 'octopath_hd2d');
      if (curPal !== normPal) {
        K.prefs.paletteId = normPal;
        if (typeof K.clearPatternCache === 'function') K.clearPatternCache();
        if (typeof K.clearBackdropCache === 'function') K.clearBackdropCache();
      }
    }

    Bridge.hydrate(win);

    const PREFS_KEY = 'MVU_STUDIO_PREFS_V7';
    const STORAGE_BIBLE_KEY = 'MVU_CQ_MASTER_BIBLE_V95';
    const STORAGE_SYNTAX_KEY = 'MVU_CQ_MASTER_SYNTAX_V95';
    const STORAGE_AESTH_KEY = 'MVU_CQ_MASTER_AESTH_V95';

    const DEFAULT_BIBLE_MD = `# 《克鲁塞德战记》(Crusaders Quest) 主美级 1D/Unified32 像素公理（v3.5）
> 底层零预设，统一 32×32 矢量转像素 + CSG 布尔镂空 + 自动 4 阶顶光着色（autoShade）+ 材质感知柔边（rimStyle）+ 跨层接触阴影（AO）。
1. **3/4 朝右非对称张力**：底模面朝右，发型、帽冠可向左后方饱满鼓起，帽檐/刘海/领口中心略向右偏，杜绝死板扁平的正面左右对称方块。
2. **色块聚类（Cluster）与去锯齿**：用干净成片的色块构建二头身大头饱满体积，拒绝孤立 1px 噪点与生硬阶梯锯齿；中空、环形或分叉结构以 \`.\` 留足负空间。
3. **按材质切换描边（rimStyle）**：头发/服饰用 \`cq_selout\`（亮顶通透不勒黑圈、暗底收深），硬盔/重甲用 \`hard\`，白旗/羽翼/云雾/光效用 \`none\` 保留飘逸破边空气感。
4. **色相偏移 4 阶与零死黑**：禁用 \`#000000\`；拉开主色/辅色/点缀色明度与冷暖差，善用顶光弧高光带与引擎自动跨层 AO 压出层次厚度。`;

    const DEFAULT_SYNTAX_RULE = Codec.exportVisibleRulesText(null, { includeAesthetics: false });
    const DEFAULT_AESTHETIC_RULE = [
    '1. CQ 二头身灵魂与 3/4 非对称张力：底模为 3/4 朝右视角，头发/帽冠可向左侧后方饱满鼓起，帽檐/刘海/领口中心略向右偏，严禁画成扁平死板的正面左右对称积木。',
    '2. 色块聚类（Cluster）与去锯齿（Anti-Jaggy）：用干净成片的像素色块塑造饱满体积，杜绝孤立 1px 噪点与阶梯锯齿；中空、环形、框架或分叉必须用 "." 保留清晰负空间。',
    '3. 按材质区分描边（rimStyle）与顶光通透：头发与服饰优先 "cq_selout"（顶光亮沿通透不勒黑圈、暗底收深柔边），硬盔/重甲用 "hard"，白旗/羽翼/云雾/光效用 "none" 保留轻盈破边空气感。',
    '4. 色相偏移 4 阶明暗与零死黑：禁用 #000000；主色/辅色/点缀色拉开明度与冷暖色相差，善用顶光弧高光带与跨层接触阴影（帽檐压额发、下颌压领口）顶出立体厚度。'
  ].join('\n');

    function loadLs(key, fallback) {
      try { const v = win.localStorage && win.localStorage.getItem(key); if (v !== null && v !== '') return v; } catch (_) {}
      return fallback;
    }
    function saveLs(key, val) {
      try { if (win.localStorage) win.localStorage.setItem(key, val); } catch (_) {}
    }

    const studioPrefs = (() => {
      const def = { autoSubApiPaint: true };
      try { const raw = loadLs(PREFS_KEY, ''); if (raw) Object.assign(def, JSON.parse(raw) || {}); } catch (_) {}
      delete def.asciiCritique;
      win.__MVU_STUDIO_PREFS__ = def;
      return def;
    })();
    function saveStudioPrefs() {
      win.__MVU_STUDIO_PREFS__ = { ...studioPrefs };
      saveLs(PREFS_KEY, JSON.stringify(studioPrefs));
    }

    const bibleState = {
      text: loadLs(STORAGE_BIBLE_KEY, DEFAULT_BIBLE_MD)
    };
    const initSyntax = loadLs(STORAGE_SYNTAX_KEY, DEFAULT_SYNTAX_RULE);
    const initAesthetic = loadLs(STORAGE_AESTH_KEY, DEFAULT_AESTHETIC_RULE);
    SubPainter.setReservedSlots({ syntaxRuleSlot: initSyntax, aestheticRuleSlot: initAesthetic, isolatedRefSlot: '' });

    function loadSavedEntriesFromBank() {
      const out = [];
      const tokens = Bridge.listSpriteTokens();
      const bank = win.__MVU_SPRITE_BANK__;
      for (const tk of tokens) {
        const rec = bank && (bank.resolve ? bank.resolve(tk.name, { scopeId: tk.scopeId === 'global' ? '' : tk.scopeId }) : bank.get(tk.name));
        if (!rec || !rec.rig) continue;
        out.push({
          uid: 'saved_' + tk.name + '_' + (tk.updatedAt || Date.now()),
          scopeId: tk.scopeId === 'global' ? '' : tk.scopeId,
          kindTag: '已封存',
          label: tk.name,
          sub: `${tk.camp || '友方'} · ${tk.role || '自定义立绘'}`,
          loc: '像素工坊',
          customRig: CQPixelEngine.clone(rec.rig),
          parsed: { target: tk.name, coreName: tk.name, camp: tk.camp || '友方', role: tk.role || '角色', panel: 'HP:68 | AC:16', keywords: [], details: [] }
        });
      }
      return out;
    }

    function makeStarterTemplateEntry() {
      const uid = 'starter_' + Date.now().toString(36);
      let starterRig = null;
      try {
        const dec = Codec.decompileIsolatedTextToRig(Codec.buildMockHybridResponse('中性素体'), null, { rigLib: RigLib });
        if (dec && dec.rig) { starterRig = dec.rig; starterRig.name = '中性素体'; }
      } catch (_) {}
      return {
        uid, kindTag: '中性素体', label: '中性素体', sub: '纯通用 1D 解剖素体，可进画板精修或装配自定件', loc: '像素工坊', customRig: starterRig,
        parsed: { target: '中性素体', coreName: '中性素体', camp: '中立', role: '素体', panel: 'HP:60 | AC:14', keywords: [], details: [] }
      };
    }

    const initEntries = loadSavedEntriesFromBank();
    const store = {
      activePage: 'bible',
      entries: initEntries,
      activeUid: initEntries.length ? initEntries[0].uid : null,
      activePackId: null,
      cqColorMode: 'cq_orig', outlineMode: 'auto', outlineRatio: 0.20, animPreset: 'theater', plaquePreview: false, charCutsceneMode: 'debut',
      dnaLocks: { bodyRig: 'auto', headBase: 'auto', hairSlot: 'auto', headSlot: 'auto', faceSlot: 'auto', garbSlot: 'auto', handSlot: 'none', poseState: 'auto', legsSlot: 'auto', backSlot: 'auto', colorTheme: 'auto' },
      stageData: null
    };

    const getActiveEntry = () => store.entries.find(e => e.uid === store.activeUid) || store.entries[0] || null;
    const elStatusMsg = doc.getElementById('status-msg');
    let msgTimer = null;
    function showStatus(text, isErr = false) {
      elStatusMsg.textContent = text;
      elStatusMsg.className = 'msg show' + (isErr ? ' err' : '');
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => elStatusMsg.classList.remove('show'), 3600);
    }

    async function copyTextSafe(text, okMsg) {
      const str = String(text || '');
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(str);
          copied = true;
        }
      } catch (_) {}
      if (!copied) {
        try {
          const ta = doc.createElement('textarea');
          ta.value = str; ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
          doc.body.appendChild(ta); ta.focus(); ta.select();
          copied = doc.execCommand('copy');
          doc.body.removeChild(ta);
        } catch (_) {}
      }
      showStatus(copied ? okMsg : '已选中内容，请手动按 Ctrl+C 复制');
    }

    function syncCssPal() {
      const p = K.getPal();
      const targetEl = _rootEl || doc.getElementById(MVU_WORKSHOP_TEMPLATE.ROOT_ID) || doc.documentElement;
      const s = targetEl && targetEl.style;
      if (!s || typeof s.setProperty !== 'function') return;
      s.setProperty('--k0', p.K0); s.setProperty('--k1', p.K1); s.setProperty('--k2', p.K2); s.setProperty('--k3', p.K3);
      s.setProperty('--red-mid', p.RED.mid); s.setProperty('--gold-mid', p.GOLD.mid);
      s.setProperty('--cyan-mid', p.CYAN.mid); s.setProperty('--green-mid', p.GREEN.mid); s.setProperty('--violet-mid', p.VIOLET.mid);
    }

    function resetLocks() {
      Object.keys(store.dnaLocks).forEach(k => { store.dnaLocks[k] = k === 'handSlot' ? 'none' : 'auto'; });
      ['rig', 'headbase', 'hair', 'head', 'face', 'garb', 'hand', 'pose', 'legs', 'back', 'theme'].forEach(id => {
        const el = doc.getElementById('lock-' + id);
        if (el) el.value = id === 'hand' ? 'none' : 'auto';
      });
    }

    function rebuildStageData() {
      const entry = getActiveEntry();
      const elTitle = doc.getElementById('stage-title'), elModeTag = doc.getElementById('stage-mode-tag'), elTele = doc.getElementById('tele-text');
      if (!P || !M) {
        store.stageData = null;
        elTitle.textContent = entry ? entry.label : '未加载 03 非战演出包';
        elModeTag.textContent = '仅绘图模式';
        elTele.textContent = '未检测到 03-noncombat-theater-bundle.js，角色舞台预览已静默降级；自由创作、画板与资产包可正常使用。';
        return;
      }
      if (!entry) {
        store.stageData = null;
        elTitle.textContent = '舞台暂无角色';
        elModeTag.textContent = '空舞台';
        elTele.textContent = '点下方「✦ 启程创作」「📱 传参考图」或「+ 素体起步」添加第一位角色';
        return;
      }
      const cmode = store.charCutsceneMode || 'debut';
      const synthPrevParsed = (cmode !== 'debut' && !entry.prevParsed)
        ? {
            ...entry.parsed,
            camp: cmode === 'camp_flip' ? (entry.parsed.camp === '敌方' ? '友方' : '敌方') : entry.parsed.camp,
            role: cmode === 'role_evolve' ? '见习旅人' : entry.parsed.role,
            details: cmode === 'status_shift' ? [{ k: '状态', v: '重伤濒危' }] : (entry.parsed.details || [])
          }
        : (entry.prevParsed || null);
      store.stageData = P.normalizeCharacterScene({
        parsed: entry.parsed, prevParsed: synthPrevParsed, scene: { loc: entry.loc || '像素工坊' },
        controlOverrides: {
          dnaLock: { ...store.dnaLocks }, cqColorMode: store.cqColorMode, outlineMode: store.outlineMode,
          outlineRatio: store.outlineRatio, animPreset: store.animPreset, plaquePreview: store.plaquePreview, customRig: entry.customRig || null,
          modeOverride: cmode === 'debut' ? 'debut' : 'change',
          changeKindOverride: cmode === 'debut' ? 'auto' : cmode
        }
      });
      const ch = store.stageData.roster.character;
      doc.getElementById('stage-gem').className = 'gem ' + ch.toneKey.toLowerCase();
      elTitle.textContent = ch.coreName;
      elModeTag.textContent = store.plaquePreview ? '立绘框预览' : (entry.customRig ? '1D作品' : entry.kindTag);
      elTele.innerHTML = entry.customRig
        ? `<span>图层：</span>${Number(entry.customRig.layers.length) || 0} 层 · <span>画布：</span>${Number(entry.customRig.stageW) || 0}×${Number(entry.customRig.stageH) || 0}`
        : `<span>当前穿搭：</span>${escHtml(ch.spriteDna.garbSlot)} · <span>描边：</span>${escHtml(store.outlineMode)}`;
    }

    const ctrl = M ? K.createStageController(doc.getElementById('char-stage'), 128, M, () => store.stageData, null, null, { autoPlay: true, isStudio: true }) : { pause() {}, replay() {}, showPreview() {}, destroy() {} };

    function switchPage(pageId, syncCurrentToDraw = false) {
      store.activePage = pageId;
      doc.getElementById('page-bible').style.display = pageId === 'bible' ? 'flex' : 'none';
      doc.getElementById('page-theater').style.display = pageId === 'theater' ? 'flex' : 'none';
      doc.getElementById('page-freedraw').style.display = pageId === 'freedraw' ? 'flex' : 'none';
      doc.getElementById('page-worldpack').style.display = pageId === 'worldpack' ? 'flex' : 'none';
      doc.querySelectorAll('[data-page-btn]').forEach(b => b.classList.toggle('active', b.dataset.pageBtn === pageId));
      if (pageId === 'freedraw') { ctrl.pause(); if (extState.ctrl) extState.ctrl.pause(); if (syncCurrentToDraw) loadCurrentEntryIntoFreeDraw(); else FreeDraw.render(); }
      else if (pageId === 'worldpack') { ctrl.pause(); if (extState.ctrl) extState.ctrl.pause(); FreeDraw.stopPlay(); renderAssetVaultPage(); }
      else if (pageId === 'bible') { ctrl.pause(); if (extState.ctrl) extState.ctrl.pause(); FreeDraw.stopPlay(); syncApiStatusBadge(); }
      else {
        FreeDraw.stopPlay();
        if (extState.mode !== 'character') { ctrl.pause(); if (extState.mode === 'combat') populateCombatSelectors(); rebuildExtStage(true); }
        else { rebuildStageData(); if (store.stageData) ctrl.replay(); }
      }
    }

    function loadCurrentEntryIntoFreeDraw() {
      const entry = getActiveEntry();
      if (!entry || !store.stageData) { FreeDraw.loadRig(FreeDraw.makeBlankRig('新建画布 24×24', 24), { uid: null, label: '新建画布', targetKind: 'character' }); return; }
      const ch = store.stageData.roster.character, pal = K.getPal();
      const resolved = RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig });
      FreeDraw.loadRig(resolved.rig, { uid: entry.uid, label: entry.label, targetKind: 'character' });
    }

    function renderRosterUI() {
      const listEl = doc.getElementById('roster-list');
      doc.getElementById('roster-count').textContent = String(store.entries.length);
      listEl.innerHTML = '';
      if (!store.entries.length) {
        listEl.innerHTML = '<div class="empty-hint">舞台暂无角色。<br/>可前往「✦ 自由创作」AI 绘像或中性素体预览，也可点上方「+ 素体起步」。</div>';
        return;
      }
      for (const entry of store.entries) {
        const row = doc.createElement('div');
        row.className = 'item-row' + (entry.uid === store.activeUid ? ' selected' : '');
        row.innerHTML = `<div class="item-main"><div class="item-name"><span class="tag ${entry.customRig ? 'cyan' : 'gold'}">${escHtml(entry.kindTag)}</span>${escHtml(entry.label)}</div><div class="item-sub">${escHtml(entry.sub || '')}</div></div><div class="row" style="flex-wrap:nowrap;"><button type="button" class="btn sm cyan" data-edit="1">✎</button><button type="button" class="btn sm danger" data-del="1">✕</button></div>`;
        row.addEventListener('click', (e) => {
          if (e.target.closest('[data-del]')) { e.stopPropagation(); deleteEntryByUid(entry.uid); return; }
          if (e.target.closest('[data-edit]')) { e.stopPropagation(); selectEntry(entry.uid); switchPage('freedraw', true); return; }
          selectEntry(entry.uid);
        });
        listEl.appendChild(row);
      }
    }

    function selectEntry(uid) {
      if (!store.entries.some(e => e.uid === uid)) return;
      store.activeUid = uid; resetLocks(); renderRosterUI(); rebuildStageData();
      if (store.activePage === 'theater' && store.stageData) ctrl.replay();
    }

    function deleteEntryByUid(uid) {
      const idx = store.entries.findIndex(e => e.uid === uid);
      if (idx < 0) return;
      const removed = store.entries.splice(idx, 1)[0];
      if (removed?.parsed?.coreName) Bridge.removeSpriteToken(removed.parsed.coreName, removed.scopeId || '');
      if (store.activeUid === uid) {
        const next = store.entries[Math.min(idx, store.entries.length - 1)] || null;
        store.activeUid = next ? next.uid : null; resetLocks();
      }
      renderRosterUI(); renderVaultSprites(); rebuildStageData();
      if (store.activePage === 'theater' && store.stageData) ctrl.replay();
      showStatus(`已移除「${removed.label}」`);
    }

    const makeDocCanvas = (w, h) => { if (!doc || typeof doc.createElement !== 'function') return null; const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
    const thumbRenderer = CQPixelEngine.createRenderer({ createCanvas: makeDocCanvas });

    function renderVaultSprites() {
      const list = Bridge.listSpriteTokens();
      for (const targetId of ['bank-list', 'vault-sprite-list']) {
        const el = doc.getElementById(targetId);
        if (!el) continue;
        el.innerHTML = '';
        if (!list.length) {
          el.innerHTML = '<div class="empty-hint">暂无已封存的战斗立绘。创作完成后点「存入舞台与立绘库」即可自动收录。</div>';
          continue;
        }
        for (const tk of list) {
          const row = doc.createElement('div'); row.className = 'item-row';
          const bankEntry = win.__MVU_SPRITE_BANK__ && (win.__MVU_SPRITE_BANK__.resolve ? win.__MVU_SPRITE_BANK__.resolve(tk.name, { scopeId: tk.scopeId === 'global' ? '' : tk.scopeId }) : win.__MVU_SPRITE_BANK__.get(tk.name));
          if (bankEntry && bankEntry.rig && targetId === 'vault-sprite-list') {
            const thumb = doc.createElement('canvas'); thumb.width = 36; thumb.height = 36;
            thumb.style.cssText = 'width:36px;height:36px;image-rendering:pixelated;border:1px solid rgba(210,161,72,0.45);background:#120e0a;flex-shrink:0;';
            try { thumbRenderer.renderToCanvas(bankEntry.rig, { canvas: thumb, pixelScale: 2, frameIndex: 0 }); } catch (_) {}
            row.appendChild(thumb);
          }
          const mainDiv = doc.createElement('div'); mainDiv.className = 'item-main';
          mainDiv.innerHTML = `<div class="item-name">${escHtml(tk.name)} <span class="tag gold">战斗立绘</span></div><div class="item-sub">${escHtml(tk.camp || '友方')} · ${escHtml(tk.role || '旅人')}${tk.scopeId && tk.scopeId !== 'global' ? ' · 范围:' + escHtml(tk.scopeId) : ''}</div>`;
          const actDiv = doc.createElement('div'); actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
          actDiv.innerHTML = '<button type="button" class="btn sm cyan" data-ed="1">✎</button><button type="button" class="btn sm danger" data-rm="1">✕ 移除</button>';
          actDiv.querySelector('[data-ed]').addEventListener('click', () => {
            if (bankEntry && bankEntry.rig) {
              FreeDraw.loadRig(bankEntry.rig, { targetKind: 'character', label: tk.name });
              switchPage('freedraw', false);
            }
          });
          actDiv.querySelector('[data-rm]').addEventListener('click', async () => {
            const ok = await MVU_DIALOG.confirm({ title: '确认移除战斗立绘', message: `确定要移除「${tk.name}」吗？`, confirmText: '确认移除', danger: true });
            if (!ok) return;
            Bridge.removeSpriteToken(tk.name, tk.scopeId === 'global' ? '' : tk.scopeId);
            renderVaultSprites(); showStatus(`✓ 已移除战斗立绘「${tk.name}」`);
          });
          row.appendChild(mainDiv); row.appendChild(actDiv);
          el.appendChild(row);
        }
      }
      const cntEl = doc.getElementById('vault-sprite-count');
      if (cntEl) cntEl.textContent = String(list.length);
    }

    function ensureActivePackId() {
      const packs = Bridge.listWorldPacks();
      if (!packs.length) { store.activePackId = null; return null; }
      if (!store.activePackId || !packs.some(p => p.packId === store.activePackId)) store.activePackId = packs[0].packId;
      return store.activePackId;
    }

    function syncPackSelectors() {
      const packs = Bridge.listWorldPacks(); ensureActivePackId();
      for (const sid of ['wp-select', 'subapi-target-pack', 'commit-wp-pack']) {
        const sel = doc.getElementById(sid); if (!sel) continue;
        sel.innerHTML = '';
        if (!packs.length) { const o = doc.createElement('option'); o.value = ''; o.textContent = '（暂无秘宝包，可点新建）'; sel.appendChild(o); }
        else {
          for (const p of packs) {
            const o = doc.createElement('option'); o.value = p.packId;
            o.textContent = `${p.label} (${p.counts.items}道 / ${p.counts.weaponVariants}武 / ${p.counts.vfx}效)`;
            if (p.packId === store.activePackId) o.selected = true;
            sel.appendChild(o);
          }
        }
      }
    }

    function renderAssetVaultPage() {
      renderVaultSprites();
      syncPackSelectors();
      const pack = store.activePackId ? Bridge.getWorldPack(store.activePackId) : null;
      const elEn = doc.getElementById('wp-toggle-enable'), elDel = doc.getElementById('wp-delete-pack'), elExp = doc.getElementById('wp-export-pack');
      const elWrap = doc.getElementById('wp-assets-wrap'), elTele = doc.getElementById('wp-wa-tele');

      elTele.innerHTML = `<span>当前已启用秘宝：</span>道具 ${WA.getActiveItems().length} · 武器 ${WA.getActiveWeaponVariants().length} · 特效 ${WA.getActiveVfx().length}`;
      elEn.disabled = !pack; elDel.disabled = !pack; elExp.disabled = !pack;

      if (!pack) {
        elEn.textContent = '暂无秘宝包';
        elWrap.innerHTML = '<div class="empty-hint">暂无自定义世界观秘宝包。点击「+ 新建秘宝包」后即可收藏专属武器、道具与特效。</div>';
        return;
      }
      elEn.textContent = pack.enabled ? '✓ 已启用' : '⏸ 已停用';
      elEn.classList.toggle('green', pack.enabled);
      elWrap.innerHTML = '';

      for (const sec of [
        { key: 'weaponVariants', title: '⚔ 武器外观', tagCls: 'gold' },
        { key: 'items', title: '🎒 道具与奇物', tagCls: 'cyan' },
        { key: 'vfx', title: '⚡ 专属特效', tagCls: '' }
      ]) {
        const entries = Object.values(pack[sec.key] || {});
        const box = doc.createElement('div'); box.className = 'panel-box';
        box.innerHTML = `<div class="panel-title"><span>${sec.title} (${entries.length})</span></div>`;
        if (!entries.length) {
          const h = doc.createElement('div'); h.className = 'empty-hint'; h.textContent = '暂无条目'; box.appendChild(h);
        } else {
          const list = doc.createElement('div'); list.className = 'item-list';
          for (const item of entries) {
            const row = doc.createElement('div'); row.className = 'item-row';
            const thumb = doc.createElement('canvas'); thumb.width = 36; thumb.height = 36;
            thumb.style.cssText = 'width:36px;height:36px;image-rendering:pixelated;border:1px solid rgba(210,161,72,0.45);background:#120e0a;flex-shrink:0;';
            if (item.rig) { try { thumbRenderer.renderToCanvas(item.rig, { canvas: thumb, pixelScale: 2, frameIndex: 0 }); } catch (_) {} }
            const mainDiv = doc.createElement('div'); mainDiv.className = 'item-main';
            mainDiv.innerHTML = `<div class="item-name"><span class="tag ${escHtml(sec.tagCls)}">${escHtml(item.label || item.name)}</span></div><div class="item-sub">关键词：${escHtml(item.matchRegex || '默认')}</div>`;
            const actDiv = doc.createElement('div'); actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
            actDiv.innerHTML = '<button type="button" class="btn sm cyan" data-ed="1">✎</button><button type="button" class="btn sm danger" data-rm="1">✕</button>';
            actDiv.querySelector('[data-ed]').addEventListener('click', () => {
              FreeDraw.loadRig(item.rig, { targetKind: 'world_asset', packId: pack.packId, slotType: sec.key, entryId: item.id, label: item.label || item.name, matchRegex: item.matchRegex || '', parentWeaponKey: item.parentWeaponKey, motionPreset: item.motionPreset, role: item.role, anchor: item.anchor, mode: item.mode, toneKey: item.toneKey });
              switchPage('freedraw', false);
            });
            actDiv.querySelector('[data-rm]').addEventListener('click', () => { Bridge.removePackEntry(pack.packId, sec.key, item.id); renderAssetVaultPage(); showStatus('已删除素材条目'); });
            row.appendChild(thumb); row.appendChild(mainDiv); row.appendChild(actDiv);
            list.appendChild(row);
          }
          box.appendChild(list);
        }
        elWrap.appendChild(box);
      }
    }

    doc.getElementById('btn-prev-preset').addEventListener('click', () => { if (!store.entries.length) return; const i = store.entries.findIndex(e => e.uid === store.activeUid); selectEntry(store.entries[(i - 1 + store.entries.length) % store.entries.length].uid); });
    doc.getElementById('btn-next-preset').addEventListener('click', () => { if (!store.entries.length) return; const i = store.entries.findIndex(e => e.uid === store.activeUid); selectEntry(store.entries[(i + 1) % store.entries.length].uid); });
    doc.getElementById('btn-replay').addEventListener('click', () => store.stageData && ctrl.replay());
    doc.getElementById('btn-preview').addEventListener('click', () => store.stageData && ctrl.showPreview());
    doc.getElementById('btn-edit-in-draw').addEventListener('click', () => switchPage('freedraw', true));
    doc.getElementById('btn-cq-color').addEventListener('click', (e) => {
      store.cqColorMode = store.cqColorMode === 'cq_orig' ? 'mvu' : 'cq_orig';
      e.currentTarget.textContent = store.cqColorMode === 'cq_orig' ? '原彩模式' : '版画套色';
      e.currentTarget.classList.toggle('gold', store.cqColorMode === 'cq_orig');
      rebuildStageData(); K.repaintAllActiveStages();
    });
    doc.getElementById('btn-plaque').addEventListener('click', (e) => {
      store.plaquePreview = !store.plaquePreview;
      e.currentTarget.textContent = store.plaquePreview ? '立绘框:开' : '立绘框:关';
      e.currentTarget.classList.toggle('active', store.plaquePreview);
      rebuildStageData(); K.repaintAllActiveStages();
    });
    doc.getElementById('btn-break').addEventListener('click', (e) => {
      K.prefs.enableFrameBreak = !K.prefs.enableFrameBreak;
      e.currentTarget.classList.toggle('active', K.prefs.enableFrameBreak);
      e.currentTarget.textContent = K.prefs.enableFrameBreak ? '特效:开' : '特效:关';
      rebuildStageData(); if (store.stageData) ctrl.replay();
    });
    const elAutoAiBtn = doc.getElementById('btn-auto-subapi');
    function syncAutoSubApiBtn() {
      if (!elAutoAiBtn) return;
      const on = Boolean(studioPrefs.autoSubApiPaint);
      elAutoAiBtn.textContent = on ? 'AI开关:开' : 'AI开关:关';
      elAutoAiBtn.className = 'btn sm ' + (on ? 'green' : 'danger');
    }
    syncAutoSubApiBtn();
    if (elAutoAiBtn) elAutoAiBtn.addEventListener('click', () => {
      studioPrefs.autoSubApiPaint = !studioPrefs.autoSubApiPaint;
      saveStudioPrefs(); syncAutoSubApiBtn();
      showStatus(studioPrefs.autoSubApiPaint ? '✓ 已开启 AI 绘图接口调用' : '⏸ 已暂停 AI 接口调用（仅本地运行）');
    });

    doc.getElementById('btn-new-template-char').addEventListener('click', () => {
      const starter = makeStarterTemplateEntry();
      store.entries.unshift(starter);
      store.activeUid = starter.uid;
      resetLocks(); renderRosterUI(); rebuildStageData();
      if (store.stageData) ctrl.replay();
      showStatus('✓ 已添加一个中性通用素体，可进画板编辑或挂载自定件');
    });

    function resolveActiveBankScopeId() {
      const scopeSel = doc.getElementById('bank-scope-mode')?.value || 'auto';
      if (scopeSel !== 'auto' || !WA) return '';
      if (typeof WA.getEnabledPacks === 'function') {
        const packs = WA.getEnabledPacks() || [];
        const custom = packs.find(p => p && typeof p === 'object' && p.isCustomAssetPack && p.id);
        if (custom) return String(custom.id).trim();
      }
      if (typeof WA.getEnabledPackIds === 'function') {
        const ids = WA.getEnabledPackIds() || [];
        const nonBuiltin = ids.find(id => id && id !== 'realistic' && id !== 'fantasy');
        if (nonBuiltin) return String(nonBuiltin).trim();
        if (ids[0]) return String(ids[0]).trim();
      }
      return '';
    }

    doc.getElementById('btn-export-token').addEventListener('click', () => {
      const entry = getActiveEntry(); if (!store.stageData || !entry) { showStatus('请先创建或选择一个角色', true); return; }
      const ch = store.stageData.roster.character, pal = K.getPal();
      const resolved = RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig });
      const activePackId = resolveActiveBankScopeId();
      entry.scopeId = activePackId;
      const rawAliases = (doc.getElementById('bank-aliases-input')?.value || '').split(/[,，、;；]/).map(s => s.trim()).filter(Boolean);
      Bridge.saveSpriteToken(ch.coreName, {
        scopeId: activePackId, aliases: rawAliases, rig: resolved.rig, dna: ch.spriteDna,
        meta: { camp: ch.camp, role: ch.role, toneKey: ch.toneKey, cqColorMode: store.cqColorMode }
      });
      renderVaultSprites(); showStatus(`✓ 已封存「${ch.coreName}」到战斗立绘库`);
    });

    doc.querySelectorAll('[data-outline]').forEach(btn => btn.addEventListener('click', () => {
      store.outlineMode = btn.dataset.outline;
      doc.querySelectorAll('[data-outline]').forEach(b => b.classList.toggle('active', b === btn));
      rebuildStageData(); K.repaintAllActiveStages();
    }));
    let _ratioRaf = 0;
    doc.getElementById('outline-ratio').addEventListener('input', (e) => {
      store.outlineRatio = Number(e.target.value);
      doc.getElementById('outline-ratio-val').textContent = store.outlineRatio.toFixed(2);
      const _raf = win.requestAnimationFrame || requestAnimationFrame;
      if (!_ratioRaf) _ratioRaf = _raf(() => { _ratioRaf = 0; rebuildStageData(); K.repaintAllActiveStages(); });
    });
    doc.querySelectorAll('[data-pal]').forEach(btn => btn.addEventListener('click', () => {
      K.prefs.paletteId = btn.dataset.pal;
      doc.querySelectorAll('[data-pal]').forEach(b => b.classList.toggle('active', b === btn));
      K.clearPatternCache(); K.clearBackdropCache(); syncCssPal(); rebuildStageData(); K.repaintAllActiveStages();
    }));
    doc.querySelectorAll('[data-pack]').forEach(btn => btn.addEventListener('click', () => {
      WA.togglePack(btn.dataset.pack); const en = WA.getEnabledPackIds();
      doc.querySelectorAll('[data-pack]').forEach(b => b.classList.toggle('active', en.includes(b.dataset.pack)));
      rebuildStageData(); if (store.stageData) ctrl.replay();
    }));
    doc.getElementById('anim-preset').addEventListener('change', (e) => { store.animPreset = e.target.value; rebuildStageData(); if (store.stageData) ctrl.replay(); });

    const lockMap = { 'lock-rig': 'bodyRig', 'lock-headbase': 'headBase', 'lock-hair': 'hairSlot', 'lock-head': 'headSlot', 'lock-face': 'faceSlot', 'lock-garb': 'garbSlot', 'lock-hand': 'handSlot', 'lock-pose': 'poseState', 'lock-legs': 'legsSlot', 'lock-back': 'backSlot', 'lock-theme': 'colorTheme' };
    Object.entries(lockMap).forEach(([elId, key]) => {
      const el = doc.getElementById(elId);
      if (!el) return;
      el.addEventListener('change', (e) => {
        if (!store.entries.length) {
          const starter = makeStarterTemplateEntry();
          store.entries.unshift(starter); store.activeUid = starter.uid; renderRosterUI();
        }
        const entry = getActiveEntry();
        if (entry) entry.customRig = null;
        store.dnaLocks[key] = e.target.value;
        rebuildStageData(); if (store.stageData) ctrl.replay();
      });
    });
    doc.getElementById('btn-reset-locks').addEventListener('click', () => { resetLocks(); rebuildStageData(); if (store.stageData) ctrl.replay(); });
    doc.getElementById('btn-random-dna').addEventListener('click', () => {
      if (!store.entries.length) {
        const starter = makeStarterTemplateEntry();
        store.entries.unshift(starter); store.activeUid = starter.uid; renderRosterUI();
      }
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const entry = getActiveEntry(); if (entry) entry.customRig = null;
      const builtinOff = MVU_PART_LIB.isBuiltinDisabled();
      const customKeys = (slot) => MVU_PART_LIB.listParts(slot).map(p => 'cpart:' + p.id);
      if (builtinOff && MVU_PART_LIB.listParts().length === 0) {
        showStatus('当前仅用自定义部件模式且部件库为空，请先拆入自定义部件', true);
        return;
      }
      const pickSlot = (slot, builtins) => {
        const c = customKeys(slot);
        if (builtinOff) return c.length ? pick(c) : 'none';
        const pool = builtins.concat(c);
        return pool.length ? pick(pool) : 'auto';
      };
      const rnd = {
        bodyRig: 'human',
        headBase: pick(MVU_CHAR_COMPILER.VALID_HEAD_BASES),
        hairSlot: 'none',
        headSlot: pickSlot('head', ['none']),
        faceSlot: pick(MVU_CHAR_COMPILER.VALID_FACES),
        garbSlot: pickSlot('torso', ['neutral']),
        colorTheme: 'NEUTRAL',
        handSlot: 'none',
        legsSlot: pickSlot('legs', ['auto']),
        backSlot: pickSlot('back', ['none']),
        poseState: pick(['stand', 'float'])
      };
      Object.assign(store.dnaLocks, rnd);
      Object.entries(lockMap).forEach(([elId, key]) => { const el = doc.getElementById(elId); if (el && rnd[key] !== undefined) el.value = rnd[key]; });
      rebuildStageData(); if (store.stageData) ctrl.replay();
      showStatus('🎲 已随机切换中性神态与自定义部件');
    });

    doc.getElementById('wp-select').addEventListener('change', (e) => { store.activePackId = e.target.value || null; renderAssetVaultPage(); });
    doc.getElementById('wp-new-pack').addEventListener('click', async () => {
      const nm = await MVU_DIALOG.prompt({ title: '+ 新建世界观秘宝包', message: '输入秘宝包名称（如：自定义世界观资产包）', defaultValue: '自定义世界观资产包', confirmText: '创建' });
      if (!nm || !nm.trim()) return;
      const pid = 'pack_' + Date.now().toString(36);
      Bridge.createWorldPack(pid, { label: nm.trim(), description: '自定义秘宝包', enabled: true });
      store.activePackId = pid; renderAssetVaultPage(); showStatus(`✓ 已新建「${nm.trim()}」`);
    });
    doc.getElementById('wp-toggle-enable').addEventListener('click', () => {
      const p = store.activePackId ? Bridge.getWorldPack(store.activePackId) : null; if (!p) return;
      Bridge.setWorldPackEnabled(p.packId, !p.enabled); renderAssetVaultPage();
      showStatus(!p.enabled ? `✓ 已启用「${p.label}」` : `已停用「${p.label}」`);
    });
    doc.getElementById('wp-delete-pack').addEventListener('click', async () => {
      const p = store.activePackId ? Bridge.getWorldPack(store.activePackId) : null; if (!p) return;
      const ok = await MVU_DIALOG.confirm({ title: '确认删除秘宝包', message: `即将永久删除「${p.label}」及其全部素材，此操作不可撤销。`, confirmText: '确认删除', danger: true });
      if (!ok) return;
      Bridge.deleteWorldPack(p.packId); store.activePackId = null; renderAssetVaultPage();
      showStatus(`✓ 已删除「${p.label}」`);
    });
    doc.getElementById('wp-export-pack').addEventListener('click', () => {
      const p = store.activePackId ? Bridge.exportWorldPack(store.activePackId) : null; if (!p) return;
      const a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
      a.download = `${p.packId}.worldpack.json`; a.click(); URL.revokeObjectURL(a.href);
    });
    doc.getElementById('wp-import-file').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => {
        try { const res = Bridge.importWorldPack(JSON.parse(String(r.result || '')), { mergeMode: 'merge', autoEnable: true }); store.activePackId = res.packId; renderAssetVaultPage(); showStatus(`✓ 已导入合并「${res.label}」`); }
        catch (err) { showStatus('✕ ' + err.message, true); } e.target.value = '';
      }; r.readAsText(f);
    });

    const elCommitWpModal = doc.getElementById('commit-wp-modal'); let pendingFdRig = null;
    function openCommitWorldModal(rig, meta) {
      pendingFdRig = rig;
      if (!Bridge.listWorldPacks().length) { const pid = 'pack_' + Date.now().toString(36); Bridge.createWorldPack(pid, { label: '默认秘宝包', enabled: true }); store.activePackId = pid; }
      syncPackSelectors();
      if (meta.packId) doc.getElementById('commit-wp-pack').value = meta.packId;
      doc.getElementById('commit-wp-slot').value = meta.slotType || 'weaponVariants';
      doc.getElementById('commit-wp-label').value = meta.label || rig.name || '自定义素材';
      doc.getElementById('commit-wp-regex').value = meta.matchRegex || meta.label || rig.name || '';
      doc.getElementById('commit-wp-parent').value = meta.parentWeaponKey || 'blade_sword';
      doc.getElementById('commit-wp-motion').value = meta.motionPreset || 'melee_sweep';
      doc.getElementById('commit-wp-entry-id').value = meta.entryId || '';
      doc.getElementById('commit-wp-tone').value = meta.toneKey || 'GOLD';
      doc.getElementById('commit-wp-autoroute').value = meta.autoRoute === false ? '0' : '1';
      doc.getElementById('commit-wp-item-mode').value = meta.mode || 'thrown_attack';
      doc.getElementById('commit-wp-vfx-role').value = meta.role || 'trajectory';
      doc.getElementById('commit-wp-vfx-anchor').value = meta.anchor || 'target';
      doc.getElementById('commit-wp-vfx-form').value = meta.form || '斩击';
      doc.getElementById('commit-wp-vfx-elem').value = meta.elem || '无';
      const syncCommitFields = (stVal) => {
        doc.getElementById('commit-wp-wep-fields').style.display = stVal === 'weaponVariants' ? 'grid' : 'none';
        doc.getElementById('commit-wp-autoroute-wrap').style.display = stVal === 'weaponVariants' ? 'flex' : 'none';
        doc.getElementById('commit-wp-item-fields').style.display = stVal === 'items' ? 'grid' : 'none';
        doc.getElementById('commit-wp-vfx-fields').style.display = stVal === 'vfx' ? 'grid' : 'none';
      };
      syncCommitFields(doc.getElementById('commit-wp-slot').value);
      elCommitWpModal.classList.add('open');
    }
    doc.getElementById('commit-wp-slot').addEventListener('change', (e) => {
      const v = e.target.value;
      doc.getElementById('commit-wp-wep-fields').style.display = v === 'weaponVariants' ? 'grid' : 'none';
      doc.getElementById('commit-wp-autoroute-wrap').style.display = v === 'weaponVariants' ? 'flex' : 'none';
      doc.getElementById('commit-wp-item-fields').style.display = v === 'items' ? 'grid' : 'none';
      doc.getElementById('commit-wp-vfx-fields').style.display = v === 'vfx' ? 'grid' : 'none';
    });
    doc.getElementById('btn-commit-wp-close').addEventListener('click', () => elCommitWpModal.classList.remove('open'));
    doc.getElementById('btn-commit-wp-save').addEventListener('click', () => {
      if (!pendingFdRig) return;
      const packId = doc.getElementById('commit-wp-pack').value, slotType = doc.getElementById('commit-wp-slot').value;
      const label = doc.getElementById('commit-wp-label').value.trim() || '自定义素材';
      const matchRegex = doc.getElementById('commit-wp-regex').value.trim() || label;
      const existingId = doc.getElementById('commit-wp-entry-id').value.trim();
      const toneKey = doc.getElementById('commit-wp-tone').value || 'GOLD';
      const entry = { id: existingId || (slotType + '_' + Date.now().toString(36)), label, name: label, matchRegex, toneKey, rig: pendingFdRig };
      if (slotType === 'weaponVariants') {
        entry.parentWeaponKey = doc.getElementById('commit-wp-parent').value;
        entry.motionPreset = doc.getElementById('commit-wp-motion').value;
        entry.autoRoute = doc.getElementById('commit-wp-autoroute').value === '1';
      } else if (slotType === 'items') {
        entry.mode = doc.getElementById('commit-wp-item-mode').value || 'thrown_attack';
      } else {
        entry.role = doc.getElementById('commit-wp-vfx-role').value || 'trajectory';
        entry.anchor = doc.getElementById('commit-wp-vfx-anchor').value || 'target';
        entry.form = doc.getElementById('commit-wp-vfx-form').value || '斩击';
        entry.elem = doc.getElementById('commit-wp-vfx-elem').value || '无';
      }
      Bridge.upsertPackEntry(packId, slotType, entry); store.activePackId = packId; elCommitWpModal.classList.remove('open');
      switchPage('worldpack'); showStatus(`✓ 已保存「${label}」并启用`);
    });

    const subCfg = SubPainter.loadPainterConfig();
    const elSubCreation = doc.getElementById('subapi-creation-mode'), elSubSubMode = doc.getElementById('subapi-sub-mode');
    const elSubPrompt = doc.getElementById('subapi-prompt'), elSubExtra = doc.getElementById('subapi-extra-prompt');
    const elSubPromptBox = doc.getElementById('subapi-prompt-box'), elSubPrev = doc.getElementById('subapi-preview'), elSubStats = doc.getElementById('subapi-stats');
    const elSubBtnDraw = doc.getElementById('btn-subapi-draw'), elSubBtnApply = doc.getElementById('btn-subapi-apply'), elSubBtnAscii = doc.getElementById('btn-subapi-view-ascii');
    const elSlotSyntax = doc.getElementById('subapi-slot-syntax'), elSlotAesth = doc.getElementById('subapi-slot-aesthetic'), elSlotRef = doc.getElementById('subapi-slot-ref');
    const elRefPill = doc.getElementById('wizard-ref-pill'), elRefText = doc.getElementById('wizard-ref-text'), elBtnClearRef = doc.getElementById('btn-clear-ref');
    const elBibleEditor = doc.getElementById('bible-editor');
    const subPrevRenderer = CQPixelEngine.createRenderer({ createCanvas: makeDocCanvas });
    let pendingSubResult = null;

    if (elSlotSyntax) elSlotSyntax.value = initSyntax;
    if (elSlotAesth) elSlotAesth.value = initAesthetic;
    if (elBibleEditor) elBibleEditor.value = bibleState.text;

    if (elSubBtnAscii) {
      elSubBtnAscii.addEventListener('click', async () => {
        if (!pendingSubResult || !pendingSubResult.rig) return;
        const vp = Codec.renderRigToAsciiViewport(pendingSubResult.rig);
        await MVU_DIALOG.alert({
          title: `👁 2D 总装字符透视图 (${vp.width}×${vp.height})`,
          message: vp.text || '(空画布)',
          confirmText: '关闭'
        });
      });
    }

    function syncRefPill() {
      const txt = (SubPainter.getReservedSlots().isolatedRefSlot || '').trim();
      if (txt) {
        const m = txt.match(/name:\s*([^|\n]+)/);
        const nm = m ? m[1].trim() : '参考图';
        const slots = (txt.match(/=== \[SLOT:/g) || []).length;
        elRefPill.classList.remove('empty');
        elRefText.textContent = `✓ 已载入参考手稿「${nm}」（已拆 ${slots} 个部位，AI 将自动参考）`;
        elBtnClearRef.style.display = 'inline-flex';
      } else {
        elRefPill.classList.add('empty');
        elRefText.textContent = '当前未附带参考图（将按默认通用 1D 语义规范生成）';
        elBtnClearRef.style.display = 'none';
      }
    }
    syncRefPill();

    function syncApiStatusBadge() {
      const b = doc.getElementById('api-status-badge');
      if (!b) return;
      const ready = subCfg.channelMode === 'tavern_profile' || Boolean(subCfg.apiUrl && subCfg.model);
      b.textContent = ready ? `已就绪 · ${subCfg.model || '酒馆预设'}` : '待配置接口';
      b.className = 'badge ' + (ready ? 'green' : 'gold');
    }

    function syncSubModeUI() {
      const cm = elSubCreation.value; elSubSubMode.innerHTML = '';
      const opts = cm === 'world_pack_asset'
        ? [['weaponVariants', '⚔ 武器外观'], ['items', '🎒 道具 / 奇物'], ['vfx', '⚡ 专属特效']]
        : [['v6_full_slot', '全槽 1D 自由生成（默认·推荐）'], ['part_patch', '给当前角色 1D 增绘部件'], ['full_rig', '底层自由多图层 Rig 生成']];
      for (const [v, t] of opts) { const o = doc.createElement('option'); o.value = v; o.textContent = t; elSubSubMode.appendChild(o); }
      doc.getElementById('subapi-pack-row').style.display = cm === 'world_pack_asset' ? 'flex' : 'none';
      elSubBtnApply.textContent = cm === 'world_pack_asset' ? '🌍 存入秘宝包并启用' : '◆ 存入舞台与立绘库';
      syncPackSelectors();
    }

    function openAiPage(cm = 'character_token', sm = null) {
      elSubCreation.value = cm; syncSubModeUI(); if (sm) elSubSubMode.value = sm;
      switchPage('bible', false);
    }

    const VALID_API_SOURCES = new Set(['openai', 'claude', 'makersuite', 'custom']);
    const normApiSource = (v) => {
      const s = String(v || '').trim();
      return VALID_API_SOURCES.has(s) ? s : 'openai';
    };
    const elSubSource = doc.getElementById('subapi-source');

    function saveSubCfg() {
      subCfg.channelMode = doc.getElementById('subapi-chan').value;
      if (elSubSource) subCfg.apiSource = normApiSource(elSubSource.value);
      subCfg.apiUrl = doc.getElementById('subapi-url').value.trim();
      subCfg.apiKey = doc.getElementById('subapi-key').value.trim();
      subCfg.model = doc.getElementById('subapi-model').value.trim();
      subCfg.extraPrompt = elSubExtra.value;
      SubPainter.savePainterConfig(subCfg);
      syncApiStatusBadge();
    }
    doc.getElementById('subapi-chan').value = subCfg.channelMode || 'direct_fetch';
    subCfg.apiSource = normApiSource(subCfg.apiSource);
    if (elSubSource) elSubSource.value = subCfg.apiSource;
    doc.getElementById('subapi-url').value = subCfg.apiUrl || '';
    doc.getElementById('subapi-key').value = subCfg.apiKey || '';
    doc.getElementById('subapi-model').value = subCfg.model || '';
    elSubExtra.value = subCfg.extraPrompt || '';
    syncSubModeUI();
    syncApiStatusBadge();

    ['subapi-chan', 'subapi-source', 'subapi-url', 'subapi-key', 'subapi-model', 'subapi-extra-prompt'].forEach(id => doc.getElementById(id)?.addEventListener('change', saveSubCfg));
    elSubCreation.addEventListener('change', syncSubModeUI);

    doc.getElementById('char-cutscene-mode')?.addEventListener('change', (e) => {
      store.charCutsceneMode = e.target.value || 'debut';
      rebuildStageData();
      if (store.stageData) ctrl.replay();
    });

    let _ruleTimer = null;
    const saveRulesDebounced = () => {
      clearTimeout(_ruleTimer);
      _ruleTimer = setTimeout(() => {
        const refVal = (elSlotRef && elSlotRef.value || '').trim();
        SubPainter.setReservedSlots({
          syntaxRuleSlot: elSlotSyntax.value,
          aestheticRuleSlot: elSlotAesth.value,
          isolatedRefSlot: refVal
        });
        if (!refVal && typeof setActiveRefNone === 'function') setActiveRefNone();
        saveLs(STORAGE_SYNTAX_KEY, elSlotSyntax.value);
        saveLs(STORAGE_AESTH_KEY, elSlotAesth.value);
        syncRefPill();
      }, 250);
    };
    [elSlotSyntax, elSlotAesth, elSlotRef].forEach(el => el && el.addEventListener('input', saveRulesDebounced));

    elBibleEditor?.addEventListener('input', () => { bibleState.text = elBibleEditor.value; saveLs(STORAGE_BIBLE_KEY, bibleState.text); });

    doc.getElementById('btn-bible-copy')?.addEventListener('click', () => {
      const full = `【编译与字母表规则】\n${elSlotSyntax.value}\n\n【像素画美学硬约束】\n${elSlotAesth.value}`;
      copyTextSafe(full, '✓ 已复制当前美学与编译规则');
    });
    doc.getElementById('btn-rules-restore-default')?.addEventListener('click', () => {
      elSlotSyntax.value = DEFAULT_SYNTAX_RULE;
      elSlotAesth.value = DEFAULT_AESTHETIC_RULE;
      bibleState.text = DEFAULT_BIBLE_MD;
      if (elBibleEditor) elBibleEditor.value = DEFAULT_BIBLE_MD;
      saveLs(STORAGE_SYNTAX_KEY, DEFAULT_SYNTAX_RULE);
      saveLs(STORAGE_AESTH_KEY, DEFAULT_AESTHETIC_RULE);
      saveLs(STORAGE_BIBLE_KEY, DEFAULT_BIBLE_MD);
      SubPainter.setReservedSlots({ syntaxRuleSlot: DEFAULT_SYNTAX_RULE, aestheticRuleSlot: DEFAULT_AESTHETIC_RULE });
      showStatus('↺ 已恢复默认美学与编译规则');
    });
    doc.getElementById('btn-bible-export')?.addEventListener('click', () => {
      const a = doc.createElement('a');
      a.href = URL.createObjectURL(new Blob([elBibleEditor.value], { type: 'text/markdown;charset=utf-8' }));
      a.download = '通用像素美学规范.md'; a.click(); URL.revokeObjectURL(a.href);
    });
    doc.getElementById('btn-open-subapi').addEventListener('click', () => openAiPage('character_token', 'v6_full_slot'));
    doc.getElementById('fd-open-subapi').addEventListener('click', () => openAiPage(FreeDraw.getMeta().targetKind === 'world_asset' ? 'world_pack_asset' : 'character_token'));
    doc.getElementById('btn-subapi-sync').addEventListener('click', () => {
      const sh = SubPainter.readSharedSubApiConfig(); if (!sh) { showStatus('未检测到酒馆本地接口配置', true); return; }
      Object.assign(subCfg, sh);
      subCfg.apiSource = normApiSource(subCfg.apiSource);
      SubPainter.savePainterConfig(subCfg);
      doc.getElementById('subapi-chan').value = subCfg.channelMode;
      if (elSubSource) elSubSource.value = subCfg.apiSource;
      doc.getElementById('subapi-url').value = subCfg.apiUrl;
      doc.getElementById('subapi-key').value = subCfg.apiKey;
      doc.getElementById('subapi-model').value = subCfg.model;
      syncApiStatusBadge(); showStatus('✓ 已同步酒馆接口配置');
    });
    doc.getElementById('btn-subapi-reset').addEventListener('click', () => {
      elSubPrompt.value = ''; elSubExtra.value = ''; subCfg.extraPrompt = ''; SubPainter.savePainterConfig(subCfg);
      pendingSubResult = null; elSubBtnDraw.disabled = true; elSubBtnApply.disabled = true; if (elSubBtnAscii) elSubBtnAscii.disabled = true;
      elSubStats.textContent = '已重置当前输入（接口地址与密钥已保留）。';
    });

    function getBaseRigForPatch() {
      const entry = getActiveEntry(); if (!entry || !store.stageData) return FreeDraw.makeBlankRig('画布', 32);
      const ch = store.stageData.roster.character, pal = K.getPal();
      return RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig }).rig;
    }

    function buildCurrentMessages() {
      const cm = elSubCreation.value, sm = elSubSubMode.value;
      if (cm === 'character_token' && sm === 'v6_full_slot') {
        const slots = SubPainter.getReservedSlots();
        return Codec.buildHybridDecompilePrompt(elSubPrompt.value || '参考默认规范，创作一位有独特发型、服饰与背饰的像素角色', {
          mode: 'full_slot',
          syntaxRuleText: slots.syntaxRuleSlot,
          aestheticRuleText: slots.aestheticRuleSlot,
          isolatedRefText: slots.isolatedRefSlot,
          extraPrompt: elSubExtra.value
        });
      }
      const pack = doc.getElementById('subapi-target-pack').value ? Bridge.getWorldPack(doc.getElementById('subapi-target-pack').value) : null;
      return SubPainter.buildPaintMessages({ creationMode: cm, subMode: sm, prompt: elSubPrompt.value || '演示需求', extraPrompt: elSubExtra.value, baseRig: getBaseRigForPatch(), worldPackMeta: pack });
    }

    doc.getElementById('btn-subapi-preview-prompt').addEventListener('click', () => {
      if (elSubPromptBox.style.display !== 'none') { elSubPromptBox.style.display = 'none'; return; }
      try {
        const msgs = buildCurrentMessages();
        elSubPromptBox.textContent = msgs.map(m => `[${m.role === 'system' ? '系统规则' : '本次需求'}]\n${m.content}`).join('\n\n');
        elSubPromptBox.style.display = 'block';
      } catch (e) { showStatus(e.message, true); }
    });

    function buildPaletteSwatchesHtml(rig) {
      if (!rig || !rig.palette) return '';
      const pickKeys = ['h', 'g', 't', 'a', 'e', 'M'];
      const hexes = [];
      for (const k of pickKeys) {
        const v = rig.palette[k];
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (hx && !hexes.includes(hx)) hexes.push(hx);
      }
      if (!hexes.length) {
        for (const v of Object.values(rig.palette).slice(0, 6)) {
          const hx = typeof v === 'string' ? v : (v && v.hex);
          if (hx && !hexes.includes(hx)) hexes.push(hx);
        }
      }
      if (!hexes.length) return '';
      return '<div class="swatch-row">' + hexes.map(hx => `<span class="swatch-dot" style="background:${safeCssHex(hx)}" title="${escHtml(hx)}"></span>`).join('') + '</div>';
    }

    function applySubRaw(rawText, srcTag) {
      const cm = elSubCreation.value, sm = elSubSubMode.value;
      const looksHybrid = /MVU_UNIVERSAL_1D_V3|MVU_CHAR_BLUEPRINT_V6_HYBRID|@MVU_ISOLATED_REF_V1|"coordSpace"\s*:\s*"unified32"|"customParts"\s*:/.test(String(rawText || ''));
      if (cm === 'character_token' && (sm === 'v6_full_slot' || looksHybrid)) {
        const dec = Codec.decompileIsolatedTextToRig(rawText, null, { rigLib: RigLib });
        const lint = Codec.lintCqRig(dec.rig, { autoFix: true });
        pendingSubResult = { creationMode: cm, mode: sm, rig: dec.rig, lint };
        subPrevRenderer.renderToCanvas(dec.rig, { canvas: elSubPrev, pixelScale: 3, outlineMode: dec.rig.outlineMode || 'none', outlineRatio: dec.rig.outlineRatio || 0.20, frameIndex: 0 });
        const warnHtml = lint.warnings.length ? `<br/><span style="color:var(--gold-hi);">⚠ 提示：${escHtml(lint.warnings[0])}</span>` : '';
        elSubStats.innerHTML = `<strong style="color:var(--gold-hi);font-family:var(--font-serif);">${escHtml(dec.rig.name)}</strong>（${escHtml(srcTag)}）<br/>画布 ${Number(dec.rig.stageW) || 0}×${Number(dec.rig.stageH) || 0} · ${Number(dec.rig.layers.length) || 0} 骨骼层 · ${escHtml(lint.summary)}${warnHtml}${buildPaletteSwatchesHtml(dec.rig)}`;
        elSubBtnDraw.disabled = false; elSubBtnApply.disabled = false; if (elSubBtnAscii) elSubBtnAscii.disabled = false;
        return lint;
      }
      const res = SubPainter.parseAndRepairLlmOutput(rawText, { creationMode: cm, subMode: sm, baseRig: sm === 'part_patch' ? getBaseRigForPatch() : null });
      pendingSubResult = res;
      subPrevRenderer.renderToCanvas(res.rig, { canvas: elSubPrev, pixelScale: 3, frameIndex: 0 });
      elSubStats.innerHTML = `<strong style="color:var(--gold-hi);font-family:var(--font-serif);">${escHtml(res.rig.name)}</strong>（${escHtml(srcTag)}）<br/>画布 ${Number(res.rig.stageW) || 0}×${Number(res.rig.stageH) || 0} · ${Number(res.rig.layers.length) || 0} 图层${buildPaletteSwatchesHtml(res.rig)}`;
      elSubBtnDraw.disabled = false; elSubBtnApply.disabled = false; if (elSubBtnAscii) elSubBtnAscii.disabled = false;
    }

    doc.getElementById('btn-subapi-mock').addEventListener('click', () => {
      try {
        const cm = elSubCreation.value, sm = elSubSubMode.value;
        const slots = SubPainter.getReservedSlots();
        const mockRaw = (cm === 'character_token' && sm === 'v6_full_slot')
          ? Codec.buildMockHybridResponse(elSubPrompt.value, slots.isolatedRefSlot)
          : SubPainter.buildMockLlmResponse(elSubPrompt.value, cm, sm);
        applySubRaw(mockRaw, '纯通用 1D 素体管线验算');
      } catch (e) { elSubStats.innerHTML = '<span style="color:var(--red-hi);">✕ ' + escHtml(e.message) + '</span>'; }
    });

    let isSubApiBusy = false;
    const elBtnSubRun = doc.getElementById('btn-subapi-run');
    elBtnSubRun.addEventListener('click', async () => {
      if (isSubApiBusy) return;
      if (!studioPrefs.autoSubApiPaint) { elSubStats.innerHTML = '<span style="color:var(--red-hi);">✕ AI 开关当前已关闭，请先在舞台开启</span>'; return; }
      saveSubCfg();
      isSubApiBusy = true;
      elBtnSubRun.disabled = true;
      try {
        const msgs = buildCurrentMessages();
        elSubStats.textContent = '正在单轮生成矢量像素画，请稍候...'; elSubBtnDraw.disabled = true; elSubBtnApply.disabled = true; if (elSubBtnAscii) elSubBtnAscii.disabled = true;
        const rawOut = await SubPainter.callSubApiTransport(msgs, subCfg);
        applySubRaw(rawOut, subCfg.model || 'AI 单轮直出');
      } catch (e) { elSubStats.innerHTML = '<span style="color:var(--red-hi);">✕ ' + escHtml(e.message) + '</span>'; }
      finally {
        isSubApiBusy = false;
        elBtnSubRun.disabled = false;
      }
    });

    function commitSubResult(goToDraw) {
      if (!pendingSubResult) return;
      if (pendingSubResult.creationMode === 'world_pack_asset') {
        let packId = doc.getElementById('subapi-target-pack').value;
        if (!packId) { packId = 'pack_' + Date.now().toString(36); Bridge.createWorldPack(packId, { label: '自定义资产包', enabled: true }); }
        store.activePackId = packId; const { assetType, entry, rig } = pendingSubResult;
        if (goToDraw) {
          FreeDraw.loadRig(rig, { targetKind: 'world_asset', packId, slotType: assetType, entryId: entry.id, label: entry.label, matchRegex: entry.matchRegex, parentWeaponKey: entry.parentWeaponKey, motionPreset: entry.motionPreset, role: entry.role, anchor: entry.anchor, mode: entry.mode, toneKey: entry.toneKey });
          switchPage('freedraw', false);
        } else {
          Bridge.upsertPackEntry(packId, assetType, entry); switchPage('worldpack'); showStatus(`✓ 已存入秘宝包「${entry.label}」`);
        }
        return;
      }
      const { rig, mode } = pendingSubResult;
      if (mode === 'part_patch') { const cur = getActiveEntry(); if (cur) { cur.customRig = rig; cur.kindTag = 'AI 增绘'; } }
      else {
        const uid = 'ai_' + Date.now() + '_' + Math.floor(Math.random() * 99);
        let name = (rig.name || '新角色').slice(0, 12);
        if (store.entries.some(e => e.label === name)) {
          name = (name.slice(0, 9) + '#' + (store.entries.length + 1));
        }
        const activeScope = resolveActiveBankScopeId();
        store.entries.unshift({ uid, scopeId: activeScope, kindTag: '1D创作', label: name, sub: `${rig.stageW}×${rig.stageH} · ${rig.layers.length} 骨骼层`, loc: '像素工坊', customRig: rig, parsed: { target: name, coreName: name, camp: '友方', role: '自定义角色', panel: 'HP:70 | AC:16', keywords: [], details: [] } });
        store.activeUid = uid; Bridge.saveSpriteToken(name, { scopeId: activeScope, rig, meta: { camp: '友方', role: '自定义角色' } });
      }
      renderRosterUI(); renderVaultSprites();
      if (goToDraw) { rebuildStageData(); switchPage('freedraw', true); } else { switchPage('theater'); showStatus('✓ 已存入角色舞台与战斗立绘库'); }
    }
    elSubBtnDraw.addEventListener('click', () => commitSubResult(true));
    elSubBtnApply.addEventListener('click', () => commitSubResult(false));

    const elImpModal = doc.getElementById('import-modal');
    doc.getElementById('btn-open-import').addEventListener('click', () => elImpModal.classList.add('open'));
    doc.getElementById('btn-import-close').addEventListener('click', () => elImpModal.classList.remove('open'));
    doc.getElementById('btn-import-apply').addEventListener('click', () => {
      try {
        const adapted = CardAdapter.parseImportedPayload(doc.getElementById('import-text').value);
        const uid = 'imp_' + Date.now();
        store.entries.unshift({ uid, kindTag: adapted.importKind === 'pixel_rig' ? '导入画作' : '导入角色', label: adapted.parsed.coreName, sub: adapted.parsed.role || '导入角色', loc: adapted.loc, parsed: adapted.parsed, customRig: adapted.customRig });
        store.activeUid = uid; elImpModal.classList.remove('open'); renderRosterUI(); switchPage('theater'); showStatus(`✓ 已导入「${adapted.parsed.coreName}」`);
      } catch (e) { showStatus('✕ ' + e.message, true); }
    });

    const STORAGE_REF_LIB_KEY = 'MVU_STUDIO_REF_LIBRARY_V1';
    const STORAGE_REF_SEEDED_KEY = 'MVU_STUDIO_REF_SEEDED_V1';
    const STORAGE_REF_ACTIVE_KEY = 'MVU_STUDIO_REF_ACTIVE_V1';
    const SLOT_CN_LABELS = {
      head_base: '基础脸部', headwear: '头盔 / 帽子', face_mask: '面具 / 面罩', hair_front: '前发 / 刘海',
      hair_back: '后发 / 披肩', torso: '身体服装', legs: '下肢 / 鞋靴',
      acc_back: '背部装饰 / 武器', accessory: '其他挂件'
    };
    const SLOT_PLACEHOLDERS = {
      head_base: '如：基础脸型与表情特征',
      headwear: '如：头部外覆部件的轮廓与材质简述',
      hair_front: '如：头部前层的造型走向与高光位置',
      hair_back: '如：头部后层的垂落或收束形态',
      torso: '如：躯干主体的轮廓、分层与色调简述',
      acc_back: '如：后景附属层的朝向与结构特征',
      legs: '如：下肢与足部形态',
      accessory: '如：附加部件简述'
    };

    let refLibrary = (() => {
      try {
        const raw = loadLs(STORAGE_REF_LIB_KEY, '');
        const arr = JSON.parse(raw || '[]');
        return Array.isArray(arr) ? arr.filter(r => r && r.id !== 'ref_default_officer') : [];
      } catch (_) { return []; }
    })();

    let activeRefId = (() => {
      const saved = loadLs(STORAGE_REF_ACTIVE_KEY, '');
      if (saved === '__none__') return null;
      if (saved && refLibrary.some(r => r.id === saved)) return saved;
      return null;
    })();

    function saveRefLibrary() {
      saveLs(STORAGE_REF_LIB_KEY, JSON.stringify(refLibrary));
      saveLs(STORAGE_REF_SEEDED_KEY, '1');
    }

    function setActiveRefNone() {
      activeRefId = null;
      saveLs(STORAGE_REF_ACTIVE_KEY, '__none__');
      renderRefGallery();
    }

    function applyActiveRefRecord(rec) {
      activeRefId = rec ? rec.id : null;
      saveLs(STORAGE_REF_ACTIVE_KEY, activeRefId || '__none__');
      const txt = rec ? (rec.isolatedText || '') : '';
      SubPainter.setReservedSlots({ isolatedRefSlot: txt });
      if (elSlotRef) elSlotRef.value = txt;
      syncRefPill();
      renderRefGallery();
    }

    function renderRefGallery() {
      const wrap = doc.getElementById('ref-gallery-wrap');
      const list = doc.getElementById('ref-gallery-list');
      const cnt = doc.getElementById('ref-gallery-count');
      if (!wrap || !list) return;
      if (!refLibrary.length) {
        wrap.style.display = 'none';
        return;
      }
      wrap.style.display = 'flex';
      if (cnt) cnt.textContent = refLibrary.length + ' 张';
      list.innerHTML = '';
      for (const rec of refLibrary) {
        const isAct = rec.id === activeRefId;
        const card = doc.createElement('div');
        card.className = 'ref-card' + (isAct ? ' active' : '');
        const thumb = doc.createElement('canvas');
        thumb.className = 'ref-thumb'; thumb.width = 38; thumb.height = 38;
        if (rec.rig) {
          try { thumbRenderer.renderToCanvas(rec.rig, { canvas: thumb, pixelScale: 2, frameIndex: 0 }); } catch (_) {}
        }
        const noteVals = Object.values(rec.slotNotes || {}).filter(Boolean);
        const summary = noteVals.length ? noteVals.slice(0, 2).join(' · ') : `${rec.partCount || (rec.rig?.layers?.length || 0)} 个部位（可点改标注补充介绍）`;
        const mainDiv = doc.createElement('div');
        mainDiv.className = 'item-main';
        mainDiv.innerHTML = `<div class="item-name">${isAct ? '<span class="tag gold">选用中</span>' : ''}${escHtml(rec.name || '参考图')}</div><div class="item-sub">${escHtml(summary)}</div>`;
        const actDiv = doc.createElement('div');
        actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
        actDiv.innerHTML = `<button type="button" class="btn sm ${isAct ? 'gold' : 'green'}" data-use="1">${isAct ? '已选' : '选用'}</button><button type="button" class="btn sm cyan" data-edit="1">✏️ 改标注</button><button type="button" class="btn sm danger" data-del="1">✕</button>`;
        actDiv.querySelector('[data-use]').addEventListener('click', () => {
          applyActiveRefRecord(rec);
          showStatus(`✓ 已选用参考手稿「${rec.name}」`);
        });
        actDiv.querySelector('[data-edit]').addEventListener('click', () => openRefRecordForEdit(rec));
        actDiv.querySelector('[data-del]').addEventListener('click', async () => {
          const ok = await MVU_DIALOG.confirm({ title: '删除参考图', message: `确定要删除参考图「${rec.name}」吗？`, confirmText: '删除', danger: true });
          if (!ok) return;
          refLibrary = refLibrary.filter(x => x.id !== rec.id);
          saveRefLibrary();
          if (activeRefId === rec.id) applyActiveRefRecord(null);
          else renderRefGallery();
          showStatus(`已删除参考图「${rec.name}」`);
        });
        card.appendChild(thumb); card.appendChild(mainDiv); card.appendChild(actDiv);
        list.appendChild(card);
      }
    }

    if (elBtnClearRef) {
      elBtnClearRef.onclick = () => {
        applyActiveRefRecord(null);
        showStatus('已取消选用当前参考图（参考图仍保留在下方列表）');
      };
    }

    const elImgModal = doc.getElementById('img2rig-modal');
    const elImgModalTitle = doc.getElementById('img2rig-modal-title');
    const elImgUploadWrap = doc.getElementById('img2rig-upload-wrap');
    const elImgRefName = doc.getElementById('img2rig-ref-name');
    const elImgPartsBox = doc.getElementById('img2rig-parts-box');
    const elImgPartAnnoList = doc.getElementById('img2rig-part-anno-list');
    const elImgTextOut = doc.getElementById('img2rig-isolated-text');
    const elImgRuleJson = doc.getElementById('img2rig-rule-json');
    const elBtnImgRetrans = doc.getElementById('btn-img2rig-retranslate');
    const elBtnImgCopy = doc.getElementById('btn-img2rig-copy-text');
    const elBtnImgRt = doc.getElementById('btn-img2rig-roundtrip');
    const elBtnImgSendSub = doc.getElementById('btn-img2rig-send-subapi');
    const elBtnImgPart = doc.getElementById('btn-img2rig-partlib');
    const elBtnImgApply = doc.getElementById('btn-img2rig-apply');

    let pendingImgRes = null, pendingImgFile = null, editingRefId = null;
    let pendingSlotNotes = {}, pendingEnabledLayerIds = new Set();

    function readCustomRuleProfile() {
      const raw = (elImgRuleJson && elImgRuleJson.value || '').trim();
      if (!raw) return null;
      try { return JSON.parse(raw); } catch (err) { throw new Error('自定义规则 JSON 语法错误: ' + err.message); }
    }

    function buildFilteredRigFromPending() {
      if (!pendingImgRes || !pendingImgRes.rig) return null;
      const copy = CQPixelEngine.clone(pendingImgRes.rig);
      copy.name = (elImgRefName && elImgRefName.value.trim()) || copy.name || '参考图';
      copy.layers = copy.layers.map(L => ({ ...L, visible: pendingEnabledLayerIds.has(L.id) }));
      return copy;
    }

    function refreshPendingIsolatedText() {
      const filtRig = buildFilteredRigFromPending();
      if (!filtRig) return;
      try {
        const tr = Codec.translateRigToIsolatedText(filtRig, readCustomRuleProfile(), { slotNotes: pendingSlotNotes });
        pendingImgRes.isolatedText = tr.isolatedText;
        pendingImgRes.semanticBundle = tr.bundle;
        if (elImgTextOut) elImgTextOut.value = tr.isolatedText || '';
      } catch (err) {
        showStatus('✕ 更新参考文本失败: ' + err.message, true);
      }
    }

    function renderPartAnnotationList() {
      if (!pendingImgRes || !pendingImgRes.rig || !elImgPartAnnoList) return;
      elImgPartsBox.style.display = 'flex';
      elImgPartAnnoList.innerHTML = '';
      const rig = pendingImgRes.rig;
      for (const L of rig.layers) {
        const enabled = pendingEnabledLayerIds.has(L.id);
        const row = doc.createElement('div');
        row.className = 'part-anno-row' + (enabled ? '' : ' off');
        const chk = doc.createElement('input');
        chk.type = 'checkbox'; chk.checked = enabled; chk.style.flexShrink = '0';
        chk.addEventListener('change', () => {
          if (chk.checked) pendingEnabledLayerIds.add(L.id);
          else pendingEnabledLayerIds.delete(L.id);
          row.classList.toggle('off', !chk.checked);
          refreshPendingIsolatedText();
        });
        const thumb = doc.createElement('canvas');
        thumb.className = 'part-anno-thumb'; thumb.width = 36; thumb.height = 36;
        try {
          subPrevRenderer.renderToCanvas(rig, { canvas: thumb, isolatedLayer: L, pixelScale: 2, outlineMode: 'none' });
        } catch (_) {}
        const gw = L.grid[0]?.length || 0, gh = L.grid.length;
        const cnName = SLOT_CN_LABELS[L.id] || L.name || L.id;
        const box = doc.createElement('div');
        box.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;';
        box.innerHTML = `<div class="row-between"><span style="font-size:11px;font-weight:700;color:var(--k3);">${escHtml(cnName)}</span><span style="font-size:10px;color:var(--sub);">${gw}×${gh}</span></div>`;
        const inp = doc.createElement('input');
        inp.type = 'text'; inp.className = 'inp';
        inp.style.cssText = 'min-height:28px;font-size:16px;padding:3px 7px;';
        inp.placeholder = SLOT_PLACEHOLDERS[L.id] || '填一句短介绍，帮 AI 看懂这个部位';
        inp.value = pendingSlotNotes[L.id] || '';
        inp.addEventListener('input', () => {
          pendingSlotNotes[L.id] = inp.value;
          refreshPendingIsolatedText();
        });
        box.appendChild(inp);
        row.appendChild(chk); row.appendChild(thumb); row.appendChild(box);
        elImgPartAnnoList.appendChild(row);
      }
    }

    function openNewRefModal() {
      editingRefId = null;
      if (elImgModalTitle) elImgModalTitle.textContent = '📱 上传参考图 · 拆层标注与保存';
      if (elImgUploadWrap) elImgUploadWrap.style.display = 'flex';
      if (elBtnImgSendSub) elBtnImgSendSub.textContent = '💾 确认存入参考图区并选用';
      elImgModal.classList.add('open');
    }

    function openRefRecordForEdit(rec) {
      editingRefId = rec.id;
      pendingImgFile = null;
      pendingImgRes = { rig: CQPixelEngine.clone(rec.rig), isolatedText: rec.isolatedText, stats: rec.stats || {} };
      pendingSlotNotes = Object.assign({}, rec.slotNotes || {});
      pendingEnabledLayerIds = new Set((rec.enabledLayerIds && rec.enabledLayerIds.length) ? rec.enabledLayerIds : rec.rig.layers.map(l => l.id));
      if (elImgModalTitle) elImgModalTitle.textContent = `✏️ 修改参考图标注 · ${rec.name}`;
      if (elImgUploadWrap) elImgUploadWrap.style.display = 'none';
      if (elImgRefName) elImgRefName.value = rec.name || '';
      subPrevRenderer.renderToCanvas(pendingImgRes.rig, { canvas: doc.getElementById('img2rig-preview'), pixelScale: 3 });
      doc.getElementById('img2rig-stats').textContent = `已载入参考图，可随时修改各部位短介绍或勾选状态，点下方保存即生效。`;
      renderPartAnnotationList();
      refreshPendingIsolatedText();
      [elBtnImgCopy, elBtnImgRt, elBtnImgSendSub, elBtnImgPart, elBtnImgApply].forEach(b => { if (b) b.disabled = false; });
      if (elBtnImgRetrans) elBtnImgRetrans.disabled = true;
      if (elBtnImgSendSub) elBtnImgSendSub.textContent = '💾 保存修改并选用';
      elImgModal.classList.add('open');
    }

    async function runImageTranslatePipeline(file) {
      if (!file) return;
      const rawGrid = doc.getElementById('img2rig-grid-size')?.value || 'auto';
      const rawColors = doc.getElementById('img2rig-max-colors')?.value || 'auto';
      const gridSize = rawGrid === 'auto' ? 'auto' : (Number(rawGrid) || 32);
      const maxColors = rawColors === 'auto' ? 'auto' : (Number(rawColors) || 16);
      const splitMode = doc.getElementById('img2rig-split-mode')?.value || 'semantic_cq';
      const ruleProfile = readCustomRuleProfile();
      pendingImgRes = await MVU_IMAGE_TO_RIG.translateImageFileToText(file, { gridSize, maxColors, splitMode, ruleProfile });
      pendingSlotNotes = {};
      pendingEnabledLayerIds = new Set(pendingImgRes.rig.layers.map(l => l.id));
      if (elImgRefName) elImgRefName.value = pendingImgRes.rig.name || '参考图';
      subPrevRenderer.renderToCanvas(pendingImgRes.rig, { canvas: doc.getElementById('img2rig-preview'), pixelScale: 3 });
      const partCnt = pendingImgRes.rig.layers.length;
      const scaleTag = pendingImgRes.stats.detectedScale > 1 ? `${pendingImgRes.stats.detectedScale}×无损还原 (${pendingImgRes.stats.logicalW}×${pendingImgRes.stats.logicalH})` : `缩放 (${pendingImgRes.stats.gridSize}×${pendingImgRes.stats.gridSize})`;
      doc.getElementById('img2rig-stats').textContent = `${scaleTag} · ${pendingImgRes.stats.colorCount} 色 · 已拆出 ${partCnt} 个部位，可在下方填写短介绍`;
      renderPartAnnotationList();
      refreshPendingIsolatedText();
      [elBtnImgRetrans, elBtnImgCopy, elBtnImgRt, elBtnImgSendSub, elBtnImgPart, elBtnImgApply].forEach(b => { if (b) b.disabled = false; });
    }

    ['btn-open-img2rig', 'fd-open-img2rig', 'btn-wizard-img2rig'].forEach(id => {
      doc.getElementById(id)?.addEventListener('click', openNewRefModal);
    });
    doc.getElementById('btn-img2rig-close').addEventListener('click', () => elImgModal.classList.remove('open'));
    elImgRefName?.addEventListener('input', refreshPendingIsolatedText);
    doc.getElementById('img2rig-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      pendingImgFile = f; editingRefId = null;
      try { await runImageTranslatePipeline(f); } catch (err) { showStatus('✕ ' + err.message, true); }
    });
    ['img2rig-grid-size', 'img2rig-max-colors', 'img2rig-split-mode'].forEach(id => {
      doc.getElementById(id)?.addEventListener('change', async () => {
        if (!pendingImgFile) return;
        try { await runImageTranslatePipeline(pendingImgFile); } catch (err) { showStatus('✕ ' + err.message, true); }
      });
    });
    elBtnImgRetrans?.addEventListener('click', async () => {
      if (!pendingImgFile) return;
      try { await runImageTranslatePipeline(pendingImgFile); showStatus('✓ 已重新提取参考图结构'); } catch (err) { showStatus('✕ ' + err.message, true); }
    });
    doc.getElementById('btn-img2rig-show-rule')?.addEventListener('click', async () => {
      try {
        const txt = Codec.exportVisibleRulesText(readCustomRuleProfile());
        await MVU_DIALOG.alert({ title: '当前生效的提取规则', message: txt, confirmText: '关闭' });
      } catch (err) { showStatus('✕ ' + err.message, true); }
    });
    elBtnImgCopy?.addEventListener('click', () => {
      const txt = elImgTextOut ? elImgTextOut.value : '';
      if (txt) copyTextSafe(txt, '✓ 已复制参考图像素结构文本');
    });
    elBtnImgRt?.addEventListener('click', () => {
      const txt = elImgTextOut ? elImgTextOut.value : '';
      if (!txt) return;
      try {
        const dec = Codec.decompileIsolatedTextToRig(txt, readCustomRuleProfile(), { rigLib: RigLib });
        subPrevRenderer.renderToCanvas(dec.rig, { canvas: doc.getElementById('img2rig-preview'), pixelScale: 3 });
        doc.getElementById('img2rig-stats').textContent = `🔁 还原校验通过 · ${dec.stats.layerCount} 部位 · ${dec.stats.stageW}×${dec.stats.stageH}`;
        showStatus('✓ 还原预览校验通过');
      } catch (err) { showStatus('✕ 还原失败: ' + err.message, true); }
    });
    elBtnImgSendSub?.addEventListener('click', () => {
      refreshPendingIsolatedText();
      const txt = elImgTextOut ? elImgTextOut.value.trim() : '';
      if (!txt || !pendingImgRes?.rig) return;
      const refName = (elImgRefName && elImgRefName.value.trim()) || pendingImgRes.rig.name || '参考图';
      const rec = {
        id: editingRefId || ('ref_' + Date.now().toString(36)),
        name: refName,
        rig: CQPixelEngine.clone(pendingImgRes.rig),
        slotNotes: Object.assign({}, pendingSlotNotes),
        enabledLayerIds: Array.from(pendingEnabledLayerIds),
        partCount: pendingEnabledLayerIds.size,
        isolatedText: txt,
        stats: pendingImgRes.stats || {},
        updatedAt: Date.now()
      };
      const idx = refLibrary.findIndex(x => x.id === rec.id);
      if (idx >= 0) refLibrary[idx] = rec;
      else refLibrary.unshift(rec);
      saveRefLibrary();
      applyActiveRefRecord(rec);
      elImgModal.classList.remove('open');
      openAiPage('character_token', 'v6_full_slot');
      if (elSubPrompt && !elSubPrompt.value.trim()) {
        elSubPrompt.value = `参考「${refName}」的风格与配色层次，创作一位新角色`;
      }
      showStatus(`✓ 已保存「${refName}」到参考图区并设为当前选用`);
    });
    elBtnImgApply?.addEventListener('click', () => {
      if (!pendingImgRes) return;
      const rig = buildFilteredRigFromPending(), uid = 'photo_' + Date.now();
      store.entries.unshift({ uid, kindTag: '参考图', label: rig.name, sub: `${rig.stageW}×${rig.stageH} · ${rig.layers.length} 部位`, loc: '像素工坊', customRig: rig, parsed: { target: rig.name, coreName: rig.name, camp: '友方', role: '转图角色', panel: 'HP:66 | AC:16', keywords: [], details: [] } });
      store.activeUid = uid; elImgModal.classList.remove('open'); renderRosterUI(); switchPage('theater'); showStatus('✓ 已放入角色舞台');
    });

    const initActiveRec = activeRefId ? refLibrary.find(r => r.id === activeRefId) : null;
    applyActiveRefRecord(initActiveRec || null);

    doc.querySelectorAll('[data-page-btn]').forEach(btn => btn.addEventListener('click', () => switchPage(btn.dataset.pageBtn, btn.dataset.pageBtn === 'freedraw')));
    doc.querySelectorAll('[data-tab-btn]').forEach(btn => btn.addEventListener('click', () => {
      doc.querySelectorAll('[data-tab-btn]').forEach(b => b.classList.toggle('active', b === btn));
      doc.querySelectorAll('[data-tab-panel]').forEach(p => { p.style.display = p.dataset.tabPanel === btn.dataset.tabBtn ? 'flex' : 'none'; });
    }));

    FreeDraw.init({
      document: doc,
      onToast: showStatus,
      onCommitCharacter: (rig, meta) => {
        const activeScope = resolveActiveBankScopeId();
        const target = meta.uid ? store.entries.find(e => e.uid === meta.uid) : null;
        if (target) {
          target.customRig = rig; target.kindTag = '手绘作品'; target.scopeId = target.scopeId || activeScope;
          store.activeUid = target.uid;
          Bridge.saveSpriteToken(target.parsed.coreName, { scopeId: target.scopeId, rig, meta: { camp: target.parsed.camp, role: target.parsed.role } });
        } else {
          const uid = 'draw_' + Date.now(), nm = (rig.name || '手绘角色').slice(0, 12);
          store.entries.unshift({ uid, scopeId: activeScope, kindTag: '手绘作品', label: nm, sub: `${rig.stageW}×${rig.stageH} · ${rig.layers.length} 层`, loc: '像素工坊', customRig: rig, parsed: { target: nm, coreName: nm, camp: '友方', role: '手绘角色', panel: 'HP:68 | AC:16', keywords: [], details: [] } });
          store.activeUid = uid;
          Bridge.saveSpriteToken(nm, { scopeId: activeScope, rig, meta: { camp: '友方', role: '手绘角色' } });
        }
        renderRosterUI(); renderVaultSprites(); switchPage('theater'); showStatus('✓ 已保存为战斗立绘');
      },
      onCommitWorldAsset: (rig, meta) => openCommitWorldModal(rig, meta),
      onSaveAsBonePart: async (layer, palette) => {
        const ans = await MVU_DIALOG.prompt({
          title: '🧩 存入自定义部件库', message: '选择部位并命名：', defaultValue: layer.name || '自定义部件',
          selectOptions: [
            { value: 'head', label: '头部 / 发饰' }, { value: 'torso', label: '身体 / 服装' },
            { value: 'back', label: '背部装饰' }, { value: 'legs', label: '下肢 / 靴子' }, { value: 'hand', label: '手持物' }
          ], confirmText: '存入'
        });
        if (!ans || !ans.text) return;
        const res = MVU_PART_LIB.addPart({ slot: ans.slot, name: ans.text, layer, palette });
        if (!res) { await MVU_DIALOG.alert({ title: '无法存入', message: '当前图层为空白。' }); return; }
        if (res.duplicate) { await MVU_DIALOG.alert({ title: '已存在相同部件', message: '部件库里已有「' + res.existing.name + '」。' }); return; }
        syncPartLibUI(); showStatus('✓ 已存入部件库「' + ans.text + '」');
      },
      onDeleteDrawing: async (meta) => {
        const ok = await MVU_DIALOG.confirm({
          title: '确认删除', message: meta.targetKind === 'world_asset' ? '确定要从秘宝包删除该条目吗？' : (meta.uid ? '确定要删除当前角色吗？' : '确定要清空当前画布吗？'),
          confirmText: '确认删除', danger: true
        });
        if (!ok) return;
        if (meta.targetKind === 'world_asset' && meta.packId && meta.slotType && meta.entryId) { Bridge.removePackEntry(meta.packId, meta.slotType, meta.entryId); switchPage('worldpack'); showStatus('✓ 已删除素材'); }
        else if (meta.uid && store.entries.some(e => e.uid === meta.uid)) { deleteEntryByUid(meta.uid); switchPage('theater'); }
        else { FreeDraw.loadRig(FreeDraw.makeBlankRig('新建画布 24×24', 24), { uid: null, label: '新建画布' }); showStatus('已清空画布'); }
      }
    });

    const _unsubPack = Bridge.onPackChanged(() => { if (store.activePage === 'worldpack') renderAssetVaultPage(); else syncPackSelectors(); });
    const _unsubSprite = Bridge.onSpriteChanged(() => renderVaultSprites());

    function syncPartLibUI() {
      const builtinOff = MVU_PART_LIB.isBuiltinDisabled();
      const toggleBtn = doc.getElementById('btn-toggle-builtin-lib');
      if (toggleBtn) {
        toggleBtn.textContent = builtinOff ? '✅ 仅用自定件' : '🚫 仅用自定件';
        toggleBtn.classList.toggle('danger', builtinOff);
      }
      const slotToSel = { head: 'lock-head', torso: 'lock-garb', hand: 'lock-hand', legs: 'lock-legs', back: 'lock-back' };
      const slotToLockKey = { head: 'headSlot', torso: 'garbSlot', hand: 'handSlot', legs: 'legsSlot', back: 'backSlot' };
      for (const [slot, selId] of Object.entries(slotToSel)) {
        const sel = doc.getElementById(selId); if (!sel) continue;
        Array.from(sel.querySelectorAll('option[data-custom-part], option[data-empty-slot]')).forEach(o => o.remove());
        Array.from(sel.options).forEach(o => {
          if (o.value === 'auto') {
            if (!o.dataset.origLabel) o.dataset.origLabel = o.textContent;
            o.textContent = builtinOff ? '自动（仅自定）' : o.dataset.origLabel;
          } else { o.hidden = builtinOff; o.disabled = builtinOff; }
        });
        const parts = MVU_PART_LIB.listParts(slot);
        if (builtinOff) {
          const noneOpt = doc.createElement('option'); noneOpt.value = 'none';
          noneOpt.textContent = parts.length ? '不装配' : '（暂无自定件）';
          noneOpt.dataset.emptySlot = '1'; sel.appendChild(noneOpt);
        }
        for (const p of parts) {
          const opt = doc.createElement('option'); opt.value = 'cpart:' + p.id;
          opt.textContent = '★ 自定·' + p.name; opt.dataset.customPart = '1'; sel.appendChild(opt);
        }
        if (builtinOff) {
          const lk = slotToLockKey[slot], cur = store.dnaLocks[lk];
          if (cur && cur !== 'auto' && cur !== 'none' && !String(cur).startsWith('cpart:')) {
            const nextVal = parts.length ? ('cpart:' + parts[0].id) : 'none';
            store.dnaLocks[lk] = nextVal; sel.value = nextVal;
          }
        }
      }
      const listEl = doc.getElementById('partlib-list'), cntEl = doc.getElementById('partlib-count');
      const allParts = MVU_PART_LIB.listParts();
      if (cntEl) cntEl.textContent = String(allParts.length);
      if (!listEl) return;
      listEl.innerHTML = '';
      if (!allParts.length) {
        listEl.innerHTML = '<div class="empty-hint">暂无自定义部件。可从画板「🧩 存部件库」或参考图「🧩 拆入部件库」收集。</div>';
        return;
      }
      const slotTagCls = { head: 'gold', torso: 'cyan', legs: 'green', hand: 'red', back: 'violet' };
      for (const p of allParts) {
        const row = doc.createElement('div'); row.className = 'item-row';
        const gw = p.grid[0]?.length || 0, gh = p.grid.length;
        const thumb = doc.createElement('canvas'); thumb.className = 'part-thumb'; thumb.width = 28; thumb.height = 28;
        try {
          const tRig = { id: 'pt_' + p.id, stageW: Math.max(gw, gh, 8) + 2, stageH: Math.max(gw, gh, 8) + 2, outlineMode: 'cq02', outlineRatio: 0.2, palette: {}, layers: [{ id: 'p', x: Math.floor((Math.max(gw, gh, 8) + 2 - gw) / 2), y: Math.floor((Math.max(gw, gh, 8) + 2 - gh) / 2), visible: true, grid: p.grid }] };
          thumbRenderer.renderToCanvas(tRig, { canvas: thumb, pixelScale: 2, frameIndex: 0 });
        } catch (_) {}
        row.appendChild(thumb);
        const mainDiv = doc.createElement('div'); mainDiv.className = 'item-main';
        mainDiv.innerHTML = `<div class="item-name"><span class="tag ${escHtml(slotTagCls[p.slot] || 'cyan')}">${escHtml(MVU_PART_LIB.SLOT_LABELS[p.slot] || p.slot)}</span>${escHtml(p.name)}</div><div class="item-sub">${gw}×${gh} 像素</div>`;
        const actDiv = doc.createElement('div'); actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
        actDiv.innerHTML = '<button type="button" class="btn sm gold" data-use="1">装上</button><button type="button" class="btn sm danger" data-del="1">✕</button>';
        row.appendChild(mainDiv); row.appendChild(actDiv);
        row.querySelector('[data-use]').addEventListener('click', () => {
          if (!store.entries.length) { const starter = makeStarterTemplateEntry(); store.entries.unshift(starter); store.activeUid = starter.uid; renderRosterUI(); }
          const entry = getActiveEntry(); if (entry) entry.customRig = null;
          store.dnaLocks.bodyRig = 'human';
          const keyMap = { head: 'headSlot', torso: 'garbSlot', hand: 'handSlot', legs: 'legsSlot', back: 'backSlot' };
          store.dnaLocks[keyMap[p.slot]] = 'cpart:' + p.id;
          const selEl = doc.getElementById(slotToSel[p.slot]); if (selEl) selEl.value = 'cpart:' + p.id;
          rebuildStageData(); if (store.stageData) ctrl.replay();
          showStatus(`✓ 已装上「${p.name}」`);
        });
        row.querySelector('[data-del]').addEventListener('click', async () => {
          const ok = await MVU_DIALOG.confirm({ title: '确认删除部件', message: `确定删除「${p.name}」吗？`, confirmText: '删除', danger: true });
          if (!ok) return;
          MVU_PART_LIB.removePart(p.id);
          Object.keys(store.dnaLocks).forEach(k => { if (store.dnaLocks[k] === 'cpart:' + p.id) store.dnaLocks[k] = 'auto'; });
          syncPartLibUI(); rebuildStageData(); if (store.stageData) ctrl.replay();
          showStatus(`✓ 已删除部件「${p.name}」`);
        });
        listEl.appendChild(row);
      }
    }

    async function handleRigSplitToPartLib(rig, namePrefix, sourceLabel) {
      const report = MVU_PART_LIB.inspectSplittableRig(rig, namePrefix);
      if (!report.splittable) { await MVU_DIALOG.alert({ title: '无法拆分', message: report.reason }); return null; }
      const ok = await MVU_DIALOG.confirm({
        title: '确认拆入部件库',
        message: `将从「${sourceLabel}」拆出 ${report.newLayers.length} 个独立部件入库：\n` + report.newLayers.map(x => `· [${MVU_PART_LIB.SLOT_LABELS[x.slot]}] ${x.label}`).join('\n'),
        confirmText: `确认拆入 (${report.newLayers.length})`
      });
      if (!ok) return null;
      return MVU_PART_LIB.importRigLayersAsParts(rig, namePrefix);
    }

    doc.getElementById('btn-import-cur-to-partlib').addEventListener('click', async () => {
      const entry = getActiveEntry(); if (!entry || !store.stageData) { showStatus('舞台上还没有角色', true); return; }
      const ch = store.stageData.roster.character, pal = K.getPal();
      const resolved = RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig });
      const added = await handleRigSplitToPartLib(resolved.rig, ch.coreName, ch.coreName);
      if (!added || !added.length) return;
      syncPartLibUI(); showStatus(`✓ 已拆入 ${added.length} 个新部件`);
    });

    doc.getElementById('btn-toggle-builtin-lib').addEventListener('click', async () => {
      const next = !MVU_PART_LIB.isBuiltinDisabled();
      if (next && MVU_PART_LIB.listParts().length === 0) {
        await MVU_DIALOG.alert({ title: '提示', message: '部件库目前为空，请先从画板或参考图拆入至少 1 个部件。' }); return;
      }
      MVU_PART_LIB.setBuiltinDisabled(next);
      syncPartLibUI(); rebuildStageData(); if (store.stageData) ctrl.replay();
      showStatus(next ? '已切换为仅使用自定义部件' : '已恢复显示内置基础部件');
    });

    doc.getElementById('btn-reset-partlib').addEventListener('click', async () => {
      const ok = await MVU_DIALOG.confirm({ title: '确认清空部件库', message: '将清空全部自定义部件并恢复内置基础部件。', confirmText: '确认清空', danger: true });
      if (!ok) return;
      MVU_PART_LIB.resetToDefault(); resetLocks(); syncPartLibUI(); rebuildStageData(); if (store.stageData) ctrl.replay();
      showStatus('↺ 已清空自定义部件');
    });

    elBtnImgPart?.addEventListener('click', async () => {
      if (!pendingImgRes || !pendingImgRes.rig) return;
      const added = await handleRigSplitToPartLib(pendingImgRes.rig, pendingImgRes.rig.name, pendingImgRes.rig.name || '参考图');
      if (!added || !added.length) return;
      elImgModal.classList.remove('open'); syncPartLibUI(); showStatus(`✓ 已拆分 ${added.length} 个部位入部件库`);
    });

    doc.getElementById('btn-reset-shader').addEventListener('click', () => {
      store.outlineMode = 'auto'; store.outlineRatio = 0.20; store.animPreset = 'theater';
      store.cqColorMode = 'cq_orig'; store.plaquePreview = false; store.charCutsceneMode = 'debut';
      K.prefs.paletteId = 'octopath_hd2d'; K.prefs.enableFrameBreak = true;
      K.prefs.playbackSpeed = 1.0; K.prefs.perfTier = 'retro'; K.prefs.tickerStyle = 'tactical';
      WA.setEnabledPacks(['realistic', 'fantasy']);
      doc.querySelectorAll('[data-outline]').forEach(b => b.classList.toggle('active', b.dataset.outline === 'auto'));
      doc.getElementById('outline-ratio').value = '0.20'; doc.getElementById('outline-ratio-val').textContent = '0.20';
      doc.getElementById('anim-preset').value = 'theater';
      const elSpd = doc.getElementById('global-speed'); if (elSpd) elSpd.value = '1';
      const elPf = doc.getElementById('global-perf'); if (elPf) elPf.value = 'retro';
      const elTk = doc.getElementById('ext-cbt-ticker'); if (elTk) elTk.value = 'tactical';
      const elCm = doc.getElementById('char-cutscene-mode'); if (elCm) elCm.value = 'debut';
      doc.querySelectorAll('[data-pal]').forEach(b => b.classList.toggle('active', b.dataset.pal === 'octopath_hd2d'));
      syncShaderWorldPackButtons(); populateCombatSelectors();
      doc.getElementById('btn-cq-color').textContent = '原彩模式'; doc.getElementById('btn-cq-color').classList.add('gold');
      doc.getElementById('btn-plaque').textContent = '立绘框:关'; doc.getElementById('btn-plaque').classList.remove('active');
      doc.getElementById('btn-break').textContent = '特效:开'; doc.getElementById('btn-break').classList.add('active');
      K.clearPatternCache(); K.clearBackdropCache(); syncCssPal();
      if (extState.mode !== 'character') rebuildExtStage(true);
      else { rebuildStageData(); if (store.stageData) ctrl.replay(); }
      showStatus('↺ 已恢复默认画面、倍速与世界包设置');
    });

    // ==================== 5-Mode 全剧场过场与演出更换控制器 ====================
    const extState = {
      mode: 'character', // character | combat | check | loot | vignette
      lootMode: 'loot',
      vigType: 'location',
      ctrl: null,
      data: null,
      seedSalt: 1
    };

    function populateCombatSelectors() {
      if (!CbtMod) return;
      const trajSel = doc.getElementById('ext-cbt-traj');
      const matSel = doc.getElementById('ext-cbt-mat');
      const varSel = doc.getElementById('ext-cbt-var');
      if (trajSel) {
        const prevT = trajSel.value;
        trajSel.innerHTML = '<option value="">自动路由</option>';
        const customTrajs = typeof WA.listCustomTrajectories === 'function' ? WA.listCustomTrajectories() : [];
        for (const ct of customTrajs) {
          const o = doc.createElement('option'); o.value = ct.id; o.textContent = '★ ' + (ct.label || ct.id); trajSel.appendChild(o);
        }
        if (CbtMod.LABELS?.trajectory) {
          for (const [k, v] of Object.entries(CbtMod.LABELS.trajectory)) {
            const o = doc.createElement('option'); o.value = k; o.textContent = v; trajSel.appendChild(o);
          }
        }
        if (prevT) trajSel.value = prevT;
      }
      if (matSel) {
        const prevM = matSel.value;
        matSel.innerHTML = '<option value="">自动材质</option>';
        const customMats = typeof WA.listCustomMaterials === 'function' ? WA.listCustomMaterials() : [];
        for (const cm of customMats) {
          const o = doc.createElement('option'); o.value = cm.id; o.textContent = '★ ' + (cm.label || cm.id); matSel.appendChild(o);
        }
        if (CbtMod.LABELS?.material) {
          for (const [k, v] of Object.entries(CbtMod.LABELS.material)) {
            const o = doc.createElement('option'); o.value = k; o.textContent = v; matSel.appendChild(o);
          }
        }
        if (prevM) matSel.value = prevM;
      }
      if (varSel) {
        const prev = varSel.value;
        varSel.innerHTML = '<option value="">自动变体</option>';
        const customVars = typeof WA.getActiveWeaponVariants === 'function' ? WA.getActiveWeaponVariants() : [];
        for (const cv of customVars) {
          const o = doc.createElement('option'); o.value = cv.id; o.textContent = '★ ' + (cv.label || cv.id); varSel.appendChild(o);
        }
        if (CbtParser?.WEAPON_VARIANTS) {
          for (const list of Object.values(CbtParser.WEAPON_VARIANTS)) {
            for (const it of list) {
              const o = doc.createElement('option'); o.value = it.id; o.textContent = it.label; varSel.appendChild(o);
            }
          }
        }
        if (prev) varSel.value = prev;
      }
    }

    function syncShaderWorldPackButtons() {
      const box = doc.getElementById('shader-world-packs');
      if (!box || typeof WA.list !== 'function') return;
      const list = WA.list();
      box.innerHTML = '';
      for (const pk of list) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'btn sm' + (pk.enabled ? ' active' : '');
        b.textContent = (pk.isCustomAssetPack ? '❖ ' : '') + pk.label;
        b.addEventListener('click', () => {
          WA.togglePack(pk.id);
          syncShaderWorldPackButtons();
          populateCombatSelectors();
          rebuildStageData();
          if (extState.mode !== 'character') rebuildExtStage(true);
          else if (store.stageData) ctrl.replay();
        });
        box.appendChild(b);
      }
    }

    function destroyExtCtrl() {
      if (extState.ctrl) { try { extState.ctrl.destroy(); } catch (_) {} extState.ctrl = null; }
    }

    function getExtModuleAndData(mode) {
      const heroName = getActiveEntry()?.parsed?.coreName || Bridge.listSpriteTokens()[0]?.name || '主角';
      if (mode === 'combat') {
        if (!CbtMod) return { mod: null, err: '未加载 01-combat-bundle.js，无法预览战斗演出' };
        const moveTxt = doc.getElementById('ext-cbt-move')?.value.trim() || '骑士长剑重斩';
        const outcome = doc.getElementById('ext-cbt-out')?.value || 'hit';
        const rollStr = outcome === 'crit' ? '1d20(20)+4=24 vs AC 14' : (outcome === 'fumble' ? '1d20(1)+4=5 vs AC 14' : (outcome === 'miss' ? '1d20(5)+4=9 vs AC 14' : '1d20(15)+4=19 vs AC 14'));
        const resStr = outcome === 'crit' ? '暴击命中' : (outcome === 'fumble' ? '大失败失手' : (outcome === 'miss' ? '闪避' : '命中'));
        const dmgStr = outcome === 'crit' ? '26' : (outcome === 'miss' || outcome === 'fumble' ? '0' : '14');
        const recipeLock = {};
        const tr = doc.getElementById('ext-cbt-traj')?.value; if (tr) recipeLock.trajectory = tr;
        const mt = doc.getElementById('ext-cbt-mat')?.value; if (mt) recipeLock.material = mt;
        const wv = doc.getElementById('ext-cbt-var')?.value; if (wv) recipeLock.weaponVariant = wv;
        const cd = doc.getElementById('ext-cbt-cad')?.value; if (cd) recipeLock.cadence = cd;
        const data = CbtMod.normalizeData('combat', {
          round: 'R01',
          actions: [{ side: 'ally', actorName: heroName, move: moveTxt, roll: rollStr, result: resStr, dmg: dmgStr }]
        }, { recipeLock, recipeSalt: extState.seedSalt }, { rawStat: { '主角': { '姓名': heroName, '生命值': 32, '最大生命值': 32 }, '环境': { '地点': '黑曜堡演武场' } } });
        return { mod: CbtMod, data, title: `战斗演出 · ${moveTxt.slice(0, 14)}`, tag: 'COMBAT', tele: `武器/轨迹: ${data.timeline.events[0]?.recipe?.labels?.trajectory || '-'} · 材质: ${data.timeline.events[0]?.recipe?.labels?.material || '-'}` };
      }
      if (mode === 'check') {
        if (!ChkMod) return { mod: null, err: '未加载 03-noncombat-theater-bundle.js，无法预览检定过场' };
        const topic = doc.getElementById('ext-chk-topic')?.value.trim() || '行动检定';
        const sys = doc.getElementById('ext-chk-sys')?.value || 'd20';
        const out = doc.getElementById('ext-chk-out')?.value || 'hit';
        const cat = doc.getElementById('ext-chk-cat')?.value || '潜行渗透';
        const adv = Number(doc.getElementById('ext-chk-adv')?.value || 0);
        const advStr = adv > 0 ? ` +优${adv}` : (adv < 0 ? ` -劣${Math.abs(adv)}` : '');
        const formula = sys === 'd100'
          ? (out === 'crit' ? 'd100(3) <= 65' : (out === 'fumble' ? 'd100(98) <= 65' : (out === 'miss' ? 'd100(78) <= 65' : 'd100(38) <= 65')))
          : (sys === '2d6'
            ? (out === 'crit' ? '2d6(6,5)+2=13' : (out === 'miss' || out === 'fumble' ? '2d6(2,2)+1=5' : '2d6(4,4)+1=9'))
            : (out === 'crit' ? `1d20(20)+3=23 vs DC 14${advStr}` : (out === 'fumble' ? `1d20(1)+3=4 vs DC 14${advStr}` : (out === 'miss' ? `1d20(7)+3=10 vs DC 14${advStr}` : `1d20(14)+3=17 vs DC 14${advStr}`))));
        const resTxt = out === 'crit' ? '大成功' : (out === 'fumble' ? '大失败' : (out === 'miss' ? '失败' : '成功'));
        const data = ChkMod.normalizeData('check', { topic: `${cat} · ${topic}`, formula, result: resTxt, effect: out === 'miss' || out === 'fumble' ? '触发警觉' : '顺利达成目标' }, { seed: extState.seedSalt }, { statData: { '主角': { '姓名': heroName } } });
        return { mod: ChkMod, data, title: `检定过场 · ${sys.toUpperCase()}`, tag: resTxt, tele: `公式: ${formula}` };
      }
      if (mode === 'loot') {
        if (!LootMod) return { mod: null, err: '未加载 03-noncombat-theater-bundle.js，无法预览战利品/结算过场' };
        const lm = extState.lootMode;
        const title = doc.getElementById('ext-loot-title')?.value.trim() || '战利品结算';
        const parsed = lm === 'lvup'
          ? { mode: 'lvup', title, levelUp: { fromLvl: 4, toLvl: 5, pb: 3, hpGain: 8, mpGain: 4 } }
          : (lm === 'settlement'
            ? { isSettlement: true, topic: title, changes: ['金币 +120', '声望 +15'], rules: ['任务链推进'], settlement: '结算已归档' }
            : { mode: 'loot', title, expDelta: 180, goldDelta: 95, itemsGained: [{ name: '【稀有】星钢长剑', delta: 1 }, { name: '【精良】治疗药剂', delta: 2 }] });
        const data = LootMod.normalizeData(lm === 'lvup' ? 'lvup' : 'loot', parsed, { seed: extState.seedSalt }, { statData: { '主角': { '姓名': heroName } } });
        return { mod: LootMod, data, title: `${lm === 'lvup' ? '升级过场' : (lm === 'settlement' ? '事件结算' : '战利品掉落')} · ${title.slice(0, 12)}`, tag: lm.toUpperCase(), tele: `主角: ${heroName} · 模式: ${lm}` };
      }
      if (mode === 'vignette') {
        if (!VigMod) return { mod: null, err: '未加载 03-noncombat-theater-bundle.js，无法预览微过场动画' };
        const vt = extState.vigType;
        const title = doc.getElementById('ext-vig-title')?.value.trim() || '黑曜堡中庭';
        const weather = doc.getElementById('ext-vig-weather')?.value || 'dust';
        const vData = vt === 'crisis'
          ? { base: '生命值', cur: 4, max: 24, prev: 18, stamp: 'WARNING' }
          : (vt === 'rest'
            ? { hpUp: 16, mpUp: 8, clearedDebuff: 1, allies: [heroName, '同行伙伴'], stamp: 'RESTED' }
            : (vt === 'quest'
              ? { title, sub: '阶段目标已达成', stamp: 'DONE' }
              : { curLoc: title, prevLoc: '旧城区石街', locSummary: '风雪与火把交错的石砌回廊', stamp: 'ARRIVED' }));
        const data = VigMod.normalizeData('vignette', { vignetteType: vt, title, vignetteData: vData }, { loc: title, weather, seed: extState.seedSalt }, { statData: { '主角': { '姓名': heroName }, '环境': { '地点': title } } });
        return { mod: VigMod, data, title: `微过场 · ${vt.toUpperCase()}`, tag: vData.stamp, tele: `标题: ${title} · 天气: ${weather}` };
      }
      return { mod: null, err: '' };
    }

    function rebuildExtStage(autoReplay = true) {
      if (extState.mode === 'character') return;
      destroyExtCtrl();
      const stageEl = doc.getElementById('theater-ext-stage');
      const res = getExtModuleAndData(extState.mode);
      const elTitle = doc.getElementById('ext-stage-title');
      const elTag = doc.getElementById('ext-stage-tag');
      const elTele = doc.getElementById('ext-tele-text');
      if (!res.mod || !res.data) {
        if (elTitle) elTitle.textContent = '模块未加载';
        if (elTag) elTag.textContent = 'OFFLINE';
        if (elTele) elTele.textContent = res.err || '当前演出模块不可用';
        if (stageEl) stageEl.innerHTML = '';
        return;
      }
      extState.data = res.data;
      const elGem = doc.getElementById('ext-stage-gem');
      if (elGem) {
        const gemCls = extState.mode === 'combat' ? 'red' : (extState.mode === 'check' ? 'cyan' : (extState.mode === 'loot' ? '' : (extState.vigType === 'crisis' ? 'red' : 'green')));
        elGem.className = 'gem' + (gemCls ? ' ' + gemCls : '');
      }
      if (elTitle) elTitle.textContent = res.title;
      if (elTag) elTag.textContent = res.tag;
      if (elTele) elTele.textContent = res.tele;
      extState.ctrl = K.createStageController(stageEl, 128, res.mod, () => extState.data, null, null, { autoPlay: autoReplay, isStudio: true });
      if (autoReplay && extState.ctrl) extState.ctrl.replay();
    }

    function switchTheaterMode(mode) {
      extState.mode = mode;
      doc.querySelectorAll('[data-theater-mode]').forEach(b => b.classList.toggle('active', b.dataset.theaterMode === mode));
      const isChar = mode === 'character';
      const charWrap = doc.getElementById('theater-char-wrap');
      const extPanel = doc.getElementById('theater-ext-panel');
      if (charWrap) charWrap.style.display = isChar ? 'flex' : 'none';
      if (extPanel) extPanel.style.display = isChar ? 'none' : 'flex';
      ['combat', 'check', 'loot', 'vignette'].forEach(k => {
        const el = doc.getElementById('ext-ctrl-' + k);
        if (el) el.style.display = (k === mode) ? 'flex' : 'none';
      });
      if (isChar) {
        destroyExtCtrl();
        rebuildStageData();
        if (store.stageData) ctrl.replay();
      } else {
        ctrl.pause();
        if (mode === 'combat') populateCombatSelectors();
        rebuildExtStage(true);
      }
    }

    doc.querySelectorAll('[data-theater-mode]').forEach(b => b.addEventListener('click', () => switchTheaterMode(b.dataset.theaterMode)));
    doc.getElementById('btn-ext-replay')?.addEventListener('click', () => extState.ctrl && extState.ctrl.replay());
    doc.getElementById('btn-ext-preview')?.addEventListener('click', () => extState.ctrl && extState.ctrl.showPreview());
    doc.getElementById('btn-ext-random')?.addEventListener('click', () => { extState.seedSalt++; rebuildExtStage(true); });
    ['ext-cbt-move', 'ext-cbt-traj', 'ext-cbt-mat', 'ext-cbt-var', 'ext-cbt-out', 'ext-cbt-cad', 'ext-chk-topic', 'ext-chk-sys', 'ext-chk-out', 'ext-chk-cat', 'ext-chk-adv', 'ext-loot-title', 'ext-vig-title', 'ext-vig-weather'].forEach(id => {
      doc.getElementById(id)?.addEventListener('change', () => rebuildExtStage(true));
    });
    doc.getElementById('ext-cbt-ticker')?.addEventListener('change', (e) => { K.prefs.tickerStyle = e.target.value; rebuildExtStage(true); });
    doc.querySelectorAll('[data-ext-loot-mode]').forEach(b => b.addEventListener('click', () => {
      extState.lootMode = b.dataset.extLootMode;
      doc.querySelectorAll('[data-ext-loot-mode]').forEach(x => x.classList.toggle('active', x === b));
      rebuildExtStage(true);
    }));
    doc.querySelectorAll('[data-ext-vig-type]').forEach(b => b.addEventListener('click', () => {
      extState.vigType = b.dataset.extVigType;
      doc.querySelectorAll('[data-ext-vig-type]').forEach(x => x.classList.toggle('active', x === b));
      rebuildExtStage(true);
    }));

    doc.getElementById('global-speed')?.addEventListener('change', (e) => {
      K.prefs.playbackSpeed = Number(e.target.value) || 1.0;
      showStatus(`✓ 全局演出倍速已切换为 ${K.prefs.playbackSpeed}×`);
    });
    doc.getElementById('global-perf')?.addEventListener('change', (e) => {
      K.prefs.perfTier = e.target.value || 'retro';
      K.repaintAllActiveStages();
      showStatus(`✓ 性能档位已切换为 ${K.prefs.perfTier}`);
    });

    const _unsubPackForTheater = Bridge.onPackChanged(() => { syncShaderWorldPackButtons(); populateCombatSelectors(); });
    syncShaderWorldPackButtons();
    populateCombatSelectors();

    syncPartLibUI();
    syncCssPal(); renderRosterUI(); renderVaultSprites(); syncPackSelectors(); rebuildStageData();
    if (store.stageData) ctrl.replay();
    return () => {
      destroyExtCtrl();
      try { _unsubPackForTheater(); } catch (_) {}
      clearTimeout(msgTimer);
      clearTimeout(_ruleTimer);
      if (_ratioRaf) { try { (win.cancelAnimationFrame || cancelAnimationFrame)(_ratioRaf); } catch (_) {} _ratioRaf = 0; }
      try { if (ctrl && typeof ctrl.destroy === 'function') ctrl.destroy(); } catch (_) {}
      try { _unsubPack(); } catch (_) {}
      try { _unsubSprite(); } catch (_) {}
      try { if (thumbRenderer && typeof thumbRenderer.dispose === 'function') thumbRenderer.dispose(); } catch (_) {}
      try { if (subPrevRenderer && typeof subPrevRenderer.dispose === 'function') subPrevRenderer.dispose(); } catch (_) {}
    };
  }

  function mount(targetContainer = null, opts = {}) {
    assertDependencies();
    if (_mounted) unmount();
    const doc = (opts && opts.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('[MVU_WORKSHOP_FRONTEND] 当前环境无 DOM document，无法挂载绘画前端');

    if (!opts.skipStyleInject) {
      const existingStyle = doc.getElementById(MVU_WORKSHOP_TEMPLATE.STYLE_ID);
      if (existingStyle) existingStyle.remove();
      const st = doc.createElement('style');
      st.id = MVU_WORKSHOP_TEMPLATE.STYLE_ID;
      st.textContent = MVU_WORKSHOP_TEMPLATE.CSS;
      (doc.head || doc.documentElement).appendChild(st);
      _styleEl = st;
    }

    const host = targetContainer || doc.body;
    if (!host) throw new Error('[MVU_WORKSHOP_FRONTEND] 目标挂载容器不存在');
    const existingRoot = doc.getElementById(MVU_WORKSHOP_TEMPLATE.ROOT_ID);
    if (existingRoot) existingRoot.remove();
    const root = doc.createElement('div');
    root.id = MVU_WORKSHOP_TEMPLATE.ROOT_ID;
    if (opts && opts.embedded) {
      if (root.classList && typeof root.classList.add === 'function') root.classList.add('mvu-ws-embedded');
      else root.className = 'mvu-ws-embedded';
    }
    root.innerHTML = MVU_WORKSHOP_TEMPLATE.HTML;
    host.appendChild(root);
    _rootEl = root;
    _mounted = true;

    if (opts && typeof opts.title === 'string' && opts.title.trim()) {
      const titleEl = doc.getElementById('mvu-ws-title');
      if (titleEl) titleEl.textContent = opts.title.trim();
    }
    if (opts && typeof opts.onClose === 'function') {
      const closeBtn = doc.getElementById('mvu-ws-close-btn');
      if (closeBtn) {
        closeBtn.style.display = 'inline-flex';
        closeBtn.onclick = () => {
          try { opts.onClose(); } catch (_) {}
        };
      }
    }

    const win = resolveHostWin((doc && doc.defaultView) || null);
    if (typeof MONO_KERNEL.setHostWindow === 'function' && win) MONO_KERNEL.setHostWindow(win);
    MVU_DIALOG.setDocument(doc);
    _shellCleanup = bootWorkshopShell(doc);
    return { root, unmount };
  }

  return {
    FRONTEND_VER,
        mount,
    unmount,
    isMounted: () => _mounted
  };
})();
