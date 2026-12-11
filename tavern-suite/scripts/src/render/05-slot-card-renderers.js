  /* ==================== 6. 3 大内置槽位渲染器（轻量Delta + 局部刷新HUD） ==================== */
  function renderFoldedBar(shadow, label, onExpand) {
    const bar = el('div', 'folded', null, [
      el('span', null, `▸ ${label}（已收起 · 点击展开）`),
      el('span', 'pill y', '展开')
    ]);
    bar.addEventListener('click', onExpand);
    mountShadowContent(shadow, bar);
  }

  function buildTurnDeltaEl(td, floorId = null, extraStage = null) {
    if (!PREFS.enableLoot || !isObj(td)) return null;
    const isLvUp = td.mode === 'lvup' || Boolean(td.levelUp);
    const title = td.title || (isLvUp ? '升级晋升' : '收益结算');
    const body = el('div', 'body');
    const stage = maybeCreateStage(isLvUp ? 'lvup' : (td.mode || 'loot'), td, { floorId, ...(isObj(extraStage) ? extraStage : {}) });
    if (stage) body.appendChild(stage);

    if (isObj(td.levelUp)) {
      const lu = td.levelUp;
      const gainBits = [];
      if (lu.pb) gainBits.push(`PB+${lu.pb}`);
      if (lu.hpGain > 0) gainBits.push(`MaxHP+${lu.hpGain}`);
      if (lu.mpGain > 0) gainBits.push(`MaxMP+${lu.mpGain}`);
      body.appendChild(el('div', 'row gold', null, [
        el('div', 'row-top', null, [
          el('span', null, `✦ LV.${lu.fromLvl} → LV.${lu.toLvl}`),
          gainBits.length ? el('span', 'pill v', gainBits.join(' · ')) : null
        ])
      ]));
    }

    const pills = [];
    if (typeof td.expDelta === 'number' && td.expDelta > 0) pills.push(el('span', 'pill v', `EXP +${td.expDelta}`));
    if (typeof td.goldDelta === 'number' && td.goldDelta !== 0) {
      pills.push(el('span', td.goldDelta > 0 ? 'pill y' : 'pill r', `GOLD ${td.goldDelta > 0 ? '+' : ''}${td.goldDelta}`));
    }
    if (pills.length) body.appendChild(el('div', 'pills', null, pills));

    if (Array.isArray(td.itemsGained)) {
      td.itemsGained.forEach(it => body.appendChild(el('div', 'row gold', null, [el('div', 'sub', `+ ${it.name}${it.delta > 1 ? ` ×${it.delta}` : ''}`)])));
    }
    if (Array.isArray(td.itemsLost)) {
      td.itemsLost.forEach(it => body.appendChild(el('div', 'row muted', null, [el('div', 'sub', `- ${it.name}${it.delta > 1 ? ` ×${it.delta}` : ''}`)])));
    }

    const shell = el('div', 'shell', null, [
      el('div', 'head', null, [
        el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(`✦ ${title}`)]),
        el('span', isLvUp ? 'pill v' : 'pill y', isLvUp ? 'LEVEL UP' : 'SETTLEMENT')
      ]),
      body
    ]);
    return el('div', isLvUp ? 'frame lvup' : 'frame', null, [shell]);
  }

  function buildFoldedDeltaEl(td, onExpand) {
    const isLvUp = td.mode === 'lvup' || Boolean(td.levelUp);
    const title = td.title || (isLvUp ? '升级晋升' : '收益结算');
    const bar = el('div', 'folded', null, [
      el('span', null, `▸ ✦ ${title}（已收起 · 点击展开）`),
      el('span', isLvUp ? 'pill v' : 'pill y', '展开')
    ]);
    bar.addEventListener('click', onExpand);
    return bar;
  }

  async function renderHudCard(shadow, ctx) {
    const reqId = (shadow._mvuReqId || 0) + 1;
    shadow._mvuReqId = reqId;
    const showHud = PREFS.enableHud && ctx.depth <= PREFS.hudMaxDepth;
    const wantDelta = PREFS.enableLoot && (!ctx.isFallback || ctx.floorId > 0);

    if (!showHud && !wantDelta) {
      shadow._mvuDataHash = '';
      shadow._mvuRenderSig = '';
      if (shadow.childNodes.length > 0) clearShadowSafe(shadow);
      return;
    }

    const deltaFoldBit = (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded) ? 1 : 0;
    const theaterBit = PREFS.enablePixelTheater ? (PREFS.theaterAutoPlay ? 2 : 1) : 0;
    const preRenderSig = `${ctx.floorId}|${ctx.raw}|${globalStatVer}|${floorStatVer.get(ctx.floorId) || 0}|${PREFS.theme}|${showHud ? 1 : 0}|${wantDelta ? 1 : 0}|${deltaFoldBit}|${theaterBit}|${PixelTheaterHook.version}`;
    if (shadow._mvuRenderSig === preRenderSig) return;

    // 轻量快速路径：历史楼层不需要渲染 HUD，仅查询轻量 turnDelta；已确认无结算的历史层直接命中空缓存防百层重扫风暴
    if (!showHud && wantDelta) {
      if (knownEmptyDeltaFloors.has(ctx.floorId)) {
        shadow._mvuRenderSig = preRenderSig;
        shadow._mvuDataHash = '';
        if (shadow.childNodes.length > 0) clearShadowSafe(shadow);
        return;
      }
      const td = await CoreBridge.getTurnDelta(ctx.floorId);
      if (shadow._mvuReqId !== reqId) return;
      shadow._mvuRenderSig = preRenderSig;
      if (!isObj(td)) {
        if (ctx.depth >= 2) knownEmptyDeltaFloors.add(ctx.floorId);
        shadow._mvuDataHash = '';
        if (shadow.childNodes.length > 0) clearShadowSafe(shadow);
        return;
      }
      knownEmptyDeltaFloors.delete(ctx.floorId);
      const dataHash = fnv1a(`${PREFS.theme}|0|1|${deltaFoldBit}|${theaterBit}|${ctx.depth}|${PREFS.panelMaxDepth}|${PixelTheaterHook.version}|${JSON.stringify(td)}`);
      if (shadow._mvuDataHash === dataHash) return;
      shadow._mvuDataHash = dataHash;

      const drawDeltaOnly = () => {
        const node = (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded)
          ? buildFoldedDeltaEl(td, () => {
              shadow._mvuDeltaExpanded = true;
              shadow._mvuDataHash = '';
              shadow._mvuRenderSig = '';
              drawDeltaOnly();
            })
          : buildTurnDeltaEl(td, ctx.floorId, { mesEl: ctx.mesEl });
        if (node) mountShadowContent(shadow, node);
        else clearShadowSafe(shadow);
      };
      drawDeltaOnly();
      return;
    }

    const vm = await CoreBridge.getViewModel(ctx.floorId);
    if (shadow._mvuReqId !== reqId) return;
    if (!vm) {
      shadow._mvuDataHash = '';
      shadow._mvuRenderSig = '';
      if (!showHud || ctx.isFallback || (isGenerating && ctx.depth === 0)) {
        clearShadowSafe(shadow);
        return;
      }
      // 直连核心引擎时，生成结束 1.5s 静默等待 stat_updated 回调，彻底消除灰条跳动闪烁
      if (CoreBridge.isConnected() && ctx.depth === 0 && (Date.now() - lastGenEndTs) < 1500) {
        clearShadowSafe(shadow);
        scheduleWaitFallbackScan(Math.max(100, 1550 - (Date.now() - lastGenEndTs)));
        return;
      }
      const wait = el('div', 'folded', null, [
        el('span', null, `⏳ 第 ${ctx.floorId} 楼状态更新中…`),
        el('span', 'pill y', '刷新')
      ]);
      wait.addEventListener('click', () => { shadow._mvuRenderSig = ''; renderHudCard(shadow, ctx); });
      mountShadowContent(shadow, wait);
      return;
    }

    const hasDelta = wantDelta && isObj(vm.turnDelta);
    shadow._mvuRenderSig = preRenderSig;

    const deltaShouldFold = hasDelta && ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded;
    const hashPayload = JSON.stringify(vm);
    const dataHash = fnv1a(`${PREFS.theme}|1|${hasDelta ? 1 : 0}|${deltaShouldFold ? 1 : 0}|${theaterBit}|${ctx.depth}|${PREFS.hudMaxDepth}|${PREFS.panelMaxDepth}|${PixelTheaterHook.version}|${hashPayload}`);
    if (shadow._mvuDataHash === dataHash) return;
    shadow._mvuDataHash = dataHash;

    const data = isObj(vm.raw) ? vm.raw : {};
    const f = isObj(vm.features) ? vm.features : inferFeatures(data);
    const customRoots = Array.isArray(vm.customRoots) ? vm.customRoots : getCustomRoots(data);
    let activeTab = shadow._mvuHudTab || null;

    const p = isObj(data['主角']) ? data['主角'] : {};
    const combat = isObj(data['战斗']) ? data['战斗'] : {};
    const roleKey = findRoleLevelKey(p);
    const hasRoleLvl = Boolean(roleKey && p[roleKey]);

    const headPills = [];
    const timeLabel = `${vm.atmosphere?.icon || ''} ${vm.time || ''}`.trim();
    if (timeLabel) headPills.push(el('span', 'pill', timeLabel));
    if (f.hasGold) headPills.push(el('span', 'pill y', `G ${p['金钱'] ?? 0}`));

    const head = el('div', 'head', null, [
      el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(vm.loc || '未知区域')]),
      headPills.length ? el('div', 'pills', null, headPills) : null
    ]);

    const meterPills = [];
    if (vm.inWar) meterPills.push(el('span', 'pill r', '⚔ 交锋'));
    if (f.hasHp) {
      const hp = Number(p['生命值'] ?? 0);
      const maxHp = Math.max(1, Number(p['最大生命值'] ?? hp) || 1);
      const hpPct = pct(hp, maxHp);
      meterPills.push(el('span', `pill ${hpPct <= 30 ? 'r' : (hpPct <= 60 ? 'y' : 'g')}`, `HP ${hp}/${maxHp}`));
    }
    if (f.hasMp) {
      const mp = Number(p['精力或法力'] ?? 0);
      const maxMp = Math.max(1, Number(p['最大精力或法力'] ?? mp) || 1);
      meterPills.push(el('span', 'pill c', `MP ${mp}/${maxMp}`));
    }
    if (vm.shield !== null && vm.shield !== undefined) meterPills.push(el('span', 'pill c', `🛡${vm.shield}`));
    if (f.hasAc) meterPills.push(el('span', 'pill y', `AC ${vm.ac}`));
    if (Array.isArray(vm.extraMeters)) {
      vm.extraMeters.forEach(em => {
        const lowBase = em.isBaseline && pct(em.cur, em.max) <= 30;
        meterPills.push(el('span', `pill ${lowBase ? 'r' : 'v'}`, `${em.displayName || em.name} ${em.cur}/${em.max}`));
      });
    }

    const nameText = `${hasRoleLvl ? `LV.${vm.lvl} ` : ''}${p['姓名'] || p['名称'] || '主角'}`;
    const vitals = el('div', 'body', null, [
      el('div', 'row-top', null, [
        el('span', null, nameText),
        meterPills.length ? el('div', 'pills', null, meterPills) : null
      ])
    ]);

    // 万用底座补齐：收集「主角」容器内未被顶栏/装备/血蓝/成对进度条展示的其他标量字段（如职业/身份/信用点/声望等）
    const handledProtagKeys = new Set([
      '姓名', '名称', '生命值', '最大生命值', 'HP', '精力或法力', '最大精力或法力', '精力', '法力', 'MP', 'SP',
      '护甲等级AC', 'AC', '异常DC', '熟练加值', '金钱', '经验值', '当前武器', '当前防具'
    ]);
    if (Array.isArray(vm.extraMeters)) {
      vm.extraMeters.forEach(em => {
        if (!em || !em.name) return;
        handledProtagKeys.add(em.name);
        const bases = em.displayName && em.displayName !== em.name ? [em.name, em.displayName] : [em.name];
        bases.forEach(base => {
          handledProtagKeys.add(`最大${base}`);
          handledProtagKeys.add(`${base}上限`);
          handledProtagKeys.add(`Max${base}`);
          handledProtagKeys.add(`max${base}`);
          handledProtagKeys.add(`max_${base}`);
        });
      });
    }
    const extraProtagFields = [];
    for (const [pk, pv] of Object.entries(p)) {
      if (handledProtagKeys.has(pk) || pv === null || pv === undefined) continue;
      const txt = isObj(pv) ? JSON.stringify(pv) : String(pv).trim();
      if (txt) extraProtagFields.push([pk, txt]);
    }

    const tabs = [];
    if (vm.inWar || f.hasQuests || vm.objective) tabs.push(['world', vm.inWar ? '⚔战局' : '🗺局势']);
    if (f.hasExp || f.hasAttrs || f.hasBuffs || f.hasDc || extraProtagFields.length > 0) tabs.push(['unit', vm.hasDebuff ? '◈属性!' : '◈属性']);
    if (f.hasBag || f.hasEquip) tabs.push(['bag', `🎒行囊(${Object.keys(data['道具'] || {}).length})`]);
    if (f.hasSkills) tabs.push(['skill', `❖技能(${Object.keys(data['技能'] || {}).length})`]);
    if (f.hasRoles) tabs.push(['npc', `♟档案(${Object.keys(data['角色'] || {}).length})`]);
    customRoots.forEach(crKey => {
      tabs.push([`custom:${crKey}`, `✦${crKey}(${Object.keys(data[crKey] || {}).length})`]);
    });

    if (activeTab && !tabs.some(([k]) => k === activeTab)) {
      activeTab = null;
      shadow._mvuHudTab = null;
    }

    // 局部刷新抽屉：切页签时仅更新 drawer 与按钮 active 类，不销毁整棵 HUD DOM
    const drawer = el('div', 'body');
    drawer.style.display = activeTab ? 'flex' : 'none';
    const railBtns = new Map();

    const updateDrawerOnly = () => {
      for (const [k, btn] of railBtns.entries()) {
        btn.classList.toggle('active', activeTab === k);
      }
      if (!activeTab) {
        drawer.style.display = 'none';
        drawer.replaceChildren();
        return;
      }
      drawer.style.display = 'flex';
      // R-E: 抽屉条目直接按分组推入数组，杜绝同名 Buff（如力量/敏捷/DC）或同名道具覆盖基础属性显示
      const flatEntries = [];
      const pushEntries = (obj, labelPrefix = '', rowClsFn = null) => {
        if (!isObj(obj)) return;
        for (const [ek, ev] of Object.entries(obj)) {
          if (isObj(ev)) {
            for (const [sk, sv] of Object.entries(ev)) {
              const txt = isObj(sv) ? JSON.stringify(sv) : String(sv);
              flatEntries.push([`${labelPrefix}${ek} · ${sk}`, txt, rowClsFn ? rowClsFn(sk, txt) : '']);
            }
          } else {
            const txt = String(ev);
            flatEntries.push([`${labelPrefix}${ek}`, txt, rowClsFn ? rowClsFn(ek, txt) : '']);
          }
        }
      };

      if (activeTab === 'world') {
        if (vm.inWar) {
          pushEntries(combat);
        } else {
          if (vm.objective) flatEntries.push(['当前目标', vm.objective, 'gold']);
          pushEntries(data['任务']);
        }
      } else if (activeTab === 'unit') {
        if (f.hasExp) flatEntries.push(['EXP', `${vm.exp}/${vm.nextExp} (${vm.expPct}%)`, 'gold']);
        if ('熟练加值' in p) flatEntries.push(['PB', `+${vm.pb}`, '']);
        if (f.hasDc) flatEntries.push(['DC', String(vm.dc), '']);
        extraProtagFields.forEach(([pk, pv]) => flatEntries.push([pk, pv, '']));
        if (f.hasAttrs) pushEntries(data['属性']);
        if (f.hasBuffs) pushEntries(data['状态Buff'], '✦ ', (_k, v) => (/[（(]\s*负面\s*[）)]/.test(v) ? 'foe' : 'gold'));
      } else if (activeTab === 'bag') {
        if ('当前武器' in p) flatEntries.push(['武器', String(p['当前武器']), 'gold']);
        if ('当前防具' in p) flatEntries.push(['防具', String(p['当前防具']), 'gold']);
        pushEntries(data['道具']);
      } else if (activeTab === 'skill') {
        pushEntries(data['技能']);
      } else if (activeTab === 'npc') {
        pushEntries(data['角色']);
      } else if (activeTab.startsWith('custom:')) {
        pushEntries(data[activeTab.slice(7)]);
      }

      const frag = hostDoc.createDocumentFragment();
      if (!flatEntries.length) frag.appendChild(el('div', 'sub', '（暂无记录）'));
      else flatEntries.forEach(([ek, evText, rowCls]) => {
        frag.appendChild(el('div', rowCls ? `row ${rowCls}` : 'row', null, [
          el('div', 'row-top', null, [el('span', null, ek)]),
          el('div', 'sub', evText)
        ]));
      });
      drawer.replaceChildren(frag);
    };

    let rail = null;
    if (tabs.length > 0) {
      rail = el('div', 'cmd-rail');
      tabs.forEach(([k, lbl]) => {
        const b = el('button', `cmd-btn${activeTab === k ? ' active' : ''}`, lbl);
        b.type = 'button';
        b.addEventListener('click', () => {
          activeTab = activeTab === k ? null : k;
          shadow._mvuHudTab = activeTab;
          updateDrawerOnly();
        });
        railBtns.set(k, b);
        rail.appendChild(b);
      });
    }
    if (activeTab) updateDrawerOnly();

    const atmoId = vm.atmosphere?.id || (vm.inWar ? 'war' : 'day');
    const shell = el('div', 'shell', null, [head, vitals, rail, drawer]);
    const hudFrame = el('div', `frame atmo-${atmoId}${vm.inWar ? ' war' : ''}`, null, [shell]);

    let deltaSlot = null;
    if (hasDelta) {
      deltaSlot = el('div');
      const mountDelta = () => {
        const node = (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded)
          ? buildFoldedDeltaEl(vm.turnDelta, () => {
              shadow._mvuDeltaExpanded = true;
              shadow._mvuDataHash = '';
              shadow._mvuRenderSig = '';
              mountDelta();
            })
          : buildTurnDeltaEl(vm.turnDelta, ctx.floorId, { atmo: atmoId, loc: vm.loc, mesEl: ctx.mesEl });
        destroyStagesIn(deltaSlot);
        if (node) { deltaSlot.replaceChildren(node); activateStagesIn(deltaSlot); }
      };
      mountDelta();
    }

    const wrap = deltaSlot ? el('div', 'hud-stack', null, [deltaSlot, hudFrame]) : hudFrame;
    mountShadowContent(shadow, wrap);
  }

  function renderFightCard(shadow, ctx) {
    if (!PREFS.enableFight) { clearShadowSafe(shadow); return; }
    const d = parseFightData(ctx.raw);
    const isSettle = Boolean(d.isSettlement && !d.isCheck && d.actions.length === 0);
    const shortTitle = isSettle
      ? `结算 · ${d.topic || '重要变动'}`
      : (d.isCheck ? `检定 · ${d.topic || '技能判定'}` : `战斗 · ${d.round || '交锋'}`);
    if (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuFightExpanded) {
      return renderFoldedBar(shadow, `${isSettle ? '✦' : '⚔'} ${shortTitle}`, () => {
        shadow._mvuFightExpanded = true;
        if (shadow.host) shadow.host.dataset.mvuHash = '';
        renderFightCard(shadow, ctx);
      });
    }

    const body = el('div', 'body');
    const stageKind = isSettle ? 'loot' : (d.isCheck ? 'check' : 'combat');
    const stage = maybeCreateStage(stageKind, d, { floorId: ctx.floorId, mesEl: ctx.mesEl, atmo: ctx.env?.atmo, loc: ctx.env?.loc, heroRole: ctx.env?.heroRole });
    if (stage) body.appendChild(stage);

    let hasRenderedRows = false;
    if (isSettle) {
      d.changes.forEach(ch => {
        body.appendChild(el('div', 'row gold', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 变动')]),
          el('div', 'sub', ch)
        ]));
        hasRenderedRows = true;
      });
      d.rules.forEach(rl => {
        body.appendChild(el('div', 'row', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 规则')]),
          el('div', 'sub', rl)
        ]));
        hasRenderedRows = true;
      });
      if (d.effect) {
        body.appendChild(el('div', 'row gold', null, [el('div', 'sub', d.effect)]));
        hasRenderedRows = true;
      }
      if (d.settlement) {
        body.appendChild(el('div', 'row gold', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 结算')]),
          el('div', 'sub', d.settlement)
        ]));
        hasRenderedRows = true;
      }
    } else if (d.isCheck && d.actions.length === 0) {
      const checkList = (Array.isArray(d.checks) && d.checks.length > 0)
        ? d.checks
        : ((d.formula || d.result || d.effect) ? [{ topic: d.topic, formula: d.formula, result: d.result, effect: d.effect }] : []);
      checkList.forEach((ck, cIdx) => {
        if (ck.formula || ck.result) {
          const ckOutcome = classifyOutcome(ck.result, ck.formula);
          const ckPillCls = ckOutcome === 'crit' ? 'y' : ((ckOutcome === 'miss' || ckOutcome === 'fumble') ? 'r' : 'g');
          body.appendChild(el('div', 'row', null, [
            el('div', 'row-top', null, [
              el('span', null, ck.topic || (checkList.length > 1 ? `检定 #${cIdx + 1}` : (d.topic || '检定算式'))),
              el('span', `pill ${ckPillCls}`, ck.result || '结算')
            ]),
            ck.formula ? el('div', 'sub', ck.formula) : null
          ]));
          hasRenderedRows = true;
        }
        if (ck.effect) {
          body.appendChild(el('div', 'row gold', null, [el('div', 'sub', ck.effect)]));
          hasRenderedRows = true;
        }
      });
      d.rules.forEach(rl => {
        body.appendChild(el('div', 'row', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 规则')]),
          el('div', 'sub', rl)
        ]));
        hasRenderedRows = true;
      });
    } else {
      d.actions.forEach(a => {
        body.appendChild(el('div', `row${a.side === 'foe' ? ' foe' : ''}`, null, [
          el('div', 'row-top', null, [
            el('span', null, `${a.side === 'foe' ? '▪ 敌: ' : (a.isCompanion ? '▸ 友: ' : '▸ 我: ')}${a.move || '行动'}`),
            (a.result || a.dmg) ? el('span', `pill ${a.side === 'foe' ? 'r' : 'g'}`, `${a.result}${a.dmg ? ' ' + a.dmg : ''}`.trim()) : null
          ]),
          a.roll ? el('div', 'sub', a.roll) : null
        ]));
        hasRenderedRows = true;
      });
      d.statuses.forEach(st => {
        const pVal = (st.hp !== null && st.maxHp !== null) ? pct(st.hp, st.maxHp) : 100;
        const fill = el('div', `fill ${st.side === 'foe' ? 'foe' : (pVal <= 30 ? 'low' : (pVal <= 60 ? 'mid' : ''))}`);
        fill.style.width = `${pVal}%`;
        body.appendChild(el('div', `row${st.side === 'foe' ? ' foe' : ''}`, null, [
          el('div', 'row-top', null, [
            el('span', null, st.name),
            el('span', `pill ${st.side === 'foe' ? 'r' : 'g'}`, `${st.hp !== null ? `HP ${st.hp}/${st.maxHp}` : ''}${st.tag ? ` [${st.tag}]` : ''}`.trim() || '状态')
          ]),
          st.hp !== null ? el('div', 'track', null, [fill]) : null
        ]));
        hasRenderedRows = true;
      });
      if (d.effect) {
        body.appendChild(el('div', 'row gold', null, [el('div', 'sub', d.effect)]));
        hasRenderedRows = true;
      }
      if (d.settlement) {
        body.appendChild(el('div', 'row gold', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 结算')]),
          el('div', 'sub', d.settlement)
        ]));
        hasRenderedRows = true;
      }
      if (d.baseline) {
        body.appendChild(el('div', 'row muted', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 基线')]),
          el('div', 'sub', d.baseline)
        ]));
        hasRenderedRows = true;
      }
    }

    if (!hasRenderedRows && d.rawLines.length > 0) {
      d.rawLines.forEach(line => body.appendChild(el('div', 'row', null, [el('div', 'sub', line)])));
    }

    const headPill = isSettle
      ? el('span', 'pill y', 'SETTLEMENT')
      : (d.init ? el('span', 'pill y', d.init) : el('span', `pill ${d.isCheck ? 'g' : 'r'}`, d.isCheck ? 'CHECK' : 'COMBAT'));
    const shell = el('div', 'shell', null, [
      el('div', 'head', null, [
        el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(shortTitle)]),
        headPill
      ]),
      body
    ]);
    mountShadowContent(shadow, el('div', `frame${(d.isCheck || isSettle) ? '' : ' war'}`, null, [shell]));
  }

  function renderCharCard(shadow, ctx) {
    shadow._mvuSyncRosterBtn = null;
    if (!PREFS.enableCharacter) { clearShadowSafe(shadow); return; }
    const d = parseCharData(ctx.raw);
    if (ctx.depth > PREFS.charMaxDepth && !shadow._mvuCharExpanded) {
      return renderFoldedBar(shadow, `◈ 角色卡：${d.coreName}`, () => {
        shadow._mvuCharExpanded = true;
        if (shadow.host) shadow.host.dataset.mvuHash = '';
        renderCharCard(shadow, ctx);
      });
    }

    const isSaved = isRosterMatched(d.coreName, CoreBridge.getRosterNames());
    const saveBtn = el('button', `btn${isSaved ? ' ok' : ''}`, isSaved ? '↻ 更新并锁定' : '＋ 存入并锁定');
    saveBtn.type = 'button';
    saveBtn.title = '立即存入专属世界书并开启永久保留（删楼回档不移除）';
    const applyRosterBtnState = (rosterNames) => {
      if (!saveBtn.isConnected || saveBtn.disabled) return;
      const savedNow = isRosterMatched(d.coreName, rosterNames);
      if (!savedNow) {
        delete saveBtn.dataset.mvuManualSaved;
        saveBtn.className = 'btn';
        saveBtn.textContent = '＋ 存入并锁定';
        return;
      }
      saveBtn.className = 'btn ok';
      saveBtn.textContent = saveBtn.dataset.mvuManualSaved === '1' ? '✓ 已存并锁定' : '↻ 更新并锁定';
    };
    shadow._mvuSyncRosterBtn = applyRosterBtnState;
    saveBtn.addEventListener('click', async () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      saveBtn.textContent = '写入中…';
      try {
        const res = await CoreBridge.saveChar(ctx.raw, { floorId: ctx.floorId, manual: true });
        if (!saveBtn.isConnected) return;
        if (res && res.synced) {
          saveBtn.dataset.mvuManualSaved = '1';
          saveBtn.className = 'btn ok';
          saveBtn.textContent = '✓ 已存并锁定';
        } else {
          delete saveBtn.dataset.mvuManualSaved;
          saveBtn.className = 'btn';
          saveBtn.textContent = CoreBridge.isConnected() ? '⚠ 已暂存待同步' : '⚠ 未启用核心引擎';
        }
      } catch (_) {
        if (!saveBtn.isConnected) return;
        delete saveBtn.dataset.mvuManualSaved;
        saveBtn.className = 'btn';
        saveBtn.textContent = '✕ 写入失败';
      } finally {
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    });

    const body = el('div', 'body');
    const stage = maybeCreateStage('character', d, { floorId: ctx.floorId, mesEl: ctx.mesEl, atmo: ctx.env?.atmo, loc: ctx.env?.loc });
    if (stage) body.appendChild(stage);
    if (d.role || d.panel) {
      body.appendChild(el('div', 'pills', null, [
        d.role ? el('span', 'pill y', d.role) : null,
        d.panel ? el('span', 'pill c', d.panel) : null
      ]));
    }
    d.details.forEach(it => body.appendChild(el('div', 'row', null, [
      el('div', 'row-top', null, [el('span', null, `▸ ${it.k}`)]),
      el('div', 'sub', it.v)
    ])));

    const isEnemy = /敌方|敌对|首领|反派|BOSS/i.test(d.camp);
    const shell = el('div', 'shell', null, [
      el('div', 'head', null, [
        el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(`◈ ${d.target}`)]),
        saveBtn
      ]),
      body
    ]);
    mountShadowContent(shadow, el('div', `frame${isEnemy ? ' war' : ''}`, null, [shell]));
  }

