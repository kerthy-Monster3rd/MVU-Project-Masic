  /* ==================== 4. 5 槽位语义提示词编排器 ==================== */

  async function buildCompilerMessages(floorId, opts = {}) {
    const wbScan = opts.wbScan || await scanWorldbooksReadOnly();
    const prevStat = opts.prevStat !== undefined
      ? opts.prevStat
      : (floorId > 0 ? await getPrevAiStat(floorId) : null);

    let sceneText = '';
    let userInputText = '';
    const recentChunks = [];
    const lookback = Math.max(0, Math.min(3, Math.floor(Number(CFG.lookbackTurns) || 0)));

    try {
      const targetMsgs = await getChatMessages(floorId);
      sceneText = cleanSceneForCompiler(targetMsgs?.[0]?.message || '');
    } catch (_) {}

    if (floorId > 0) {
      try {
        const prevMsgs = await getChatMessages(floorId - 1);
        if (prevMsgs?.[0]?.role === 'user') {
          userInputText = String(prevMsgs[0].message || '').trim().slice(0, 1200);
        }
      } catch (_) {}

      if (lookback > 0) {
        const ctx = getSTContext();
        let collectedAi = 0;
        for (let i = floorId - 1; i >= 1 && collectedAi < lookback; i--) {
          if (i === floorId - 1 && ctx?.chat?.[i]?.is_user) continue;
          try {
            const m = await getChatMessages(i);
            const obj = m?.[0];
            if (!obj) continue;
            if (obj.role === 'user') {
              const txt = String(obj.message || '').trim().slice(0, 400);
              if (txt) recentChunks.unshift(`[L${i} 用户] ${txt}`);
            } else {
              const txt = cleanSceneForCompiler(obj.message || '').slice(0, 900);
              if (txt) {
                recentChunks.unshift(`[L${i} 演出] ${txt}`);
                collectedAi++;
              }
            }
          } catch (_) {}
        }
      }
    }

    const customBySlot = (slotKey) => (CFG.customPrompts || [])
      .filter(p => p && p.enabled && p.slot === slotKey && String(p.content || '').trim());

    const messages = [];
    const pushRoleMsg = (role, content) => {
      const text = String(content || '').trim();
      if (!text) return;
      if (messages.length > 0 && messages[messages.length - 1].role === role) {
        messages[messages.length - 1].content += `\n\n${text}`;
      } else {
        messages.push({ role, content: text });
      }
    };

    // 槽位 1：前置工程化宪章（System 头部·静态缓存）
    for (const cp of customBySlot('slot1_head')) pushRoleMsg(cp.role || 'system', cp.content);
    pushRoleMsg('system', CFG.charterPrompt || DEFAULT_CHARTER_PROMPT);

    // 自动世界书 DSL 法典占位（System 中段·静态缓存）
    let dslSourceTag = 'NONE';
    if (CFG.autoLoadWbDsl && wbScan.dslBlocks.length > 0) {
      dslSourceTag = wbScan.matchedDomains.join('+');
      for (const blk of wbScan.dslBlocks) pushRoleMsg('system', blk.content);
    } else if (CFG.useFallbackDsl) {
      dslSourceTag = 'FALLBACK';
      pushRoleMsg('system', FALLBACK_DSL_PROMPT);
    }

    // 槽位 2：规则补丁 + 小白额外叮嘱（System 尾部·静态缓存）
    if (CFG.enableAnomalyPatch && String(CFG.anomalyPatchPrompt || '').trim()) {
      pushRoleMsg('system', CFG.anomalyPatchPrompt);
    }
    if (String(CFG.extraNote || '').trim()) {
      pushRoleMsg('system', `<user_custom_compiler_note>\n${String(CFG.extraNote).trim()}\n</user_custom_compiler_note>`);
    }
    for (const cp of customBySlot('slot2_after_dsl')) pushRoleMsg(cp.role || 'system', cp.content);

    // 槽位 3：动态差分帧（User 上半区）
    for (const cp of customBySlot('slot3_before_scene')) pushRoleMsg(cp.role || 'user', cp.content);

    const userParts = [];
    userParts.push(`<prev_stat_json>\n${prevStat ? JSON.stringify(prevStat) : '{}'}\n</prev_stat_json>`);
    if (recentChunks.length > 0) {
      userParts.push(`<recent_context turns="${lookback}">\n${recentChunks.join('\n')}\n</recent_context>`);
    }
    if (userInputText) {
      userParts.push(`<user_input>\n${userInputText}\n</user_input>`);
    }
    userParts.push(`<scene_output floor="${floorId}">\n${sceneText || '（本楼正文为空）'}\n</scene_output>`);

    const hintText = String(opts.overrideHint || '').trim();
    if (hintText) {
      userParts.push(`<override_hint priority="HIGHEST">\n用户已明确指定本轮人工纠偏指令，必须优先执行并覆盖正文模糊处：\n${hintText}\n</override_hint>`);
    }
    pushRoleMsg('user', userParts.join('\n\n'));

    // 槽位 4：贴脸尾锚（User 绝对末尾·等价主 API 深度 0）
    if (String(CFG.tailLockPrompt || '').trim()) {
      pushRoleMsg('user', CFG.tailLockPrompt);
    }
    for (const cp of customBySlot('slot4_tail')) pushRoleMsg(cp.role || 'user', cp.content);

    if (opts.repairFeedback) {
      pushRoleMsg('user', `<syntax_repair_feedback>\n你上一次的输出被词法检查器拦截，失败原因：${opts.repairFeedback}。\n请勿解释，不要道歉，严格修正语法后仅重新输出干净的 <UpdateVariable>...</UpdateVariable>。\n</syntax_repair_feedback>`);
    }

    if (CFG.enablePrefill) {
      messages.push({ role: 'assistant', content: '<UpdateVariable>\n' });
    }

    return { messages, wbScan, dslSourceTag, prevStat, sceneText };
  }

  /* ==================== 5. 独立三通道请求层 (SubApiTransport) ==================== */

  function normalizeOpenAiEndpoint(rawUrl) {
    let u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v1$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function diagnoseNetworkError(err, mode) {
    const msg = String(err?.message || err || '');
    if (err?.name === 'AbortError' || /abort|cancel/i.test(msg)) return '请求已中止或超时';
    if (/failed to fetch|networkerror|load failed|cors/i.test(msg)) {
      return mode === 'direct_fetch'
        ? '疑似手机浏览器跨域(CORS)拦截或地址不可达，建议切至「酒馆后端转发」模式'
        : '网络连接失败，请检查接口地址与网络状态';
    }
    if (/401|403/.test(msg)) return 'API Key 无效、无权限或余额不足 (401/403)';
    if (/404/.test(msg)) return '接口路径或模型名不存在 (404)，请核对地址末尾是否含 /v1 及模型拼写';
    if (/429/.test(msg)) return '触发接口频率限制或额度耗尽 (429)';
    if (/50\d|52\d/.test(msg)) return '上游 API 服务端暂时异常 (5xx)';
    return msg || '未知请求异常';
  }

  async function callSubApiRaw(messages, signal = null) {
    saveConfig(true);
    const mode = CFG.channelMode || 'tavern_proxy';
    const temp = Math.max(0, Math.min(1, Number(CFG.temperature) || 0));
    const maxTok = Math.max(128, Math.min(8192, Math.floor(Number(CFG.maxTokens) || 1024)));
    const timeoutMs = Math.max(8, Math.min(180, Number(CFG.timeoutSec) || 35)) * 1000;

    if (mode === 'direct_fetch') {
      const endpoint = normalizeOpenAiEndpoint(CFG.apiUrl);
      if (!endpoint) throw new Error('请先填写副 API 接口地址');
      if (!String(CFG.model || '').trim()) throw new Error('请先填写副 API 模型名称');
      const localCtrl = new AbortController();
      const onOuterAbort = () => localCtrl.abort('cancelled');
      if (signal) {
        if (signal.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
        signal.addEventListener('abort', onOuterAbort, { once: true });
      }
      const timer = setTimeout(() => localCtrl.abort('timeout'), timeoutMs);
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (String(CFG.apiKey || '').trim()) headers.Authorization = `Bearer ${String(CFG.apiKey).trim()}`;
        const resp = await hostWin.fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: String(CFG.model).trim(),
            messages,
            temperature: temp,
            max_tokens: maxTok,
            stream: false
          }),
          signal: localCtrl.signal
        });
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          throw new Error(`HTTP ${resp.status} ${errTxt.slice(0, 140)}`);
        }
        const data = await resp.json();
        const content = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '';
        return { text: String(content || ''), modelLabel: String(CFG.model).trim() };
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onOuterAbort);
      }
    }

    if (typeof generateRaw !== 'function') {
      throw new Error('未检测到酒馆助手 generateRaw 接口，请升级酒馆助手或切换至「浏览器直连」模式');
    }

    const genOpts = {
      ordered_prompts: messages.map(m => ({ role: m.role, content: m.content })),
      should_stream: false,
      max_chat_history: 0
    };
    if (mode === 'tavern_proxy') {
      const cleanBase = String(CFG.apiUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      if (!cleanBase) throw new Error('请先填写副 API 接口地址');
      if (!String(CFG.model || '').trim()) throw new Error('请先填写副 API 模型名称');
      genOpts.custom_api = {
        apiurl: cleanBase,
        key: String(CFG.apiKey || '').trim(),
        model: String(CFG.model).trim(),
        source: normalizeApiSource(CFG.apiSource),
        max_tokens: maxTok,
        temperature: temp
      };
    }

    selfGenCount += 1;
    let timeoutTimer = null;
    try {
      const raceTasks = [Promise.resolve(generateRaw(genOpts))];
      raceTasks.push(new Promise((_, rej) => {
        timeoutTimer = setTimeout(() => rej(Object.assign(new Error('请求超时'), { name: 'AbortError' })), timeoutMs);
      }));
      if (signal) {
        raceTasks.push(new Promise((_, rej) => {
          if (signal.aborted) rej(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          else signal.addEventListener('abort', () => rej(Object.assign(new Error('Aborted'), { name: 'AbortError' })), { once: true });
        }));
      }
      const rawOut = await Promise.race(raceTasks);
      const outText = typeof rawOut === 'string' ? rawOut : String(rawOut?.text ?? rawOut?.content ?? '');
      return {
        text: outText,
        modelLabel: mode === 'tavern_proxy' ? String(CFG.model).trim() : '酒馆当前预设'
      };
    } finally {
      clearTimeout(timeoutTimer);
      setTimeout(() => { selfGenCount = Math.max(0, selfGenCount - 1); }, 350);
    }
  }

  /* ==================== 6. 语句级确定性词法预检器 (Pre-Write Guard) ==================== */

  function resolveAllowedMethods() {
    const merged = new Set(BUILTIN_ALLOWED_METHODS);
    try {
      const dynamicList = hostWin.__MVU_CORE__?.getAllowedMethods?.();
      if (Array.isArray(dynamicList)) {
        for (const m of dynamicList) {
          if (typeof m === 'string' && m.trim()) merged.add(m.trim());
        }
      }
    } catch (_) {}
    return merged;
  }

  function isQuotedStringArg(raw) {
    const s = String(raw || '').trim();
    if (s.length < 2) return false;
    const first = s[0], last = s[s.length - 1];
    return (first === "'" && last === "'") ||
      (first === '"' && last === '"') ||
      (first === '`' && last === '`') ||
      (first === '“' && last === '”') ||
      (first === '‘' && last === '’');
  }

  function isNumericExprArg(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    // 允许整数/小数及合法四则算式（与 Core 递归下降解析器完全同构）
    if (!/^[+\-*/().\d\s]+$/.test(s)) return false;
    return /\d/.test(s);
  }

  function isValidSetValueArg(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    if (isQuotedStringArg(s) || isNumericExprArg(s)) return true;
    if (/^(?:true|false|null|undefined)$/.test(s)) return true;
    return (s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'));
  }

  function splitTopLevelArgs(argStr) {
    const src = String(argStr || '');
    const len = src.length;
    const args = [];
    let cur = '';
    let pDepth = 0, bDepth = 0, kDepth = 0;
    let inQuote = '';

    for (let i = 0; i < len; i++) {
      const ch = src[i];
      if (inQuote) {
        cur += ch;
        if (ch === '\\' && i + 1 < len) { cur += src[++i]; continue; }
        const closeQ = inQuote === '“' ? '”' : (inQuote === '‘' ? '’' : inQuote);
        if (ch === closeQ) {
          if (inQuote === "'") {
            let look = i + 1;
            while (look < len && (src[look] === ' ' || src[look] === '\t' || src[look] === '\n' || src[look] === '\r')) look++;
            const nxt = look < len ? src[look] : '';
            if (!(look >= len || ',，)]）}:：;；/'.includes(nxt))) continue;
          }
          inQuote = '';
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`' || ch === '“' || ch === '‘') {
        inQuote = ch; cur += ch; continue;
      }
      if (ch === '(' || ch === '（') pDepth++;
      else if (ch === ')' || ch === '）') { pDepth--; if (pDepth < 0) return { ok: false, reason: '参数圆括号不匹配' }; }
      else if (ch === '{') bDepth++;
      else if (ch === '}') { bDepth--; if (bDepth < 0) return { ok: false, reason: '参数花括号不匹配' }; }
      else if (ch === '[') kDepth++;
      else if (ch === ']') { kDepth--; if (kDepth < 0) return { ok: false, reason: '参数方括号不匹配' }; }
      else if ((ch === ',' || ch === '，') && pDepth === 0 && bDepth === 0 && kDepth === 0) {
        const trimmed = cur.trim();
        if (!trimmed) return { ok: false, reason: '存在空参数或多余逗号' };
        args.push(trimmed);
        cur = '';
        continue;
      }
      cur += ch;
    }
    if (inQuote) return { ok: false, reason: '参数存在未闭合字符串引号' };
    if (pDepth !== 0 || bDepth !== 0 || kDepth !== 0) return { ok: false, reason: '参数对象/数组/括号未闭合' };
    const tail = cur.trim();
    if (tail) args.push(tail);
    return { ok: true, args };
  }

  function validateMethodArgs(method, args) {
    if (!Array.isArray(args) || args.length === 0) {
      return `方法 _.${method}() 缺少必要参数`;
    }
    if (method === 'set') {
      if (args.length !== 2) return `方法 _.set 须为 2 个参数 (路径, 值)，当前为 ${args.length} 个`;
      if (!isQuotedStringArg(args[0])) return `_.set 第 1 参数路径须用单引号包裹: ${args[0].slice(0, 24)}`;
      if (!isValidSetValueArg(args[1])) return `_.set 第 2 参数值须为单引号文本、数字、布尔/null 或对象/数组字面量: ${args[1].slice(0, 24)}`;
      return null;
    }
    if (method === 'add' || method === 'sub') {
      if (args.length !== 2) return `方法 _.${method} 须为 2 个参数 (路径, 数值)，当前为 ${args.length} 个`;
      if (!isQuotedStringArg(args[0])) return `_.${method} 第 1 参数路径须用单引号包裹`;
      if (!isNumericExprArg(args[1])) return `_.${method} 第 2 参数须为纯数字或算式（禁止携带单位文字）: ${args[1].slice(0, 24)}`;
      return null;
    }
    if (method === 'unset' || method === 'del' || method === 'delete' || method === 'remove' || method === 'clear') {
      if (args.length !== 1) return `方法 _.${method} 须为 1 个路径参数`;
      if (!isQuotedStringArg(args[0])) return `_.${method} 路径须用单引号包裹`;
      return null;
    }
    if (method === 'dmg') {
      if (args.length < 1 || args.length > 2) return `方法 _.dmg 须为 1~2 个参数`;
      if (!isNumericExprArg(args[0])) return `_.dmg 伤害值须为纯数字: ${args[0].slice(0, 20)}`;
      if (args.length === 2 && !/^(?:true|false|['"`](?:true|false|真伤)['"`])$/i.test(args[1])) {
        return `_.dmg 第 2 参数仅允许 true/false 或 '真伤'`;
      }
      return null;
    }
    if (method === 'heal') {
      if (args.length !== 1 || !isNumericExprArg(args[0])) return `_.heal 须为 1 个纯数字参数`;
      return null;
    }
    if (method === 'rest') {
      if (args.length < 1 || args.length > 2) return `_.rest 须为 1~2 个参数`;
      if (!isQuotedStringArg(args[0])) return `_.rest 第 1 参数须为 'short' 或 'long'`;
      if (args.length === 2 && !isNumericExprArg(args[1])) return `_.rest 第 2 参数 d6 点数须为纯数字`;
      return null;
    }
    if (method === 'lore') {
      if (args.length !== 2 || !isQuotedStringArg(args[0]) || !isQuotedStringArg(args[1])) {
        return `_.lore 须为 2 个单引号文本参数 ('纯姓名', '经历')`;
      }
      return null;
    }
    return null;
  }

  // 完整支持单行多语句、多行美化对象 _.set('战斗', { ... })、转义字符串、括号配平与方法白名单校验
  function scanCallStatements(src) {
    const len = src.length;
    let pos = 0;
    const statements = [];
    const allowedMethods = resolveAllowedMethods();

    const skipWsAndComments = () => {
      while (pos < len) {
        const ch = src[pos];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ';' || ch === '；') { pos++; continue; }
        if (ch === '/' && src[pos + 1] === '/') {
          pos += 2;
          while (pos < len && src[pos] !== '\n') pos++;
          continue;
        }
        if (ch === '/' && src[pos + 1] === '*') {
          pos += 2;
          while (pos + 1 < len && !(src[pos] === '*' && src[pos + 1] === '/')) pos++;
          pos = Math.min(len, pos + 2);
          continue;
        }
        break;
      }
    };

    while (pos < len) {
      skipWsAndComments();
      if (pos >= len) break;
      const start = pos;
      if (src[pos] !== '_') {
        return { ok: false, reason: `包含非法非指令文本: ${src.slice(start, start + 36)}` };
      }
      pos++;
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
      if (src[pos] !== '.') {
        return { ok: false, reason: `语句格式错误，缺少点号: ${src.slice(start, start + 36)}` };
      }
      pos++;
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
      const mStart = pos;
      while (pos < len && (pos === mStart ? /[a-zA-Z]/.test(src[pos]) : /[a-zA-Z0-9_]/.test(src[pos]))) pos++;
      const method = src.slice(mStart, pos);
      if (!method) return { ok: false, reason: `缺少方法名: ${src.slice(start, start + 36)}` };
      if (!allowedMethods.has(method)) {
        return { ok: false, reason: `使用了不在白名单内的非法方法 _.${method}()（仅允许 set/add/unset/dmg/heal/rest/lore 等标准指令）` };
      }
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t' || src[pos] === '\n' || src[pos] === '\r')) pos++;
      if (src[pos] !== '(' && src[pos] !== '（') {
        return { ok: false, reason: `方法 _.${method} 缺少左括号` };
      }
      pos++;
      const argStart = pos;
      let depth = 1;
      let inQuote = '';
      while (pos < len && depth > 0) {
        const ch = src[pos];
        if (inQuote) {
          if (ch === '\\') { pos += 2; continue; }
          const closeQ = inQuote === '“' ? '”' : (inQuote === '‘' ? '’' : inQuote);
          if (ch === closeQ) {
            if (inQuote === "'") {
              let look = pos + 1;
              while (look < len && (src[look] === ' ' || src[look] === '\t' || src[look] === '\n' || src[look] === '\r')) look++;
              const nxt = look < len ? src[look] : '';
              if (!(look >= len || ',，)]）}:：;；/'.includes(nxt))) { pos++; continue; }
            }
            inQuote = '';
          }
          pos++;
          continue;
        }
        if (ch === "'" || ch === '"' || ch === '`' || ch === '“' || ch === '‘') { inQuote = ch; pos++; continue; }
        if (ch === '(' || ch === '（') depth++;
        else if (ch === ')' || ch === '）') depth--;
        pos++;
      }
      if (inQuote) return { ok: false, reason: `方法 _.${method} 内存在未闭合字符串引号` };
      if (depth !== 0) return { ok: false, reason: `方法 _.${method} 括号未闭合` };

      const rawArgsStr = src.slice(argStart, pos - 1);
      const parsedArgs = splitTopLevelArgs(rawArgsStr);
      if (!parsedArgs.ok) return { ok: false, reason: `方法 _.${method} ${parsedArgs.reason}` };
      const argErr = validateMethodArgs(method, parsedArgs.args);
      if (argErr) return { ok: false, reason: argErr };

      const stmt = src.slice(start, pos).trim();
      if (/[<>]/.test(stmt)) {
        return { ok: false, reason: `指令内含非法尖括号 (< 或 >): ${stmt.slice(0, 48)}` };
      }
      statements.push(stmt.replace(/\r?\n\s*/g, ' '));
    }
    return { ok: true, statements };
  }

  function sanitizeAndValidateOutput(rawResponse, usedPrefill = false) {
    let txt = String(rawResponse || '').trim();
    if (usedPrefill && !/<UpdateVariable/i.test(txt)) {
      txt = `<UpdateVariable>\n${txt}`;
      if (!/<\/UpdateVariable\s*>/i.test(txt)) txt += '\n</UpdateVariable>';
    }
    txt = txt.replace(RE_THINK_TAG, '').trim();
    txt = txt.replace(/^```(?:[a-z][a-z0-9+-]*)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let inner = null;
    RE_UPDATE_CLOSED.lastIndex = 0;
    const closedMatches = [...txt.matchAll(RE_UPDATE_CLOSED)];
    if (closedMatches.length > 0) {
      inner = String(closedMatches[closedMatches.length - 1][1] || '').trim();
    } else {
      RE_UPDATE_OPEN.lastIndex = 0;
      const openM = txt.match(RE_UPDATE_OPEN);
      if (openM) {
        inner = txt.slice(txt.indexOf(openM[0]) + openM[0].length).replace(/<\/UpdateVariable\s*>/gi, '').trim();
      } else if (/_\s*\.\s*[a-zA-Z][a-zA-Z0-9_]*\s*[（(]/.test(txt)) {
        inner = txt;
      }
    }

    if (inner === null) {
      return { ok: false, reason: '未检测到 <UpdateVariable> 标签或任何合法 _.xxx() 指令' };
    }

    inner = inner
      .replace(/^```(?:[a-z][a-z0-9+-]*)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    if (!inner) {
      return { ok: true, inner: '', block: '<UpdateVariable></UpdateVariable>', callCount: 0 };
    }

    const scanned = scanCallStatements(inner);
    if (!scanned.ok) return { ok: false, reason: scanned.reason };
    if (scanned.statements.length === 0) {
      return { ok: true, inner: '', block: '<UpdateVariable></UpdateVariable>', callCount: 0 };
    }

    const finalInner = scanned.statements.join('\n');
    if (typeof hostWin.__MVU_CORE__?.validateUpdateScript === 'function') {
      try {
        const coreCheck = hostWin.__MVU_CORE__.validateUpdateScript(finalInner);
        if (coreCheck && coreCheck.ok === false) {
          return { ok: false, reason: `核心词法预检未通过：${coreCheck.reason || '语法格式异常'}` };
        }
      } catch (_) {}
    }
    return {
      ok: true,
      inner: finalInner,
      block: `<UpdateVariable>\n${finalInner}\n</UpdateVariable>`,
      callCount: scanned.statements.length
    };
  }

  /* ==================== 7. 源码回写 + 核心落盘可靠握手 ==================== */

  async function writeBackAndSettle(floorId, blockText, fence, expectedToken, opts = {}) {
    if (!isSessionAlive(expectedToken) || getChatScopeKey() !== fence.scopeKey) {
      return { ok: false, reason: '对话已切换，已丢弃过期编译结果' };
    }
    if (getSwipeIdSync(floorId) !== fence.swipeId) {
      return { ok: false, reason: `第 ${floorId} 楼已切换重抽分支，已丢弃过期编译结果` };
    }
    const latestMsgs = await getChatMessages(floorId);
    const curMsgObj = latestMsgs?.[0];
    if (!curMsgObj || curMsgObj.role === 'user') {
      return { ok: false, reason: `第 ${floorId} 楼已不存在或已变更为用户楼` };
    }
    if (computeCleanBodyHash(curMsgObj.message) !== fence.cleanBodyHash) {
      return { ok: false, reason: `第 ${floorId} 楼正文在编译期间已被修改，已中止覆盖` };
    }

    const cleanBase = stripUpdateBlocks(curMsgObj.message);
    const nextMessage = cleanBase ? `${cleanBase}\n\n${blockText}` : blockText;
    const expectedSig = computeExpectedSrcSig(nextMessage);

    if (typeof setChatMessages !== 'function') {
      return { ok: false, reason: '缺少酒馆助手 setChatMessages 写入接口' };
    }

    // 若批量模式且核心引擎暴露了单楼原子批处理入口，直接走 O(N) 无级联路径
    const useCoreBatchApi = Boolean(opts.batchMode && typeof hostWin.__MVU_CORE__?.processBatchFloor === 'function');

    let wakeResolve = null;
    let coreUnsub = null;
    if (!useCoreBatchApi && typeof hostWin.__MVU_CORE__?.on === 'function') {
      coreUnsub = hostWin.__MVU_CORE__.on('stat_updated', () => {
        if (typeof wakeResolve === 'function') {
          const fn = wakeResolve;
          wakeResolve = null;
          fn();
        }
      });
    }

    try {
      await Promise.resolve(setChatMessages(
        [{ message_id: floorId, message: nextMessage }],
        { refresh: useCoreBatchApi ? 'none' : 'affected' }
      ));

      if (!isSessionAlive(expectedToken)) return { ok: false, reason: '会话已切换' };

      if (useCoreBatchApi) {
        const okBatch = await Promise.resolve(hostWin.__MVU_CORE__.processBatchFloor(floorId));
        return { ok: true, settled: Boolean(okBatch), expectedSig, usedBatchApi: true };
      }

      await sleep(140);
      if (!isSessionAlive(expectedToken)) return { ok: false, reason: '会话已切换' };

      const checkSettled = async () => {
        try {
          const v = await getVariables({ type: 'message', message_id: floorId });
          return v && v.__mvu_src_sig === expectedSig;
        } catch (_) { return false; }
      };

      let settled = await checkSettled();
      if (!settled && typeof eventEmit === 'function' && typeof tavern_events !== 'undefined' && tavern_events.MESSAGE_EDITED) {
        try { await Promise.resolve(eventEmit(tavern_events.MESSAGE_EDITED, floorId)); } catch (_) {}
      }

      // 动态放宽历史楼层/批量重编握手上限，兼容 Core 向后级联重算耗时
      const remainAi = countRemainingAiFloorsSync(floorId);
      const timeoutMs = 3000 + Math.min(25000, remainAi * 260);
      const deadline = Date.now() + timeoutMs;

      while (!settled && Date.now() < deadline) {
        if (!isSessionAlive(expectedToken)) return { ok: false, reason: '会话已切换' };
        await Promise.race([
          sleep(140),
          new Promise(res => { wakeResolve = res; })
        ]);
        wakeResolve = null;
        settled = await checkSettled();
      }

      return { ok: true, settled, expectedSig };
    } finally {
      if (typeof coreUnsub === 'function') { try { coreUnsub(); } catch (_) {} }
    }
  }

  /* ==================== 8. 单楼编译、补漏、区间重编与清理 ==================== */

  function showDryRunConfirmDialog(floorId, blockText, dslSourceTag) {
    return new Promise((resolve) => {
      if (!ensureMounted()) { resolve({ accepted: true, block: blockText }); return; }
      const mask = el('div', 'sub-dry-mask');
      const card = el('div', 'sub-dry-card');
      const head = el('div', 'sub-dry-head', `🧪 预演确认（可原地微调）· 第 ${floorId} 楼 · 法典: ${dslSourceTag}`);
      const tip = el('div', 'sub-note', '核对下方指令无误后点击写入；若发现数值小偏差可直接修改，点击确认时会自动二次词法校验。');
      const ta = el('textarea', 'ta sub-dry-ta');
      ta.value = blockText;
      const errBox = el('div', 'sub-note err-txt', '');
      errBox.style.display = 'none';

      const row = el('div', 'row');
      const bOk = el('button', 'btn gold', '✓ 确认写入并结算');
      const bNo = el('button', 'btn red', '✕ 丢弃本次结果');
      bOk.type = 'button'; bNo.type = 'button';

      let settled = false;
      const done = (ans) => {
        if (settled) return;
        settled = true;
        if (activeDryRunCancel === cancelFn) activeDryRunCancel = null;
        mask.remove();
        resolve(ans);
      };
      const cancelFn = () => done({ accepted: false, block: '' });
      activeDryRunCancel = cancelFn;

      bOk.addEventListener('click', () => {
        const checked = sanitizeAndValidateOutput(ta.value, false);
        if (!checked.ok) {
          errBox.textContent = `⚠ 语法校验未通过：${checked.reason}`;
          errBox.style.display = 'block';
          return;
        }
        errBox.style.display = 'none';
        done({ accepted: true, block: checked.block, callCount: checked.callCount });
      });
      bNo.addEventListener('click', () => done({ accepted: false, block: '' }));

      row.append(bOk, bNo);
      card.append(head, tip, ta, errBox, row);
      mask.appendChild(card);
      extShadow.appendChild(mask);
      applyViewportRect(mask);
    });
  }

  async function waitPrevAiStatWithColdStartPoll(floorId, myToken) {
    let info = await findPrevAiStatInfo(floorId);
    if (info.prunedHit || info.stat || floorId > 2) return info;
    const maxPolls = hostWin.__MVU_CORE__ ? 6 : 1;
    for (let i = 0; i < maxPolls; i++) {
      await sleep(250);
      if (!isSessionAlive(myToken)) return { stat: null, prunedHit: false, prunedFloor: -1 };
      info = await findPrevAiStatInfo(floorId);
      if (info.prunedHit || info.stat) return info;
    }
    return { stat: null, prunedHit: false, prunedFloor: -1 };
  }

  async function isChatPurgedAsync(myToken = sessionToken) {
    if (isChatPurgedSync()) return true;
    if (typeof getVariables === 'function') {
      try {
        const cv = await getVariables({ type: 'chat' });
        if (!isSessionAlive(myToken)) return false;
        if (cv && cv.__mvu_purged_v7 === true) return true;
      } catch (_) {}
    }
    return false;
  }

  async function compileFloorCore(floorId, opts = {}) {
    const myToken = opts.token ?? sessionToken;
    const manual = Boolean(opts.manual);
    const forceOverwrite = Boolean(opts.forceOverwrite);
    const overrideHint = String(opts.overrideHint || '').trim();
    const skipDryRun = Boolean(opts.skipDryRun);
    const batchMode = Boolean(opts.batchMode);

    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
    if (typeof floorId !== 'number' || floorId <= 0) {
      if (manual) notify('warn', '开场白（第 0 楼）不支持副 API 编译，请选中第 1 楼及之后的 AI 楼层');
      return { ok: false, skipped: true };
    }

    const msgs = await getChatMessages(floorId);
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
    const msgObj = msgs?.[0];
    if (!msgObj || msgObj.role === 'user') {
      if (manual) notify('warn', `第 ${floorId} 楼不是 AI 消息，已跳过`);
      return { ok: false, skipped: true };
    }

    if (!forceOverwrite && hasUpdateBlock(msgObj.message)) {
      return { ok: true, skipped: true, reason: 'already_has_tag' };
    }

    if (await isChatPurgedAsync(myToken)) {
      if (manual && !batchMode) {
        notify('warn', '本局账本已清空停机，请先到「⚙️ 总控」选择模式重新启用后再编译');
      }
      return { ok: false, skipped: true, reason: 'chat_purged' };
    }
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };

    const wbScan = opts.wbScan || await scanWorldbooksReadOnly();
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };

    const prevInfo = await waitPrevAiStatWithColdStartPoll(floorId, myToken);
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
    if (prevInfo.prunedHit) {
      const prunedMsg = `前驱第 ${prevInfo.prunedFloor} 楼旧存档已被瘦身清理，已拦截编译第 ${floorId} 楼（防穿透误读开场白）`;
      if (manual && !batchMode) notify('warn', prunedMsg);
      if (!opts.silentPill) showStatusPill(`⚠ 第 ${floorId} 楼前驱已瘦身清理，无法重编`, 'err', 3200);
      return { ok: false, skipped: !manual, reason: 'pruned_hit', error: prunedMsg };
    }
    const prevStat = prevInfo.stat;

    if (!manual && CFG.silentOnNonMvu && !prevStat && !wbScan.hasDslCore) {
      return { ok: false, skipped: true, reason: 'non_mvu' };
    }

    if (!prevStat && wbScan.hasWbApi && !wbScan.hasInitVar && Boolean(hostWin.__MVU_CORE__)) {
      const uninitMsg = '本对话尚未启用状态账本，已拦截副 API 编译以防白烧费用；请先点「◈ 菜单」选择冒险/剧情模式';
      if (manual && !batchMode) notify('warn', uninitMsg);
      if (!opts.silentPill && (manual || !warnedUninitForSession)) {
        warnedUninitForSession = true;
        showStatusPill('⚠ 未启用状态账本，点此去「⚙️ 总控」开局', 'err', 4200, () => {
          if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') hostWin.__MVU_CORE__.openTerminal('console');
          else openModal('main');
        });
      }
      return { ok: false, skipped: !manual, reason: 'uninitialized_core', error: uninitMsg };
    }
    if (prevStat) warnedUninitForSession = false;

    const fence = {
      scopeKey: getChatScopeKey(),
      msgId: floorId,
      swipeId: getSwipeIdSync(floorId),
      cleanBodyHash: computeCleanBodyHash(msgObj.message)
    };

    const tStart = Date.now();
    inFlightCount += 1;
    syncPausedChip();
    showStatusPill(`⚡ 副AI正在结算第 ${floorId} 楼账本…`, 'working', 0, () => openModal('main'));

    const ctrl = new AbortController();
    activeAbortCtrl = ctrl;

    try {
      let validation = null;
      let modelLabel = CFG.model || '副API';
      let dslSourceTag = 'NONE';
      let lastErrMsg = '';

      for (let attempt = 0; attempt < 2; attempt++) {
        if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
        const built = await buildCompilerMessages(floorId, {
          wbScan,
          prevStat,
          overrideHint,
          repairFeedback: attempt === 1 ? lastErrMsg : ''
        });
        dslSourceTag = built.dslSourceTag;
        let res;
        try {
          res = await callSubApiRaw(built.messages, ctrl.signal);
        } catch (netErr) {
          lastErrMsg = diagnoseNetworkError(netErr, CFG.channelMode);
          const rawErrMsg = String(netErr?.message || netErr || '');
          const isNonRetryable = netErr?.name === 'AbortError'
            || /请先填写副 API|未检测到酒馆助手 generateRaw|HTTP\s*(?:400|401|403|404)\b|(?:^|[^\d])(?:401|403|404)(?:[^\d]|$)|unauthorized|forbidden|invalid api key|incorrect api key/i.test(rawErrMsg);
          if (isNonRetryable || attempt === 1) throw new Error(lastErrMsg);
          showStatusPill(`⚡ 第 ${floorId} 楼网络波动，正在自动重试…`, 'working', 0, () => openModal('main'));
          await sleep(600);
          continue;
        }
        modelLabel = res.modelLabel || modelLabel;
        const checked = sanitizeAndValidateOutput(res.text, CFG.enablePrefill);
        if (checked.ok) {
          validation = checked;
          break;
        }
        lastErrMsg = checked.reason;
        if (attempt === 0) {
          showStatusPill(`⚡ 第 ${floorId} 楼格式异常，正在自愈重编…`, 'working', 0, () => openModal('main'));
        }
      }

      if (!validation || !validation.ok) {
        throw new Error(`词法校验未通过：${lastErrMsg}`);
      }

      if (!isSessionAlive(myToken)) return { ok: false, skipped: true };

      let finalBlock = validation.block;
      let finalCallCount = validation.callCount;
      if (CFG.dryRunConfirm && !skipDryRun) {
        hideStatusPill();
        const dryRes = await showDryRunConfirmDialog(floorId, validation.block, dslSourceTag);
        if (!dryRes?.accepted) {
          notify('info', `已丢弃第 ${floorId} 楼预演结果`);
          return { ok: false, skipped: true, reason: 'dry_run_discarded' };
        }
        finalBlock = dryRes.block;
        if (typeof dryRes.callCount === 'number') finalCallCount = dryRes.callCount;
      }

      const writeRes = await writeBackAndSettle(floorId, finalBlock, fence, myToken, { batchMode });
      if (!writeRes.ok) {
        throw new Error(writeRes.reason);
      }

      const settled = writeRes.settled !== false;
      if (settled && overrideHint && manual && opts.clearHintOnSuccess) {
        uiOverrideHint = '';
      }

      const elapsedMs = Date.now() - tStart;
      pushBlackboxLog({
        floorId,
        ok: settled,
        elapsedMs,
        model: modelLabel,
        dsl: dslSourceTag,
        calls: finalCallCount,
        script: settled
          ? finalBlock
          : `${finalBlock}\n\n/* ⚠ 标签已写回正文，但核心引擎未确认落盘（请检查核心是否启用、超时或本局未初始化） */`
      });

      if (!opts.silentPill) {
        if (settled) {
          showStatusPill(`✓ 第 ${floorId} 楼账本已更新 (${(elapsedMs / 1000).toFixed(1)}s)`, 'ok', 2000);
        } else {
          showStatusPill(`⚠ 第 ${floorId} 楼标签已写入，但核心未完成落盘`, 'err', 3800, () => openModal('logs'));
        }
      }
      if (!settled && manual && !batchMode) {
        notify('warn', `第 ${floorId} 楼 <UpdateVariable> 已写回，但核心引擎未确认落盘（请检查核心状态或总控初始化）`);
      }
      if (modalOpen && uiActiveSection === 'ops') {
        getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => {});
      }
      return {
        ok: settled,
        settled,
        floorId,
        elapsedMs,
        calls: finalCallCount,
        usedBatchApi: Boolean(writeRes.usedBatchApi),
        reason: settled ? undefined : 'unsettled'
      };
    } catch (err) {
      const msg = String(err?.message || err || '未知错误');
      const isCancelled = /已中止|已切换|已丢弃|Aborted/i.test(msg);
      if (!isCancelled) {
        pushBlackboxLog({
          floorId,
          ok: false,
          elapsedMs: Date.now() - tStart,
          model: CFG.model || '副API',
          dsl: wbScan.matchedDomains.join('+') || 'NONE',
          calls: 0,
          script: `错误: ${msg}`
        });
        showStatusPill(`⚠ 第 ${floorId} 楼记账失败（点此重试）`, 'err', 0, () => {
          enqueueCompile(() => compileFloorCore(floorId, { manual: true, forceOverwrite: true, token: sessionToken }));
        });
        if (manual) notify('error', `第 ${floorId} 楼编译失败: ${msg}`);
      } else {
        hideStatusPill();
      }
      return { ok: false, error: msg };
    } finally {
      if (activeAbortCtrl === ctrl) activeAbortCtrl = null;
      inFlightCount = Math.max(0, inFlightCount - 1);
      syncPausedChip();
    }
  }

  async function runBatchCompile(floorIds, modeLabel, forceOverwrite = false) {
    if (batchRunning) { notify('warn', '已有批量编译任务正在进行'); return; }
    if (!Array.isArray(floorIds) || floorIds.length === 0) {
      notify('info', '没有需要处理的 AI 楼层');
      return;
    }
    const myToken = sessionToken;
    batchRunning = true;
    batchAbortFlag = false;
    if (modalOpen) renderModal();
    if (await isChatPurgedAsync(myToken)) {
      batchRunning = false;
      batchAbortFlag = false;
      notify('warn', '本局账本已清空停机，请先到「⚙️ 总控」选择模式重新启用后再执行批量任务');
      if (modalOpen) renderModal();
      return;
    }
    let doneCount = 0;
    let failCount = 0;
    let usedCoreBatch = false;
    let lastSettledBatchFloor = -1;
    let abortedByPurge = false;
    let abortedByUninit = false;
    const wbScan = await scanWorldbooksReadOnly();
    const ctxRef = getSTContext();
    const hasCoreBatchFn = typeof hostWin.__MVU_CORE__?.processBatchFloor === 'function';
    try {
      for (let i = 0; i < floorIds.length; i++) {
        if (batchAbortFlag || !isSessionAlive(myToken)) break;
        const fid = floorIds[i];
        // 非连续补漏存在间隔 AI 楼层时，先以 O(N) processBatchFloor 推平间隔楼基线，杜绝跨洞读取过期旧 stat_data
        if (usedCoreBatch && hasCoreBatchFn && lastSettledBatchFloor >= 0 && fid > lastSettledBatchFloor + 1) {
          for (let gapFid = lastSettledBatchFloor + 1; gapFid < fid; gapFid++) {
            if (batchAbortFlag || !isSessionAlive(myToken)) break;
            if (ctxRef && Array.isArray(ctxRef.chat)) {
              if (!ctxRef.chat[gapFid] || ctxRef.chat[gapFid].is_user) continue;
            } else {
              try {
                const gm = await getChatMessages(gapFid);
                if (!gm?.[0] || gm[0].role === 'user') continue;
              } catch (_) { continue; }
            }
            const gapOk = await Promise.resolve(hostWin.__MVU_CORE__.processBatchFloor(gapFid));
            if (gapOk) lastSettledBatchFloor = gapFid;
            else break;
          }
          if (batchAbortFlag || !isSessionAlive(myToken)) break;
        }
        showStatusPill(`⚡ ${modeLabel} (${i + 1}/${floorIds.length}) · 第 ${fid} 楼…`, 'working', 0, () => openModal('ops'));
        const res = await compileFloorCore(fid, {
          token: myToken,
          manual: true,
          forceOverwrite,
          skipDryRun: true,
          silentPill: true,
          batchMode: true,
          wbScan
        });
        if (res.reason === 'chat_purged') {
          abortedByPurge = true;
          break;
        }
        if (res.reason === 'uninitialized_core') {
          abortedByUninit = true;
          break;
        }
        if (res.usedBatchApi) {
          usedCoreBatch = true;
          if (res.ok && res.settled !== false) lastSettledBatchFloor = fid;
        }
        if (res.ok && !res.skipped && res.settled !== false) doneCount++;
        else if (!res.ok && !res.skipped) failCount++;
      }
      if (usedCoreBatch && isSessionAlive(myToken) && typeof hostWin.__MVU_CORE__?.finalizeBatchSync === 'function') {
        try { await Promise.resolve(hostWin.__MVU_CORE__.finalizeBatchSync()); } catch (_) {}
      }
      if (doneCount > 0 && isSessionAlive(myToken)) {
        try { hostWin.__MVU_RENDER__?.refresh?.(); } catch (_) {}
      }
      if (abortedByPurge) {
        hideStatusPill();
        notify('warn', '本局账本已清空停机，请先到「⚙️ 总控」选择模式重新启用后再执行批量任务');
      } else if (abortedByUninit) {
        hideStatusPill();
        notify('warn', '本对话尚未启用状态账本，已中止批量任务防白烧副 API 费用；请先到「⚙️ 总控」选择冒险/剧情模式');
      } else if (batchAbortFlag) {
        showStatusPill(`⏹ ${modeLabel}已中止（已完成 ${doneCount} 楼）`, 'ok', 2400);
      } else {
        showStatusPill(`${failCount ? '⚠' : '✓'} ${modeLabel}完成：成功 ${doneCount} 楼${failCount ? `，失败/未落盘 ${failCount} 楼` : ''}`, failCount ? 'err' : 'ok', 3200);
        notify(failCount ? 'warn' : 'success', `${modeLabel}完成：成功 ${doneCount} 楼${failCount ? `，失败/未落盘 ${failCount} 楼` : ''}`);
      }
    } finally {
      batchRunning = false;
      batchAbortFlag = false;
      if (modalOpen) {
        getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => renderModal());
      }
    }
  }

  async function backfillMissingFloors(recentLimit = 20) {
    const aiFloors = await getAiFloorList(recentLimit);
    const missing = [];
    for (const fid of aiFloors.slice().reverse()) {
      try {
        const m = await getChatMessages(fid);
        if (m?.[0] && m[0].role !== 'user' && !hasUpdateBlock(m[0].message)) {
          missing.push(fid);
        }
      } catch (_) {}
    }
    if (missing.length === 0) {
      notify('info', `最近 ${recentLimit} 个 AI 楼层均已有变量标签，无需补漏`);
      return;
    }
    return enqueueCompile(() => runBatchCompile(missing, '一键补漏', false));
  }

  async function recompileRangeFrom(startFloor) {
    const aiFloors = await getAiFloorList(120);
    const targets = aiFloors.filter(f => f >= startFloor).sort((a, b) => a - b);
    if (targets.length === 0) { notify('warn', '选定区间内无 AI 楼层'); return; }
    return enqueueCompile(() => runBatchCompile(targets, '区间重编', true));
  }

  async function withdrawFloorVariables(floorId) {
    if (typeof floorId !== 'number' || floorId <= 0) return notify('warn', '请选择有效 AI 楼层');
    if (typeof setChatMessages !== 'function') return notify('error', '缺少 setChatMessages 接口');
    const msgs = await getChatMessages(floorId);
    const raw = msgs?.[0]?.message || '';
    if (!hasUpdateBlock(raw)) {
      notify('info', `第 ${floorId} 楼正文已不含 <UpdateVariable> 标签`);
      return;
    }
    const cleaned = stripUpdateBlocks(raw);
    await Promise.resolve(setChatMessages([{ message_id: floorId, message: cleaned }], { refresh: 'affected' }));
    if (typeof eventEmit === 'function' && typeof tavern_events !== 'undefined' && tavern_events.MESSAGE_EDITED) {
      try { await Promise.resolve(eventEmit(tavern_events.MESSAGE_EDITED, floorId)); } catch (_) {}
    }
    notify('success', `已撤回第 ${floorId} 楼变量标签，核心引擎已同步回退状态`);
    if (modalOpen && uiActiveSection === 'ops') {
      getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => {});
    }
  }

  async function stripBodyTagsAll(fromFloor = 0, opts = {}) {
    if (typeof setChatMessages !== 'function') { notify('error', '缺少 setChatMessages 接口'); return 0; }
    const silentPill = Boolean(opts?.silentPill);
    const latest = await getLatestFloorId();
    const updates = [];
    const ctx = getSTContext();
    const startFloor = Math.max(0, fromFloor);
    let lastPillTs = 0;
    if (!silentPill && latest >= startFloor) {
      showStatusPill(`🧹 正在扫描正文变量标签 (0/${latest - startFloor + 1})…`, 'working', 0);
    }
    try {
      for (let i = startFloor; i <= latest; i++) {
        if (i > 0 && ctx?.chat?.[i]?.is_user) continue;
        if (!silentPill && (Date.now() - lastPillTs > 180)) {
          lastPillTs = Date.now();
          showStatusPill(`🧹 正在扫描正文变量标签 (${i - startFloor + 1}/${latest - startFloor + 1})…`, 'working', 0);
        }
        // 优先内存预筛跳过无 <UpdateVariable 标签的楼层，加速百层长局清理
        const syncMes = ctx?.chat?.[i]?.mes;
        if (typeof syncMes === 'string' && syncMes.length > 0 && !/<UpdateVariable/i.test(syncMes)) continue;
        try {
          const m = await getChatMessages(i);
          const obj = m?.[0];
          if (!obj || (i > 0 && obj.role === 'user')) continue;
          if (hasUpdateBlock(obj.message)) {
            updates.push({ message_id: i, message: stripUpdateBlocks(obj.message) });
          }
        } catch (_) {}
      }
      if (updates.length === 0) {
        if (!silentPill) hideStatusPill();
        notify('info', '未检测到可清理的 <UpdateVariable> 标签');
        return 0;
      }
      if (!silentPill) showStatusPill(`🧹 正在写回 ${updates.length} 个楼层正文…`, 'working', 0);
      await Promise.resolve(setChatMessages(updates, { refresh: 'all' }));
      if (!silentPill) showStatusPill(`✓ 已剥离 ${updates.length} 处正文标签`, 'ok', 2200);
      notify('success', `已清理 ${updates.length} 个楼层正文中的 <UpdateVariable> 标签（剧情文字零损）`);
      if (modalOpen && uiActiveSection === 'ops') {
        getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => {});
      }
      return updates.length;
    } catch (err) {
      if (!silentPill) hideStatusPill();
      notify('error', `剥离正文标签失败: ${err.message}`);
      return 0;
    }
  }

  async function purgeChatMvuState({ alsoAtlas = false, alsoStripTags = false } = {}) {
    abortInFlight('purge');
    const myToken = sessionToken;
    let cleanedFloors = 0;
    const latest = await getLatestFloorId();
    const ctx = getSTContext();
    let lastPillTs = 0;
    showStatusPill(`🗑 正在清空本局账本 (0/${Math.max(1, latest + 1)})…`, 'working', 0);

    try {
      for (let i = 0; i <= latest; i++) {
        if (!isSessionAlive(myToken)) { hideStatusPill(); return; }
        if (i > 0 && ctx?.chat?.[i]?.is_user) continue;
        if (Date.now() - lastPillTs > 180) {
          lastPillTs = Date.now();
          showStatusPill(`🗑 正在清空本局账本 (${i + 1}/${latest + 1})…`, 'working', 0);
        }
        // 同步预筛内存楼层变量，跳过未写入任何 MVU 键的楼层，免除百层无效异步 I/O
        const msgRef = ctx?.chat?.[i];
        if (msgRef && Array.isArray(msgRef.variables)) {
          const sw = typeof msgRef.swipe_id === 'number' ? msgRef.swipe_id : 0;
          const syncV = msgRef.variables[sw];
          if (syncV === undefined || syncV === null || (isPlainObj(syncV) && !MVU_MSG_VAR_KEYS.some(k => k in syncV))) {
            continue;
          }
        }
        try {
          const v = await getVariables({ type: 'message', message_id: i });
          if (!isPlainObj(v)) continue;
          const hasAny = MVU_MSG_VAR_KEYS.some(k => k in v);
          if (!hasAny) continue;
          const next = { ...v };
          for (const k of MVU_MSG_VAR_KEYS) delete next[k];
          await Promise.resolve(replaceVariables(next, { type: 'message', message_id: i }));
          cleanedFloors++;
        } catch (_) {}
      }

      try { await hostWin.__MVU_CORE__?.patchChatVars?.({}); } catch (_) {}
      const chatDelKeys = alsoAtlas ? [...MVU_CHAT_VAR_KEYS, ...MVU_ATLAS_CHAT_VAR_KEYS] : MVU_CHAT_VAR_KEYS;
      try {
        if (typeof updateVariablesWith === 'function') {
          await Promise.resolve(updateVariablesWith((vars) => {
            const next = isPlainObj(vars) ? { ...vars } : {};
            for (const k of chatDelKeys) delete next[k];
            return next;
          }, { type: 'chat' }));
        } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
          const cv = (await getVariables({ type: 'chat' })) || {};
          const next = { ...cv };
          for (const k of chatDelKeys) delete next[k];
          await Promise.resolve(replaceVariables(next, { type: 'chat' }));
        }
        if (isPlainObj(ctx?.chatMetadata?.variables)) {
          for (const k of chatDelKeys) delete ctx.chatMetadata.variables[k];
        }
      } catch (_) {}

      if (alsoAtlas) {
        showStatusPill('🗑 正在同步清空本局地图与角色志…', 'working', 0);
        if (typeof hostWin.__MVU_MAP_ATLAS__?.clearCurrentScope === 'function') {
          try { await Promise.resolve(hostWin.__MVU_MAP_ATLAS__.clearCurrentScope({ syncWb: true })); } catch (_) {}
        } else {
          try { hostWin.__MVU_MAP_ATLAS__?.pruneGhost?.(0, true, 'all', true); } catch (_) {}
          try { await Promise.resolve(hostWin.__MVU_MAP_ATLAS__?.syncWorldbook?.(false, true)); } catch (_) {}
          try {
            const scope = getChatScopeKey();
            hostWin.localStorage.removeItem(`SIMPLE_MVU_V5_ATLAS_${scope}`);
            hostWin.localStorage.removeItem(`SIMPLE_MVU_V5_ROSTER_${scope}`);
          } catch (_) {}
        }
      }

      let strippedTags = 0;
      if (alsoStripTags) {
        showStatusPill('🧹 正在剥离全对话正文变量标签…', 'working', 0);
        strippedTags = await stripBodyTagsAll(0, { silentPill: true });
      }

      // 联动核心重置内存缓存并落盘本局停机墓碑 __mvu_purged_v7，彻底杜绝下轮自动复活
      if (typeof hostWin.__MVU_CORE__?.resetChatSession === 'function') {
        try { await Promise.resolve(hostWin.__MVU_CORE__.resetChatSession({ removeChatInitVar: true, markPurged: true })); } catch (_) {}
      } else {
        try {
          if (typeof updateVariablesWith === 'function') {
            await Promise.resolve(updateVariablesWith((vars) => ({ ...(isPlainObj(vars) ? vars : {}), __mvu_purged_v7: true }), { type: 'chat' }));
          } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
            const cv = (await getVariables({ type: 'chat' })) || {};
            await Promise.resolve(replaceVariables({ ...cv, __mvu_purged_v7: true }, { type: 'chat' }));
          }
          if (isPlainObj(ctx?.chatMetadata?.variables)) ctx.chatMetadata.variables.__mvu_purged_v7 = true;
        } catch (_) {}
        try { hostWin.__MVU_CORE__?.emit?.('stat_updated', { floorId: null, ts: Date.now() }); } catch (_) {}
      }

      try { hostWin.__MVU_RENDER__?.refresh?.(); } catch (_) {}
      showStatusPill(`✓ 已清空本局账本（${cleanedFloors}楼）`, 'ok', 2600);
      notify('success', `已清空本局账本（清理 ${cleanedFloors} 楼状态${alsoAtlas ? '、已同步清空图志' : ''}${alsoStripTags ? `、剥离 ${strippedTags} 处正文标签` : ''}；如需重启请至总控选模式启用）`);
    } catch (err) {
      hideStatusPill();
      notify('error', `清空账本失败: ${err.message}`);
    }
  }

