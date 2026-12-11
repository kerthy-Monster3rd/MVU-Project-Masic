  /* ==================== 7. 插件注册表 + 可逆安全纯文本正则（带深度保护） ==================== */
  const RULE_REGISTRY = new Map();
  RULE_REGISTRY.set('builtin_hud', { id: 'builtin_hud', mode: 'slot', slotClass: 'mvu-tag-hud', render: renderHudCard });
  RULE_REGISTRY.set('builtin_fight', { id: 'builtin_fight', mode: 'slot', slotClass: 'mvu-tag-fight', render: renderFightCard });
  RULE_REGISTRY.set('builtin_char', { id: 'builtin_char', mode: 'slot', slotClass: 'mvu-tag-character', render: renderCharCard });
  function registerRule(rule) {
    if (!rule || !rule.id) return () => {};
    const id = String(rule.id);
    RULE_REGISTRY.set(id, rule);
    scheduleScanAll(20, true);
    return () => {
      if (RULE_REGISTRY.get(id) === rule) {
        RULE_REGISTRY.delete(id);
        hostDoc.querySelectorAll('#chat .mvu-re-host').forEach(h => {
          if (h.dataset.ruleId === id) {
            if (h.shadowRoot) destroyStagesIn(h.shadowRoot);
            h.remove();
          }
        });
        scheduleScanAll(20, true);
      }
    };
  }

  function syncReversibleTextRegexes(mesText, crSig, depth, floorId = -1) {
    const maxCrDepth = Number(PREFS.customRegexMaxDepth) || 0;
    const outOfRange = maxCrDepth > 0 && depth >= maxCrDepth;
    const hasConfiguredRules = PREFS.enableCustomRegex && CUSTOM_RULES.some(r => r && r.enabled && r.pattern);
    // R-B: 无启用自定义正则或超深度且未挂载过替换节点时直接早退，免去百层 .textContent 拼接与 DOM 查询
    if ((outOfRange || !hasConfiguredRules) && mesText.dataset.mvuCrActive !== '1' && !mesText.dataset.mvuCrSig) {
      return;
    }
    const fVer = `${globalTextVer}_${(typeof floorId === 'number' && floorId >= 0) ? (floorTextVer.get(floorId) || 0) : 0}`;
    const effSig = outOfRange ? `SKIP_DEEP|${fVer}` : `${crSig}|${fVer}`;
    const curTextLen = String(mesText.textContent.length);
    const hasStamp = Boolean(mesText.querySelector('.mvu-cr-stamp'));
    // R-1: 校验楼层版本号、落盘文本长度与内部 DOM 印记，防酒馆局部重绘清空内层节点后漏重跑
    if (hasStamp && mesText.dataset.mvuCrSig === effSig && mesText.dataset.mvuCrPostLen === curTextLen) return;

    const oldNodes = mesText.querySelectorAll('.mvu-cr-node[data-orig-text]');
    if (oldNodes.length > 0) {
      oldNodes.forEach(sp => sp.replaceWith(hostDoc.createTextNode(sp.dataset.origText)));
      mesText.normalize();
    }
    if (outOfRange || !hasConfiguredRules) {
      mesText.querySelectorAll('.mvu-cr-stamp').forEach(el => el.remove());
      delete mesText.dataset.mvuCrActive;
      delete mesText.dataset.mvuCrSig;
      delete mesText.dataset.mvuCrPostLen;
      return;
    }
    const ensureCrStamp = () => {
      if (!mesText.querySelector('.mvu-cr-stamp')) {
        const st = hostDoc.createElement('span');
        st.className = 'mvu-cr-stamp';
        st.hidden = true;
        mesText.appendChild(st);
      }
    };

    // R-F: 自定义正则防卡死熔断阀（防灾难回溯/空串死循环锁死移动端浏览器）
    const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
    const tripRule = (rule, reason) => {
      if (!rule || !rule.enabled) return;
      rule.enabled = false;
      saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES);
      const label = rule.name || String(rule.pattern || '').slice(0, 20) || '未命名规则';
      const msg = `自定义正则「${label}」触发防卡死熔断（${reason}），已自动关闭`;
      console.warn('[MVU-Render]', msg);
      const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
      if (t && typeof t.warning === 'function') t.warning(`MVU-Render: ${msg}`);
      if (consoleOpen) renderConsoleUI();
    };

    const activeRegexes = [];
    for (const rule of CUSTOM_RULES) {
      if (!rule.enabled || !rule.pattern) continue;
      if (String(rule.pattern).length > 500) {
        tripRule(rule, '表达式过长');
        continue;
      }
      try {
        const rawFlags = String(rule.flags || 'g');
        const safeFlags = rawFlags.includes('g') ? rawFlags : `${rawFlags}g`;
        activeRegexes.push({ rule, re: new RegExp(rule.pattern, safeFlags), rep: rule.replace || '', totalMs: 0, tripped: false });
      } catch (_) {}
    }
    if (activeRegexes.length === 0) {
      ensureCrStamp();
      delete mesText.dataset.mvuCrActive;
      mesText.dataset.mvuCrSig = effSig;
      mesText.dataset.mvuCrPostLen = String(mesText.textContent.length);
      return;
    }

    const walker = hostDoc.createTreeWalker(mesText, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p || p.closest('.mvu-slot, .custom-mvu-slot, .mvu-re-host, .mvu-cr-node, .mvu-cr-stamp, code, pre, script, style')) return NodeFilter.FILTER_REJECT;
        return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    const targets = [];
    let cur;
    while ((cur = walker.nextNode())) targets.push(cur);
    let replacedAny = false;
    let trippedAny = false;
    for (const textNode of targets) {
      const orig = textNode.nodeValue;
      let nextStr = orig, changed = false;
      for (const item of activeRegexes) {
        if (item.tripped) continue;
        const t0 = nowMs();
        item.re.lastIndex = 0;
        const matched = item.re.test(nextStr);
        let candidate = nextStr;
        if (matched) {
          item.re.lastIndex = 0;
          candidate = nextStr.replace(item.re, item.rep);
        }
        const dt = nowMs() - t0;
        item.totalMs += dt;
        const maxSafeLen = Math.max(nextStr.length * 4, nextStr.length + 1024);
        if (dt > 50 || item.totalMs > 120) {
          item.tripped = true;
          trippedAny = true;
          tripRule(item.rule, `耗时 ${Math.round(Math.max(dt, item.totalMs))}ms 超限`);
          continue;
        }
        if (matched && candidate.length > maxSafeLen) {
          item.tripped = true;
          trippedAny = true;
          tripRule(item.rule, '替换结果异常膨胀');
          continue;
        }
        if (matched && candidate !== nextStr) {
          nextStr = candidate;
          changed = true;
        }
      }
      if (!changed) continue;
      replacedAny = true;
      const span = hostDoc.createElement('span');
      span.className = 'mvu-cr-node';
      span.dataset.origText = orig;
      span.textContent = nextStr;
      textNode.parentNode?.replaceChild(span, textNode);
    }
    if (trippedAny) {
      delete mesText.dataset.mvuCrSig;
      scheduleScanAll(80, true);
    }
    if (replacedAny) mesText.dataset.mvuCrActive = '1';
    else delete mesText.dataset.mvuCrActive;
    if (!trippedAny) {
      ensureCrStamp();
      mesText.dataset.mvuCrSig = effSig;
      mesText.dataset.mvuCrPostLen = String(mesText.textContent.length);
    }
  }

  /* ==================== 8. 幂等扫描调度器（流式零闪烁保护 + 百层原文正则缓存） ==================== */
  // 按开关动态隐藏槽位：关闭战报或角色卡渲染时立即恢复原生降级 <pre>，杜绝正文内容蒸发
  function injectGlobalHideCSS() {
    const themeKey = THEMES[PREFS.theme] ? PREFS.theme : 'hd2d';
    const hostVars = (THEMES[themeKey] || THEMES.hd2d).hostVars || '';
    const hideSig = `${themeKey}|${PREFS.enableFight ? 1 : 0}|${PREFS.enableCharacter ? 1 : 0}`;
    let st = hostDoc.getElementById(GLOBAL_STYLE_ID);
    if (st && st.dataset.mvuHideSig === hideSig) return;
    if (!st) {
      st = hostDoc.createElement('style');
      st.id = GLOBAL_STYLE_ID;
      hostDoc.head.appendChild(st);
    }
    st.dataset.mvuHideSig = hideSig;
    const hiddenSelectors = ['.mvu-slot.mvu-tag-hud', '.custom-mvu-slot.custom-mvu-tag-hud'];
    if (PREFS.enableFight) hiddenSelectors.push('.mvu-slot.mvu-tag-fight', '.custom-mvu-slot.custom-mvu-tag-fight');
    if (PREFS.enableCharacter) hiddenSelectors.push('.mvu-slot.mvu-tag-character', '.custom-mvu-slot.custom-mvu-tag-character');
    st.textContent = `${hiddenSelectors.join(', ')} { display: none !important; }\n:root { ${hostVars} }`;
  }

  function getRuleEnableFlag(ruleId) {
    if (ruleId === 'builtin_fight') return PREFS.enableFight ? 1 : 0;
    if (ruleId === 'builtin_char') return PREFS.enableCharacter ? 1 : 0;
    return 1;
  }

  // 通用思考/平行折叠容器过滤（兼容 Dramatron、酒馆原生推理块与主流第三方预设思考折叠）
  const FOLD_IGNORE_SELECTOR = '.dramatron-director-fold, .custom-dramatron-director-fold, .dramatron-world-fold, .custom-dramatron-world-fold, .mes_reasoning, .cot, .thought, .thinking, details[class*="think"], details[class*="reason"], details[class*="thought"], details[class*="cot"], details[class*="note"], details[class*="monologue"], details[class*="scratch"]';
  const RE_RAW_STRIP_THINK = /<(think|thinking|thought|director_notes|cot|analysis|reasoning|scratchpad|plan|memo|ooc|monologue|notes)[^>]*>(?:(?:(?!<\1\b)[\s\S])*?<\/\1\s*>|[\s\S]*?(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_RAW_STRIP_WORLD = /<world[^>]*>(?:(?:(?!<world\b)[\s\S])*?<\/world\s*>|[\s\S]*?(?=\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_RAW_FIGHT = /<fight[^>]*>(?:((?:(?!<fight\b)[\s\S])*?)<\/fight\s*>|([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_RAW_CHAR = /<character[^>]*>(?:((?:(?!<character\b)[\s\S])*?)<\/character\s*>|([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const rawBlockCacheByFloor = new Map();

  function invalidateRawBlockCache(floorId = null) {
    if (typeof floorId === 'number' && floorId >= 0) {
      rawBlockCacheByFloor.delete(floorId);
    } else {
      rawBlockCacheByFloor.clear();
    }
  }

  function getRawBlocksFromChat(floorId, tagName) {
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const rawMes = ctx?.chat?.[floorId]?.mes;
      if (typeof rawMes !== 'string' || !rawMes) return null;

      // R-A: 百层防正则风暴——优先 O(1) 字符串引用快返跳过全串哈希，失配时再以 FNV-1a 指纹兜底
      let entry = rawBlockCacheByFloor.get(floorId);
      if (!entry || entry.rawRef !== rawMes) {
        const mesSig = `${rawMes.length}|${fnv1a(rawMes)}`;
        if (entry && entry.sig === mesSig) {
          entry.rawRef = rawMes;
        } else {
          entry = { rawRef: rawMes, sig: mesSig, clean: null, tags: Object.create(null) };
          if (rawBlockCacheByFloor.size > 260) {
            const oldestKey = rawBlockCacheByFloor.keys().next().value;
            if (oldestKey !== undefined) rawBlockCacheByFloor.delete(oldestKey);
          }
          rawBlockCacheByFloor.set(floorId, entry);
        }
      }
      if (tagName in entry.tags) return entry.tags[tagName];

      if (entry.clean === null) {
        entry.clean = rawMes.replace(RE_RAW_STRIP_THINK, '').replace(RE_RAW_STRIP_WORLD, '');
      }
      const re = tagName === 'fight'
        ? RE_RAW_FIGHT
        : (tagName === 'character'
          ? RE_RAW_CHAR
          : new RegExp(`<${tagName}[^>]*>(?:((?:(?!<${tagName}\\b)[\\s\\S])*?)<\\/${tagName}\\s*>|([\\s\\S]*?)(?=\\r?\\n\\s*\\r?\\n|\\r?\\n<\\/?[a-zA-Z][\\w-]*\\b|$))`, 'gi'));
      re.lastIndex = 0;
      const out = [];
      for (const m of entry.clean.matchAll(re)) {
        out.push(String(m[1] ?? m[2] ?? '').trim());
      }
      const res = out.length > 0 ? out : null;
      entry.tags[tagName] = res;
      return res;
    } catch (_) {
      return null;
    }
  }

  function processMessageNode(mesEl, depth, rosterNames, crSig) {
    if (!mesEl || mesEl.getAttribute('is_user') === 'true') return;
    const mesText = mesEl.querySelector('.mes_text');
    if (!mesText) return;
    const floorId = Number(mesEl.getAttribute('mesid'));
    const theaterBit = PREFS.enablePixelTheater ? (PREFS.theaterAutoPlay ? 2 : 1) : 0;
    const needStageEnv = PREFS.enablePixelTheater && (depth <= PREFS.panelMaxDepth || depth <= PREFS.charMaxDepth);
    const floorEnv = needStageEnv ? detectFloorEnvSync(floorId, mesEl) : null;
    const envHashBit = floorEnv ? `${floorEnv.atmo}|${floorEnv.loc}|${floorEnv.heroRole || ''}` : '';
    let hasHudSlot = false;

    for (const rule of RULE_REGISTRY.values()) {
      if (rule.mode !== 'slot') continue;
      const enabledBit = getRuleEnableFlag(rule.id);
      const rawTagName = rule.id === 'builtin_fight' ? 'fight' : (rule.id === 'builtin_char' ? 'character' : '');
      // 过滤掉误落在导演手记/平行世界折叠区内的槽位，杜绝正文战报与原文数组下标错位
      const rawSlots = [...mesText.querySelectorAll(`.mvu-slot.${rule.slotClass}, .custom-mvu-slot.custom-${rule.slotClass}`)];
      const validSlots = [];
      for (const slotEl of rawSlots) {
        if (slotEl.closest(FOLD_IGNORE_SELECTOR)) {
          const strayHost = slotEl.nextElementSibling;
          if (strayHost && strayHost.classList.contains('mvu-re-host') && strayHost.dataset.ruleId === rule.id) {
            if (strayHost.shadowRoot) destroyStagesIn(strayHost.shadowRoot);
            strayHost.remove();
          }
          continue;
        }
        validSlots.push(slotEl);
      }
      if (rule.id === 'builtin_hud') hasHudSlot = validSlots.length > 0;
      if (validSlots.length === 0) continue;

      const rawBlocks = rawTagName ? getRawBlocksFromChat(floorId, rawTagName) : null;
      // 仅当原文提取块数与有效正文槽位数 100% 相等时按位映射；否则安全回退读取当前 DOM 槽位，杜绝未知第三方思考块引发错位
      const rawAligned = Array.isArray(rawBlocks) && rawBlocks.length === validSlots.length;
      validSlots.forEach((slotEl, idx) => {
        const rawFromChat = rawAligned ? rawBlocks[idx] : '';
        const raw = (rawFromChat || slotEl.textContent || '').trim();
        let host = slotEl.nextElementSibling;
        if (!host || !host.classList.contains('mvu-re-host') || host.dataset.ruleId !== rule.id) {
          host = hostDoc.createElement('div');
          host.className = 'mvu-re-host';
          host.dataset.ruleId = rule.id;
          slotEl.insertAdjacentElement('afterend', host);
        }
        const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
        if (rule.id === 'builtin_hud') {
          rule.render(shadow, { raw, floorId, depth, index: idx, mesEl });
          return;
        }
        // R-6: 直连核心且最新层尚未落盘 stat_data 时，短暂静默等待 stat_updated 一次成图，杜绝首帧竞态重绘闪烁
        if (CoreBridge.isConnected() && depth === 0 && !host.dataset.mvuHash && floorEnv && !floorEnv.hasStat && (Date.now() - lastGenEndTs) < 550) {
          scheduleWaitFallbackScan(Math.max(80, 580 - (Date.now() - lastGenEndTs)));
          return;
        }
        const foldOrDepthKey = rule.id === 'builtin_fight'
          ? ((depth > PREFS.panelMaxDepth && !shadow._mvuFightExpanded) ? 1 : 0)
          : (rule.id === 'builtin_char'
            ? ((depth > PREFS.charMaxDepth && !shadow._mvuCharExpanded) ? 1 : 0)
            : depth);
        const hash = fnv1a(`${PREFS.theme}|${foldOrDepthKey}|${rule.id}|${enabledBit}|${theaterBit}|${envHashBit}|${raw}|${PixelTheaterHook.version}`);
        if (host.dataset.mvuHash === hash) {
          if (rule.id === 'builtin_char' && typeof shadow._mvuSyncRosterBtn === 'function') {
            shadow._mvuSyncRosterBtn(rosterNames);
          }
          return;
        }
        host.dataset.mvuHash = hash;
        rule.render(shadow, { raw, floorId, depth, index: idx, mesEl, env: floorEnv });
      });
    }

    const oldFallback = mesText.querySelector('.mvu-re-host[data-mvu-fallback]');
    // 兼容副 API 批量补漏（refresh:'none'）导致近楼 HUD 与中间历史收益楼尚无 .mvu-tag-hud 槽位的回显场景
    const hasRecentHudFallback = !hasHudSlot && PREFS.enableHud && depth > 0 && depth <= PREFS.hudMaxDepth && detectFloorHasStatSync(floorId);
    const hasHistoricalDeltaFallback = !hasHudSlot && PREFS.enableLoot && floorId > 0 && !knownEmptyDeltaFloors.has(floorId) && detectFloorHasDeltaSync(floorId);
    const needFallback = !hasHudSlot && (floorId === 0 || depth === 0 || hasRecentHudFallback || hasHistoricalDeltaFallback);
    if (needFallback) {
      const fbKind = floorId === 0 ? 'l0' : (depth === 0 ? 'latest' : (hasRecentHudFallback ? 'recent' : 'delta'));
      let fbHost = oldFallback;
      if (!fbHost) {
        fbHost = hostDoc.createElement('div');
        fbHost.className = 'mvu-re-host';
        fbHost.dataset.ruleId = 'builtin_hud';
        fbHost.dataset.mvuFallback = fbKind;
        mesText.appendChild(fbHost);
      } else {
        fbHost.dataset.mvuFallback = fbKind;
      }
      const shadow = fbHost.shadowRoot || fbHost.attachShadow({ mode: 'open' });
      renderHudCard(shadow, { raw: '', floorId, depth, index: 0, mesEl, isFallback: true });
    } else if (oldFallback) {
      if (oldFallback.shadowRoot) destroyStagesIn(oldFallback.shadowRoot);
      oldFallback.remove();
    }

    syncReversibleTextRegexes(mesText, crSig, depth, floorId);
  }

  let scanTimer = null;
  let lastKnownAiCount = -1;
  let pendingTargetFloor = null;

  function scheduleScanAll(delay = 70, force = false, targetFloorId = null) {
    // 若已有全量扫描排队（pendingTargetFloor === null），则维持全量；否则合批单层定向扫描
    if (scanTimer) {
      if (targetFloorId === null || (pendingTargetFloor !== null && pendingTargetFloor !== targetFloorId)) {
        pendingTargetFloor = null;
      }
      clearTimeout(scanTimer);
    } else {
      pendingTargetFloor = (typeof targetFloorId === 'number' && targetFloorId >= 0) ? targetFloorId : null;
    }

    scanTimer = setTimeout(() => {
      const targetFid = pendingTargetFloor;
      scanTimer = null;
      pendingTargetFloor = null;
      if (!isOwner()) return;
      // 流式输出期间跳过扫描与挂载，彻底消除手机端卡片闪烁与滚动条抖动
      if (isGenerating && !force) return;
      injectGlobalHideCSS();
      const aiNodes = [...hostDoc.querySelectorAll('#chat .mes[mesid]:not([is_user="true"])')]
        .map(elNode => ({ el: elNode, id: Number(elNode.getAttribute('mesid')) }))
        .filter(x => !Number.isNaN(x.id))
        .sort((a, b) => a.id - b.id);
      const aiTotal = aiNodes.length;
      const rosterNames = CoreBridge.getRosterNames();
      const crSig = fnv1a(`${PREFS.enableCustomRegex}|${PREFS.customRegexMaxDepth}|${JSON.stringify(CUSTOM_RULES)}`);

      // 若楼层总数未变且指定了单层 floorId，仅定向刷新该单层，避免百层历史 DOM 重复遍历
      if (targetFid !== null && aiTotal === lastKnownAiCount) {
        const idx = aiNodes.findIndex(item => item.id === targetFid);
        if (idx >= 0) {
          const depth = Math.max(0, aiTotal - 1 - idx);
          processMessageNode(aiNodes[idx].el, depth, rosterNames, crSig);
          sweepDetachedStages();
          return;
        }
      }

      lastKnownAiCount = aiTotal;
      aiNodes.forEach((item, idx) => {
        const depth = Math.max(0, aiTotal - 1 - idx);
        processMessageNode(item.el, depth, rosterNames, crSig);
      });
      sweepDetachedStages();
    }, delay);
  }

  /* ==================== 9. 独立可视化操作台 ==================== */
  let consoleHost = null, consoleShadow = null, consoleFab = null, consoleMask = null, consoleOpen = false, consoleOpenedAt = 0, advFoldOpen = false;
  let activeDragCleanup = null;

  function syncConsoleViewport() {
    if (!consoleMask) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      consoleMask.style.top = `${Math.round(vv.offsetTop)}px`;
      consoleMask.style.left = `${Math.round(vv.offsetLeft)}px`;
      consoleMask.style.width = `${Math.round(vv.width)}px`;
      consoleMask.style.height = `${Math.round(vv.height)}px`;
    } else {
      consoleMask.style.top = '0px';
      consoleMask.style.left = '0px';
      consoleMask.style.width = '100vw';
      consoleMask.style.height = '100dvh';
    }
  }

  function clampFabPosition() {
    if (!consoleShadow) return;
    const fab = consoleShadow.querySelector('.fab');
    if (!fab || fab.style.display === 'none') return;
    const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    const fw = fab.offsetWidth || 72, fh = fab.offsetHeight || 30;
    const savedPos = loadJson(FAB_POS_KEY, null);
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
      const top = Math.max(12, Math.min(Math.round(h - fh - 16), Math.round(h * yRatio)));
      fab.style.left = `${left}px`;
      fab.style.top = `${top}px`;
      fab.style.right = 'auto';
      return;
    }
    const hasInlineLeft = Boolean(fab.style.left && fab.style.left !== 'auto');
    const hasSavedLeft = Boolean(savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number');
    if (!hasInlineLeft && !hasSavedLeft) return;
    const rawLeft = hasInlineLeft ? parseFloat(fab.style.left) : savedPos.left;
    const rawTop = hasInlineLeft ? parseFloat(fab.style.top) : savedPos.top;
    const side = (Number.isFinite(rawLeft) ? rawLeft : w) + fw / 2 < w / 2 ? 'left' : 'right';
    const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
    const top = Math.min(Math.max(12, Number.isFinite(rawTop) ? Math.round(rawTop) : Math.round(h * 0.62)), Math.max(12, Math.round(h - fh - 16)));
    fab.style.left = `${left}px`;
    fab.style.top = `${top}px`;
    fab.style.right = 'auto';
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
        saveJson(FAB_POS_KEY, { side, yRatio });
        clampFabPosition();
      } else {
        consoleOpen = true;
        consoleOpenedAt = Date.now();
        renderConsoleUI();
      }
    };
    fab.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    fab.addEventListener('mousedown', e => start(e.clientX, e.clientY, false));
  }

  function buildConsoleCSS() {
    const savedPos = loadJson(FAB_POS_KEY, null);
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    let fabStyle = 'right:8px;top:62vh;top:62dvh;';
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(vw - 78));
      const top = Math.max(12, Math.min(Math.round(vh - 40), Math.round(vh * yRatio)));
      fabStyle = `left:${left}px;top:${top}px;right:auto;`;
    } else if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      fabStyle = `left:${Math.min(Math.max(6, savedPos.left), Math.max(6, vw - 76))}px;top:${Math.min(Math.max(12, savedPos.top), Math.max(12, vh - 40))}px;right:auto;`;
    }
    return `
      :host { all: initial; font-family: "JetBrains Mono", "PingFang SC", monospace; color: var(--mvu-txt, #f4fce8); font-size: 12px; }
      * { box-sizing: border-box; }
      .fab { appearance: none; -webkit-appearance: none; margin: 0; position: fixed; ${fabStyle} z-index: 2147483000; display: inline-flex; align-items: center; gap: 4px; padding: 6px 9px; background: var(--mvu-bg, #08150d); color: var(--mvu-cyan, #38f2ff); border: 1.5px solid var(--mvu-cyan, #38f2ff); border-radius: 3px; font-family: inherit; font-size: 11px; font-weight: 800; line-height: 1; white-space: nowrap; cursor: pointer; opacity: 0.65; pointer-events: auto; touch-action: none; user-select: none; }
      .fab:active { opacity: 1; }
      .mask { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh; z-index: 2147483020; background: rgba(2,7,4,0.82); display: none; align-items: center; justify-content: center; padding: calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) calc(8px + env(safe-area-inset-left, 0px)); pointer-events: auto; overscroll-behavior: contain; }
      .mask.open { display: flex; }
      .box { width: min(calc(100% - 4px), 480px); max-width: 100%; max-height: calc(100% - 4px); overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; background: var(--mvu-bg, #050d08); border: 1.5px solid var(--mvu-cyan, #38f2ff); border-radius: 4px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
      .hdr { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; border-bottom: 1px dashed var(--mvu-cyan-dim, rgba(56,242,255,0.35)); padding-bottom: 6px; font-weight: 800; color: var(--mvu-cyan, #38f2ff); }
      .sec { background: var(--mvu-panel-alpha, #08150d); border-left: 3px solid var(--mvu-gold, #ffcc00); padding: 8px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .sec.skin-banner { border-left-color: var(--mvu-cyan, #38f2ff); background: rgba(56,242,255,0.08); border: 1px solid rgba(56,242,255,0.35); border-left-width: 3px; }
      .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px; flex-wrap: wrap; min-width: 0; }
      .btn { appearance: none; min-height: 32px; display: inline-flex; align-items: center; justify-content: center; background: var(--mvu-card, #0c1d13); color: var(--mvu-gold-hi, #ffe97d); border: 1px solid var(--mvu-gold, #ffcc00); padding: 6px 10px; font-family: inherit; font-size: 11px; font-weight: 700; line-height: 1.25; cursor: pointer; touch-action: manipulation; flex-shrink: 0; transition: transform 0.08s ease, filter 0.08s ease; }
      .btn:active { transform: scale(0.95); filter: brightness(1.22); }
      .btn.on { background: var(--mvu-accent, #00ff66); color: #050d08; border-color: var(--mvu-accent, #00ff66); }
      .btn.cyan { border-color: var(--mvu-cyan, #38f2ff); color: var(--mvu-cyan, #38f2ff); background: rgba(56,242,255,0.12); }
      .btn.del { border-color: var(--mvu-crimson, #ff2e55); color: #ff859d; }
      .sec-title { font-weight: 800; color: var(--mvu-gold-hi, #ffe97d); font-size: 11.5px; margin-bottom: 2px; }
      .sec-sub { font-size: 10.5px; color: var(--mvu-mid, #9ec4ac); line-height: 1.45; }
      .adv-fold { background: var(--mvu-panel-alpha, #08150d); border-left: 3px solid var(--mvu-cyan, #38f2ff); padding: 8px; }
      .adv-fold summary { cursor: pointer; font-weight: 800; color: var(--mvu-cyan, #38f2ff); font-size: 11.5px; user-select: none; }
      .adv-fold-body { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
      .r-toast-stack { position: fixed; top: calc(54px + env(safe-area-inset-top, 0px)); left: 50vw; transform: translateX(-50%); z-index: 2147483035; display: flex; flex-direction: column; gap: 6px; width: min(90vw, 360px); pointer-events: none; }
      .r-toast { pointer-events: auto; background: var(--mvu-toast-bg, rgba(5,14,9,0.96)); border: 1.5px solid var(--mvu-accent, #00ff66); border-left-width: 4px; color: var(--mvu-txt, #f4fce8); padding: 8px 11px; font-size: 11.5px; font-weight: 700; box-shadow: 0 4px 16px rgba(0,0,0,0.65); }
      .r-toast.warn { border-color: var(--mvu-gold, #ffcc00); color: var(--mvu-gold-hi, #ffe97d); }
      .r-toast-out { opacity: 0; transition: opacity 0.16s ease; }
      input, select { background: var(--mvu-inset, #030805); color: var(--mvu-txt, #f4fce8); border: 1px solid var(--mvu-border, var(--mvu-cyan-dim, rgba(0,255,102,0.35))); padding: 6px 8px; font-family: inherit; font-size: 16px; line-height: 1.35; min-width: 0; max-width: 100%; touch-action: manipulation; }
    `;
  }

  let standaloneFabFallback = false;
  let coreProbeTimer = null;
  function showRenderToast(msg, isWarn = false) {
    if (!consoleShadow) return;
    let stack = consoleShadow.querySelector('.r-toast-stack');
    if (!stack) {
      stack = el('div', 'r-toast-stack');
      consoleShadow.appendChild(stack);
    }
    const item = el('div', isWarn ? 'r-toast warn' : 'r-toast', `${isWarn ? '⚠' : '✓'} ${msg}`);
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('r-toast-out');
      setTimeout(() => item.remove(), 180);
    }, isWarn ? 3200 : 2000);
  }

  function syncConsoleFabVisibility() {
    if (!consoleFab) return;
    const show = Boolean(PREFS.showConsoleBtn || (standaloneFabFallback && !CoreBridge.isConnected()));
    consoleFab.style.display = show ? 'inline-flex' : 'none';
  }

  function renderConsoleUI() {
    if (!consoleShadow || !consoleMask) return;
    syncConsoleFabVisibility();
    if (consoleOpen) syncConsoleViewport();
    consoleMask.classList.toggle('open', Boolean(consoleOpen));
    if (!consoleOpen) return;

    const prevBox = consoleMask.querySelector('.box');
    const prevScrollTop = prevBox ? prevBox.scrollTop : 0;

    const backBtn = typeof hostWin.__MVU_CORE__?.openTerminal === 'function' ? el('button', 'btn', '← 返回中枢') : null;
    if (backBtn) {
      backBtn.type = 'button';
      backBtn.addEventListener('click', () => {
        consoleOpen = false;
        renderConsoleUI();
        hostWin.__MVU_CORE__?.openTerminal?.('back');
      });
    }
    const closeBtn = el('button', 'btn del', '✕ 关闭');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => { consoleOpen = false; renderConsoleUI(); });

    const rescanBtn = el('button', 'btn', '↻ 刷新画面');
    rescanBtn.type = 'button';
    rescanBtn.addEventListener('click', () => {
      setGeneratingState(false); invalidateRawBlockCache(); bumpFloorVer(null, true); bumpTextVer(null); scheduleScanAll(10, true);
      showRenderToast('已刷新页面全部卡片与像素画');
    });

    const s1 = el('div', 'sec', null, [
      el('div', 'sec-title', '🎨 主题与显示开关'),
      el('div', 'row', null, [
        el('span', null, `状态系统连接：${CoreBridge.isConnected() ? '● 正常同步' : '○ 独立运行'}`),
        rescanBtn
      ])
    ]);

    const activeExtSkin = getActiveExternalCardSkinInfo();
    let skinBanner = null;
    if (activeExtSkin) {
      const jumpBtn = activeExtSkin.onOpenSettings ? el('button', 'btn cyan', '🎬 打开剧场皮肤设置') : null;
      if (jumpBtn) {
        jumpBtn.type = 'button';
        jumpBtn.addEventListener('click', () => {
          consoleOpen = false;
          renderConsoleUI();
          try { activeExtSkin.onOpenSettings(); } catch (_) {}
        });
      }
      skinBanner = el('div', 'sec skin-banner', null, [
        el('div', 'sec-title', `🎭 当前卡片外观由「${activeExtSkin.label}」接管中`),
        el('div', 'sec-sub', '外部融合皮肤开启时会覆盖下方内置卡片主题色；如需切回翡翠金/暗夜霓虹/羊皮纸，请在剧场设置中关闭「全卡片黑白像素融合皮肤」。'),
        jumpBtn ? el('div', 'row', null, [jumpBtn]) : null
      ]);
    }

    const themeSel = el('select');
    Object.entries(THEMES).forEach(([k, v]) => {
      const o = el('option', null, v.name); o.value = k; if (PREFS.theme === k) o.selected = true; themeSel.appendChild(o);
    });
    themeSel.addEventListener('change', () => {
      PREFS.theme = themeSel.value; saveJson(PREFS_KEY, PREFS); injectGlobalHideCSS(); syncCardSkins(); scheduleScanAll(10, true);
      const extNow = getActiveExternalCardSkinInfo();
      if (extNow) {
        showRenderToast(`已保存内置皮肤「${THEMES[PREFS.theme]?.name || PREFS.theme}」（当前由「${extNow.label}」接管显示）`, true);
      } else {
        showRenderToast(`已切换皮肤：${THEMES[PREFS.theme]?.name || PREFS.theme}`);
      }
    });
    s1.appendChild(el('div', 'row', null, [el('span', null, '界面主题皮肤'), themeSel]));

    [
      ['enableHud', '显示角色状态栏'],
      ['enableFight', '美化战斗与掷骰卡片'],
      ['enableLoot', '显示奖励与升级卡片'],
      ['enableCharacter', '美化登场角色档案卡'],
      ['enablePixelTheater', '启用 HD-2D 像素剧场'],
      ['theaterAutoPlay', '像素剧场自动播放（关=点击播放）'],
      ['showConsoleBtn', '屏幕显示「🎨 皮肤」独立浮标']
    ].forEach(([k, lbl]) => {
      const b = el('button', `btn${PREFS[k] ? ' on' : ''}`, PREFS[k] ? '● 开启' : '○ 关闭');
      b.type = 'button';
      b.addEventListener('click', () => {
        PREFS[k] = !PREFS[k]; saveJson(PREFS_KEY, PREFS); injectGlobalHideCSS(); renderConsoleUI(); scheduleScanAll(10, true);
        showRenderToast(`${lbl}：已${PREFS[k] ? '开启' : '关闭'}`);
      });
      s1.appendChild(el('div', 'row', null, [el('span', null, lbl), b]));
    });

    const s2 = el('div', 'sec', null, [
      el('div', 'sec-title', '⚡ 历史画面自动收起（纯本地省电 · 不删数据）'),
      el('div', 'sec-sub', '仅控制屏幕前端展开最近几楼的完整卡片，更早楼层折为轻量横条（点击随时展开），不删数据且不影响 AI 记忆。')
    ]);
    [
      ['hudMaxDepth', '状态栏展开最近几楼（默认 2）'],
      ['panelMaxDepth', '战报与奖励展开最近几楼（默认 6）'],
      ['charMaxDepth', '角色档案卡展开最近几楼（默认 9）']
    ].forEach(([k, lbl]) => {
      const inp = el('input'); inp.type = 'number'; inp.min = '1'; inp.max = '99'; inp.style.width = '76px';
      inp.value = String(Math.max(1, (Number(PREFS[k]) || 0) + 1));
      inp.addEventListener('change', () => {
        const displayFloors = Math.max(1, Math.min(99, Math.floor(Number(inp.value) || 1)));
        inp.value = String(displayFloors);
        PREFS[k] = displayFloors - 1;
        saveJson(PREFS_KEY, PREFS); scheduleScanAll(10, true);
        showRenderToast(`已保存：展开最近 ${displayFloors} 楼`);
      });
      s2.appendChild(el('div', 'row', null, [el('span', null, lbl), inp]));
    });

    const advDetails = el('details', 'adv-fold');
    if (advFoldOpen) advDetails.open = true;
    advDetails.addEventListener('toggle', () => { advFoldOpen = advDetails.open; });
    const advSummary = el('summary', null, `🛠️ 进阶：前端自定义文字替换（${CUSTOM_RULES.length}条 · 仅改画面显示）`);
    const s3 = el('div', 'adv-fold-body');
    const crToggle = el('button', `btn${PREFS.enableCustomRegex ? ' on' : ''}`, PREFS.enableCustomRegex ? '● 开启' : '○ 关闭');
    crToggle.type = 'button';
    crToggle.addEventListener('click', () => {
      PREFS.enableCustomRegex = !PREFS.enableCustomRegex; saveJson(PREFS_KEY, PREFS); renderConsoleUI(); scheduleScanAll(10, true);
      showRenderToast(`自定义文字替换：已${PREFS.enableCustomRegex ? '开启' : '关闭'}`);
    });
    s3.appendChild(el('div', 'row', null, [el('span', null, '启用文字替换规则'), crToggle]));
    const crDepthInp = el('input'); crDepthInp.type = 'number'; crDepthInp.min = '0'; crDepthInp.max = '99'; crDepthInp.style.width = '76px'; crDepthInp.value = String(PREFS.customRegexMaxDepth);
    crDepthInp.addEventListener('change', () => {
      const v = Math.max(0, Math.min(99, Math.floor(Number(crDepthInp.value) || 0)));
      crDepthInp.value = String(v);
      PREFS.customRegexMaxDepth = v;
      saveJson(PREFS_KEY, PREFS); scheduleScanAll(10, true);
      showRenderToast(v === 0 ? '文字替换范围：全部楼层' : `文字替换范围：最近 ${v} 楼`);
    });
    s3.appendChild(el('div', 'row', null, [el('span', null, '生效最近几楼（0=全部楼层）'), crDepthInp]));
    s3.appendChild(el('div', 'row', null, [
      el('span', null, `规则列表 (${CUSTOM_RULES.length}条)`),
      (() => {
        const addB = el('button', 'btn', '+ 新增规则');
        addB.type = 'button';
        addB.addEventListener('click', () => {
          CUSTOM_RULES.push({ id: `r_${Date.now()}`, name: '新规则', pattern: '', flags: 'g', replace: '', enabled: true });
          saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES);
          renderConsoleUI();
          showRenderToast('已新增 1 条替换规则');
        });
        return addB;
      })()
    ]));

    CUSTOM_RULES.forEach((cr, idx) => {
      const nInp = el('input'); nInp.placeholder = '规则名'; nInp.value = cr.name || ''; nInp.style.width = '92px';
      const pInp = el('input'); pInp.placeholder = '查找词/正则'; pInp.value = cr.pattern || ''; pInp.style.flex = '1';
      const rInp = el('input'); rInp.placeholder = '替换为文字'; rInp.value = cr.replace || ''; rInp.style.width = '100%';
      const saveCr = () => {
        cr.name = nInp.value; cr.pattern = pInp.value; cr.replace = rInp.value;
        saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES);
        if (cr.pattern) {
          try {
            const rawFlags = String(cr.flags || 'g');
            new RegExp(cr.pattern, rawFlags.includes('g') ? rawFlags : `${rawFlags}g`);
          } catch (e) {
            showRenderToast(`正则语法无效（未生效）：${e.message}`, true);
            return;
          }
        }
        scheduleScanAll(40, true);
        showRenderToast('规则已保存');
      };
      nInp.addEventListener('change', saveCr); pInp.addEventListener('change', saveCr); rInp.addEventListener('change', saveCr);
      const togB = el('button', `btn${cr.enabled ? ' on' : ''}`, cr.enabled ? '开' : '关');
      togB.type = 'button';
      togB.addEventListener('click', () => { cr.enabled = !cr.enabled; saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES); renderConsoleUI(); scheduleScanAll(20, true); showRenderToast(`规则已${cr.enabled ? '开启' : '关闭'}`); });
      const delB = el('button', 'btn del', '删');
      delB.type = 'button';
      let delArmed = false, delTimer = null;
      delB.addEventListener('click', () => {
        if (!delArmed) {
          delArmed = true; delB.textContent = '确认?';
          clearTimeout(delTimer);
          delTimer = setTimeout(() => { delArmed = false; if (delB.isConnected) delB.textContent = '删'; }, 2600);
          return;
        }
        clearTimeout(delTimer);
        CUSTOM_RULES.splice(idx, 1); saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES); renderConsoleUI(); scheduleScanAll(20, true); showRenderToast('已删除规则');
      });
      s3.appendChild(el('div', 'row', null, [nInp, pInp, togB, delB]));
      s3.appendChild(rInp);
    });
    advDetails.append(advSummary, s3);

    const guideBtn = typeof hostWin.__MVU_CORE__?.openTerminal === 'function' ? el('button', 'btn', '⚙️ 总控') : null;
    if (guideBtn) {
      guideBtn.type = 'button';
      guideBtn.addEventListener('click', () => {
        consoleOpen = false;
        renderConsoleUI();
        hostWin.__MVU_CORE__?.openTerminal?.('console');
      });
    }
    const hdrLeft = el('div', 'row', null, [backBtn, el('span', null, '🎨 视觉与皮肤')]);
    const hdrRight = el('div', 'row', null, [guideBtn, closeBtn]);
    const box = el('div', 'box', null, [
      el('div', 'hdr', null, [hdrLeft, hdrRight]),
      skinBanner, s1, s2, advDetails
    ]);
    consoleMask.replaceChildren(box);
    if (prevScrollTop > 0) box.scrollTop = prevScrollTop;
  }

  function mountConsole() {
    if (!hostDoc.body) return;
    if (activeDragCleanup) activeDragCleanup();
    hostDoc.getElementById(CONSOLE_ROOT_ID)?.remove();
    consoleHost = hostDoc.createElement('div');
    consoleHost.id = CONSOLE_ROOT_ID;
    consoleHost.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    consoleShadow = consoleHost.attachShadow({ mode: 'open' });
    consoleFab = el('button', 'fab', '🎨 皮肤');
    consoleFab.type = 'button';
    syncConsoleFabVisibility();
    bindFabDrag(consoleFab);
    consoleMask = el('div', 'mask');
    consoleMask.addEventListener('click', (e) => {
      if (Date.now() - consoleOpenedAt < 350) return;
      if (e.target === consoleMask) { consoleOpen = false; renderConsoleUI(); }
    });
    consoleShadow.append(el('style', null, buildConsoleCSS()), consoleFab, consoleMask);
    hostDoc.body.appendChild(consoleHost);
    syncConsoleViewport();
    clampFabPosition();
    renderConsoleUI();
  }

