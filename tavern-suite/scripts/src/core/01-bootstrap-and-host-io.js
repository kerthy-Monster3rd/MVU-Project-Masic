(function () {
  'use strict';
  const ENGINE_VER = '7.8.44-core';
  const INSTANCE_ID = `smvu7844c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const PREFS_KEY = 'SIMPLE_MVU_V5_PREFS';
  const FAB_POS_KEY = 'SIMPLE_MVU_V5_FAB_POS';
  const ROOT_ID = 'simple-mvu-core-root';

  const hostWin = (() => {
    try { if (window.top && window.top.document) return window.top; } catch (_) {}
    try { if (window.parent && window.parent.document) return window.parent; } catch (_) {}
    return window;
  })();
  const hostDoc = hostWin.document;

  // 清理旧版实例，杜绝重影与事件泄漏
  try {
    if (typeof hostWin.__SIMPLE_MVU_V4_CLEANUP__ === 'function') hostWin.__SIMPLE_MVU_V4_CLEANUP__(true);
    if (typeof hostWin.__SIMPLE_MVU_V5_CLEANUP__ === 'function') hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
    ['simple-mvu-v4-fab', 'simple-mvu-v4-modal', 'simple-mvu-v4-style', 'simple-mvu-v4-root', ROOT_ID].forEach(id => {
      try { hostDoc.getElementById(id)?.remove(); } catch (_) {}
    });
  } catch (_) {}

  hostWin.__SIMPLE_MVU_V5_OWNER__ = INSTANCE_ID;
  const isOwner = () => hostWin.__SIMPLE_MVU_V5_OWNER__ === INSTANCE_ID;

  /* ==================== 0. 常量、判别式与工具函数 ==================== */

  const DEFAULT_CONFIG = {
    strictRootKeys: true,
    inventoryKeys: ['道具'],
    ephemeralKeys: ['状态Buff'],
    emptyMarkers: ['', '无', 'none', 'null', '已解除', '已清除', '已失效', '已过期', '已耗尽'],
    nonNegativeKeys: ['金钱', '经验值', '护甲等级AC', '异常DC', '熟练加值'],
    defaultWeapon: '无(徒手1d4钝击|力或敏)',
    defaultArmor: '无(基础AC10+敏调)',
    defaultRoleTitle: '冒险者',
    levelUpSkillItem: '【精良】技能领悟卷轴(领悟或强化1技能)',
    levelUpStatItem: '【稀有】属性潜能结晶(任意属性+1)',
    autoCalcAC: true,
    autoCalcDC: true,
    autoCalcConHp: true,
    autoLevelUp: true,
    autoCombatClose: true,
    autoSwarmState: true,
    autoWorldbookSync: true,
    autoSyncPB: true,
    autoDefaultEquipFill: true,
    autoEnemyZeroPrune: true,
    autoProtagonistZeroDown: true,
    autoBaselineCollapse: true,
    autoRestFormula: true,
    protagonistMinHP: 0,
    keepRecentFloors: 0,
    debugToast: false,
    showFloatingBall: true,
    silentOnNonMvu: true,
    prefsVer: 80
  };

  function loadJsonStorage(key, fallback) {
    try {
      const raw = hostWin.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) { return fallback; }
  }

  function saveJsonStorage(key, val) {
    try { hostWin.localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function loadPrefs() {
    const parsed = loadJsonStorage(PREFS_KEY, {});
    if (Array.isArray(parsed)) return {};
    if (Number(parsed.prefsVer || 0) < 73) {
      parsed.protagonistMinHP = 0;
      parsed.keepRecentFloors = 0;
    }
    if (Number(parsed.prefsVer || 0) < 80) {
      parsed.debugToast = false;
      parsed.prefsVer = 80;
      saveJsonStorage(PREFS_KEY, parsed);
    }
    if (typeof parsed.keepRecentFloors === 'number' && parsed.keepRecentFloors > 0 && parsed.keepRecentFloors < 6) {
      parsed.keepRecentFloors = 6;
    }
    return parsed;
  }

  const CHAT_CONFIG_KEYS = new Set([
    'autoCalcAC', 'autoCalcDC', 'autoCalcConHp', 'autoLevelUp', 'autoCombatClose',
    'autoSwarmState', 'autoWorldbookSync', 'protagonistMinHP',
    'levelUpSkillItem', 'levelUpStatItem', 'defaultWeapon', 'defaultArmor',
    'defaultRoleTitle', 'autoSyncPB', 'autoDefaultEquipFill', 'autoEnemyZeroPrune',
    'autoProtagonistZeroDown', 'autoBaselineCollapse', 'autoRestFormula'
  ]);
  let loadedPrefsRaw = loadPrefs();
  const userGlobalPrefs = { ...DEFAULT_CONFIG, ...loadedPrefsRaw };
  const CONFIG = { ...DEFAULT_CONFIG, ...userGlobalPrefs };
  const activeChatOverrideKeys = new Set();
  const activeChatOverrides = new Map();
  let activeChatRulePackRequestedId = null;
  const explicitUserRuleOverrides = new Map();
  if (loadedPrefsRaw && typeof loadedPrefsRaw.userRuleOverrides === 'object' && loadedPrefsRaw.userRuleOverrides !== null && !Array.isArray(loadedPrefsRaw.userRuleOverrides)) {
    for (const [k, v] of Object.entries(loadedPrefsRaw.userRuleOverrides)) {
      if (!CHAT_CONFIG_KEYS.has(k)) continue;
      if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
        explicitUserRuleOverrides.set(k, v);
      }
    }
  }

  function savePrefs() {
    const ruleOverridesObj = {};
    for (const [k, v] of explicitUserRuleOverrides.entries()) ruleOverridesObj[k] = v;
    const payload = {
      prefsVer: 80,
      activeRulePackId: typeof activeRulePackId === 'string' ? activeRulePackId : 'd20_fantasy',
      autoCalcAC: userGlobalPrefs.autoCalcAC,
      autoCalcDC: userGlobalPrefs.autoCalcDC,
      autoCalcConHp: userGlobalPrefs.autoCalcConHp,
      autoLevelUp: userGlobalPrefs.autoLevelUp,
      autoCombatClose: userGlobalPrefs.autoCombatClose,
      autoSwarmState: userGlobalPrefs.autoSwarmState,
      autoWorldbookSync: userGlobalPrefs.autoWorldbookSync,
      autoSyncPB: userGlobalPrefs.autoSyncPB,
      autoDefaultEquipFill: userGlobalPrefs.autoDefaultEquipFill,
      autoEnemyZeroPrune: userGlobalPrefs.autoEnemyZeroPrune,
      autoProtagonistZeroDown: userGlobalPrefs.autoProtagonistZeroDown,
      autoBaselineCollapse: userGlobalPrefs.autoBaselineCollapse,
      autoRestFormula: userGlobalPrefs.autoRestFormula,
      protagonistMinHP: userGlobalPrefs.protagonistMinHP,
      keepRecentFloors: userGlobalPrefs.keepRecentFloors,
      debugToast: userGlobalPrefs.debugToast,
      showFloatingBall: userGlobalPrefs.showFloatingBall,
      silentOnNonMvu: userGlobalPrefs.silentOnNonMvu,
      levelUpSkillItem: userGlobalPrefs.levelUpSkillItem,
      levelUpStatItem: userGlobalPrefs.levelUpStatItem,
      defaultRoleTitle: userGlobalPrefs.defaultRoleTitle
    };
    if (Object.keys(ruleOverridesObj).length > 0) payload.userRuleOverrides = ruleOverridesObj;
    saveJsonStorage(PREFS_KEY, payload);
  }

  function setUserPref(key, val) {
    if (activeChatOverrideKeys.has(key)) {
      notify('warn', '该规则已由当前角色卡专属设定锁定，无法在此修改');
      return false;
    }
    userGlobalPrefs[key] = val;
    if (CHAT_CONFIG_KEYS.has(key)) {
      explicitUserRuleOverrides.set(key, val);
    }
    if (typeof recomputeEffectiveConfig === 'function') recomputeEffectiveConfig();
    else CONFIG[key] = val;
    savePrefs();
    return true;
  }

  function applyChatConfigOverrides(overridesObj = null) {
    const prevEffId = typeof resolveEffectiveRulePackId === 'function' ? resolveEffectiveRulePackId() : null;
    activeChatOverrideKeys.clear();
    activeChatOverrides.clear();
    activeChatRulePackRequestedId = null;
    if (isPlainObj(overridesObj)) {
      if (typeof overridesObj.rulePackId === 'string' && overridesObj.rulePackId.trim()) {
        activeChatRulePackRequestedId = overridesObj.rulePackId.trim();
      }
      for (const [k, v] of Object.entries(overridesObj)) {
        if (!CHAT_CONFIG_KEYS.has(k)) continue;
        if (typeof v === typeof DEFAULT_CONFIG[k]) {
          if (typeof v === 'number' && !Number.isFinite(v)) continue;
          activeChatOverrides.set(k, v);
          activeChatOverrideKeys.add(k);
        }
      }
    }
    if (typeof recomputeEffectiveConfig === 'function') {
      recomputeEffectiveConfig();
    } else {
      for (const k of CHAT_CONFIG_KEYS) CONFIG[k] = activeChatOverrides.has(k) ? activeChatOverrides.get(k) : userGlobalPrefs[k];
    }
    if (typeof recomputeEffectiveExpCurve === 'function') {
      recomputeEffectiveExpCurve();
    }
    const nextEffId = typeof resolveEffectiveRulePackId === 'function' ? resolveEffectiveRulePackId() : null;
    if (prevEffId && nextEffId && nextEffId !== prevEffId && typeof emitCoreEvent === 'function') {
      emitCoreEvent('rule_pack_changed', {
        prevId: prevEffId,
        packId: nextEffId,
        pack: cloneRulePackSnapshot(rulePacks.get(nextEffId))
      });
    }
  }
  const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  const NON_NEG_SET = new Set(CONFIG.nonNegativeKeys);
  const EMPTY_MARKER_SET = new Set(CONFIG.emptyMarkers.map(s => s.toLowerCase()));
  // 规则书公开单一路径：set / add / unset / dmg / heal / rest / lore（其余仅作底层防呆兼容）
  const ALLOWED_METHODS = new Set([
    'set', 'add', 'sub', 'unset', 'del', 'delete', 'remove',
    'clear', 'dmg', 'heal', 'rest', 'lore'
  ]);
  const customCommands = new Map();
  const customSanitizers = new Map();
  const customInitTemplates = new Map();
  const customTerminalActions = new Map();
  const customBackupKeys = new Map();
  let customRosterProvider = null;
  let customLevelUpHandler = null;

  // 预编译核心判别式正则（严格 5 尾标，零语义猜测）
  const RE_TAG_SHIELD = /[（(]\s*护盾\s*[）)]/;
  const RE_TAG_VEHICLE = /[（(]\s*载具\s*[）)]/;
  const RE_TAG_WAR = /[（(]\s*战时\s*[）)]/;
  const RE_TAG_DEBUFF = /[（(]\s*负面\s*[）)]/;
  const RE_TAG_PERM = /[（(]\s*永久\s*[）)]/;
  const RE_TAG_BASELINE = /[（(]\s*底线\s*[）)]/;
  const RE_ROLE_LVL_KEY = /等级|位阶|境界|职阶/;
  const RE_MAX_KEY = /^(?:最大|Max|max_?)|上限$/;

  // 容器二分判别：仅环境/主角/属性为固定结构容器；其余所有顶层非战斗分类自动视为开放扁平容器
  const FIXED_STRUCT_ROOTS = new Set(['环境', '主角', '属性']);
  const isOpenFlatRoot = (rootKey) => Boolean(rootKey) && !FIXED_STRUCT_ROOTS.has(rootKey) && rootKey !== '战斗';

  const RE_SHIELD_VAL_NAMED = /((?:剩余|护盾值?|吸收|点数|耐久度?)\s*[:：]?\s*)(\d+)(?![\d.]|\s*(?:%|倍|回合|轮|分钟|小时|天|秒|次))/;
  const RE_SHIELD_VAL_LEAD = /^(\s*)(\d+)(?![\d.]|\s*(?:回合|轮|分钟|小时|天|秒|%|倍|次))/;
  const RE_SHIELD_VAL_UNIT = /()(\d+)(?=\s*(?:点|HP|耐久)(?![\d.]|\s*(?:%|倍|回合|轮|分钟|小时|天|秒|次)))/i;

  function parseShieldPoints(str) {
    const s = String(str ?? '');
    const mNamed = s.match(RE_SHIELD_VAL_NAMED);
    if (mNamed) return { value: Number(mNamed[2]), regex: RE_SHIELD_VAL_NAMED };
    const mLead = s.match(RE_SHIELD_VAL_LEAD);
    if (mLead) return { value: Number(mLead[2]), regex: RE_SHIELD_VAL_LEAD };
    const mUnit = s.match(RE_SHIELD_VAL_UNIT);
    if (mUnit) return { value: Number(mUnit[2]), regex: RE_SHIELD_VAL_UNIT };
    return null;
  }

  function replaceShieldPoints(str, parsed, nextVal) {
    const s = String(str ?? '');
    if (!parsed || !parsed.regex) return s;
    return s.replace(parsed.regex, (_m, p1) => `${p1}${nextVal}`);
  }

  const RE_DEPLETED_BUFF = /(?:^|[^\d])(?:剩余\s*0\s*(?:点|层|回合)|0\s*(?:点护盾|层)|已破碎|已破损|已到期)/;
  const RE_HP_PAIR = /HP[:：]?\s*(-?\d+)\s*\/\s*(\d+)/i;
  const RE_ROLE_STATUS = /状态[:：]?\s*[^|｜]*?(?=\s*(?:[|｜]|$))/;
  const RE_ROLE_STATUS_DOWN = /状态[:：]?\s*[^|｜]*(?:倒地|濒死)/;
  const RE_ROLE_STATUS_RECOVERABLE = /状态[:：]?\s*[^|｜]*(?:倒地|濒死|战后负伤)/;
  const RE_PB = /PB\s*\+?\s*(\d+)/i;
  const RE_LEVEL = /(?:(\d+)(\s*(?:级|阶|层|段|星))|((?:LV|LVL|Tier|Rank)\.?\s*)(\d+))/i;
  const CORE_VITAL_EXCLUDES = new Set([
    '生命值', '最大生命值', 'HP', '精力或法力', '最大精力或法力', '精力', '法力', 'MP', 'SP',
    '护甲等级AC', 'AC', '异常DC', '金钱', '经验值', '熟练加值'
  ]);
  const RE_THINK_TAG = /<(think|thinking|thought|director_notes|cot|analysis|reasoning|scratchpad|plan|memo|ooc|monologue|notes)[^>]*>(?:(?:(?!<\1\b)[\s\S])*?<\/\1\s*>|[\s\S]*?(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_WORLD_TAG = /<world[^>]*>(?:(?:(?!<world\b)[\s\S])*?<\/world\s*>|[\s\S]*?(?=\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_TIME_TAG = /<time[^>]*>(?:((?:(?!<time\b)[\s\S])*?)<\/time\s*>|([^\r\n]*))/gi;
  const RE_CHAR_TAG = /<character[^>]*>(?:((?:(?!<character\b)[\s\S])*?)<\/character\s*>|([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_UPDATE_CLOSED = /<UpdateVariable[^>]*>((?:(?!<UpdateVariable\b)[\s\S])*?)<\/UpdateVariable\s*>/gi;
  const RE_UPDATE_OPEN = /<UpdateVariable[^>]*>/gi;

  const isPlainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isInitVarEntry = (e) => {
    const title = String(e?.name || e?.comment || '').trim();
    const keys = Array.isArray(e?.strategy?.keys) ? e.strategy.keys : (Array.isArray(e?.keys) ? e.keys : []);
    return title === '[InitVar]' || title === '【InitVar】' || keys.some(k => String(k).trim() === '[InitVar]');
  };

  const isPermBuff = (_k, v) => RE_TAG_PERM.test(String(v ?? ''));
  const isOuterShieldBuff = (_k, v) => RE_TAG_SHIELD.test(String(v ?? ''));
  const isVehicleBuff = (_k, v) => RE_TAG_VEHICLE.test(String(v ?? ''));
  const isWarClearBuff = (k, v) => !isPermBuff(k, v) && (RE_TAG_SHIELD.test(String(v ?? '')) || RE_TAG_WAR.test(String(v ?? '')));
  const isLongRestClearBuff = (k, v) => !isPermBuff(k, v) && (RE_TAG_DEBUFF.test(String(v ?? '')) || RE_TAG_WAR.test(String(v ?? '')));
  const isDebuffAlert = (_k, v) => RE_TAG_DEBUFF.test(String(v ?? ''));

  function deepClone(v) {
    if (v === undefined || v === null || typeof v !== 'object') return v;
    if (typeof structuredClone === 'function') {
      try { return structuredClone(v); } catch (_) {}
    }
    return JSON.parse(JSON.stringify(v));
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function copyTextWithFallback(text) {
    const val = String(text ?? '');
    try {
      if (hostWin.navigator?.clipboard?.writeText) {
        await hostWin.navigator.clipboard.writeText(val);
        return true;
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
      if (copied) return true;
    } catch (_) {}
    return false;
  }

  function shortHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).padStart(6, '0').slice(0, 6);
  }

  function deterministicD6(seedStr) {
    let h = 2166136261;
    const s = String(seedStr || 'rest');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (Math.abs(h) % 6) + 1;
  }

  function getExtraVitalMeters(p) {
    if (!isPlainObj(p)) return [];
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

  const DEFAULT_EXP_THRESHOLDS = [
    { lvl: 1, exp: 0, pb: 2 }, { lvl: 2, exp: 300, pb: 2 }, { lvl: 3, exp: 900, pb: 2 }, { lvl: 4, exp: 2700, pb: 2 },
    { lvl: 5, exp: 6500, pb: 3 }, { lvl: 6, exp: 14000, pb: 3 }, { lvl: 7, exp: 23000, pb: 3 }, { lvl: 8, exp: 34000, pb: 3 },
    { lvl: 9, exp: 48000, pb: 4 }, { lvl: 10, exp: 64000, pb: 4 }, { lvl: 11, exp: 85000, pb: 4 }, { lvl: 12, exp: 100000, pb: 4 },
    { lvl: 13, exp: 120000, pb: 5 }, { lvl: 14, exp: 140000, pb: 5 }, { lvl: 15, exp: 165000, pb: 5 }, { lvl: 16, exp: 195000, pb: 5 },
    { lvl: 17, exp: 225000, pb: 6 }, { lvl: 18, exp: 265000, pb: 6 }, { lvl: 19, exp: 305000, pb: 6 }, { lvl: 20, exp: 355000, pb: 6 }
  ];
  let EXP_THRESHOLDS = DEFAULT_EXP_THRESHOLDS.map(r => ({ ...r }));

  const STANDARD_INIT_TEMPLATE = {
    '环境': { '时间': '第1天 08:00', '地点': '起始区域·初始据点', '当前目标': '探索当前区域', '地点简记': '整装待发的起点' },
    '主角': {
      '姓名': '主角', '职业与等级': '1级 冒险者(PB+2)', '熟练加值': 2,
      '生命值': 12, '最大生命值': 12, '精力或法力': 10, '最大精力或法力': 10,
      '护甲等级AC': 10, '异常DC': 10, '金钱': 20, '经验值': 0,
      '当前武器': '无(徒手1d4钝击|力或敏)', '当前防具': '无(基础AC10+敏调)'
    },
    '属性': { '力量STR': 10, '敏捷DEX': 10, '体质CON': 10, '智力INT': 10, '感知WIS': 10, '魅力CHA': 10 },
    '状态Buff': {}, '战斗': {}, '技能': {}, '道具': {}, '任务': {}, '角色': {}
  };

  const LIGHT_INIT_TEMPLATE = {
    '环境': { '时间': '第1天 08:00', '地点': '起始区域·初始据点', '当前目标': '探索当前区域', '地点简记': '故事开始的起点' },
    '主角': { '姓名': '主角', '金钱': 100, '理智值(底线)': 10, '最大理智值': 10 },
    '状态Buff': {}, '道具': {}, '任务': {}, '角色': {}
  };

  /* ==================== 0.5 题材规则包注册中心 (RulePack Registry) ==================== */

  const DEFAULT_RULE_PACK_ID = 'd20_fantasy';
  const RE_RULE_PACK_ID = /^[a-zA-Z0-9_-]{1,64}$/;
  const RULE_PACK_HOOK_NAMES = new Set([
    'computeAC', 'computeDC', 'onLevelUp', 'applyRest', 'onBaselineCollapse', 'onSanitize'
  ]);
  const rulePacks = new Map();
  let activeRulePackId = DEFAULT_RULE_PACK_ID;
  let customExpCurveOverride = null;

  function normalizeRulePackHooks(rawHooks) {
    const out = {};
    if (!isPlainObj(rawHooks)) return out;
    for (const [k, fn] of Object.entries(rawHooks)) {
      if (RULE_PACK_HOOK_NAMES.has(k) && typeof fn === 'function') {
        out[k] = fn;
      }
    }
    return out;
  }

  function isChatRulePackLocked() {
    return Boolean(activeChatRulePackRequestedId && rulePacks.has(activeChatRulePackRequestedId));
  }

  function resolveEffectiveRulePackId() {
    if (activeChatRulePackRequestedId && rulePacks.has(activeChatRulePackRequestedId)) {
      return activeChatRulePackRequestedId;
    }
    if (activeRulePackId && rulePacks.has(activeRulePackId)) {
      return activeRulePackId;
    }
    return DEFAULT_RULE_PACK_ID;
  }

  function getEffectiveRulePack() {
    return rulePacks.get(resolveEffectiveRulePackId()) || rulePacks.get(DEFAULT_RULE_PACK_ID);
  }

  function getActiveRulePackHook(hookName) {
    if (!RULE_PACK_HOOK_NAMES.has(hookName)) return null;
    const pack = getEffectiveRulePack();
    const fn = pack?.hooks?.[hookName];
    return typeof fn === 'function' ? fn : null;
  }

  function normalizeExpCurve(curveArray) {
    if (!Array.isArray(curveArray) || curveArray.length === 0) return null;
    const cleaned = curveArray
      .filter(r => r && typeof r === 'object' && Number.isFinite(Number(r.lvl)) && Number.isFinite(Number(r.exp)))
      .map(r => ({
        lvl: Math.max(1, Math.floor(Number(r.lvl))),
        exp: Math.max(0, Number(r.exp)),
        pb: Math.max(0, Math.floor(Number(r.pb ?? 2)))
      }))
      .sort((a, b) => a.lvl - b.lvl);
    return cleaned.length > 0 ? cleaned : null;
  }

  function normalizeRulePackConfig(rawCfg, rawStrings = null) {
    const out = {};
    if (isPlainObj(rawCfg)) {
      for (const [k, v] of Object.entries(rawCfg)) {
        if (!CHAT_CONFIG_KEYS.has(k)) continue;
        if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
          out[k] = v;
        }
      }
    }
    if (isPlainObj(rawStrings)) {
      for (const sk of ['defaultRoleTitle', 'defaultWeapon', 'defaultArmor', 'levelUpSkillItem', 'levelUpStatItem']) {
        if (!(sk in out) && typeof rawStrings[sk] === 'string') out[sk] = rawStrings[sk];
      }
    }
    return out;
  }

  function cloneRulePackSnapshot(pack) {
    if (!pack) return null;
    return {
      id: pack.id,
      builtin: Boolean(pack.builtin),
      label: pack.label,
      version: pack.version,
      description: pack.description,
      config: deepClone(pack.config || {}),
      expCurve: Array.isArray(pack.expCurve) ? pack.expCurve.map(r => ({ ...r })) : null,
      initTemplate: isPlainObj(pack.initTemplate) ? deepClone(pack.initTemplate) : null,
      strings: deepClone(pack.strings || {}),
      hooks: {
        ...(isPlainObj(pack._reservedHooks) ? pack._reservedHooks : {}),
        ...(isPlainObj(pack.hooks) ? pack.hooks : {})
      }
    };
  }

  function buildBuiltinD20FantasyPack() {
    const cfg = {};
    for (const k of CHAT_CONFIG_KEYS) cfg[k] = DEFAULT_CONFIG[k];
    return {
      id: DEFAULT_RULE_PACK_ID,
      builtin: true,
      label: 'D20 西幻默认规则包',
      version: ENGINE_VER,
      description: '默认 D20 奇幻跑团规则包（与引擎内置默认行为 100% 一致）',
      config: cfg,
      expCurve: DEFAULT_EXP_THRESHOLDS.map(r => ({ ...r })),
      initTemplate: deepClone(STANDARD_INIT_TEMPLATE),
      strings: {
        defaultRoleTitle: DEFAULT_CONFIG.defaultRoleTitle,
        defaultWeapon: DEFAULT_CONFIG.defaultWeapon,
        defaultArmor: DEFAULT_CONFIG.defaultArmor,
        levelUpSkillItem: DEFAULT_CONFIG.levelUpSkillItem,
        levelUpStatItem: DEFAULT_CONFIG.levelUpStatItem
      },
      hooks: {}
    };
  }

  rulePacks.set(DEFAULT_RULE_PACK_ID, buildBuiltinD20FantasyPack());

  function recomputeEffectiveConfig() {
    const pack = getEffectiveRulePack();
    for (const k of Object.keys(DEFAULT_CONFIG)) {
      CONFIG[k] = DEFAULT_CONFIG[k];
    }
    for (const k of Object.keys(DEFAULT_CONFIG)) {
      if (CHAT_CONFIG_KEYS.has(k)) continue;
      if (k in userGlobalPrefs && typeof userGlobalPrefs[k] === typeof DEFAULT_CONFIG[k]) {
        CONFIG[k] = userGlobalPrefs[k];
      }
    }
    if (pack && isPlainObj(pack.config)) {
      for (const [k, v] of Object.entries(pack.config)) {
        if (!CHAT_CONFIG_KEYS.has(k)) continue;
        if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
          CONFIG[k] = v;
        }
      }
    }
    if (pack && pack.id === DEFAULT_RULE_PACK_ID && isPlainObj(loadedPrefsRaw)) {
      for (const k of CHAT_CONFIG_KEYS) {
        if (!(k in loadedPrefsRaw)) continue;
        const lv = loadedPrefsRaw[k];
        if (typeof lv === typeof DEFAULT_CONFIG[k] && (typeof lv !== 'number' || Number.isFinite(lv)) && lv !== DEFAULT_CONFIG[k]) {
          CONFIG[k] = lv;
        }
      }
    }
    for (const [k, v] of explicitUserRuleOverrides.entries()) {
      if (!CHAT_CONFIG_KEYS.has(k)) continue;
      if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
        CONFIG[k] = v;
      }
    }
    for (const [k, v] of activeChatOverrides.entries()) {
      if (!CHAT_CONFIG_KEYS.has(k)) continue;
      if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
        CONFIG[k] = v;
      }
    }
  }

  function recomputeEffectiveExpCurve() {
    if (Array.isArray(customExpCurveOverride) && customExpCurveOverride.length > 0) {
      EXP_THRESHOLDS = customExpCurveOverride.map(r => ({ ...r }));
      return;
    }
    const pack = getEffectiveRulePack();
    if (pack && Array.isArray(pack.expCurve) && pack.expCurve.length > 0) {
      EXP_THRESHOLDS = pack.expCurve.map(r => ({ ...r }));
      return;
    }
    EXP_THRESHOLDS = DEFAULT_EXP_THRESHOLDS.map(r => ({ ...r }));
  }

  function setCustomExpCurve(curveArray) {
    if (!Array.isArray(curveArray) || curveArray.length === 0) {
      customExpCurveOverride = null;
      recomputeEffectiveExpCurve();
      return true;
    }
    const cleaned = normalizeExpCurve(curveArray);
    if (!cleaned) return false;
    customExpCurveOverride = cleaned;
    recomputeEffectiveExpCurve();
    return true;
  }

  function registerRulePack(packDef) {
    if (!isPlainObj(packDef)) return false;
    const id = String(packDef.id || '').trim();
    if (!RE_RULE_PACK_ID.test(id) || id === DEFAULT_RULE_PACK_ID) {
      console.warn('[SimpleMVU7.8.44-Core] registerRulePack 拒绝非法或内置保留包 ID:', packDef.id);
      return false;
    }
    const prevEffId = resolveEffectiveRulePackId();
    const rawStrings = isPlainObj(packDef.strings) ? deepClone(packDef.strings) : {};
    const reservedHooks = {};
    if (isPlainObj(packDef.hooks)) {
      for (const [hk, hfn] of Object.entries(packDef.hooks)) {
        if (!RULE_PACK_HOOK_NAMES.has(hk) && typeof hfn === 'function') {
          reservedHooks[hk] = hfn;
        }
      }
    }
    const entry = {
      id,
      builtin: false,
      label: String(packDef.label || id).trim() || id,
      version: String(packDef.version || '1.0.0').trim() || '1.0.0',
      description: String(packDef.description || '').trim(),
      config: normalizeRulePackConfig(packDef.config, rawStrings),
      expCurve: normalizeExpCurve(packDef.expCurve),
      initTemplate: isPlainObj(packDef.initTemplate) ? deepClone(packDef.initTemplate) : null,
      strings: rawStrings,
      hooks: normalizeRulePackHooks(packDef.hooks),
      _reservedHooks: reservedHooks
    };
    rulePacks.set(id, entry);
    const nextEffId = resolveEffectiveRulePackId();
    if (nextEffId === id || nextEffId !== prevEffId) {
      recomputeEffectiveConfig();
      recomputeEffectiveExpCurve();
    }
    if (nextEffId !== prevEffId && typeof emitCoreEvent === 'function') {
      emitCoreEvent('rule_pack_changed', {
        prevId: prevEffId,
        packId: nextEffId,
        pack: cloneRulePackSnapshot(rulePacks.get(nextEffId))
      });
    }
    return true;
  }

  function setActiveRulePack(packId, opts = {}) {
    if (isChatRulePackLocked()) {
      notify('warn', '当前角色卡已通过 [InitVar] 锁定规则包，无法在此切换');
      return false;
    }
    const id = String(packId || '').trim();
    if (!id || !rulePacks.has(id)) return false;
    const prevId = resolveEffectiveRulePackId();
    activeRulePackId = id;
    recomputeEffectiveConfig();
    recomputeEffectiveExpCurve();
    if (opts?.persist !== false) {
      userGlobalPrefs.activeRulePackId = id;
      savePrefs();
    }
    const nextId = resolveEffectiveRulePackId();
    if (typeof emitCoreEvent === 'function') {
      emitCoreEvent('rule_pack_changed', {
        prevId,
        packId: nextId,
        pack: cloneRulePackSnapshot(rulePacks.get(nextId))
      });
    }
    return true;
  }

  function unregisterRulePack(packId) {
    const id = String(packId || '').trim();
    if (!id || id === DEFAULT_RULE_PACK_ID || !rulePacks.has(id)) return false;
    const prevEffId = resolveEffectiveRulePackId();
    const wasGlobalActive = activeRulePackId === id;
    rulePacks.delete(id);
    if (wasGlobalActive) {
      activeRulePackId = DEFAULT_RULE_PACK_ID;
      userGlobalPrefs.activeRulePackId = DEFAULT_RULE_PACK_ID;
      savePrefs();
    }
    const nextEffId = resolveEffectiveRulePackId();
    if (wasGlobalActive || nextEffId !== prevEffId) {
      recomputeEffectiveConfig();
      recomputeEffectiveExpCurve();
    }
    if (nextEffId !== prevEffId && typeof emitCoreEvent === 'function') {
      emitCoreEvent('rule_pack_changed', {
        prevId: prevEffId,
        packId: nextEffId,
        pack: cloneRulePackSnapshot(rulePacks.get(nextEffId))
      });
    }
    return true;
  }

  function getActiveRulePack() {
    return cloneRulePackSnapshot(getEffectiveRulePack());
  }

  function listRulePacks() {
    return [...rulePacks.values()].map(cloneRulePackSnapshot);
  }

  function getRulePackDiagnostics() {
    const pack = getEffectiveRulePack();
    const hooksObj = isPlainObj(pack?.hooks) ? pack.hooks : {};
    return {
      activeId: pack?.id || DEFAULT_RULE_PACK_ID,
      activeLabel: pack?.label || '',
      activeVersion: pack?.version || '',
      builtin: Boolean(pack?.builtin),
      globalId: (activeRulePackId && rulePacks.has(activeRulePackId)) ? activeRulePackId : DEFAULT_RULE_PACK_ID,
      chatLocked: isChatRulePackLocked(),
      chatRequestedId: activeChatRulePackRequestedId || null,
      registeredIds: [...rulePacks.keys()],
      activeHooks: Object.keys(hooksObj).filter(k => RULE_PACK_HOOK_NAMES.has(k) && typeof hooksObj[k] === 'function'),
      userOverrideKeys: [...explicitUserRuleOverrides.keys()],
      chatOverrideKeys: [...activeChatOverrideKeys]
    };
  }

  function reloadPrefsAndRulePackFromStorage({ emitOnChange = true } = {}) {
    const prevEffId = resolveEffectiveRulePackId();
    loadedPrefsRaw = loadPrefs();
    const reloaded = { ...DEFAULT_CONFIG, ...loadedPrefsRaw };
    for (const k of Object.keys(DEFAULT_CONFIG)) {
      userGlobalPrefs[k] = reloaded[k];
    }
    explicitUserRuleOverrides.clear();
    if (loadedPrefsRaw && typeof loadedPrefsRaw.userRuleOverrides === 'object' && loadedPrefsRaw.userRuleOverrides !== null && !Array.isArray(loadedPrefsRaw.userRuleOverrides)) {
      for (const [k, v] of Object.entries(loadedPrefsRaw.userRuleOverrides)) {
        if (!CHAT_CONFIG_KEYS.has(k)) continue;
        if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
          explicitUserRuleOverrides.set(k, v);
        }
      }
    }
    const nextSavedId = typeof loadedPrefsRaw?.activeRulePackId === 'string' ? loadedPrefsRaw.activeRulePackId.trim() : '';
    activeRulePackId = (nextSavedId && rulePacks.has(nextSavedId)) ? nextSavedId : DEFAULT_RULE_PACK_ID;
    userGlobalPrefs.activeRulePackId = activeRulePackId;
    recomputeEffectiveConfig();
    recomputeEffectiveExpCurve();
    const nextEffId = resolveEffectiveRulePackId();
    if (emitOnChange && nextEffId !== prevEffId && typeof emitCoreEvent === 'function') {
      emitCoreEvent('rule_pack_changed', {
        prevId: prevEffId,
        packId: nextEffId,
        pack: cloneRulePackSnapshot(rulePacks.get(nextEffId))
      });
    }
    return nextEffId;
  }

  // 启动恢复已保存的 activeRulePackId；若缺失或指向未注册 ID 则静默回退 d20_fantasy
  const savedPackId = typeof loadedPrefsRaw?.activeRulePackId === 'string' ? loadedPrefsRaw.activeRulePackId.trim() : '';
  activeRulePackId = (savedPackId && rulePacks.has(savedPackId)) ? savedPackId : DEFAULT_RULE_PACK_ID;
  userGlobalPrefs.activeRulePackId = activeRulePackId;
  recomputeEffectiveConfig();
  recomputeEffectiveExpCurve();

  let warnedMissing = false;
  let warnedTagWithoutInit = false;
  let initVarMissingForChat = false;
  let chatPurgedForSession = false;
  let lastInitVarSource = '';
  let cachedInitVar = null;
  let lastPrunedFloor = 0;
  let suppressBatchWarn = false;
  let lastDeletedTs = 0;
  let chatSessionToken = 0;
  let pendingTailRollback = null;
  let tailRecoverTimer = null;
  let pendingContinueFloor = null;
  let continueRecoverTimer = null;
  let batchMinFloor = -1;
  let batchLastFloor = -1;
  let batchPrunedFrom = -1;
  const batchProcessedFloors = new Set();
  const isSessionAlive = (tok) => isOwner() && tok === chatSessionToken;

  let engineTaskChain = Promise.resolve();
  let chatVarWriteChain = Promise.resolve();

  function enqueueEngineTask(fn) {
    const next = engineTaskChain.then(fn, fn);
    engineTaskChain = next.catch(() => {});
    return next;
  }

  function enqueueChatVarWrite(fn) {
    const next = chatVarWriteChain.then(fn, fn);
    chatVarWriteChain = next.catch(() => {});
    return next;
  }

  function applyChatVarPatch(baseVars, patchObj) {
    const next = isPlainObj(baseVars) ? { ...baseVars } : {};
    if (isPlainObj(patchObj)) {
      for (const [pk, pv] of Object.entries(patchObj)) {
        if (pv === undefined) delete next[pk];
        else next[pk] = pv;
      }
    }
    return next;
  }

  function patchChatVars(patchObj, expectedToken = chatSessionToken) {
    return enqueueChatVarWrite(async () => {
      if (!isSessionAlive(expectedToken)) return;
      try {
        if (typeof updateVariablesWith === 'function') {
          await Promise.resolve(updateVariablesWith((vars) => {
            if (!isSessionAlive(expectedToken)) return vars;
            return applyChatVarPatch(vars, patchObj);
          }, { type: 'chat' }));
        } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
          const chatVars = (await getVariables({ type: 'chat' })) || {};
          if (!isSessionAlive(expectedToken)) return;
          await replaceVariables(applyChatVarPatch(chatVars, patchObj), { type: 'chat' });
        }
      } catch (_) {}
    });
  }

  const coreListeners = new Map();
  function hasCoreListeners(evt) {
    const set = coreListeners.get(evt);
    return Boolean(set && set.size > 0);
  }
  function emitCoreEvent(evt, payload) {
    const set = coreListeners.get(evt);
    if (!set) return;
    for (const fn of set) {
      try { fn(payload); } catch (e) { console.warn('[SimpleMVU7.8.44-Core] Bus listener error:', evt, e); }
    }
  }
  async function emitCoreEventAsync(evt, payload) {
    const set = coreListeners.get(evt);
    if (!set || set.size === 0) return [];
    const results = [];
    for (const fn of set) {
      try { results.push(await Promise.resolve(fn(payload))); }
      catch (e) { console.warn('[SimpleMVU7.8.44-Core] Async bus listener error:', evt, e); }
    }
    return results;
  }

  // 解耦生命周期派发器：优先走 __MVU_CORE__ 事件总线；未接入总线时平滑兼容旧版扩展对象
  function dispatchPruneGhost(maxFloor, inclusive = false, scope = 'all') {
    if (hasCoreListeners('floor_pruned')) {
      emitCoreEvent('floor_pruned', { maxFloor, inclusive, scope, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.pruneGhost?.(maxFloor, inclusive, scope);
    }
  }
  function dispatchFloorShifted(fromOldFloor, delta, delStart = null) {
    if (typeof fromOldFloor !== 'number' || typeof delta !== 'number' || delta <= 0) return;
    const resolvedDelStart = (typeof delStart === 'number' && delStart >= 0 && delStart < fromOldFloor)
      ? delStart
      : Math.max(0, fromOldFloor - delta);
    if (hasCoreListeners('floor_shifted')) {
      emitCoreEvent('floor_shifted', { fromOldFloor, delta, delStart: resolvedDelStart, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.shiftFloors?.(fromOldFloor, delta, resolvedDelStart);
    }
  }
  function dispatchRecordStat(statData, floorId, isFrontier = true, prevLoc = null, batchMode = false) {
    if (hasCoreListeners('floor_stat_recorded')) {
      emitCoreEvent('floor_stat_recorded', { statData, floorId, isFrontier, prevLoc, batchMode, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.recordStat?.(statData, floorId, isFrontier, prevLoc, batchMode);
    }
  }
  async function dispatchSaveCharCards(cards, floorId, skipWbSync = true) {
    if (!Array.isArray(cards) || cards.length === 0) return false;
    if (hasCoreListeners('char_cards_extracted')) {
      const resList = await emitCoreEventAsync('char_cards_extracted', { cards, floorId, skipWbSync, ts: Date.now() });
      return resList.some(r => r === true || (isPlainObj(r) && Boolean(r.changed)));
    }
    let changed = false;
    if (hostWin.__MVU_MAP_ATLAS__?.saveChar) {
      for (const rawCard of cards) {
        const res = await hostWin.__MVU_MAP_ATLAS__.saveChar(rawCard, { skipWbSync, floorId });
        if (res && !res.unchanged) changed = true;
      }
    }
    return changed;
  }
  function dispatchLoreEvents(events, time, floorId) {
    if (!Array.isArray(events) || events.length === 0) return;
    if (hasCoreListeners('lore_emitted')) {
      emitCoreEvent('lore_emitted', { events, time, floorId, ts: Date.now() });
    } else if (hostWin.__MVU_MAP_ATLAS__?.appendLore) {
      for (const ev of events) hostWin.__MVU_MAP_ATLAS__.appendLore(ev.name, ev.text, time, floorId);
    }
  }
  async function dispatchWbSync(forceAll = false, silent = true) {
    if (hasCoreListeners('wb_sync_requested')) {
      await emitCoreEventAsync('wb_sync_requested', { forceAll, silent, ts: Date.now() });
    } else if (hostWin.__MVU_MAP_ATLAS__?.syncWorldbook) {
      await hostWin.__MVU_MAP_ATLAS__.syncWorldbook(forceAll, silent);
    }
  }
  function dispatchFloorSettled(floorId, statData = null) {
    if (hasCoreListeners('floor_settled')) {
      emitCoreEvent('floor_settled', { floorId, statData, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.onFloorSettled?.(floorId, statData);
    }
  }

  function broadcastHudUpdate(floorId = null) {
    emitCoreEvent('stat_updated', { floorId, ts: Date.now() });
  }

  function showShadowToast(level, msg) {
    if (!shadowRoot) return false;
    let stack = shadowRoot.querySelector('.mvu-toast-stack');
    if (!stack) {
      stack = hostDoc.createElement('div');
      stack.className = 'mvu-toast-stack';
      shadowRoot.appendChild(stack);
    }
    const item = hostDoc.createElement('div');
    const safeLevel = ['success', 'warn', 'error', 'info'].includes(level) ? level : 'info';
    item.className = `mvu-toast mvu-toast-${safeLevel}`;
    const icon = safeLevel === 'success' ? '✓' : (safeLevel === 'error' ? '✕' : (safeLevel === 'warn' ? '⚠' : '◈'));
    item.innerHTML = `<span class="mvu-toast-ico">${icon}</span> <span class="mvu-toast-txt">${escapeHtml(msg)}</span>`;
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('mvu-toast-out');
      setTimeout(() => item.remove(), 180);
    }, safeLevel === 'error' ? 3800 : 2600);
    return true;
  }

  function notify(level, msg) {
    if (level === 'error') console.error('[SimpleMVU7.8.44-Core]', msg);
    else if (level === 'warn') console.warn('[SimpleMVU7.8.44-Core]', msg);
    else console.log('[SimpleMVU7.8.44-Core]', msg);

    if (suppressBatchWarn && level !== 'error') return;
    if (level === 'warn' && !CONFIG.debugToast && !uiState.open) return;
    if (uiState.open && showShadowToast(level, msg)) return;

    const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
    if (t && typeof t[level] === 'function') {
      t[level](`MVU-Core: ${msg}`);
      return;
    }
    showShadowToast(level, msg);
  }

  function getSTContext() {
    try { if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') return SillyTavern.getContext(); } catch (_) {}
    try { if (typeof hostWin.SillyTavern?.getContext === 'function') return hostWin.SillyTavern.getContext(); } catch (_) {}
    return null;
  }

  function getChatScopeKey() {
    const ctx = getSTContext();
    if (ctx) {
      if (ctx.chatId) {
        const rawId = String(ctx.chatId);
        const clean = rawId.replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, '_');
        return clean.length > 56 ? `${clean.slice(0, 56)}_${shortHash(rawId)}` : clean;
      }
      const cid = ctx.characterId ?? ctx.groupId ?? 'char';
      const firstTs = ctx.chat?.[0]?.send_date || '0';
      return `${cid}_${String(firstTs).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
    }
    return 'default_chat';
  }

  async function getLatestFloorId() {
    try {
      if (typeof getLastMessageId === 'function') {
        const id = await Promise.resolve(getLastMessageId());
        if (typeof id === 'number' && id >= 0) return id;
      }
    } catch (_) {}
    const ctx = getSTContext();
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) return ctx.chat.length - 1;
    return -1;
  }

  async function getLatestAiFloorId() {
    const ctx = getSTContext();
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      for (let i = ctx.chat.length - 1; i >= 0; i--) {
        if (!ctx.chat[i]?.is_user) return i;
      }
      return -1;
    }
    const lastId = await getLatestFloorId();
    for (let i = lastId; i >= 0; i--) {
      try {
        const msgs = await getChatMessages(i);
        if (msgs?.[0] && msgs[0].role !== 'user') return i;
      } catch (_) {}
    }
    return lastId;
  }

  async function getAiFloorList(maxCount = 60) {
    const ctx = getSTContext();
    const out = [];
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      for (let i = ctx.chat.length - 1; i >= 0 && out.length < maxCount; i--) {
        if (i === 0 || !ctx.chat[i]?.is_user) out.push(i);
      }
      return out;
    }
    const lastId = await getLatestFloorId();
    for (let i = lastId; i >= 0 && out.length < maxCount; i--) {
      if (i === 0) { out.push(0); break; }
      try {
        const msgs = await getChatMessages(i);
        if (msgs?.[0] && msgs[0].role !== 'user') out.push(i);
      } catch (_) {}
    }
    return out;
  }

  function readFloorVarsSync(floorId) {
    try {
      const ctx = getSTContext();
      if (!ctx || !Array.isArray(ctx.chat)) return null;
      const msg = ctx.chat[floorId];
      if (!msg) return null;
      const swipeIdx = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return Array.isArray(msg.variables) ? (msg.variables[swipeIdx] || null) : null;
    } catch (_) { return null; }
  }

  async function findLatestStatFast(maxFloorId = null) {
    const ctx = getSTContext();
    let syncStartIdx = -1;
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      syncStartIdx = (typeof maxFloorId === 'number' && maxFloorId >= 0)
        ? Math.min(ctx.chat.length - 1, maxFloorId)
        : (ctx.chat.length - 1);
      for (let i = syncStartIdx; i >= 0; i--) {
        if (i > 0 && ctx.chat[i]?.is_user) continue;
        const curVars = readFloorVarsSync(i);
        if (curVars && isPlainObj(curVars.stat_data)) {
          return { floorId: i, statData: curVars.stat_data, prunedHit: false };
        }
        if (curVars?.__mvu_pruned) {
          return { floorId: i, statData: null, prunedHit: true };
        }
      }
    }
    // 非 MVU 静默对话且内存全量扫无结果时，最多抽检末 2 楼与第 0 楼，避免百层无谓异步遍历
    if (typeof getVariables !== 'function') {
      return { floorId: syncStartIdx, statData: null, prunedHit: false };
    }
    const latest = syncStartIdx >= 0
      ? syncStartIdx
      : ((typeof maxFloorId === 'number' && maxFloorId >= 0) ? maxFloorId : await getLatestFloorId());
    if (latest < 0) return { floorId: -1, statData: null, prunedHit: false };
    const isLikelyNonMvu = initVarMissingForChat && !lastInitVarSource;
    let probed = 0;
    for (let i = latest; i >= 0; i--) {
      if (ctx && Array.isArray(ctx.chat) && i > 0 && ctx.chat[i]?.is_user) continue;
      if (isLikelyNonMvu && probed >= 2 && i > 0) { i = 1; continue; }
      probed++;
      try {
        const vars = await getVariables({ type: 'message', message_id: i });
        if (vars && isPlainObj(vars.stat_data)) return { floorId: i, statData: vars.stat_data, prunedHit: false };
        if (vars?.__mvu_pruned) return { floorId: i, statData: null, prunedHit: true };
      } catch (_) {}
    }
    return { floorId: latest, statData: null, prunedHit: false };
  }

  // C-4: 防备注/名称内意外出现 {{...}} 触发酒馆原生宏二次展开破坏 JSON（不影响原始 stat_data）
  function serializeStatForMacro(statObj) {
    return JSON.stringify(statObj).replace(/\{\{/g, '{ {').replace(/\}\}/g, '} }');
  }

  // 同步写入 stat_data 与原生宏可读的纯文本 mvu_stat_json（零 EJS 插件依赖）
  async function syncLatestStatToChatVar(explicitStat = null, maxFloorId = null, expectedToken = chatSessionToken) {
    if (!isSessionAlive(expectedToken)) return;
    let targetStat = isPlainObj(explicitStat) ? explicitStat : null;
    if (!targetStat) {
      const fast = await findLatestStatFast(maxFloorId);
      if (!isSessionAlive(expectedToken)) return;
      if (fast?.prunedHit) {
        notify('warn', `第 ${fast.floorId} 楼的旧存档已被清理释放，已阻止状态回滚至开场`);
        return;
      }
      targetStat = isPlainObj(fast?.statData) ? fast.statData : null;
    }
    if (!targetStat || !isSessionAlive(expectedToken)) return;
    const cloned = deepClone(targetStat);
    await patchChatVars({ stat_data: cloned, mvu_stat_json: serializeStatForMacro(cloned) }, expectedToken);
  }

  function isChatPurgedSync() {
    if (chatPurgedForSession) return true;
    try {
      const ctx = getSTContext();
      if (ctx?.chatMetadata?.variables?.__mvu_purged_v7 === true) {
        chatPurgedForSession = true;
        return true;
      }
    } catch (_) {}
    return false;
  }

  async function isChatPurgedAsync() {
    if (isChatPurgedSync()) return true;
    if (typeof getVariables === 'function') {
      try {
        const cv = await getVariables({ type: 'chat' });
        if (cv && cv.__mvu_purged_v7 === true) {
          chatPurgedForSession = true;
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  function syncChatStatMemoryFast(maxFloorId = null, explicitStat = null) {
    try {
      if (!isPlainObj(explicitStat) && isChatPurgedSync()) return false;
      const ctx = getSTContext();
      if (!ctx || !isPlainObj(ctx.chatMetadata)) return false;
      let targetStat = isPlainObj(explicitStat) ? explicitStat : null;
      let hitPruned = false;
      if (!targetStat && maxFloorId !== -1 && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
        const startIdx = (typeof maxFloorId === 'number' && maxFloorId >= 0)
          ? Math.min(ctx.chat.length - 1, maxFloorId)
          : (ctx.chat.length - 1);
        for (let i = startIdx; i >= 0; i--) {
          if (i > 0 && ctx.chat[i]?.is_user) continue;
          const curVars = readFloorVarsSync(i);
          if (curVars && isPlainObj(curVars.stat_data)) {
            targetStat = curVars.stat_data;
            break;
          }
          if (curVars?.__mvu_pruned) {
            hitPruned = true;
            break;
          }
        }
      }
      if (hitPruned) return false;
      if (!targetStat) {
        const fallbackInit = cachedInitVar || (isPlainObj(ctx.chatMetadata.variables?.__mvu_init_var_v7) ? ctx.chatMetadata.variables.__mvu_init_var_v7 : null);
        if (isPlainObj(fallbackInit)) targetStat = sanitizeData(deepClone(fallbackInit));
      }
      if (!targetStat) return false;
      if (!isPlainObj(ctx.chatMetadata.variables)) ctx.chatMetadata.variables = {};
      const cloned = deepClone(targetStat);
      ctx.chatMetadata.variables.stat_data = cloned;
      ctx.chatMetadata.variables.mvu_stat_json = serializeStatForMacro(cloned);
      return true;
    } catch (_) { return false; }
  }

