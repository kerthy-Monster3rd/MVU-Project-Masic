/**
 * MVU 独立像素渲染引擎 v7.8.40-render
 * 架构红线：纯视觉只读渲染层，零 iframe、全 Shadow DOM、不修改 stat_data。
 * 核心升级：
 * 1) 流式防抖：GENERATION 期间跳过全量/最新层挂载与正则，生成完毕后一次性无闪烁渲染；
 * 2) 极致省电：adoptedStyleSheets 跨卡片共享样式表（带降级兼容）+ HUD 切页签局部刷新 + 百层原文正则缓存与单层定向刷新；
 * 3) 可组合 HD-2D 立体像素剧场：内置文本驱动判别式场景解析器 + 分层渲染管线（背景/角色/特效/景深光效），
 *    默认提供 8fps 有限帧数自动休眠（点击重播）的轻量 HD-2D 像素演出，并开放 registerTheaterLayer /
 *    registerSpritePack / setPixelTheater 三级热插拔扩展接口。
 */
(function () {
  'use strict';

  const RENDER_VER = '7.8.40-render';
  const INSTANCE_ID = `mvure7840_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const PREFS_KEY = 'MVU_RENDER_V1_PREFS';
  const CUSTOM_RULES_KEY = 'MVU_RENDER_V1_CUSTOM_RULES';
  const FAB_POS_KEY = 'MVU_RENDER_V1_FAB_POS';
  const CONSOLE_ROOT_ID = 'mvu-render-console-root';
  const GLOBAL_STYLE_ID = 'mvu-render-global-hide';

  const hostWin = (() => {
    try { if (window.top && window.top.document) return window.top; } catch (_) {}
    try { if (window.parent && window.parent.document) return window.parent; } catch (_) {}
    return window;
  })();
  const hostDoc = hostWin.document;

  try {
    if (typeof hostWin.__MVU_RENDER_CLEANUP__ === 'function') hostWin.__MVU_RENDER_CLEANUP__();
  } catch (_) {}
  hostWin.__MVU_RENDER_OWNER__ = INSTANCE_ID;
  const isOwner = () => hostWin.__MVU_RENDER_OWNER__ === INSTANCE_ID;

  /* ==================== 1. 持久化配置与皮肤表 ==================== */
  const DEFAULT_PREFS = {
    theme: 'hd2d',
    enableHud: true,
    enableFight: true,
    enableLoot: true,
    enableCharacter: true,
    enablePixelTheater: true,
    theaterAutoPlay: false,
    enableCustomRegex: true,
    hudMaxDepth: 1,
    panelMaxDepth: 5,
    charMaxDepth: 8,
    customRegexMaxDepth: 15,
    showConsoleBtn: false
  };

  const THEMES = {
    hd2d: {
      name: 'HD-2D 翡翠金',
      palette: { bgTop: '#06150c', bgBot: '#0f291a', floor: '#0a1f13', grid: 'rgba(255,204,0,0.16)', accent: '#00ff66', gold: '#ffcc00', cyan: '#38f2ff', foe: '#ff2e55', txt: '#f4fce8' },
      vars: '--bg:#050d08;--panel:#08150d;--card:#0c1d13;--inset:#030805;--accent:#00ff66;--gold:#ffcc00;--gold-hi:#ffe97d;--cyan:#38f2ff;--violet:#c084fc;--crimson:#ff2e55;--txt:#f4fce8;--mid:#9ec4ac;--lo:#4d735b;',
      hostVars: '--dramatron-gold:#ffcc00;--dramatron-panel-alpha:rgba(8,21,13,0.72);--dramatron-txt:#e6f4ea;--dramatron-cyan:#38f2ff;--dramatron-cyan-dim:rgba(56,242,255,0.45);--dramatron-world-alpha:rgba(5,13,20,0.68);--mvu-bg:#050d08;--mvu-card:#0c1d13;--mvu-inset:#030805;--mvu-accent:#00ff66;--mvu-gold:#ffcc00;--mvu-gold-hi:#ffe97d;--mvu-panel-alpha:rgba(8,21,13,0.72);--mvu-txt:#e6f4ea;--mvu-mid:#9ec4ac;--mvu-crimson:#ff2e55;--mvu-border:rgba(0,255,102,0.35);--mvu-toast-bg:rgba(5,14,9,0.96);--mvu-cyan:#38f2ff;--mvu-cyan-dim:rgba(56,242,255,0.45);--mvu-world-alpha:rgba(5,13,20,0.68);'
    },
    cyber: {
      name: '暗夜霓虹',
      palette: { bgTop: '#050814', bgBot: '#111b3a', floor: '#091026', grid: 'rgba(56,242,255,0.18)', accent: '#38f2ff', gold: '#f472b6', cyan: '#60a5fa', foe: '#fb7185', txt: '#eef6ff' },
      vars: '--bg:#050814;--panel:#0a1024;--card:#0f1833;--inset:#03050c;--accent:#38f2ff;--gold:#f472b6;--gold-hi:#fbcfe8;--cyan:#60a5fa;--violet:#c084fc;--crimson:#fb7185;--txt:#eef6ff;--mid:#94a3b8;--lo:#475569;',
      hostVars: '--dramatron-gold:#f472b6;--dramatron-panel-alpha:rgba(10,16,36,0.78);--dramatron-txt:#eef6ff;--dramatron-cyan:#38f2ff;--dramatron-cyan-dim:rgba(56,242,255,0.45);--dramatron-world-alpha:rgba(8,14,32,0.75);--mvu-bg:#050814;--mvu-card:#0f1833;--mvu-inset:#03050c;--mvu-accent:#38f2ff;--mvu-gold:#f472b6;--mvu-gold-hi:#fbcfe8;--mvu-panel-alpha:rgba(10,16,36,0.78);--mvu-txt:#eef6ff;--mvu-mid:#94a3b8;--mvu-crimson:#fb7185;--mvu-border:rgba(56,242,255,0.35);--mvu-toast-bg:rgba(6,10,24,0.96);--mvu-cyan:#38f2ff;--mvu-cyan-dim:rgba(56,242,255,0.45);--mvu-world-alpha:rgba(8,14,32,0.75);'
    },
    parchment: {
      name: '羊皮纸暗金',
      palette: { bgTop: '#16110b', bgBot: '#292015', floor: '#1d160e', grid: 'rgba(234,179,8,0.18)', accent: '#d97706', gold: '#eab308', cyan: '#38bdf8', foe: '#ef4444', txt: '#f5efe6' },
      vars: '--bg:#14100b;--panel:#1c160f;--card:#241c13;--inset:#0d0a07;--accent:#d97706;--gold:#eab308;--gold-hi:#fef08a;--cyan:#38bdf8;--violet:#c084fc;--crimson:#ef4444;--txt:#f5efe6;--mid:#c2b29f;--lo:#786857;',
      hostVars: '--dramatron-gold:#eab308;--dramatron-panel-alpha:rgba(28,22,15,0.82);--dramatron-txt:#f5efe6;--dramatron-cyan:#d97706;--dramatron-cyan-dim:rgba(217,119,6,0.45);--dramatron-world-alpha:rgba(22,17,11,0.78);--mvu-bg:#14100b;--mvu-card:#241c13;--mvu-inset:#0d0a07;--mvu-accent:#d97706;--mvu-gold:#eab308;--mvu-gold-hi:#fef08a;--mvu-panel-alpha:rgba(28,22,15,0.82);--mvu-txt:#f5efe6;--mvu-mid:#c2b29f;--mvu-crimson:#ef4444;--mvu-border:rgba(217,119,6,0.38);--mvu-toast-bg:rgba(20,16,11,0.96);--mvu-cyan:#d97706;--mvu-cyan-dim:rgba(217,119,6,0.45);--mvu-world-alpha:rgba(22,17,11,0.78);'
    }
  };

  function loadJson(key, fallback) {
    try { const raw = hostWin.localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (_) { return fallback; }
  }
  function saveJson(key, obj) {
    try { hostWin.localStorage.setItem(key, JSON.stringify(obj)); } catch (_) {}
  }

  const PREFS = { ...DEFAULT_PREFS, ...loadJson(PREFS_KEY, {}) };
  let CUSTOM_RULES = Array.isArray(loadJson(CUSTOM_RULES_KEY, [])) ? loadJson(CUSTOM_RULES_KEY, []) : [];
  let lastConfigImportTs = 0;

  function reloadConfigFromStorage(importTs = 0) {
    if (importTs && importTs === lastConfigImportTs) return;
    if (importTs) lastConfigImportTs = importTs;
    const rawPrefs = loadJson(PREFS_KEY, {});
    const mergedPrefs = { ...DEFAULT_PREFS, ...(rawPrefs && typeof rawPrefs === 'object' && !Array.isArray(rawPrefs) ? rawPrefs : {}) };
    if (!THEMES[mergedPrefs.theme]) mergedPrefs.theme = DEFAULT_PREFS.theme;
    for (const k of Object.keys(DEFAULT_PREFS)) PREFS[k] = mergedPrefs[k];
    const rawRules = loadJson(CUSTOM_RULES_KEY, []);
    CUSTOM_RULES = Array.isArray(rawRules) ? rawRules : [];
    injectGlobalHideCSS();
    syncCardSkins(false);
    syncConsoleFabVisibility();
    clampFabPosition();
    if (consoleOpen) renderConsoleUI();
    invalidateRawBlockCache();
    bumpFloorVer(null, true);
    bumpTextVer(null);
    scheduleScanAll(20, true);
  }

  /* ==================== 2. 工具函数与核心引擎单源桥接 ==================== */
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const RE_TAG_BASELINE = /[（(]\s*底线\s*[）)]/;
  const RE_ROLE_LVL_KEY = /等级|位阶|境界|职阶/;
  const RE_LEVEL = /(?:(\d+)(\s*(?:级|阶|层|段|星))|((?:LV|LVL|Tier|Rank)\.?\s*)(\d+))/i;
  const STANDARD_ROOTS = new Set(['环境', '主角', '属性', '状态Buff', '战斗', '技能', '道具', '任务', '角色']);
  const CORE_VITAL_EXCLUDES = new Set([
    '生命值', '最大生命值', 'HP', '精力或法力', '最大精力或法力', '精力', '法力', 'MP', 'SP',
    '护甲等级AC', 'AC', '异常DC', '金钱', '经验值', '熟练加值'
  ]);

  function fnv1a(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function el(tag, cls, text, kids) {
    const n = hostDoc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (Array.isArray(kids)) kids.forEach(k => k && n.appendChild(k));
    return n;
  }
  function pct(cur, max) {
    const a = Number(cur) || 0, b = Number(max) || 0;
    return b <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((a / b) * 100)));
  }
  function stripBrackets(s) {
    return String(s || '').replace(/\s*[\[【（(][^\]】）)]*[\]】）)]\s*/g, '').trim();
  }
  function findRoleLevelKey(p) {
    if (!isObj(p)) return null;
    if ('职业与等级' in p) return '职业与等级';
    if ('身份与等级' in p) return '身份与等级';
    for (const [k, v] of Object.entries(p)) {
      if (RE_ROLE_LVL_KEY.test(k) && typeof v === 'string' && RE_LEVEL.test(v)) return k;
    }
    return null;
  }
  function getCustomRoots(data) {
    if (!isObj(data)) return [];
    return Object.keys(data).filter(k => !STANDARD_ROOTS.has(k) && isObj(data[k]));
  }
  function inferFeatures(data) {
    const d = isObj(data) ? data : {};
    const p = isObj(d['主角']) ? d['主角'] : {};
    return {
      hasHp: typeof p['生命值'] === 'number' || typeof p['最大生命值'] === 'number',
      hasMp: typeof p['精力或法力'] === 'number' || typeof p['最大精力或法力'] === 'number',
      hasAc: '护甲等级AC' in p || 'AC' in p,
      hasDc: '异常DC' in p,
      hasExp: typeof p['经验值'] === 'number',
      hasGold: typeof p['金钱'] === 'number',
      hasAttrs: isObj(d['属性']) && Object.keys(d['属性']).length > 0,
      hasCombat: '战斗' in d,
      hasSkills: '技能' in d,
      hasBag: '道具' in d,
      hasBuffs: '状态Buff' in d,
      hasQuests: '任务' in d,
      hasRoles: '角色' in d,
      hasEquip: '当前武器' in p || '当前防具' in p,
      hasCustomRoots: getCustomRoots(d).length > 0
    };
  }
  function inferExtraMeters(p) {
    if (!isObj(p)) return [];
    const out = [];
    for (const [pk, pv] of Object.entries(p)) {
      if (CORE_VITAL_EXCLUDES.has(pk) || typeof pv !== 'number' || Number.isNaN(pv)) continue;
      const baseName = pk.replace(RE_TAG_BASELINE, '').trim();
      const pMax = p[`最大${pk}`] ?? p[`${pk}上限`] ?? p[`Max${pk}`] ?? p[`max${pk}`] ?? p[`max_${pk}`]
        ?? (baseName !== pk
          ? (p[`最大${baseName}`] ?? p[`${baseName}上限`] ?? p[`Max${baseName}`] ?? p[`max${baseName}`] ?? p[`max_${baseName}`])
          : undefined);
      if (typeof pMax === 'number' && !Number.isNaN(pMax) && pMax > 0) {
        out.push({ name: pk, displayName: baseName || pk, cur: pv, max: pMax, isBaseline: RE_TAG_BASELINE.test(pk) });
      }
    }
    return out;
  }
  function isRosterMatched(coreName, rosterNames) {
    const req = stripBrackets(coreName);
    if (!req || !Array.isArray(rosterNames) || rosterNames.length === 0) return false;
    for (const n of rosterNames) {
      if (n === coreName || n === req || stripBrackets(n) === req) return true;
    }
    if (req.length >= 2) {
      const fuzzy = rosterNames.filter(n => {
        const nc = stripBrackets(n);
        return nc.length >= 2 && (nc.includes(req) || req.includes(nc));
      });
      if (fuzzy.length === 1) return true;
    }
    return false;
  }

  function fallbackViewModel(data, turnDelta = null) {
    if (!isObj(data)) return null;
    const p = isObj(data['主角']) ? data['主角'] : {};
    const env = isObj(data['环境']) ? data['环境'] : {};
    const combat = isObj(data['战斗']) ? data['战斗'] : {};
    const roleKey = findRoleLevelKey(p);
    const lvlM = roleKey ? String(p[roleKey] || '').match(RE_LEVEL) : null;
    const lvl = lvlM ? Math.max(1, Number(lvlM[1] || lvlM[4])) : 1;
    const inWar = Object.keys(combat).length > 0;
    return {
      raw: data,
      inWar,
      atmosphere: { id: inWar ? 'war' : 'day', icon: inWar ? '⚔' : '☀', label: inWar ? 'COMBAT ALERT' : 'CLEAR' },
      lvl,
      pb: Number(p['熟练加值']) || 2,
      ac: Number(p['护甲等级AC'] ?? p['AC']) || 10,
      dc: Number(p['异常DC']) || 10,
      mods: { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 },
      exp: Number(p['经验值']) || 0,
      nextExp: 300,
      expPct: 0,
      shield: null,
      hasDebuff: false,
      extraMeters: inferExtraMeters(p),
      alliesCount: 0,
      time: String(env['时间'] || ''),
      loc: String(env['地点'] || '未知区域'),
      locSummary: String(env['地点简记'] || env['场景简记'] || ''),
      objective: String(env['当前目标'] || ''),
      customRoots: getCustomRoots(data),
      features: inferFeatures(data),
      turnDelta: isObj(turnDelta) ? turnDelta : null
    };
  }

  const CoreBridge = {
    isConnected() { return Boolean(hostWin.__MVU_CORE__); },
    async getTurnDelta(floorId) {
      if (hostWin.__MVU_CORE__?.getTurnDelta) return await hostWin.__MVU_CORE__.getTurnDelta(floorId);
      if (hostWin.__MVU_CORE__?.getViewModel) {
        const vm = await hostWin.__MVU_CORE__.getViewModel(floorId);
        return isObj(vm?.turnDelta) ? vm.turnDelta : null;
      }
      try {
        if (typeof getVariables === 'function' && floorId >= 0) {
          const v = await getVariables({ type: 'message', message_id: floorId });
          return (v && isObj(v.__mvu_turn_delta)) ? v.__mvu_turn_delta : null;
        }
      } catch (_) {}
      return null;
    },
    async getViewModel(floorId) {
      if (hostWin.__MVU_CORE__?.getViewModel) return await hostWin.__MVU_CORE__.getViewModel(floorId);
      if (hostWin.__MVU_CORE__?.getStat) return fallbackViewModel(await hostWin.__MVU_CORE__.getStat(floorId));
      try {
        if (typeof getVariables === 'function') {
          const v = await getVariables(floorId >= 0 ? { type: 'message', message_id: floorId } : { type: 'message' });
          if (v && isObj(v.stat_data)) return fallbackViewModel(v.stat_data, v.__mvu_turn_delta);
        }
      } catch (_) {}
      return null;
    },
    getRosterNames() {
      return hostWin.__MVU_CORE__?.getRosterNames ? hostWin.__MVU_CORE__.getRosterNames() : [];
    },
    async saveChar(rawText, options = {}) {
      if (hostWin.__MVU_CORE__?.saveChar) return await hostWin.__MVU_CORE__.saveChar(rawText, options);
      return { name: '角色', synced: false };
    }
  };

  /* ==================== 3. 标准化面板解析器 ==================== */
  const stripMdKeyPrefix = (s) => String(s || '')
    .replace(/^(?:[-*+]\s+|[•▪▸▶]\s*)+/, '')
    .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*\1\s*([:：])/, '$2$3')
    .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*([:：])\s*\1/, '$2$3')
    .replace(/^([^\s:*：`|\n]{1,12})\s+([:：])/, '$1$2')
    .trim();
  const stripWrapBold = (s) => String(s || '').trim().replace(/^(\*\*|__|`)([\s\S]+?)\1$/, '$2').trim();
  const parseSegs = (line) => {
    const src = String(line || '');
    const out = [];
    let buf = '', depth = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '（' || ch === '[' || ch === '【') { depth++; buf += ch; }
      else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') { depth = Math.max(0, depth - 1); buf += ch; }
      else if ((ch === '|' || ch === '｜') && depth === 0) {
        const seg = stripMdKeyPrefix(buf.trim());
        if (seg) out.push(seg);
        buf = '';
      } else { buf += ch; }
    }
    const tail = stripMdKeyPrefix(buf.trim());
    if (tail) out.push(tail);
    return out;
  };
  const RE_ACTION_LINE = /^(?:我方动作|我方行动|己方动作|己方行动|友方动作|友方行动|队友动作|队友行动|主角动作|主角行动|敌方反击|敌方动作|敌方行动)[:：]/;
  const RE_STATUS_LINE = /^(?:我方状态|己方状态|友方状态|队友状态|主角状态|敌方状态)[:：]/;

  function parseFightData(raw) {
    const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n').map(s => stripMdKeyPrefix(s.trim())).filter(Boolean);
    const out = {
      isCheck: false, isSettlement: false, round: '', init: '', topic: '',
      actions: [], statuses: [], checks: [], changes: [], rules: [],
      baseline: '', settlement: '', formula: '', result: '', effect: '', rawLines: lines
    };
    let curCheck = null;
    const ensureCheck = (startNew = false) => {
      if (!curCheck || startNew) {
        curCheck = { topic: '', formula: '', result: '', effect: '' };
        out.checks.push(curCheck);
      }
      return curCheck;
    };
    for (const line of lines) {
      if (/^类型[:：]/.test(line)) {
        let lineIsCheck = false, lineIsSettlement = false, lineTopic = '';
        for (const sg of parseSegs(line)) {
          let m;
          if ((m = sg.match(/^类型[:：]\s*(.+)$/))) {
            const tVal = stripWrapBold(m[1]);
            if (/结算/.test(tVal)) { out.isSettlement = true; lineIsSettlement = true; }
            else if (/检定|探索|事件|非战/.test(tVal)) { out.isCheck = true; lineIsCheck = true; }
          }
          else if ((m = sg.match(/^回合[:：]\s*(.+)$/))) out.round = stripWrapBold(m[1]);
          else if ((m = sg.match(/^先攻[:：]\s*(.+)$/))) out.init = stripWrapBold(m[1]);
          else if ((m = sg.match(/^项目[:：]\s*(.+)$/))) { lineTopic = stripWrapBold(m[1]); if (!out.topic) out.topic = lineTopic; }
        }
        if ((lineIsCheck || (lineTopic && !lineIsSettlement && !out.isSettlement))) {
          const ck = ensureCheck(Boolean(curCheck && (curCheck.formula || curCheck.result || curCheck.effect || curCheck.topic)));
          if (lineTopic) ck.topic = lineTopic;
        }
      } else if (/^项目[:：]/.test(line)) {
        const t = stripWrapBold(line.replace(/^项目[:：]\s*/, ''));
        if (!out.topic) out.topic = t;
        if (!out.isSettlement) {
          out.isCheck = true;
          const ck = ensureCheck(Boolean(curCheck && (curCheck.formula || curCheck.result || curCheck.effect || curCheck.topic)));
          ck.topic = t;
        }
      } else if (/^变动[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^变动[:：]\s*/, ''));
        if (val) out.changes.push(val);
        if (!out.isCheck && out.actions.length === 0 && !out.round) out.isSettlement = true;
      } else if (/^规则[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^规则[:：]\s*/, ''));
        if (val) out.rules.push(val);
      } else if (/^基线[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^基线[:：]\s*/, ''));
        if (val) out.baseline = out.baseline ? `${out.baseline}；${val}` : val;
      } else if (/^结算[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^结算[:：]\s*/, ''));
        if (val) out.settlement = out.settlement ? `${out.settlement} | ${val}` : val;
      } else if (RE_ACTION_LINE.test(line)) {
        const isFoe = /^敌方/.test(line);
        const isAlly = /^(?:友方|队友)/.test(line);
        const act = { side: isFoe ? 'foe' : 'ally', isCompanion: isAlly, move: '', roll: '', result: '', dmg: '' };
        for (const sg of parseSegs(line)) {
          let m;
          if ((m = sg.match(/^(?:我方动作|我方行动|己方动作|己方行动|友方动作|友方行动|队友动作|队友行动|主角动作|主角行动|敌方反击|敌方动作|敌方行动)[:：]\s*(.+)$/))) act.move = stripWrapBold(m[1]);
          else if ((m = sg.match(/^检定[:：]\s*(.+)$/))) act.roll = stripWrapBold(m[1]);
          else if ((m = sg.match(/^结果[:：]\s*(.+)$/))) act.result = stripWrapBold(m[1]);
          else if ((m = sg.match(/^伤害[:：]\s*(.+)$/))) act.dmg = stripWrapBold(m[1]);
        }
        if (act.move || act.roll || act.result || act.dmg) out.actions.push(act);
      } else if (RE_STATUS_LINE.test(line)) {
        const side = /^敌方/.test(line) ? 'foe' : 'ally';
        const body = line.replace(RE_STATUS_LINE, '').trim();
        const segs = parseSegs(body);
        // R-5: 护盾/载具/精力等附属条不拆分为独立参战单位，杜绝凭空画出重盾队友
        const RE_RESOURCE_SEG = /^(?:(?:剩余|当前)?(?:能量护盾|护盾|载具|屏障|精力或法力|精力|法力|理智|耐力)|MP|SP|AC|DC)(?:[:：\s\d\/（(\[]|$)/i;
        const RE_INLINE_RESOURCE = /(?:剩余|当前)?(?:能量护盾|护盾|载具|屏障|精力或法力|精力|法力|理智|耐力|MP|SP|AC|DC)\s*[:：]?\s*-?\d+(?:\s*\/\s*\d+)?/gi;
        const isUnitSeg = (s) => {
          const c = s.replace(/\*\*|__|`/g, '').trim();
          if (!c || RE_RESOURCE_SEG.test(c)) return false;
          return /HP[:：]?\s*-?\d+\s*\/\s*\d+/i.test(c) || /[^\s|｜\[\]]+\s*\[[^\]]+\]/.test(c);
        };
        const grouped = [];
        for (const sg of segs) {
          if (grouped.length > 0 && !isUnitSeg(sg)) grouped[grouped.length - 1] += ` | ${sg}`;
          else grouped.push(sg);
        }
        const chunks = (grouped.length > 1 && grouped.every(isUnitSeg)) ? grouped : [body];
        for (const chunk of chunks) {
          const cleanChunk = chunk.replace(/\*\*|__|`/g, '').trim();
          const hpM = cleanChunk.match(/HP[:：]?\s*(-?\d+)\s*\/\s*(\d+)/i);
          const tagM = cleanChunk.match(/\[([^\]]+)\]/);
          const nameParts = cleanChunk
            .replace(/HP[:：]?\s*-?\d+\s*\/\s*\d+/i, '')
            .replace(/\[[^\]]+\]/g, '')
            .split(/[|｜]+/)
            .map(s => s.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          const name = nameParts.join(' · ') || (side === 'foe' ? '敌方' : '主角');
          const rawActorName = nameParts.find(pt => !RE_RESOURCE_SEG.test(pt)) || nameParts[0] || '';
          const actorName = rawActorName.replace(RE_INLINE_RESOURCE, '').replace(/\s+/g, ' ').trim() || (side === 'foe' ? '敌方' : '主角');
          out.statuses.push({ side, name, actorName, hp: hpM ? Number(hpM[1]) : null, maxHp: hpM ? Number(hpM[2]) : null, tag: tagM ? tagM[1].trim() : '' });
        }
      } else if (/^公式[:：]/.test(line)) {
        out.isCheck = true;
        const ck = ensureCheck(Boolean(curCheck && (curCheck.formula || curCheck.result)));
        for (const sg of parseSegs(line)) {
          let m;
          if ((m = sg.match(/^公式[:：]\s*(.+)$/))) { ck.formula = stripWrapBold(m[1]); out.formula = ck.formula; }
          else if ((m = sg.match(/^结果[:：]\s*(.+)$/))) { ck.result = stripWrapBold(m[1]); out.result = ck.result; }
          else if ((m = sg.match(/^项目[:：]\s*(.+)$/))) { ck.topic = stripWrapBold(m[1]); if (!out.topic) out.topic = ck.topic; }
        }
      } else if (/^效果[:：]/.test(line)) {
        const eff = stripWrapBold(line.replace(/^效果[:：]\s*/, ''));
        out.effect = eff;
        if (out.isCheck || curCheck) {
          const ck = ensureCheck(false);
          ck.effect = ck.effect ? `${ck.effect}；${eff}` : eff;
        }
      }
    }
    out.checks = out.checks.filter(c => c.formula || c.result || c.effect);
    return out;
  }

  function parseCharData(raw) {
    const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n').map(s => stripMdKeyPrefix(s.trim())).filter(Boolean);
    const out = { target: '未知角色', coreName: '未知角色', camp: '中立', role: '', panel: '', keywords: [], details: [] };
    for (const line of lines) {
      let m;
      if ((m = line.match(/^目标[:：]\s*(.+)$/))) {
        out.target = m[1].replace(/\*\*|__|`/g, '').trim();
        const brackets = [...out.target.matchAll(/[\[【（(]([^\]】）)]+)[\]】）)]/g)]
          .map(x => x[1].trim())
          .filter(Boolean);
        const stripped = stripBrackets(out.target);
        if (stripped) {
          out.coreName = stripped;
        } else {
          const nonCamp = brackets.filter(t => !/^(?:友方|敌方|敌对|中立|阵营|NPC|平民)$/i.test(t));
          out.coreName = nonCamp[0] || out.target.replace(/[\[【（(\]】）)]/g, '').trim() || out.target;
        }
        const campTag = brackets.find(t => /友方|敌方|敌对|中立|首领|反派|BOSS/i.test(t))
          || (brackets.length > 0 ? brackets[brackets.length - 1] : '');
        if (campTag) out.camp = campTag;
      } else if ((m = line.match(/^职业[:：]\s*(.+)$/))) out.role = stripWrapBold(m[1]);
      else if ((m = line.match(/^面板[:：]\s*(.+)$/))) out.panel = stripWrapBold(m[1]);
      else if ((m = line.match(/^触发词[:：]\s*(.+)$/))) out.keywords = m[1].replace(/\*\*|__|`/g, '').split(/[,，、\/|;；]+/).map(s => s.trim()).filter(Boolean);
      else if ((m = line.match(/^([^:：]{2,8})[:：]\s*(.+)$/))) out.details.push({ k: m[1].trim(), v: stripWrapBold(m[2]) });
      else out.details.push({ k: '档案', v: line });
    }
    return out;
  }

