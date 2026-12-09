  /* ==================== 3. 路径解析、衍生公式与状态清洗 ==================== */

  function parsePath(path) {
    if (Array.isArray(path)) return path.map(String).filter(Boolean);
    const str = String(path || '').trim();
    if (!str) return [];

    // 判别式：除「战斗」外的所有顶层分类（含固定容器与任意开放容器）均按首个半角点切分，防 Dr.陈 / Lv.2 炸嵌套
    const firstDot = str.indexOf('.');
    if (firstDot > 0 && !str.includes('["') && !str.includes("['")) {
      const rootKey = str.slice(0, firstDot).trim();
      const rest = str.slice(firstDot + 1).trim();
      if (rest) {
        if (rootKey === '战斗') {
          const secondDot = rest.indexOf('.');
          if (secondDot > 0) {
            const sub = rest.slice(0, secondDot).trim();
            const unitName = rest.slice(secondDot + 1).trim();
            if ((sub === '敌方' || sub === '友方') && unitName) return [rootKey, sub, unitName];
          }
          return [rootKey, rest];
        }
        return [rootKey, rest];
      }
    }

    const keys = [];
    let buf = '', depth = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (depth === 0 && ch === '[' && (str[i + 1] === '"' || str[i + 1] === "'")) {
        if (buf.trim()) keys.push(buf.trim());
        buf = '';
        const quote = str[i + 1];
        i += 2;
        let quoted = '';
        while (i < str.length && str[i] !== quote) {
          if (str[i] === '\\' && i + 1 < str.length) { quoted += str[i + 1]; i += 2; }
          else { quoted += str[i]; i++; }
        }
        if (quoted.trim()) keys.push(quoted.trim());
        while (i < str.length && str[i] !== ']') i++;
        continue;
      }
      if (ch === '(' || ch === '（' || ch === '[' || ch === '【') { depth++; buf += ch; }
      else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') { depth = Math.max(0, depth - 1); buf += ch; }
      else if (ch === '.' && depth === 0) {
        if (i > 0 && /\d/.test(str[i - 1]) && i + 1 < str.length && /\d/.test(str[i + 1])) buf += ch;
        else { if (buf.trim()) keys.push(buf.trim()); buf = ''; }
      } else buf += ch;
    }
    if (buf.trim()) keys.push(buf.trim());
    return keys;
  }

  function parseKeyMeta(key) {
    const raw = String(key || '').trim();
    const qualMatch = raw.match(/^(?:【([^】]+)】|\[([^\]]+)\])\s*/);
    const quality = qualMatch ? (qualMatch[1] || qualMatch[2] || '').trim() : '';
    const withoutQual = qualMatch ? raw.slice(qualMatch[0].length) : raw;
    const suffixMatch = withoutQual.match(/(?:\s*(?:[（(][^）)]*[）)]|[\[【][^\]】]*[\]】]))+\s*$/);
    const coreRaw = suffixMatch ? withoutQual.slice(0, suffixMatch.index).trim() : withoutQual.trim();
    const core = coreRaw || withoutQual.trim();
    const note = (coreRaw && suffixMatch)
      ? suffixMatch[0].replace(/[（(【\[\]】）)\s]+/g, '').toLowerCase()
      : '';
    return { raw, quality, core, note };
  }

  function resolveFuzzyKey(parentObj, targetKey, options = null) {
    if (!isPlainObj(parentObj) || !targetKey) return null;
    if (Object.prototype.hasOwnProperty.call(parentObj, targetKey)) return targetKey;
    const strictNote = Boolean(options && options.strictNote);
    const req = parseKeyMeta(targetKey);
    if (!req.core) return null;
    const matches = [];
    for (const k of Object.keys(parentObj)) {
      const cand = parseKeyMeta(k);
      if (cand.core !== req.core) continue;
      if (req.quality && cand.quality && req.quality !== cand.quality) continue;
      if (strictNote && req.note && cand.note && req.note !== cand.note) continue;
      matches.push(k);
    }
    return matches.length === 1 ? matches[0] : null;
  }

  function extractEnemyCores(...statObjs) {
    const set = new Set();
    for (const st of statObjs) {
      const foes = st?.['战斗']?.['敌方'];
      if (!isPlainObj(foes)) continue;
      for (const ek of Object.keys(foes)) {
        const raw = String(ek || '').trim();
        const core = parseKeyMeta(raw).core;
        if (core && core.length >= 2) set.add(core);
        if (raw && raw.length >= 2 && raw !== core) set.add(raw);
      }
    }
    return set.size > 0 ? [...set] : null;
  }

  function computeArmorAC(armorStr, attrsOrDexMod, buffsObj = null, enemyCores = null) {
    const armor = String(armorStr || '').trim();
    if (!armor) return null;
    const baseMatch = armor.match(/(?:基础|固定)?\s*AC\s*(\d+)/i);
    if (!baseMatch) return null;
    const baseAC = Number(baseMatch[1]);
    if (Number.isNaN(baseAC)) return null;

    const getMod = (keys, fallback) => {
      if (typeof attrsOrDexMod === 'number') return fallback;
      const a = isPlainObj(attrsOrDexMod) ? attrsOrDexMod : {};
      for (const k of keys) {
        if (a[k] !== undefined && !Number.isNaN(Number(a[k]))) return Math.floor((Number(a[k]) - 10) / 2);
      }
      return 0;
    };
    const dexMod = typeof attrsOrDexMod === 'number' ? attrsOrDexMod : getMod(['敏捷DEX', '敏捷', 'DEX'], 0);

    const dexCapMatch = armor.match(/(?:敏调|敏捷调整值|敏捷|DEX)\s*[（(,，:：|｜\/]?\s*(?:上限|至多|max)\s*[:：]?\s*\+?\s*(\d+)/i);
    const anyStatCapMatch = armor.match(/(?:力调|体调|智调|感调|魅调|属性调|调整值|STR|CON|INT|WIS|CHA)\s*[（(,，:：|｜\/]?\s*(?:上限|至多|max)\s*[:：]?\s*\+?\s*(\d+)/i);
    const explicitDexCap = dexCapMatch ? Number(dexCapMatch[1]) : null;
    const explicitOtherCap = anyStatCapMatch ? Number(anyStatCapMatch[1]) : null;
    const isMedArmor = /中甲|中护/.test(armor);
    const isHeavyArmor = /重甲|重护/.test(armor);
    const dexCap = explicitDexCap !== null ? explicitDexCap : (isHeavyArmor ? 0 : (isMedArmor ? 2 : Infinity));

    let statBonus = 0, dexMatched = false, otherStatMatched = false;
    const dexRe = /\+\s*(?:敏调|敏捷调整值|敏捷|DEX)/i;
    if (dexRe.test(armor) && (!isHeavyArmor || explicitDexCap !== null)) {
      statBonus += Math.min(dexMod, dexCap);
      dexMatched = true;
    }
    const otherStatRules = [
      { re: /\+\s*(?:力调|力量调整值|力量|STR)/i, mod: getMod(['力量STR', '力量', 'STR'], 0) },
      { re: /\+\s*(?:体调|体质调整值|体质|CON)/i, mod: getMod(['体质CON', '体质', 'CON'], 0) },
      { re: /\+\s*(?:智调|智力调整值|智力|INT)/i, mod: getMod(['智力INT', '智力', 'INT'], 0) },
      { re: /\+\s*(?:感调|感知调整值|感知|WIS)/i, mod: getMod(['感知WIS', '感知', 'WIS'], 0) },
      { re: /\+\s*(?:魅调|魅力调整值|魅力|CHA)/i, mod: getMod(['魅力CHA', '魅力', 'CHA'], 0) }
    ];
    for (const r of otherStatRules) {
      if (r.re.test(armor)) { statBonus += r.mod; otherStatMatched = true; }
    }
    if (!dexMatched && otherStatMatched && explicitOtherCap !== null) {
      statBonus = Math.min(statBonus, explicitOtherCap);
    }

    let extraBonus = 0;
    if (isPlainObj(buffsObj)) {
      // 判别式：显式敌方指代整段跳过；动态在场敌名仅拦截负向减甲(AC-)，放行主角含敌名词汇的正向护符/防具增益
      const RE_ENEMY_CLAUSE = /敌方|敌人|敌军|对手|怪物|首领|BOSS|敌护甲|敌破甲|目标\s*(?:AC|护甲|防)|免疫\s*(?:破甲|减甲|降甲|AC降低)|削弱敌|降敌/i;
      const hasEnemyName = (txt) => {
        if (!txt || !Array.isArray(enemyCores) || enemyCores.length === 0) return false;
        for (const ec of enemyCores) {
          if (ec && txt.includes(ec)) return true;
        }
        return false;
      };
      for (const [bk, bv] of Object.entries(buffsObj)) {
        const keyStr = String(bk || '');
        if (RE_ENEMY_CLAUSE.test(keyStr)) continue;
        if (typeof bv !== 'string' || !bv.trim()) continue;
        const keyHitsEnemy = hasEnemyName(keyStr);
        for (const clause of bv.split(/[|｜,，;；\n]+/)) {
          if (!clause || RE_ENEMY_CLAUSE.test(clause)) continue;
          const clauseHitsEnemy = keyHitsEnemy || hasEnemyName(clause);
          for (const bm of [...clause.matchAll(/AC\s*([+-])\s*(\d+)/gi)]) {
            const isPenalty = bm[1] === '-';
            if (isPenalty && clauseHitsEnemy) continue;
            const delta = Number(bm[2]) || 0;
            extraBonus += isPenalty ? -delta : delta;
          }
        }
      }
    }
    return Math.max(0, baseAC + statBonus + extraBonus);
  }

  function getLevelFromRole(roleStr) {
    const m = String(roleStr || '').match(RE_LEVEL);
    return m ? Math.max(1, Number(m[1] || m[4])) : 1;
  }

  function findRoleLevelKey(p) {
    if (!isPlainObj(p)) return null;
    if ('职业与等级' in p) return '职业与等级';
    if ('身份与等级' in p) return '身份与等级';
    for (const [k, v] of Object.entries(p)) {
      if (RE_ROLE_LVL_KEY.test(k) && typeof v === 'string' && RE_LEVEL.test(v)) return k;
    }
    return null;
  }

  function isAllyCamp(roleVal) {
    return typeof roleVal === 'string' && roleVal.split(/[|｜]/)[0].trim() === '友方';
  }

  function formatRoleWithLevel(roleStr, newLvl, newPb, includePb = true) {
    const fallbackTitle = String(CONFIG.defaultRoleTitle || '冒险者').trim() || '冒险者';
    let s = String(roleStr || (includePb ? `${newLvl}级 ${fallbackTitle}(PB+${newPb})` : `${newLvl}级 ${fallbackTitle}`)).trim();
    if (RE_LEVEL.test(s)) s = s.replace(RE_LEVEL, (_full, n1, unit, prefix) => (n1 ? `${newLvl}${unit}` : `${prefix}${newLvl}`));
    else s = `${newLvl}级 ${s}`;
    if (RE_PB.test(s)) s = s.replace(RE_PB, `PB+${newPb}`);
    else if (includePb) s = `${s}(PB+${newPb})`;
    return s;
  }

  function sanitizeData(data, touchedPaths, prevData = null, positiveItemCores = null, preClearAllies = null, outMeta = null, restoredAllies = null, isManualSave = false) {
    if (!isPlainObj(data)) return data;
    const readAttrNum = (obj, k1, k2, fb = 10) => {
      const raw = obj?.[k1] ?? obj?.[k2];
      const n = Number(raw);
      return (raw !== undefined && raw !== null && raw !== '' && Number.isFinite(n)) ? n : fb;
    };
    const touched = touchedPaths || new Set();
    const wasInWar = isPlainObj(prevData?.['战斗']) && Object.keys(prevData['战斗']).length > 0;
    const touchedCombat = touched.has('战斗') || [...touched].some(p => p.startsWith('战斗.'));
    const lastAllySnapshot = isPlainObj(data['战斗']?.['友方']) && Object.keys(data['战斗']['友方']).length > 0
      ? deepClone(data['战斗']['友方'])
      : (isPlainObj(preClearAllies) && Object.keys(preClearAllies).length > 0
        ? deepClone(preClearAllies)
        : (isPlainObj(prevData?.['战斗']?.['友方']) ? deepClone(prevData['战斗']['友方']) : null));

    // 0. 地点去末尾括号微距后缀
    if (isPlainObj(data['环境']) && typeof data['环境']['地点'] === 'string') {
      data['环境']['地点'] = data['环境']['地点'].replace(/\s*[（(][^）)]*[）)]\s*$/g, '').trim();
    }

    // 1. 道具归零自动清理 + 指针绑定「物失规消」结构兜底（仅对携带「详见」指针且同名载体已全数离场的奇物联动清退附属规则）
    const removedPointerCores = new Set();
    for (const invKey of CONFIG.inventoryKeys) {
      const bag = data[invKey];
      if (isPlainObj(bag)) {
        for (const [item, val] of Object.entries(bag)) {
          if (typeof val === 'number' && val <= 0) delete bag[item];
        }
      }
      if (!isManualSave && isPlainObj(prevData?.[invKey]) && isPlainObj(bag)) {
        const remainingPointerCores = new Set();
        for (const [k, v] of Object.entries(bag)) {
          if (typeof v === 'number' && v <= 0) continue;
          const meta = parseKeyMeta(k);
          if (meta.core && /详见/.test(meta.note)) remainingPointerCores.add(meta.core);
        }
        for (const [prevItem, prevVal] of Object.entries(prevData[invKey])) {
          if (typeof prevVal === 'number' && prevVal <= 0) continue;
          if (prevItem in bag) continue;
          const meta = parseKeyMeta(prevItem);
          if (!meta.core || !/详见/.test(meta.note)) continue;
          if (remainingPointerCores.has(meta.core)) continue;
          removedPointerCores.add(meta.core);
        }
      }
    }
    if (removedPointerCores.size > 0) {
      for (const coreName of removedPointerCores) {
        for (const ruleRoot of ['器物志', '技能', '状态Buff']) {
          const bucket = data[ruleRoot];
          if (!isPlainObj(bucket)) continue;
          const mk = resolveFuzzyKey(bucket, coreName);
          if (!mk) continue;
          if (touched.has(`${ruleRoot}.${mk}`)) continue;
          if (ruleRoot === '状态Buff' && !isPermBuff(mk, bucket[mk])) continue;
          delete bucket[mk];
          notify('info', `载体已消耗/离场，自动清理附属规则：${ruleRoot}.${mk}`);
        }
      }
    }

    // 2. Buff 与护盾归零/失效自动清理
    for (const ephKey of CONFIG.ephemeralKeys) {
      const bucket = data[ephKey];
      if (!isPlainObj(bucket)) continue;
      for (const [k, val] of Object.entries(bucket)) {
        if (val === null || val === undefined || (typeof val === 'number' && val <= 0)) {
          delete bucket[k];
        } else if (typeof val === 'string') {
          const trimmed = val.trim();
          if (EMPTY_MARKER_SET.has(trimmed.toLowerCase()) || RE_DEPLETED_BUFF.test(trimmed)) {
            delete bucket[k];
          } else if (isOuterShieldBuff(k, trimmed) || isVehicleBuff(k, trimmed)) {
            const parsedSh = parseShieldPoints(trimmed);
            const sh = parsedSh ? parsedSh.value : NaN;
            if (Number.isNaN(sh) || sh <= 0) {
              delete bucket[k];
              notify('warn', `拦截无有效点数的护盾/载具 Buff（已清理）: ${k}`);
            }
          }
        }
      }
    }

    // 3. 战场清理 + 敌方0HP剔除 + 友方0HP标倒地 + 集群「围攻/崩溃」翻牌
    if (isPlainObj(data['战斗'])) {
      const combat = data['战斗'];
      for (const [k, val] of Object.entries(combat)) {
        if (val === null || val === undefined || (typeof val === 'string' && EMPTY_MARKER_SET.has(val.trim().toLowerCase()))) {
          delete combat[k];
        }
      }
      if (isPlainObj(combat['敌方'])) {
        for (const [ek, ev] of Object.entries(combat['敌方'])) {
          if (typeof ev !== 'string') continue;
          const hm = ev.match(RE_HP_PAIR);
          if (!hm) continue;
          const curH = Number(hm[1]), maxH = Number(hm[2]);
          if (curH <= 0) {
            if (CONFIG.autoEnemyZeroPrune) delete combat['敌方'][ek];
            continue;
          }
          if (CONFIG.autoSwarmState && maxH > 0) {
            const isCollapsed = curH <= maxH * 0.5;
            if (isCollapsed && /(状态[:：]?[^|｜]*?)围攻/.test(ev)) {
              combat['敌方'][ek] = ev.replace(/(状态[:：]?[^|｜]*?)围攻/, '$1崩溃');
            } else if (!isCollapsed && /(状态[:：]?[^|｜]*?)崩溃/.test(ev)) {
              combat['敌方'][ek] = ev.replace(/(状态[:：]?[^|｜]*?)崩溃/, '$1围攻');
            }
          }
        }
      }
      if (isPlainObj(combat['友方'])) {
        const hasRolesRoot = isPlainObj(data['角色']);
        const protagNames = new Set(['主角']);
        if (isPlainObj(data['主角'])) {
          for (const nk of ['姓名', '名称']) {
            const nv = parseKeyMeta(data['主角'][nk]).core;
            if (nv) protagNames.add(nv);
          }
        }
        for (const [ak, av] of Object.entries(combat['友方'])) {
          if (typeof av !== 'string') continue;
          const hm = av.match(RE_HP_PAIR);
          if (!hm) continue;
          const curH = Number(hm[1]), maxH = Number(hm[2]);
          if (curH <= 0) {
            if (CONFIG.autoEnemyZeroPrune) {
              const akCore = parseKeyMeta(ak).core;
              const isProtagUnit = protagNames.has(ak) || (akCore && protagNames.has(akCore));
              const inRoles = hasRolesRoot && Boolean(
                resolveFuzzyKey(data['角色'], ak) ||
                (isPlainObj(prevData?.['角色']) && resolveFuzzyKey(prevData['角色'], ak))
              );
              // 判别式：以「角色」档案为唯一人格真源——未入档且非主角、未显式标倒地濒死的 0HP 友方（无智造物/召唤物/集群）自动清退离场
              if (!isProtagUnit && !inRoles && !/倒地|濒死/.test(av) && (hasRolesRoot || /群|集群|围攻|崩溃/.test(`${ak} ${av}`))) {
                delete combat['友方'][ak];
                notify('info', `无智造物/召唤物「${ak}」HP归零，已自动清退离场`);
                continue;
              }
              if (!/倒地|濒死/.test(av)) {
                combat['友方'][ak] = RE_ROLE_STATUS.test(av)
                  ? av.replace(RE_ROLE_STATUS, '状态:倒地濒死')
                  : `${av} | 状态:倒地濒死`;
              }
            }
            continue;
          }
          // 友方集群对称托管「围攻/崩溃」翻牌（与敌方集群单一路径对称）
          if (CONFIG.autoSwarmState && maxH > 0) {
            const isCollapsed = curH <= maxH * 0.5;
            if (isCollapsed && /(状态[:：]?[^|｜]*?)围攻/.test(av)) {
              combat['友方'][ak] = av.replace(/(状态[:：]?[^|｜]*?)围攻/, '$1崩溃');
            } else if (!isCollapsed && /(状态[:：]?[^|｜]*?)崩溃/.test(av)) {
              combat['友方'][ak] = av.replace(/(状态[:：]?[^|｜]*?)崩溃/, '$1围攻');
            }
          }
        }
      }
      const hadEnemyBucket = isPlainObj(combat['敌方']);
      const enemyCount = hadEnemyBucket ? Object.keys(combat['敌方']).length : 0;
      const extraKeys = Object.keys(combat).filter(k => !['回合', '先攻', '轮次', '友方', '敌方'].includes(k));
      if (CONFIG.autoCombatClose && Object.keys(combat).length > 0 && enemyCount === 0 && (hadEnemyBucket || extraKeys.length === 0)) {
        data['战斗'] = {};
      }
    }

    // 4. 主角衍生数值（全线严格存在即启用）
    if (isPlainObj(data['主角'])) {
      const p = data['主角'];
      if (CONFIG.autoDefaultEquipFill) {
        if ('当前武器' in p && (!p['当前武器'] || String(p['当前武器']).trim() === '无')) p['当前武器'] = CONFIG.defaultWeapon;
        if ('当前防具' in p && (!p['当前防具'] || String(p['当前防具']).trim() === '无')) p['当前防具'] = CONFIG.defaultArmor;
      }

      if (isPlainObj(data['道具'])) {
        const prevBag = isPlainObj(prevData?.['道具']) ? prevData['道具'] : null;
        for (const slotKey of ['当前武器', '当前防具']) {
          if (!(slotKey in p)) continue;
          const curVal = p[slotKey];
          if (typeof curVal === 'string' && curVal.trim() && !curVal.startsWith('无(')) {
            const fullKey = resolveFuzzyKey(data['道具'], curVal);
            if (fullKey) {
              if (fullKey !== curVal) p[slotKey] = fullKey;
            } else if (CONFIG.autoDefaultEquipFill && prevBag && !touched.has(`主角.${slotKey}`) && resolveFuzzyKey(prevBag, curVal)) {
              p[slotKey] = slotKey === '当前武器' ? CONFIG.defaultWeapon : CONFIG.defaultArmor;
            }
          }
        }
      }

      if (CONFIG.autoCalcConHp && isPlainObj(prevData?.['属性']) && isPlainObj(data['属性']) && typeof p['最大生命值'] === 'number' && !touched.has('主角.最大生命值')) {
        const oldCon = readAttrNum(prevData['属性'], '体质CON', '体质', 10);
        const newCon = readAttrNum(data['属性'], '体质CON', '体质', 10);
        const deltaMod = Math.floor((newCon - 10) / 2) - Math.floor((oldCon - 10) / 2);
        if (deltaMod !== 0) {
          const lvlKey4a = findRoleLevelKey(p);
          const curLvl = getLevelFromRole(lvlKey4a ? p[lvlKey4a] : '');
          p['最大生命值'] = Math.max(1, p['最大生命值'] + deltaMod * curLvl);
          if (typeof p['生命值'] === 'number' && deltaMod > 0) {
            p['生命值'] = Math.min(p['最大生命值'], p['生命值'] + deltaMod * curLvl);
          }
        }
      }

      // 4b. 濒死前置判定（挂「重伤虚弱」与自动脱战解耦）
      let isDownedThisTurn = false;
      if (CONFIG.autoProtagonistZeroDown && typeof p['生命值'] === 'number' && !Number.isNaN(p['生命值']) && '最大生命值' in p && p['生命值'] <= 0) {
        isDownedThisTurn = true;
        const wasAboveZero = isPlainObj(prevData?.['主角']) && typeof prevData['主角']['生命值'] === 'number' && prevData['主角']['生命值'] > 0;
        const inCombatNow = isPlainObj(data['战斗']) && Object.keys(data['战斗']).length > 0;
        if (CONFIG.protagonistMinHP > 0) p['生命值'] = CONFIG.protagonistMinHP;
        if (wasAboveZero || inCombatNow) {
          const didCloseCombat = Boolean(CONFIG.autoCombatClose && inCombatNow && isPlainObj(data['战斗']));
          if (didCloseCombat) data['战斗'] = {};
          if (isPlainObj(data['状态Buff']) && !('重伤虚弱' in data['状态Buff'])) {
            data['状态Buff']['重伤虚弱'] = '全检定-3(负面)';
          }
          const hpTag = CONFIG.protagonistMinHP > 0 ? `HP 锁 ${CONFIG.protagonistMinHP}` : 'HP 归零';
          notify('warn', didCloseCombat
            ? `主角濒死触发自动脱战：${hpTag}，已挂「重伤虚弱」并清空战场`
            : `主角受重创濒死：${hpTag}，已挂「重伤虚弱」`);
        }
      }

      // 4c. (底线) 尾标脱钩战斗独立生效：归零自动挂持久化崩溃状态，数值回升 > 0 自动解除闭环
      if (CONFIG.autoBaselineCollapse) {
        const prevProtag = isPlainObj(prevData?.['主角']) ? prevData['主角'] : null;
        const inCombatNow = isPlainObj(data['战斗']) && Object.keys(data['战斗']).length > 0;
        const baselineMeters = getExtraVitalMeters(p).filter(m => m.isBaseline);
        const baselineHook = getActiveRulePackHook('onBaselineCollapse');
        for (const bm of baselineMeters) {
          const isCrashed = bm.cur <= 0;
          if (isCrashed) isDownedThisTurn = true;
          let handledByBaselineHook = false;
          if (typeof baselineHook === 'function') {
            try {
              handledByBaselineHook = Boolean(baselineHook({
                stat: data,
                protagonist: p,
                meter: { ...bm },
                isCrashed,
                prevData,
                inCombatNow,
                touchedPaths: touched,
                config: { ...CONFIG },
                notify
              }));
            } catch (err) {
              console.warn('[SimpleMVU7.8.44-Core] RulePack.hooks.onBaselineCollapse 异常，回退内置逻辑:', err);
            }
          }
          if (handledByBaselineHook) continue;
          const crashKey = `${bm.displayName}归零`;
          if (isCrashed) {
            const prevVal = prevProtag && typeof prevProtag[bm.name] === 'number' ? prevProtag[bm.name] : null;
            const justCrashed = (prevVal !== null && prevVal > 0) || inCombatNow;
            if (justCrashed || (isPlainObj(data['状态Buff']) && !(crashKey in data['状态Buff']))) {
              const didCloseCombat = Boolean(CONFIG.autoCombatClose && inCombatNow && isPlainObj(data['战斗']));
              if (didCloseCombat) data['战斗'] = {};
              if (isPlainObj(data['状态Buff']) && !(crashKey in data['状态Buff'])) {
                data['状态Buff'][crashKey] = '核心底线崩溃·强制失控/退场(负面)';
              }
              if (justCrashed) {
                notify('warn', didCloseCombat
                  ? `主角 ${bm.displayName} 归零，已挂崩溃状态并触发强制失控脱战`
                  : `主角 ${bm.displayName} 归零，已挂崩溃状态并触发核心底线失控/退场`);
              }
            }
          } else if (isPlainObj(data['状态Buff']) && (crashKey in data['状态Buff'])) {
            delete data['状态Buff'][crashKey];
            notify('info', `主角 ${bm.displayName} 已回升，自动解除「${crashKey}」状态`);
          }
        }
      }

      // 4d. 自动升级结算
      const roleKeyName = findRoleLevelKey(p);
      if (CONFIG.autoLevelUp && typeof p['经验值'] === 'number' && roleKeyName) {
        const manualRoleTouched = touched.has(`主角.${roleKeyName}`);
        const prevRoleKey = findRoleLevelKey(prevData?.['主角']) || roleKeyName;
        const prevRoleStr = prevData?.['主角']?.[prevRoleKey];
        const curLvl = manualRoleTouched && prevRoleStr ? getLevelFromRole(prevRoleStr) : getLevelFromRole(p[roleKeyName]);
        const allowRescue = !manualRoleTouched || (Boolean(prevRoleStr) && !touched.has('主角.最大生命值') && !touched.has('主角.最大精力或法力'));
        let targetRow = EXP_THRESHOLDS[0];
        for (const row of EXP_THRESHOLDS) if (p['经验值'] >= row.exp) targetRow = row;
        if (allowRescue && targetRow.lvl > curLvl) {
          const gained = targetRow.lvl - curLvl;
          let handledByCustom = false;
          if (typeof customLevelUpHandler === 'function') {
            try {
              handledByCustom = Boolean(customLevelUpHandler({
                stat: data, protagonist: p, fromLvl: curLvl, toLvl: targetRow.lvl,
                gained, targetRow, isDownedThisTurn, touchedPaths: touched, outMeta, notify
              }));
            } catch (err) {
              console.warn('[SimpleMVU7.8.44-Core] 自定义升级处理器异常:', err);
            }
          }
          if (!handledByCustom) {
            const levelUpHook = getActiveRulePackHook('onLevelUp');
            if (typeof levelUpHook === 'function') {
              try {
                handledByCustom = Boolean(levelUpHook({
                  stat: data, protagonist: p, fromLvl: curLvl, toLvl: targetRow.lvl,
                  gained, targetRow, isDownedThisTurn, touchedPaths: touched, outMeta,
                  config: { ...CONFIG }, notify
                }));
              } catch (err) {
                console.warn('[SimpleMVU7.8.44-Core] RulePack.hooks.onLevelUp 异常，回退内置逻辑:', err);
              }
            }
          }
          if (!handledByCustom) {
            const a = isPlainObj(data['属性']) ? data['属性'] : {};
            const useConMod = Boolean(CONFIG.autoCalcConHp) && ('体质CON' in a || '体质' in a);
            const con = readAttrNum(a, '体质CON', '体质', 10);
            const conMod = useConMod ? Math.floor((con - 10) / 2) : 0;
            const hpGain = Math.max(1, 5 + conMod) * gained;
            const mpGain = 4 * gained;

            p[roleKeyName] = formatRoleWithLevel(p[roleKeyName], targetRow.lvl, targetRow.pb, '熟练加值' in p);
            if ('熟练加值' in p) p['熟练加值'] = targetRow.pb;
            let actualHpGain = 0, actualMpGain = 0;
            if (typeof p['最大生命值'] === 'number' && !touched.has('主角.最大生命值')) {
              p['最大生命值'] += hpGain;
              if (typeof p['生命值'] === 'number' && !isDownedThisTurn) p['生命值'] = p['最大生命值'];
              actualHpGain = hpGain;
            }
            if (typeof p['最大精力或法力'] === 'number' && !touched.has('主角.最大精力或法力')) {
              p['最大精力或法力'] += mpGain;
              if (typeof p['精力或法力'] === 'number' && !isDownedThisTurn) p['精力或法力'] = p['最大精力或法力'];
              actualMpGain = mpGain;
            }

            const grantedItems = [];
            if (isPlainObj(data['道具'])) {
              const posCores = positiveItemCores instanceof Set ? positiveItemCores : new Set();
              const scrollKey = String(CONFIG.levelUpSkillItem || '').trim();
              if (scrollKey && !posCores.has(parseKeyMeta(scrollKey).core)) {
                data['道具'][scrollKey] = (Number(data['道具'][scrollKey]) || 0) + gained;
                grantedItems.push({ name: scrollKey, delta: gained });
              }
              let crystals = 0;
              for (let lv = curLvl + 1; lv <= targetRow.lvl; lv++) if (lv % 2 === 0) crystals++;
              const cryKey = String(CONFIG.levelUpStatItem || '').trim();
              if (crystals > 0 && cryKey && !posCores.has(parseKeyMeta(cryKey).core)) {
                data['道具'][cryKey] = (Number(data['道具'][cryKey]) || 0) + crystals;
                grantedItems.push({ name: cryKey, delta: crystals });
              }
            }

            if (outMeta && typeof outMeta === 'object') {
              outMeta.levelUp = { fromLvl: curLvl, toLvl: targetRow.lvl, pb: targetRow.pb, hpGain: actualHpGain, mpGain: actualMpGain, grantedItems };
            }
            const grantTxt = grantedItems.map(it => `${parseKeyMeta(it.name).core}×${it.delta}`).join(', ');
            const lvDetails = [
              actualHpGain ? `MaxHP+${actualHpGain}` : '',
              actualMpGain ? `MaxMP+${actualMpGain}` : '',
              grantTxt
            ].filter(Boolean).join(', ');
            notify('success', `✦ 升级结算！LV.${curLvl} → LV.${targetRow.lvl}${lvDetails ? ` (${lvDetails})` : ''}`);
          }
        }
      }

      // 4e. PB / 异常DC 联动校验（严格存在即启用：未启用熟练加值且职业栏无 PB 时不附加 PB，允许 PB=0；手改熟练加值双向同步防回弹）
      const roleStr = String((roleKeyName ? p[roleKeyName] : '') || '');
      const pbMatch = roleStr.match(RE_PB);
      if (CONFIG.autoSyncPB && '熟练加值' in p) {
        if (touched.has('主角.熟练加值')) {
          const curPb = Number(p['熟练加值']);
          if (roleKeyName && pbMatch && Number.isFinite(curPb) && curPb >= 0) {
            p[roleKeyName] = roleStr.replace(RE_PB, `PB+${Math.floor(curPb)}`);
          }
        } else if (pbMatch && (!prevData || (roleKeyName && touched.has(`主角.${roleKeyName}`)) || typeof p['熟练加值'] !== 'number' || Number.isNaN(p['熟练加值']))) {
          const parsedPb = Number(pbMatch[1]);
          if (!Number.isNaN(parsedPb) && parsedPb >= 0) p['熟练加值'] = parsedPb;
        }
      }
      const dcHook = getActiveRulePackHook('computeDC');
      if (CONFIG.autoCalcDC && '异常DC' in p && !(isManualSave && touched.has('主角.异常DC')) && (isPlainObj(data['属性']) || typeof dcHook === 'function')) {
        let handledByDcHook = false;
        if (typeof dcHook === 'function') {
          try {
            const res = dcHook({
              stat: data,
              protagonist: p,
              attrs: isPlainObj(data['属性']) ? data['属性'] : {},
              buffs: isPlainObj(data['状态Buff']) ? data['状态Buff'] : {},
              prevData,
              touchedPaths: touched,
              config: { ...CONFIG },
              isManualSave
            });
            if (typeof res === 'number' && Number.isFinite(res)) {
              p['异常DC'] = Math.max(0, res);
              handledByDcHook = true;
            }
          } catch (err) {
            console.warn('[SimpleMVU7.8.44-Core] RulePack.hooks.computeDC 异常，回退内置逻辑:', err);
          }
        }
        if (!handledByDcHook && isPlainObj(data['属性'])) {
          const a = data['属性'];
          const resolvePb = (protagObj, matchObj) => {
            if ('熟练加值' in protagObj) {
              const rawPb = Number(protagObj['熟练加值']);
              if (Number.isFinite(rawPb)) return Math.max(0, rawPb);
            }
            if (matchObj) {
              const mPb = Number(matchObj[1]);
              if (Number.isFinite(mPb)) return Math.max(0, mPb);
            }
            return 0;
          };
          const pb = resolvePb(p, pbMatch);
          const wis = readAttrNum(a, '感知WIS', '感知', 10);
          const con = readAttrNum(a, '体质CON', '体质', 10);
          const newDC = 8 + pb + Math.max(Math.floor((wis - 10) / 2), Math.floor((con - 10) / 2));
          let shouldRecalcDC = !prevData || touched.has('主角.异常DC') || typeof p['异常DC'] !== 'number' || Number.isNaN(p['异常DC']);
          if (!shouldRecalcDC) {
            const prevP = isPlainObj(prevData['主角']) ? prevData['主角'] : {};
            const prevA = isPlainObj(prevData['属性']) ? prevData['属性'] : {};
            const prevRoleKey = findRoleLevelKey(prevP);
            const prevPbM = String((prevRoleKey ? prevP[prevRoleKey] : '') || '').match(RE_PB);
            const prevPb = resolvePb(prevP, prevPbM);
            const prevWis = readAttrNum(prevA, '感知WIS', '感知', 10);
            const prevCon = readAttrNum(prevA, '体质CON', '体质', 10);
            const prevDC = 8 + prevPb + Math.max(Math.floor((prevWis - 10) / 2), Math.floor((prevCon - 10) / 2));
            if (newDC !== prevDC) shouldRecalcDC = true;
          }
          if (shouldRecalcDC) p['异常DC'] = newDC;
        }
      }
    }

    // 5. 脱战总闭环
    const nowInWar = isPlainObj(data['战斗']) && Object.keys(data['战斗']).length > 0;
    if (CONFIG.autoCombatClose && (wasInWar || touchedCombat) && !nowInWar) {
      if (isPlainObj(data['状态Buff'])) {
        for (const [bk, bv] of Object.entries(data['状态Buff'])) {
          if (isWarClearBuff(bk, bv)) delete data['状态Buff'][bk];
        }
      }
      if (lastAllySnapshot && isPlainObj(data['角色'])) {
        const prevRoles = isPlainObj(prevData?.['角色']) ? prevData['角色'] : {};
        for (const [allyName, allyVal] of Object.entries(lastAllySnapshot)) {
          const roleKey = resolveFuzzyKey(data['角色'], allyName);
          if (!roleKey || (restoredAllies instanceof Set && restoredAllies.has(roleKey))) continue;
          const roleEntry = data['角色'][roleKey];
          if (typeof roleEntry !== 'string' || !RE_HP_PAIR.test(roleEntry)) continue;
          const prevEntry = typeof prevRoles[roleKey] === 'string' ? prevRoles[roleKey] : '';
          const prevHm = prevEntry.match(RE_HP_PAIR);
          const curRoleHm = roleEntry.match(RE_HP_PAIR);
          const hpManuallyChanged = touched.has(`角色.${roleKey}`) && prevHm && curRoleHm
            && (Number(prevHm[1]) !== Number(curRoleHm[1]) || Number(prevHm[2]) !== Number(curRoleHm[2]));
          if (hpManuallyChanged) continue;
          const hm = String(allyVal || '').match(RE_HP_PAIR);
          if (!hm) continue;
          const curHp = Math.max(0, Number(hm[1])), maxHp = Number(hm[2]);
          let nextRoleEntry = roleEntry.replace(RE_HP_PAIR, `HP:${curHp}/${maxHp}`);
          if (curHp <= 0 && !/倒地|濒死/.test(nextRoleEntry)) {
            nextRoleEntry = RE_ROLE_STATUS.test(nextRoleEntry)
              ? nextRoleEntry.replace(RE_ROLE_STATUS, '状态:倒地濒死')
              : `${nextRoleEntry} | 状态:倒地濒死`;
          } else if (curHp > 0 && RE_ROLE_STATUS_DOWN.test(nextRoleEntry)) {
            nextRoleEntry = nextRoleEntry.replace(RE_ROLE_STATUS, '状态:战后负伤');
          }
          data['角色'][roleKey] = nextRoleEntry;
        }
      }
    }

    // 5.5 护甲 AC 联动重算（纯函数前后值比对：换穿无 AC 数值衣物回退无甲基准，同时保留非标初始卡自定 AC 基底）
    const acKey = isPlainObj(data['主角']) ? ('护甲等级AC' in data['主角'] ? '护甲等级AC' : ('AC' in data['主角'] ? 'AC' : null)) : null;
    const acHook = getActiveRulePackHook('computeAC');
    if (CONFIG.autoCalcAC && acKey && ('当前防具' in data['主角'] || typeof acHook === 'function') && !(isManualSave && touched.has(`主角.${acKey}`))) {
      const curAttrs = isPlainObj(data['属性']) ? data['属性'] : {};
      const curEnemyCores = extractEnemyCores(data, prevData);
      let handledByAcHook = false;
      if (typeof acHook === 'function') {
        try {
          const res = acHook({
            stat: data,
            protagonist: data['主角'],
            armor: data['主角']['当前防具'],
            attrs: curAttrs,
            buffs: isPlainObj(data['状态Buff']) ? data['状态Buff'] : {},
            enemyCores: curEnemyCores,
            acKey,
            prevData,
            touchedPaths: touched,
            config: { ...CONFIG },
            isManualSave
          });
          if (typeof res === 'number' && Number.isFinite(res)) {
            data['主角'][acKey] = Math.max(0, res);
            handledByAcHook = true;
          }
        } catch (err) {
          console.warn('[SimpleMVU7.8.44-Core] RulePack.hooks.computeAC 异常，回退内置逻辑:', err);
        }
      }
      if (!handledByAcHook && '当前防具' in data['主角']) {
        const prevEnemyCores = extractEnemyCores(prevData);
        const explicitAC = computeArmorAC(data['主角']['当前防具'], curAttrs, data['状态Buff'], curEnemyCores);
        const calcFallbackAC = (attrsObj, buffsObj, eCores) => computeArmorAC(CONFIG.defaultArmor, attrsObj, buffsObj, eCores)
          ?? computeArmorAC('无(基础AC10+敏调)', attrsObj, buffsObj, eCores);
        const hasPrevArmor = Boolean(prevData && isPlainObj(prevData['主角']) && '当前防具' in prevData['主角']);
        const prevAttrs = hasPrevArmor && isPlainObj(prevData['属性']) ? prevData['属性'] : {};
        const prevExplicitAC = hasPrevArmor
          ? computeArmorAC(prevData['主角']['当前防具'], prevAttrs, prevData['状态Buff'], prevEnemyCores)
          : null;
        if (explicitAC !== null) {
          const prevComparableAC = prevExplicitAC !== null
            ? prevExplicitAC
            : (hasPrevArmor ? calcFallbackAC(prevAttrs, prevData['状态Buff'], prevEnemyCores) : null);
          const shouldRecalcAC = !prevData
            || touched.has(`主角.${acKey}`)
            || typeof data['主角'][acKey] !== 'number'
            || Number.isNaN(data['主角'][acKey])
            || prevExplicitAC === null
            || explicitAC !== prevComparableAC;
          if (shouldRecalcAC) data['主角'][acKey] = explicitAC;
        } else {
          const fallbackAC = calcFallbackAC(curAttrs, data['状态Buff'], curEnemyCores);
          if (fallbackAC !== null) {
            if (typeof data['主角'][acKey] !== 'number' || Number.isNaN(data['主角'][acKey])) {
              data['主角'][acKey] = fallbackAC;
            } else if (hasPrevArmor && prevExplicitAC !== null) {
              data['主角'][acKey] = fallbackAC;
            } else if (hasPrevArmor && prevExplicitAC === null) {
              const prevFallbackAC = calcFallbackAC(prevAttrs, prevData['状态Buff'], prevEnemyCores);
              if (prevFallbackAC !== null && fallbackAC !== prevFallbackAC) {
                const prevBaseAC = typeof prevData['主角'][acKey] === 'number' && !Number.isNaN(prevData['主角'][acKey])
                  ? prevData['主角'][acKey]
                  : data['主角'][acKey];
                data['主角'][acKey] = Math.max(0, prevBaseAC + (fallbackAC - prevFallbackAC));
              }
            }
          }
        }
      }
    }

    // 5.8 规则包与自定义清洗钩子
    const packSanitizeHook = getActiveRulePackHook('onSanitize');
    if (typeof packSanitizeHook === 'function' || customSanitizers.size > 0) {
      const hookCtx = { touchedPaths: touched, prevData, outMeta, config: { ...CONFIG }, notify };
      if (typeof packSanitizeHook === 'function') {
        try {
          packSanitizeHook(data, hookCtx);
        } catch (err) {
          console.warn('[SimpleMVU7.8.44-Core] RulePack.hooks.onSanitize 异常:', err);
        }
      }
      for (const [sid, sfn] of customSanitizers.entries()) {
        try { sfn(data, hookCtx); } catch (err) { console.warn('[SimpleMVU7.8.44-Core] 自定义 Sanitizer 异常:', sid, err); }
      }
    }

    // 6. 全树数值上下限钳制
    function walkClamp(node) {
      if (!isPlainObj(node)) return;
      for (const [k, val] of Object.entries(node)) {
        if (isPlainObj(val)) walkClamp(val);
        else if (typeof val === 'number' && !Number.isNaN(val)) {
          const baseK = k.replace(RE_TAG_BASELINE, '').trim();
          const maxCandidates = [
            `最大${k}`, `${k}上限`, `Max${k}`, `max${k}`, `max_${k}`,
            ...(baseK !== k ? [`最大${baseK}`, `${baseK}上限`, `Max${baseK}`, `max${baseK}`, `max_${baseK}`] : [])
          ];
          let clamped = val, matchedMax = false;
          for (const mk of maxCandidates) {
            if (typeof node[mk] === 'number' && !Number.isNaN(node[mk])) {
              clamped = Math.max(0, Math.min(clamped, node[mk]));
              matchedMax = true;
              break;
            }
          }
          if (!matchedMax) {
            if (RE_MAX_KEY.test(k)) clamped = Math.max(1, clamped);
            else if (NON_NEG_SET.has(k)) clamped = Math.max(0, clamped);
          }
          node[k] = clamped;
        }
      }
    }
    walkClamp(data);

    // 7. 兜底锁血（若开启）
    if (CONFIG.protagonistMinHP > 0 && isPlainObj(data['主角']) && '最大生命值' in data['主角']) {
      const p = data['主角'];
      const maxHp = Number(p['最大生命值']);
      if (typeof p['生命值'] === 'number' && !Number.isNaN(p['生命值']) && p['生命值'] < CONFIG.protagonistMinHP) {
        if (Number.isNaN(maxHp) || maxHp >= CONFIG.protagonistMinHP) p['生命值'] = CONFIG.protagonistMinHP;
      }
    }
    return data;
  }

  const RE_CHAR_TARGET_LINE = /(?:^|[\n|｜])\s*(?:[-*+]\s+|[•▪▸▶]\s*)*(?:\*\*|__|[*_`])?\s*目标\s*(?:\*\*|__|[*_`])?\s*[:：]/;

  function extractTimeTag(text) {
    const cleanText = String(text || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_TIME_TAG.lastIndex = 0;
    const matches = [...cleanText.matchAll(RE_TIME_TAG)];
    if (matches.length === 0) return null;
    const lastMatch = matches[matches.length - 1];
    const rawInner = String(lastMatch[1] ?? lastMatch[2] ?? '').replace(/\s+/g, ' ').trim();
    if (!rawInner) return null;
    const parts = rawInner.split(/[|｜]/).map(s => s.replace(/\*\*|__|`/g, '').trim());
    const badTokens = new Set(['', '纪年与时间', '地点', '当前地点', '环境氛围', '无', '未知', '待定']);
    const time = parts[0] && !badTokens.has(parts[0]) ? parts[0] : '';
    const loc = parts[1] && !badTokens.has(parts[1]) ? parts[1] : '';
    return (!time && !loc) ? null : { time, loc };
  }

  function extractCharCards(text) {
    const cleanText = String(text || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_CHAR_TAG.lastIndex = 0;
    const cards = [];
    for (const m of cleanText.matchAll(RE_CHAR_TAG)) {
      const inner = String(m[1] ?? m[2] ?? '').trim();
      if (inner && RE_CHAR_TARGET_LINE.test(inner)) cards.push(inner);
    }
    return cards;
  }

  function extractUpdateScript(text) {
    const cleanText = String(text || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_UPDATE_CLOSED.lastIndex = 0;
    const matches = [...cleanText.matchAll(RE_UPDATE_CLOSED)];
    if (matches.length > 0) return { script: matches[matches.length - 1][1], truncated: false };
    RE_UPDATE_OPEN.lastIndex = 0;
    const openMatches = [...cleanText.matchAll(RE_UPDATE_OPEN)];
    if (openMatches.length > 0) {
      const lastOpen = openMatches[openMatches.length - 1];
      const tail = cleanText.slice(lastOpen.index + lastOpen[0].length);
      if (tail.trim()) return { script: tail, truncated: true };
    }
    return null;
  }

  function extractLoreEventsFromMessage(rawMessage) {
    const ext = extractUpdateScript(rawMessage);
    if (!ext || !ext.script) return [];
    const { calls } = parseUpdateCalls(ext.script);
    const out = [];
    for (const c of calls) {
      if (c.method === 'lore') {
        const cn = String(c.args[0] || '').trim();
        const et = String(c.args[1] || '').trim();
        if (cn && et) out.push({ name: cn, text: et });
      }
    }
    return out;
  }

  function computeUpdateScriptSig(rawMessage) {
    const ext = extractUpdateScript(rawMessage);
    const payload = ext ? `${ext.truncated ? 'T:' : 'C:'}${String(ext.script || '').trim()}` : 'NONE';
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeTimeTagSig(rawMessage) {
    const ts = extractTimeTag(rawMessage);
    const payload = ts ? `${ts.time}|${ts.loc}` : 'NONE';
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeCharCardsSig(rawMessage) {
    const cards = extractCharCards(rawMessage);
    const payload = cards.length > 0 ? cards.join('\n---\n') : 'NONE';
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeStatSig(statObj) {
    if (!isPlainObj(statObj)) return 'NONE';
    const payload = JSON.stringify(statObj);
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeTurnDelta(baseData, nextData, levelUpInfo = null) {
    if (!isPlainObj(baseData) || !isPlainObj(nextData)) return null;
    const bp = isPlainObj(baseData['主角']) ? baseData['主角'] : {};
    const np = isPlainObj(nextData['主角']) ? nextData['主角'] : {};
    const expDelta = (typeof bp['经验值'] === 'number' && typeof np['经验值'] === 'number') ? (np['经验值'] - bp['经验值']) : 0;
    const goldDelta = (typeof bp['金钱'] === 'number' && typeof np['金钱'] === 'number') ? (np['金钱'] - bp['金钱']) : 0;
    const getItemQty = (val) => (typeof val === 'number' && !Number.isNaN(val)) ? val : 0;
    const itemsGained = [], itemsLost = [];
    const oldBag = isPlainObj(baseData['道具']) ? baseData['道具'] : {};
    const newBag = isPlainObj(nextData['道具']) ? nextData['道具'] : {};
    for (const ik of new Set([...Object.keys(oldBag), ...Object.keys(newBag)])) {
      const d = getItemQty(newBag[ik]) - getItemQty(oldBag[ik]);
      if (d > 0) itemsGained.push({ name: ik, delta: d });
      else if (d < 0) itemsLost.push({ name: ik, delta: Math.abs(d) });
    }
    let mode = 'none', title = '';
    if (levelUpInfo) { mode = 'lvup'; title = '升级晋升'; }
    else if (expDelta > 0 || goldDelta > 0 || itemsGained.length > 0) { mode = 'loot'; title = '收益结算'; }
    if (mode === 'none') return null;
    const npRoleKey = findRoleLevelKey(np);
    return {
      mode, title, expDelta, goldDelta, itemsGained, itemsLost,
      levelUp: levelUpInfo || null,
      curExp: typeof np['经验值'] === 'number' ? np['经验值'] : null,
      curGold: typeof np['金钱'] === 'number' ? np['金钱'] : null,
      lvl: getLevelFromRole(npRoleKey ? np[npRoleKey] : '')
    };
  }

  function applyRestToStat(statObj, mode = 'short', explicitRoll = null, seedKey = '', touchedPaths = null, restoredAllies = null) {
    if (!CONFIG.autoRestFormula) return null;
    if (!isPlainObj(statObj) || !isPlainObj(statObj['主角'])) return null;
    const p = statObj['主角'];
    const a = isPlainObj(statObj['属性']) ? statObj['属性'] : {};
    const restHook = getActiveRulePackHook('applyRest');
    if (typeof restHook === 'function') {
      try {
        const hookRes = restHook({
          stat: statObj,
          protagonist: p,
          attrs: a,
          mode,
          explicitRoll,
          seedKey,
          touchedPaths,
          restoredAllies,
          config: { ...CONFIG },
          notify
        });
        if (hookRes !== undefined) return hookRes;
      } catch (err) {
        console.warn('[SimpleMVU7.8.44-Core] RulePack.hooks.applyRest 异常，回退内置逻辑:', err);
      }
    }
    const useConMod = Boolean(CONFIG.autoCalcConHp) && ('体质CON' in a || '体质' in a);
    const rawCon = a['体质CON'] ?? a['体质'];
    const conNum = (rawCon !== undefined && rawCon !== null && rawCon !== '' && Number.isFinite(Number(rawCon))) ? Number(rawCon) : 10;
    const conMod = useConMod ? Math.floor((conNum - 10) / 2) : 0;
    if (String(mode).toLowerCase() === 'long' || mode === '长休') {
      if (typeof p['最大生命值'] === 'number') p['生命值'] = p['最大生命值'];
      if (typeof p['最大精力或法力'] === 'number') p['精力或法力'] = p['最大精力或法力'];
      let cleared = 0;
      if (isPlainObj(statObj['状态Buff'])) {
        for (const [bk, bv] of Object.entries(statObj['状态Buff'])) {
          if (isLongRestClearBuff(bk, bv)) { delete statObj['状态Buff'][bk]; cleared++; }
        }
      }
      let healedAllies = 0;
      if (isPlainObj(statObj['角色'])) {
        for (const [rk, rv] of Object.entries(statObj['角色'])) {
          if (!isAllyCamp(rv) || typeof rv !== 'string' || !RE_HP_PAIR.test(rv)) continue;
          let healedEntry = rv.replace(RE_HP_PAIR, 'HP:$2/$2');
          if (RE_ROLE_STATUS_RECOVERABLE.test(healedEntry)) healedEntry = healedEntry.replace(RE_ROLE_STATUS, '状态:休整完毕');
          statObj['角色'][rk] = healedEntry;
          if (touchedPaths instanceof Set) touchedPaths.add(`角色.${rk}`);
          if (restoredAllies instanceof Set) restoredAllies.add(rk);
          healedAllies++;
        }
      }
      return { mode: 'long', cleared, healedAllies };
    }
    const hasValidExplicitRoll = explicitRoll !== null && explicitRoll !== undefined
      && typeof explicitRoll !== 'boolean'
      && String(explicitRoll).trim() !== ''
      && Number.isFinite(Number(explicitRoll))
      && Number(explicitRoll) > 0;
    const parsedRoll = hasValidExplicitRoll
      ? Number(explicitRoll)
      : deterministicD6(`${seedKey}_${p['经验值']}_${p['生命值']}`);
    const hpHeal = Math.max(1, parsedRoll + conMod);
    let mpHeal = 0;
    if (typeof p['生命值'] === 'number') {
      const maxHp = typeof p['最大生命值'] === 'number' ? p['最大生命值'] : Infinity;
      p['生命值'] = Math.min(maxHp, p['生命值'] + hpHeal);
    }
    if (typeof p['精力或法力'] === 'number' && typeof p['最大精力或法力'] === 'number') {
      mpHeal = Math.max(1, Math.floor(p['最大精力或法力'] * 0.5));
      p['精力或法力'] = Math.min(p['最大精力或法力'], p['精力或法力'] + mpHeal);
    }
    return { mode: 'short', roll: parsedRoll, conMod, hpHeal, mpHeal };
  }

  function applyUpdateScript(baseData, scriptText, seedKey = '', outMeta = null, timeSync = null) {
    const clone = deepClone(baseData);
    const rootWhitelist = new Set(Object.keys(clone));
    const fixedContainerKeys = new Map();
    for (const root of FIXED_STRUCT_ROOTS) {
      if (isPlainObj(clone[root])) fixedContainerKeys.set(root, new Set(Object.keys(clone[root])));
    }
    const touchedPaths = new Set();
    const positiveItemCores = new Set();
    const loreEvents = [];
    const brokenVehicles = [];
    const restoredAllies = new Set();
    let preClearAllies = null;
    const hasActiveAbsorption = () => isPlainObj(clone['状态Buff']) && Object.entries(clone['状态Buff']).some(([bk, bv]) => isOuterShieldBuff(bk, bv) || isVehicleBuff(bk, bv));

    if (timeSync && isPlainObj(clone['环境'])) {
      if (timeSync.time && '时间' in clone['环境']) { clone['环境']['时间'] = timeSync.time; touchedPaths.add('环境.时间'); }
      if (timeSync.loc && '地点' in clone['环境']) { clone['环境']['地点'] = timeSync.loc; touchedPaths.add('环境.地点'); }
    }

    const capturePreClearAllies = () => {
      if (isPlainObj(clone['战斗']?.['友方']) && Object.keys(clone['战斗']['友方']).length > 0) {
        preClearAllies = deepClone(clone['战斗']['友方']);
      }
    };

    const resolveBaselineAlias = (allowedSet, targetKey) => {
      if (!allowedSet || !targetKey) return null;
      if (allowedSet.has(targetKey)) return targetKey;
      const reqBase = String(targetKey).replace(RE_TAG_BASELINE, '').trim();
      if (!reqBase) return null;
      const matches = [...allowedSet].filter(k => RE_TAG_BASELINE.test(k) && k.replace(RE_TAG_BASELINE, '').trim() === reqBase);
      return matches.length === 1 ? matches[0] : null;
    };

    const getParentAndKey = (obj, keys, allowFuzzy = false, strictNote = false) => {
      if (!keys.length || keys.some(k => FORBIDDEN_KEYS.has(k))) return null;
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        if (cur == null || typeof cur !== 'object') return null;
        cur = cur[keys[i]];
      }
      if (!isPlainObj(cur)) return null;
      let leafKey = keys[keys.length - 1];
      if (allowFuzzy && !Object.prototype.hasOwnProperty.call(cur, leafKey)) {
        const fuzzy = resolveFuzzyKey(cur, leafKey, { strictNote });
        if (fuzzy) leafKey = fuzzy;
      }
      return { parent: cur, key: leafKey, resolvedKeys: [...keys.slice(0, -1), leafKey] };
    };

    const getByPath = (obj, keys) => {
      let cur = obj;
      for (const k of keys) {
        if (cur == null || typeof cur !== 'object') return undefined;
        cur = cur[k];
      }
      return cur;
    };

    const setByPath = (obj, keys, val) => {
      if (!keys.length || keys.some(k => FORBIDDEN_KEYS.has(k))) return;
      if (CONFIG.strictRootKeys && rootWhitelist.size > 0 && !rootWhitelist.has(keys[0])) {
        notify('warn', `拦截未定义的顶层分类: ${keys.join('.')}`);
        return;
      }

      if (CONFIG.strictRootKeys && FIXED_STRUCT_ROOTS.has(keys[0])) {
        const allowed = fixedContainerKeys.get(keys[0]);
        if (keys.length === 1) {
          if (!isPlainObj(val)) { notify('warn', `拦截覆盖固定容器的非法操作: ${keys[0]}`); return; }
          if (allowed) {
            const merged = isPlainObj(obj[keys[0]]) ? { ...obj[keys[0]] } : {};
            for (const [pk, pv] of Object.entries(val)) {
              const mappedKey = keys[0] === '主角' ? (resolveBaselineAlias(allowed, pk) || pk) : pk;
              if (!allowed.has(mappedKey)) { notify('warn', `拦截固定容器未启用字段: ${keys[0]}.${pk}`); continue; }
              if (pv === null || pv === undefined) continue;
              let nextPv = pv;
              if (typeof merged[mappedKey] === 'number') {
                if (typeof nextPv === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(nextPv.trim())) nextPv = Number(nextPv.trim());
                if (typeof nextPv !== 'number' || Number.isNaN(nextPv) || !Number.isFinite(nextPv)) {
                  notify('warn', `拦截固定容器类型冲突（须为数字）: ${keys[0]}.${mappedKey}`); continue;
                }
              } else if (typeof merged[mappedKey] === 'string' && typeof nextPv === 'object') {
                notify('warn', `拦截固定容器类型冲突（须为文本）: ${keys[0]}.${mappedKey}`); continue;
              }
              if (JSON.stringify(merged[mappedKey]) !== JSON.stringify(nextPv)) {
                merged[mappedKey] = nextPv;
                touchedPaths.add(`${keys[0]}.${mappedKey}`);
              }
            }
            val = merged;
          }
        } else if (allowed) {
          let subKey = keys[1];
          if (keys[0] === '主角' && !allowed.has(subKey)) {
            const mapped = resolveBaselineAlias(allowed, subKey);
            if (mapped) { subKey = mapped; keys = [keys[0], subKey, ...keys.slice(2)]; }
          }
          if (!allowed.has(subKey)) { notify('warn', `拦截固定容器未启用字段: ${keys[0]}.${keys[1]}`); return; }
          if (keys.length === 2 && (val === null || val === undefined)) { notify('warn', `拦截清空固定容器字段: ${keys.join('.')}`); return; }
        }
      }

      if (keys.length === 1 && keys[0] === '战斗' && isPlainObj(val) && Object.keys(val).length === 0) capturePreClearAllies();
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        const k = keys[i];
        if (cur[k] === undefined || cur[k] === null) cur[k] = {};
        else if (typeof cur[k] !== 'object') return;
        cur = cur[k];
      }
      let lastKey = keys[keys.length - 1];
      const canFuzzySet = (keys.length === 2 && isOpenFlatRoot(keys[0])) ||
        (keys.length === 3 && keys[0] === '战斗' && (keys[1] === '敌方' || keys[1] === '友方'));
      if (canFuzzySet && !Object.prototype.hasOwnProperty.call(cur, lastKey)) {
        // C-D: 新增/覆写时双括号备注不同严禁模糊合并，防药水(回蓝)误吞进药水(回血)或新敌人覆盖旧敌人
        const fuzzy = resolveFuzzyKey(cur, lastKey, { strictNote: val !== null && val !== undefined });
        if (fuzzy) lastKey = fuzzy;
      }
      const resolvedPath = [...keys.slice(0, -1), lastKey].join('.');
      const target = cur[lastKey];

      if (keys.length === 2 && CONFIG.inventoryKeys.includes(keys[0])) {
        if (val === null || val === undefined) { touchedPaths.add(resolvedPath); delete cur[lastKey]; return; }
        if (typeof val === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(val.trim())) val = Number(val.trim());
        if (typeof val !== 'number' || Number.isNaN(val) || !Number.isFinite(val)) {
          notify('warn', `拦截道具非法值（数量须为有效数字）: ${resolvedPath}`); return;
        }
      }
      if (keys.length === 2 && keys[0] === '角色') {
        if (val === null || val === undefined) { touchedPaths.add(resolvedPath); delete cur[lastKey]; return; }
        if (typeof val !== 'string') { notify('warn', `拦截角色非法值（须为单行管道文本）: ${resolvedPath}`); return; }
      }
      if (keys.length === 3 && keys[0] === '战斗' && (keys[1] === '敌方' || keys[1] === '友方')) {
        if (val === null || val === undefined) { touchedPaths.add(resolvedPath); delete cur[lastKey]; return; }
        if (typeof val !== 'string') { notify('warn', `拦截战斗单位非法值（须为单行管道文本）: ${resolvedPath}`); return; }
      }
      if (keys.length === 1 && keys[0] === '战斗' && isPlainObj(val)) {
        const cleanCombat = { ...val };
        for (const side of ['敌方', '友方']) {
          if (!isPlainObj(cleanCombat[side])) continue;
          const cleanSide = {};
          for (const [uk, uv] of Object.entries(cleanCombat[side])) {
            if (typeof uv === 'string') cleanSide[uk] = uv;
            else notify('warn', `拦截战斗单位非法值（须为单行管道文本）: 战斗.${side}.${uk}`);
          }
          cleanCombat[side] = cleanSide;
        }
        val = cleanCombat;
      } else if (keys.length === 2 && keys[0] === '战斗' && (keys[1] === '敌方' || keys[1] === '友方') && isPlainObj(val)) {
        const cleanSide = {};
        for (const [uk, uv] of Object.entries(val)) {
          if (typeof uv === 'string') cleanSide[uk] = uv;
          else notify('warn', `拦截战斗单位非法值（须为单行管道文本）: 战斗.${keys[1]}.${uk}`);
        }
        val = cleanSide;
      }

      if (typeof val === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(val.trim()) && typeof target === 'number') val = Number(val.trim());
      if (CONFIG.strictRootKeys && FIXED_STRUCT_ROOTS.has(keys[0]) && keys.length === 2) {
        if (typeof target === 'number' && (typeof val !== 'number' || Number.isNaN(val) || !Number.isFinite(val))) {
          notify('warn', `拦截固定容器类型冲突（须为数字）: ${resolvedPath}`); return;
        }
        if (typeof target === 'string' && val !== null && typeof val === 'object') {
          notify('warn', `拦截固定容器类型冲突（须为文本）: ${resolvedPath}`); return;
        }
      }

      touchedPaths.add(resolvedPath);
      if (isPlainObj(target) && !isPlainObj(val)) {
        if (keys.length >= 2 && (val === null || val === undefined)) { delete cur[lastKey]; return; }
        notify('warn', `拦截覆盖对象结构的危险操作: ${keys.join('.')}`);
        return;
      }
      if (keys.length === 2 && keys[0] === '主角' && lastKey === '生命值' && typeof target === 'number' && typeof val === 'number' && val < target && hasActiveAbsorption()) {
        const dmgAmt = target - val;
        notify('warn', `检测到直接下调主角生命值(-${dmgAmt})，已自动转路由至 _.dmg(${dmgAmt})`);
        api.dmg(dmgAmt, false);
        return;
      }
      if (keys.length === 2 && CONFIG.inventoryKeys.includes(keys[0]) && typeof val === 'number') {
        if (val > (Number(target) || 0)) positiveItemCores.add(parseKeyMeta(lastKey).core);
      }
      cur[lastKey] = val;
    };

    const unsetByPath = (obj, keys) => {
      if (!keys.length || keys.some(k => FORBIDDEN_KEYS.has(k))) return;
      if (CONFIG.strictRootKeys && FIXED_STRUCT_ROOTS.has(keys[0])) { notify('warn', `拦截删除固定容器或其字段: ${keys.join('.')}`); return; }
      if (keys.length === 1 && keys[0] === '战斗') capturePreClearAllies();
      if (keys.length === 1 && rootWhitelist.has(keys[0])) {
        touchedPaths.add(keys[0]);
        if (isPlainObj(obj[keys[0]])) obj[keys[0]] = {};
        else if (Array.isArray(obj[keys[0]])) obj[keys[0]] = [];
        return;
      }
      const resolved = getParentAndKey(obj, keys, true);
      if (!resolved) return;
      touchedPaths.add(resolved.resolvedKeys.join('.'));
      delete resolved.parent[resolved.key];
    };

    const adjustNumber = (path, delta, sign) => {
      const keys = parsePath(path);
      const numDelta = Number(delta);
      if (!keys.length || Number.isNaN(numDelta)) return;
      const signedDelta = sign * numDelta;
      const resolved = getParentAndKey(clone, keys, true, signedDelta > 0);
      const effectiveKeys = resolved ? resolved.resolvedKeys : keys;
      const curVal = getByPath(clone, effectiveKeys);
      if (isPlainObj(curVal)) { notify('warn', `拦截对对象执行数值增减: ${effectiveKeys.join('.')}`); return; }
      if (effectiveKeys.length === 2 && CONFIG.inventoryKeys.includes(effectiveKeys[0]) && (signedDelta < 0) && curVal === undefined) {
        notify('warn', `拦截扣减未命中唯一道具: ${effectiveKeys.join('.')}`); return;
      }
      if (curVal !== undefined && curVal !== null && Number.isNaN(Number(curVal))) return;
      if (effectiveKeys.length === 2 && effectiveKeys[0] === '主角' && effectiveKeys[1] === '生命值' && signedDelta < 0 && hasActiveAbsorption()) {
        const dmgAmt = Math.abs(signedDelta);
        notify('warn', `检测到 _.add/sub 直扣主角生命值(-${dmgAmt})，已自动转路由至 _.dmg(${dmgAmt})`);
        api.dmg(dmgAmt, false);
        return;
      }
      setByPath(clone, effectiveKeys, (Number(curVal) || 0) + signedDelta);
    };

    const api = {
      set: (path, val) => setByPath(clone, parsePath(path), val),
      add: (path, delta) => adjustNumber(path, delta, 1),
      sub: (path, delta) => adjustNumber(path, delta, -1),
      unset: (path) => unsetByPath(clone, parsePath(path)),
      del: (path) => unsetByPath(clone, parsePath(path)),
      delete: (path) => unsetByPath(clone, parsePath(path)),
      remove: (path) => unsetByPath(clone, parsePath(path)),
      clear: (path) => {
        const keys = parsePath(path);
        if (!keys.length) return;
        if (CONFIG.strictRootKeys && FIXED_STRUCT_ROOTS.has(keys[0])) { notify('warn', `拦截清空固定容器: ${keys.join('.')}`); return; }
        if (keys.length === 1 && keys[0] === '战斗') capturePreClearAllies();
        const curVal = getByPath(clone, keys);
        if (Array.isArray(curVal)) setByPath(clone, keys, []);
        else if (isPlainObj(curVal)) setByPath(clone, keys, {});
      },
      dmg: (amount, bypassShield = false) => {
        let remain = Math.max(0, Number(amount) || 0);
        if (remain <= 0 || !isPlainObj(clone['主角'])) return;
        const skipShield = bypassShield === true || bypassShield === 'true' || bypassShield === '真伤';
        if (!skipShield && isPlainObj(clone['状态Buff'])) {
          const consumeLayer = (matcherFn, isVehicle = false) => {
            for (const [bk, bv] of Object.entries(clone['状态Buff'])) {
              if (remain <= 0) break;
              if (!matcherFn(bk, bv)) continue;
              if (typeof bv === 'number') {
                if (bv > remain) { clone['状态Buff'][bk] = bv - remain; remain = 0; }
                else { remain -= bv; delete clone['状态Buff'][bk]; if (isVehicle) brokenVehicles.push(bk); }
              } else {
                const s = String(bv);
                const parsedSh = parseShieldPoints(s);
                const sh = parsedSh ? parsedSh.value : NaN;
                if (!Number.isNaN(sh) && sh > 0) {
                  if (sh > remain) { clone['状态Buff'][bk] = replaceShieldPoints(s, parsedSh, sh - remain); remain = 0; }
                  else { remain -= sh; delete clone['状态Buff'][bk]; if (isVehicle) brokenVehicles.push(bk); }
                }
              }
            }
          };
          consumeLayer(isOuterShieldBuff, false);
          if (remain > 0) consumeLayer(isVehicleBuff, true);
        }
        if (remain > 0 && typeof clone['主角']['生命值'] === 'number') {
          touchedPaths.add('主角.生命值');
          clone['主角']['生命值'] = Math.max(0, clone['主角']['生命值'] - remain);
        }
      },
      heal: (amount) => {
        const amt = Math.max(0, Number(amount) || 0);
        if (amt <= 0 || !isPlainObj(clone['主角']) || typeof clone['主角']['生命值'] !== 'number') return;
        touchedPaths.add('主角.生命值');
        const maxHp = clone['主角']['最大生命值'];
        clone['主角']['生命值'] = (typeof maxHp === 'number' && Number.isFinite(maxHp))
          ? Math.min(maxHp, clone['主角']['生命值'] + amt)
          : (clone['主角']['生命值'] + amt);
      },
      rest: (mode = 'short', explicitRoll = null) => applyRestToStat(clone, mode, explicitRoll, seedKey, touchedPaths, restoredAllies),
      lore: (charName, eventText) => {
        const cn = String(charName || '').trim(), et = String(eventText || '').trim();
        if (cn && et) loreEvents.push({ name: cn, text: et });
      }
    };

    const { calls, skippedCount } = parseUpdateCalls(scriptText);
    for (const c of calls) {
      try {
        if (Object.prototype.hasOwnProperty.call(api, c.method)) api[c.method](...c.args);
        else if (customCommands.has(c.method)) {
          customCommands.get(c.method)({
            stat: clone, baseData, touchedPaths,
            setByPath: (path, val) => setByPath(clone, parsePath(path), val),
            getByPath: (path) => getByPath(clone, parsePath(path)),
            parsePath, notify, api
          }, ...c.args);
        }
      } catch (err) {
        console.warn('[SimpleMVU7.8.44-Core] 执行指令异常:', c.method, err);
      }
    }
    if (skippedCount > 0) notify('warn', `有 ${skippedCount} 条变量指令格式异常或非白名单语句已安全跳过`);
    if (outMeta && typeof outMeta === 'object') outMeta.loreEvents = loreEvents;
    if (brokenVehicles.length > 0 && isPlainObj(clone['主角'])) {
      const hasEquipSlot = '当前武器' in clone['主角'] || '当前防具' in clone['主角'];
      if (hasEquipSlot && !touchedPaths.has('主角.当前武器') && !touchedPaths.has('主角.当前防具')) {
        notify('warn', `载具/形态「${brokenVehicles.join('、')}」已爆毁，请确认是否需换回肉身装备`);
      }
    }
    return sanitizeData(clone, touchedPaths, baseData, positiveItemCores, preClearAllies, outMeta, restoredAllies);
  }

