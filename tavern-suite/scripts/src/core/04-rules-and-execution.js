  /* ==================== 3. 通用路径解析、中性清洗与指令执行器 ==================== */

  function parsePath(path) {
    if (Array.isArray(path)) {
      const arr = path.map(s => String(s ?? '').trim());
      if (arr.length === 0 || arr.length > 3 || arr.some(k => !k || FORBIDDEN_KEYS.has(k))) return [];
      return arr;
    }
    const str = String(path || '').trim();
    if (!str) return [];

    const keys = [];
    let buf = '';
    let depth = 0;
    let expectSegment = true;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (depth === 0 && ch === '[' && (str[i + 1] === '"' || str[i + 1] === "'")) {
        if (buf.trim()) {
          keys.push(buf.trim());
          buf = '';
        }
        const quote = str[i + 1];
        i += 2;
        let quoted = '';
        let closed = false;
        while (i < str.length) {
          if (str[i] === quote) { closed = true; break; }
          if (str[i] === '\\' && i + 1 < str.length) { quoted += str[i + 1]; i += 2; }
          else { quoted += str[i]; i++; }
        }
        if (!closed) return [];
        const qTrim = quoted.trim();
        if (!qTrim) return [];
        keys.push(qTrim);
        while (i < str.length && str[i] !== ']') i++;
        if (str[i] !== ']') return [];
        expectSegment = false;
        if (str[i + 1] === '.') { i++; expectSegment = true; }
        continue;
      }
      if (ch === '(' || ch === '（' || ch === '[' || ch === '【') { depth++; buf += ch; expectSegment = false; }
      else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') { depth = Math.max(0, depth - 1); buf += ch; }
      else if (ch === '.' && depth === 0) {
        if (i > 0 && /\d/.test(str[i - 1]) && i + 1 < str.length && /\d/.test(str[i + 1])) {
          buf += ch;
        } else {
          const seg = buf.trim();
          if (!seg) return [];
          keys.push(seg);
          buf = '';
          expectSegment = true;
        }
      } else {
        buf += ch;
        if (!/\s/.test(ch)) expectSegment = false;
      }
    }
    if (expectSegment) return [];
    if (buf.trim()) keys.push(buf.trim());
    if (keys.length === 0 || keys.length > 3 || keys.some(k => !k || FORBIDDEN_KEYS.has(k))) return [];
    return keys;
  }

  function stripForbiddenKeys(node) {
    if (!isPlainObj(node)) return;
    for (const k of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(k)) {
        delete node[k];
      } else if (isPlainObj(node[k])) {
        stripForbiddenKeys(node[k]);
      }
    }
  }

  function sanitizeData(data, touchedPaths = null, prevData = null, outMeta = null, isManualSave = false) {
    if (!isPlainObj(data)) return data;
    stripForbiddenKeys(data);
    if (customSanitizers.size > 0) {
      const hookCtx = {
        touchedPaths: touchedPaths || new Set(),
        prevData,
        outMeta,
        config: { ...CONFIG },
        isManualSave: Boolean(isManualSave),
        notify
      };
      for (const [sid, sfn] of customSanitizers.entries()) {
        try { sfn(data, hookCtx); } catch (err) { console.warn('[SimpleMVU7.8.44-Core] 自定义 Sanitizer 异常:', sid, err); }
      }
      stripForbiddenKeys(data);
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

  function computeTurnDelta(baseData, nextData) {
    if (!isPlainObj(baseData) || !isPlainObj(nextData)) return null;
    const numericDeltas = [];
    const added = [];
    const removed = [];
    const changed = [];

    const walk = (prevNode, nextNode, prefix) => {
      const keys = new Set([...Object.keys(prevNode || {}), ...Object.keys(nextNode || {})]);
      for (const k of keys) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        const p = prefix ? `${prefix}.${k}` : k;
        const hasP = isPlainObj(prevNode) && Object.prototype.hasOwnProperty.call(prevNode, k);
        const hasN = isPlainObj(nextNode) && Object.prototype.hasOwnProperty.call(nextNode, k);
        const pv = hasP ? prevNode[k] : undefined;
        const nv = hasN ? nextNode[k] : undefined;
        if (isPlainObj(pv) && isPlainObj(nv)) {
          walk(pv, nv, p);
          continue;
        }
        if (!hasP && hasN) {
          added.push(p);
          if (typeof nv === 'number' && Number.isFinite(nv)) {
            numericDeltas.push({ path: p, from: 0, to: nv, delta: nv });
          }
          continue;
        }
        if (hasP && !hasN) {
          removed.push(p);
          if (typeof pv === 'number' && Number.isFinite(pv)) {
            numericDeltas.push({ path: p, from: pv, to: 0, delta: -pv });
          }
          continue;
        }
        if (typeof pv === 'number' && typeof nv === 'number' && Number.isFinite(pv) && Number.isFinite(nv)) {
          if (nv !== pv) numericDeltas.push({ path: p, from: pv, to: nv, delta: nv - pv });
          continue;
        }
        if (JSON.stringify(pv) !== JSON.stringify(nv)) {
          changed.push({ path: p, from: pv, to: nv });
        }
      }
    };
    walk(baseData, nextData, '');

    const changeCount = numericDeltas.length + added.length + removed.length + changed.length;
    if (changeCount === 0) return null;
    return { mode: 'delta', numericDeltas, added, removed, changed, changeCount };
  }

  function applyUpdateScript(baseData, scriptText, _seedKey = '', outMeta = null, timeSync = null) {
    const clone = deepClone(isPlainObj(baseData) ? baseData : {});
    const touchedPaths = new Set();
    const loreEvents = [];

    if (timeSync) {
      const envRoot = isPlainObj(clone['环境']) ? '环境' : (isPlainObj(clone['世界']) ? '世界' : null);
      if (envRoot) {
        if (timeSync.time && '时间' in clone[envRoot]) {
          clone[envRoot]['时间'] = timeSync.time;
          touchedPaths.add(`${envRoot}.时间`);
        }
        if (timeSync.loc && '地点' in clone[envRoot]) {
          clone[envRoot]['地点'] = timeSync.loc;
          touchedPaths.add(`${envRoot}.地点`);
        }
      }
    }

    const getByPath = (obj, keys) => {
      let cur = obj;
      for (const k of keys) {
        if (cur == null || typeof cur !== 'object') return undefined;
        cur = cur[k];
      }
      return cur;
    };

    const setByPath = (obj, keys, val) => {
      if (!keys.length || keys.length > 3 || keys.some(k => !k || FORBIDDEN_KEYS.has(k))) return;
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        const k = keys[i];
        if (cur[k] === undefined || cur[k] === null) cur[k] = {};
        else if (!isPlainObj(cur[k])) return;
        cur = cur[k];
      }
      const lastKey = keys[keys.length - 1];
      const target = cur[lastKey];
      if (typeof val === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(val.trim()) && typeof target === 'number') {
        val = Number(val.trim());
      }
      if (isPlainObj(target) && !isPlainObj(val)) {
        if (keys.length >= 2 && (val === null || val === undefined)) {
          touchedPaths.add(keys.join('.'));
          delete cur[lastKey];
          return;
        }
        notify('warn', `拦截覆盖对象结构的危险操作: ${keys.join('.')}`);
        return;
      }
      touchedPaths.add(keys.join('.'));
      cur[lastKey] = val;
    };

    const unsetByPath = (obj, keys) => {
      if (!keys.length || keys.length > 3 || keys.some(k => !k || FORBIDDEN_KEYS.has(k))) return;
      if (keys.length === 1) {
        if (Object.prototype.hasOwnProperty.call(obj, keys[0])) {
          touchedPaths.add(keys[0]);
          delete obj[keys[0]];
        }
        return;
      }
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!isPlainObj(cur)) return;
        cur = cur[keys[i]];
      }
      if (!isPlainObj(cur)) return;
      const leafKey = keys[keys.length - 1];
      if (Object.prototype.hasOwnProperty.call(cur, leafKey)) {
        touchedPaths.add(keys.join('.'));
        delete cur[leafKey];
      }
    };

    const adjustNumber = (path, delta, sign) => {
      const keys = parsePath(path);
      const numDelta = Number(delta);
      if (!keys.length || keys.length > 3 || !Number.isFinite(numDelta)) return;
      const curVal = getByPath(clone, keys);
      if (isPlainObj(curVal)) {
        notify('warn', `拦截对对象执行数值增减: ${keys.join('.')}`);
        return;
      }
      if (curVal !== undefined && curVal !== null && Number.isNaN(Number(curVal))) return;
      setByPath(clone, keys, (Number(curVal) || 0) + sign * numDelta);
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
        const curVal = getByPath(clone, keys);
        if (Array.isArray(curVal)) setByPath(clone, keys, []);
        else if (isPlainObj(curVal)) setByPath(clone, keys, {});
      },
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
    return sanitizeData(clone, touchedPaths, baseData, outMeta);
  }

