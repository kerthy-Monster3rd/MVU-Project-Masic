  function renderUniversalConsole(body, helpers = {}) {
    const { runModeInstall, closeCoreModal, invokeTerminalAction } = helpers;
    const hasActiveState = Boolean(isPlainObj(uiState.originalData) || lastInitVarSource);
    const hasRender = Boolean(hostWin.__MVU_RENDER__);
    const hasAtlas = Boolean(hostWin.__MVU_MAP_ATLAS__);
    const hasWbApi = typeof getChatWorldbookName === 'function' || typeof getWorldbook === 'function';

    /* ---- 0. 中枢总览（精简首屏，五列职责索引折叠收纳于自检卡下方免占小屏高度） ---- */
    const hero = hostDoc.createElement('div');
    hero.className = 'guide-hero';
    const heroTitle = hostDoc.createElement('div');
    heroTitle.className = 'guide-hero-title';
    heroTitle.textContent = '◈ 剧场中枢 · 万用控制台';
    const heroSub = hostDoc.createElement('div');
    heroSub.className = 'guide-hero-sub';
    heroSub.textContent = '顶部五列可随时切换各功能页；本页集成底座自检、开局模板与「机制说明 + 快捷调节」双折叠总控。';
    hero.append(heroTitle, heroSub);
    body.appendChild(hero);

    const rs = lastRulesetScan;
    const hasSubApi = Boolean(hostWin.__MVU_SUBAPI__);
    const wbStepOk = Boolean(rs && (rs.mode === 'single_ready' || (rs.mode === 'dual_ready' && hasSubApi)) && !rs.inGlobalBook);
    const needQuickGuide = !hasActiveState || (Boolean(rs) && !wbStepOk);
    if (needQuickGuide) {
      const qCard = hostDoc.createElement('div');
      qCard.className = 'guide-hero';
      qCard.style.borderLeftColor = 'var(--cyan)';
      const qTitle = hostDoc.createElement('div');
      qTitle.className = 'guide-hero-title';
      qTitle.style.color = 'var(--cyan)';
      qTitle.textContent = '🧭 新手 3 步开局向导（全绿后自动收起）';
      const qList = hostDoc.createElement('div');
      qList.className = 'diag-grid';
      const mkStep = (stepNo, title, ok, desc) => {
        const it = hostDoc.createElement('div');
        it.className = `diag-item ${ok ? 'ok' : 'warn'}`;
        it.innerHTML = `<div class="diag-top"><span>${stepNo} ${escapeHtml(title)}</span><span class="${ok ? 'diag-ok' : 'diag-warn'}">${ok ? '✓ 完成' : '○ 待办'}</span></div><div class="sub-note">${escapeHtml(desc)}</div>`;
        qList.appendChild(it);
      };
      const wbDesc = !rs
        ? '正在检测当前角色卡绑定的规则世界书…'
        : (wbStepOk
          ? (rs.mode === 'dual_ready' ? '已对齐双模规则书' : '已绑定角色卡单模规则书')
          : (rs.inGlobalBook
            ? '规则书误挂在全局书，请改绑当前角色卡'
            : (rs.mode === 'partial'
              ? '已载入规则书，但通用裁决或实时档案条目未全开'
              : (rs.mode === 'mixed'
                ? 'DSL 与单模尾锚开关不齐，请核对单/双模配置'
                : (rs.mode === 'dual_ready' && !hasSubApi
                  ? 'DSL 已关灯但未启用副API脚本，请启用副API或恢复单模'
                  : '请将 MVU 规则世界书绑定至当前角色卡')))));
      mkStep('①', '绑定规则世界书', wbStepOk, wbDesc);
      mkStep('②', '启用状态账本', hasActiveState, hasActiveState ? '状态账本运行中' : '在下方点「⚔️ 冒险模式」或「📖 剧情模式」一键开局');
      mkStep('③', '可选双模/外观', hasRender, hasRender ? (hasSubApi ? '渲染与副API已就绪，按需在「⚡ 副API」切双模' : '像素渲染已就绪，直接发消息即可开玩') : '未装像素渲染脚本（纯算术仍可正常运行）');
      qCard.append(qTitle, qList);
      body.appendChild(qCard);
    }

    /* ---- 1. 底座运行自检 + 高频即时操作（常驻直达，老手零折叠负担） ---- */
    const statusCard = hostDoc.createElement('div');
    statusCard.className = 'card';
    const stHead = hostDoc.createElement('div');
    stHead.className = 'row';
    stHead.style.justifyContent = 'space-between';
    stHead.innerHTML = `<b>🩺 底座自检与即时操作</b><span class="hub-pill cyan">Core v${escapeHtml(ENGINE_VER)}</span>`;
    statusCard.appendChild(stHead);

    const diagGrid = hostDoc.createElement('div');
    diagGrid.className = 'diag-grid';
    const addDiag = (name, ok, okTxt, warnTxt, subTxt) => {
      const it = hostDoc.createElement('div');
      it.className = `diag-item ${ok ? 'ok' : 'warn'}`;
      it.innerHTML = `<div class="diag-top"><span>${escapeHtml(name)}</span><span class="${ok ? 'diag-ok' : 'diag-warn'}">${escapeHtml(ok ? okTxt : warnTxt)}</span></div><div class="sub-note">${escapeHtml(subTxt)}</div>`;
      diagGrid.appendChild(it);
    };
    addDiag('实时状态账本', hasActiveState, '● 运行中', '○ 待启用', hasActiveState ? (lastInitVarSource ? `来源：${lastInitVarSource}` : '已读取当前对话状态') : '选择下方模式模板即可启用');
    if (!rs) {
      addDiag('规则世界书', false, '● 就绪', '○ 检测中', '正在只读检测当前对话绑定的 MVU 规则世界书…');
    } else if (rs.mode === 'no_api') {
      addDiag('规则世界书', false, '● 就绪', '○ 受限', '当前酒馆助手未提供世界书读取接口');
    } else if (rs.mode === 'missing') {
      addDiag('规则世界书', false, '● 就绪', '⚠ 未绑定', '未检测到 [MVU_GM_CORE]/[MVU_LIVE_STATE]，请绑定规则世界书至角色卡');
    } else if (rs.mode === 'partial') {
      addDiag('规则世界书', false, '● 就绪', '⚠ 条目未全开', `已载入《${rs.sourceBook}》，但通用裁决或实时档案条目处于关闭状态`);
    } else if (rs.mode === 'dual_ready') {
      addDiag('规则世界书', hasSubApi, '● 双模就绪', '⚠ 缺副API脚本', hasSubApi
        ? `《${rs.sourceBook}》主AI代码法典已关灯，已对接副API`
        : `《${rs.sourceBook}》DSL已关灯但未启用副API脚本，请启用副API或恢复单模`);
    } else if (rs.mode === 'single_ready') {
      addDiag('规则世界书', !rs.inGlobalBook, '● 单模就绪', '⚠ 挂在全局书', rs.inGlobalBook
        ? `《${rs.sourceBook}》当前挂在全局世界书，建议改绑角色卡防串题材`
        : `《${rs.sourceBook}》裁决法典与实时账本均已启用`);
    } else {
      addDiag('规则世界书', false, '● 就绪', '⚠ 开关不齐', `《${rs.sourceBook}》DSL 与单模尾锚开关不一致，请核对单/双模配置`);
    }
    addDiag('像素渲染引擎', hasRender, '● 已连接', '○ 未启用', hasRender ? 'HD-2D 皮肤、剧场与状态栏就绪' : '纯视觉层，未启用不影响算术');
    addDiag('地图与角色志', hasAtlas, '● 已连接', '○ 未启用', hasAtlas ? '探索地图与世界书归档就绪' : '启用后自动绘地图与归档人物');
    addDiag('酒馆助手接口', hasWbApi, '● 正常', '○ 受限', hasWbApi ? '支持读写对话专属世界书' : '未检测到世界书读写接口');
    statusCard.appendChild(diagGrid);

    const toolsZone = hostDoc.createElement('div');
    toolsZone.className = 'act-zone';
    const toolsLbl = hostDoc.createElement('div');
    toolsLbl.className = 'act-zone-lbl';
    toolsLbl.textContent = '⚡ 日常快捷工具与扩展入口';
    toolsZone.appendChild(toolsLbl);

    const toolsRow = hostDoc.createElement('div');
    toolsRow.className = 'row';
    const bRecalc = hostDoc.createElement('button');
    bRecalc.className = 'btn gold';
    bRecalc.type = 'button';
    bRecalc.textContent = '🔄 刷新最新楼层';
    bRecalc.addEventListener('click', async () => {
      const myToken = chatSessionToken;
      bRecalc.disabled = true; bRecalc.textContent = '刷新中…';
      try {
        const id = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        if (id >= 0) {
          const ok = await processMessage(id, false, true);
          if (!isSessionAlive(myToken)) return;
          if (ok) {
            await loadFloorIntoEditor(id, { silentInConsole: true });
            if (isSessionAlive(myToken)) notify('success', `已刷新第 ${id} 楼状态`);
          } else if (initVarMissingForChat && !lastInitVarSource) {
            notify('warn', '本对话尚未启用状态账本，请先在下方点击「⚔️ 冒险模式」或「📖 剧情模式」启用');
          }
        } else {
          notify('warn', '当前对话暂无可刷新的楼层');
        }
      } finally {
        if (bRecalc.isConnected) { bRecalc.disabled = false; bRecalc.textContent = '🔄 刷新最新楼层'; }
      }
    });
    toolsRow.appendChild(bRecalc);

    const opsActions = [];
    for (const act of customTerminalActions.values()) {
      if (act.slot === 'ops') opsActions.push(act);
    }
    opsActions.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || String(a.id || '').localeCompare(String(b.id || '')));
    for (const act of opsActions) {
      const ba = hostDoc.createElement('button');
      ba.className = `btn${act.btnClass ? ' ' + act.btnClass : ''}`;
      ba.type = 'button';
      ba.textContent = act.label;
      ba.addEventListener('click', () => invokeTerminalAction(act));
      toolsRow.appendChild(ba);
    }
    const bRecheckWb = hostDoc.createElement('button');
    bRecheckWb.className = 'btn';
    bRecheckWb.type = 'button';
    bRecheckWb.textContent = '🩺 重新自检';
    bRecheckWb.addEventListener('click', async () => {
      bRecheckWb.disabled = true; bRecheckWb.textContent = '检测中…';
      try {
        await scanRulesetWbReadOnly();
        if (uiState.open && uiState.mainMode === 'console') renderModal();
        notify('info', '已完成底座与规则世界书自检');
      } finally {
        if (bRecheckWb.isConnected) { bRecheckWb.disabled = false; bRecheckWb.textContent = '🩺 重新自检'; }
      }
    });
    toolsRow.appendChild(bRecheckWb);
    const diagFallbackWrap = hostDoc.createElement('div');
    diagFallbackWrap.style.display = 'none';
    const diagFallbackTa = hostDoc.createElement('textarea');
    diagFallbackTa.className = 'ta';
    diagFallbackTa.style.minHeight = '92px';
    diagFallbackTa.readOnly = true;
    diagFallbackWrap.appendChild(diagFallbackTa);

    const bDiagCopy = hostDoc.createElement('button');
    bDiagCopy.className = 'btn cyan';
    bDiagCopy.type = 'button';
    bDiagCopy.textContent = '📋 复制诊断包';
    bDiagCopy.addEventListener('click', async () => {
      bDiagCopy.disabled = true; bDiagCopy.textContent = '生成中…';
      try {
        const rep = await buildDiagnosticReport();
        const txt = JSON.stringify(rep, null, 2);
        const copied = await copyTextWithFallback(txt);
        if (copied) {
          diagFallbackWrap.style.display = 'none';
          notify('success', '已复制脱敏环境诊断包到剪贴板（不含正文与 API Key）');
        } else {
          diagFallbackTa.value = txt;
          diagFallbackWrap.style.display = 'block';
          diagFallbackTa.focus();
          diagFallbackTa.select();
          notify('warn', '当前非 HTTPS 环境不支持自动复制，已在下方展开并全选请手动复制');
        }
      } finally {
        if (bDiagCopy.isConnected) { bDiagCopy.disabled = false; bDiagCopy.textContent = '📋 复制诊断包'; }
      }
    });
    toolsRow.appendChild(bDiagCopy);
    toolsZone.append(toolsRow, diagFallbackWrap);
    statusCard.appendChild(toolsZone);

    const modeZone = hostDoc.createElement('div');
    modeZone.className = 'act-zone mode-zone';
    const modeLbl = hostDoc.createElement('div');
    modeLbl.className = 'act-zone-lbl';
    modeLbl.textContent = hasActiveState ? '📦 开局档案切换（低频 · 覆写需二次确认）' : '📦 选择模式一键初始化状态账本';
    const actNote = hostDoc.createElement('div');
    actNote.className = 'sub-note';
    actNote.textContent = hasActiveState
      ? '切换模式将覆写本对话初始档案并重算后续楼层（需二次确认）。切至剧情模式后，建议同步在世界书关闭战斗三件组（GM/DSL/伤害骰池）；旧楼正文战报卡片属历史记录不会被抹除。'
      : '本对话尚未启用状态账本，选择「冒险模式」或「剧情模式」即可一键初始化。';
    const modeRow = hostDoc.createElement('div');
    modeRow.className = 'row';

    const bInitStd = hostDoc.createElement('button');
    bInitStd.className = 'btn';
    bInitStd.type = 'button';
    bInitStd.textContent = '⚔️ 冒险模式';
    bindTwoStepAction(bInitStd, '⚔️ 冒险模式', '⚠ 确认覆写冒险模式？', () => runModeInstall(bInitStd, STANDARD_INIT_TEMPLATE, '冒险模式'), () => hasActiveState);

    const bInitLight = hostDoc.createElement('button');
    bInitLight.className = 'btn';
    bInitLight.type = 'button';
    bInitLight.textContent = '📖 剧情模式';
    bindTwoStepAction(bInitLight, '📖 剧情模式', '⚠ 确认覆写剧情模式？', () => runModeInstall(bInitLight, LIGHT_INIT_TEMPLATE, '剧情模式'), () => hasActiveState);
    modeRow.append(bInitStd, bInitLight);

    for (const [, tpl] of customInitTemplates.entries()) {
      const bc = hostDoc.createElement('button');
      bc.className = 'btn';
      bc.type = 'button';
      bc.textContent = `📦 ${tpl.label}`;
      bindTwoStepAction(bc, `📦 ${tpl.label}`, `⚠ 确认覆写「${tpl.label}」？`, () => runModeInstall(bc, tpl.template, tpl.label), () => hasActiveState);
      modeRow.appendChild(bc);
    }
    modeZone.append(modeLbl, actNote, modeRow);
    statusCard.appendChild(modeZone);

    const chatPackLocked = isChatRulePackLocked();
    if (activeChatOverrideKeys.size > 0 || chatPackLocked) {
      const ovNote = hostDoc.createElement('div');
      ovNote.style.cssText = 'font-size:11px;color:var(--cyan);';
      if (chatPackLocked && activeChatOverrideKeys.size > 0) {
        const rpDiagTop = getRulePackDiagnostics();
        ovNote.textContent = `🔒 当前角色卡已通过 [InitVar] 锁定规则包「${rpDiagTop.activeLabel || rpDiagTop.activeId}」及 ${activeChatOverrideKeys.size} 项专属规则（仅本对话生效）`;
      } else if (chatPackLocked) {
        const rpDiagTop = getRulePackDiagnostics();
        ovNote.textContent = `🔒 当前角色卡已通过 [InitVar] 锁定规则包「${rpDiagTop.activeLabel || rpDiagTop.activeId}」（仅本对话生效）`;
      } else {
        ovNote.textContent = `🔒 当前角色卡已通过 [InitVar] 锁定 ${activeChatOverrideKeys.size} 项专属规则（仅本对话生效）`;
      }
      statusCard.appendChild(ovNote);
    }
    const ctxLenCheck = getSTContext();
    const aiFloorCnt = Array.isArray(ctxLenCheck?.chat)
      ? ctxLenCheck.chat.reduce((acc, m, idx) => acc + ((idx === 0 || !m?.is_user) ? 1 : 0), 0)
      : 0;
    if (aiFloorCnt >= 150 && CONFIG.keepRecentFloors === 0) {
      const longWarn = hostDoc.createElement('div');
      longWarn.className = 'guide-box warn';
      longWarn.style.display = 'flex';
      longWarn.style.flexDirection = 'column';
      longWarn.style.gap = '6px';
      const lwTxt = hostDoc.createElement('div');
      lwTxt.textContent = `⚠ 当前对话已达 ${aiFloorCnt} 栋 AI 楼且保留全部历史快照；手机端超长局建议开启存档瘦身（保留近 40 楼）以防读写变慢。`;
      const lwBtn = hostDoc.createElement('button');
      lwBtn.className = 'btn gold';
      lwBtn.type = 'button';
      lwBtn.textContent = '⚡ 一键设为保留近 40 楼';
      lwBtn.addEventListener('click', () => {
        if (setUserPref('keepRecentFloors', 40)) {
          notify('success', '已开启历史快照瘦身：仅保留最近 40 楼（下轮自动生效）');
          renderModal();
        }
      });
      longWarn.append(lwTxt, lwBtn);
      statusCard.appendChild(longWarn);
    }
    body.appendChild(statusCard);

    /* ---- 1.5 顶栏五列功能速查（默认收起，保留小白指引与快捷跳转） ---- */
    const navFold = hostDoc.createElement('details');
    navFold.className = 'hub-fold';
    const navSum = hostDoc.createElement('summary');
    navSum.textContent = '🧭 顶栏五列功能说明（地图 / 角色 / 外观 / 状态 / 总控）';
    const navGrid = hostDoc.createElement('div');
    navGrid.className = 'hub-nav-grid';
    navGrid.style.marginTop = '7px';
    const navItems = [
      {
        k: '🗺️ 地图', v: '探索轨迹、地形节点与地标清理',
        onClick: () => {
          const act = customTerminalActions.get('atlas');
          if (act) invokeTerminalAction(act);
          else if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('atlas'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      },
      {
        k: '♟ 角色', v: '登场人物志、经历归档与永久锁定',
        onClick: () => {
          const act = customTerminalActions.get('roster');
          if (act) invokeTerminalAction(act);
          else if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('roster'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      },
      {
        k: '🎨 外观', v: '主题皮肤、像素剧场、收起楼数与文字替换',
        onClick: () => {
          const act = customTerminalActions.get('render');
          if (act) invokeTerminalAction(act);
          else if (hostWin.__MVU_RENDER__?.openConsole) { closeCoreModal(); hostWin.__MVU_RENDER__.openConsole(); }
          else notify('warn', '未启用「像素渲染引擎」扩展脚本');
        }
      },
      {
        k: '📋 状态', v: '实时状态账本、历史楼层修订与源码编辑',
        onClick: () => { uiState.mainMode = 'editor'; renderModal(); }
      },
      {
        k: '⚙️ 总控（当前）', v: '部件自检、开局模板、算术托管与机制百科',
        here: true
      }
    ];
    navItems.forEach((ni) => {
      const btn = hostDoc.createElement('button');
      btn.type = 'button';
      btn.className = `hub-nav-item${ni.here ? ' here' : ''}`;
      const spK = hostDoc.createElement('span'); spK.className = 'hub-nav-k'; spK.textContent = ni.k;
      const spV = hostDoc.createElement('span'); spV.className = 'hub-nav-v'; spV.textContent = ni.v;
      btn.append(spK, spV);
      if (typeof ni.onClick === 'function') btn.addEventListener('click', ni.onClick);
      navGrid.appendChild(btn);
    });
    navFold.append(navSum, navGrid);
    body.appendChild(navFold);

    /* ---- 通用原地微控构建器（零整屏重绘、零折叠跳动、实时同步状态胶囊） ---- */
    const appendCoreToggle = (box, key, lbl, sub, onChanged = null) => {
      const locked = activeChatOverrideKeys.has(key);
      const row = hostDoc.createElement('div'); row.className = 'opt-row';
      const info = hostDoc.createElement('div'); info.className = 'opt-info';
      const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = locked ? `${lbl} 🔒本卡锁定` : lbl;
      const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
      info.append(sp, sb);
      const tb = hostDoc.createElement('button'); tb.className = `btn${CONFIG[key] ? ' on' : ''}`; tb.type = 'button';
      tb.style.flexShrink = '0';
      tb.textContent = CONFIG[key] ? '● 开启' : '○ 关闭';
      if (locked) {
        tb.disabled = true;
        tb.title = '由当前角色卡专属设定锁定';
      } else {
        tb.addEventListener('click', () => {
          const nextVal = !CONFIG[key];
          if (setUserPref(key, nextVal)) {
            tb.className = `btn${nextVal ? ' on' : ''}`;
            tb.textContent = nextVal ? '● 开启' : '○ 关闭';
            updateFabBadge();
            if (typeof onChanged === 'function') onChanged(nextVal);
            notify('info', `${lbl}：已${nextVal ? '开启' : '关闭'}`);
          }
        });
      }
      row.append(info, tb);
      box.appendChild(row);
    };

    const appendCoreNum = (box, key, lbl, sub, minVal, maxVal, onChanged = null, normalizeFn = null) => {
      const locked = activeChatOverrideKeys.has(key);
      const row = hostDoc.createElement('div'); row.className = 'opt-row';
      const info = hostDoc.createElement('div'); info.className = 'opt-info';
      const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = locked ? `${lbl} 🔒本卡锁定` : lbl;
      const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
      info.append(sp, sb);
      const inp = hostDoc.createElement('input'); inp.type = 'number'; inp.className = 'inp';
      inp.style.width = '78px'; inp.style.flexShrink = '0'; inp.min = String(minVal); inp.max = String(maxVal);
      inp.value = String(CONFIG[key] ?? 0);
      if (locked) {
        inp.disabled = true;
        inp.style.opacity = '0.58';
        inp.title = '由当前角色卡专属设定锁定';
      } else {
        inp.addEventListener('change', () => {
          let v = Math.max(minVal, Math.min(maxVal, Math.floor(Number(inp.value) || 0)));
          if (typeof normalizeFn === 'function') v = normalizeFn(v);
          if (setUserPref(key, v)) {
            inp.value = String(v);
            if (typeof onChanged === 'function') onChanged(v);
            notify('success', `${lbl}已设为 ${v}`);
          }
        });
      }
      row.append(info, inp);
      box.appendChild(row);
    };

    const appendCoreText = (box, key, lbl, placeholder) => {
      const locked = activeChatOverrideKeys.has(key);
      const wrap = hostDoc.createElement('div'); wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;padding:4px 0;';
      const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.style.fontSize = '11px';
      sp.textContent = locked ? `${lbl} 🔒本卡锁定` : lbl;
      const inp = hostDoc.createElement('input'); inp.className = 'inp'; inp.placeholder = placeholder;
      inp.value = String(CONFIG[key] || '');
      if (locked) {
        inp.disabled = true;
        inp.style.opacity = '0.58';
        inp.title = '由当前角色卡专属设定锁定';
      } else {
        inp.addEventListener('change', () => {
          if (setUserPref(key, inp.value.trim())) notify('success', '已保存升级奖励配置');
        });
      }
      wrap.append(sp, inp);
      box.appendChild(wrap);
    };

    const appendHubModule = ({ title, pillsBuilder, guideSummary, guideHtml, guideOpen = false, ctrlSummary, ctrlOpen = false, buildCtrl }) => {
      const mod = hostDoc.createElement('div');
      mod.className = 'hub-mod';
      const head = hostDoc.createElement('div');
      head.className = 'hub-mod-head';
      const tEl = hostDoc.createElement('span');
      tEl.className = 'hub-mod-title';
      tEl.textContent = title;
      const pillsWrap = hostDoc.createElement('div');
      pillsWrap.className = 'hub-pills';
      const refreshPills = () => {
        pillsWrap.replaceChildren();
        const items = typeof pillsBuilder === 'function' ? pillsBuilder() : [];
        items.forEach(({ text, cls }) => {
          const sp = hostDoc.createElement('span');
          sp.className = `hub-pill${cls ? ' ' + cls : ''}`;
          sp.textContent = text;
          pillsWrap.appendChild(sp);
        });
      };
      refreshPills();
      head.append(tEl, pillsWrap);
      mod.appendChild(head);

      const gDet = hostDoc.createElement('details');
      gDet.className = 'hub-fold';
      if (guideOpen) gDet.open = true;
      const gSum = hostDoc.createElement('summary');
      gSum.textContent = guideSummary || '📖 原理与机制说明';
      const gBody = hostDoc.createElement('div');
      gBody.className = 'guide-body';
      gBody.innerHTML = guideHtml;
      gDet.append(gSum, gBody);
      mod.appendChild(gDet);

      if (typeof buildCtrl === 'function') {
        const cDet = hostDoc.createElement('details');
        cDet.className = 'hub-fold ctrl';
        if (ctrlOpen) cDet.open = true;
        const cSum = hostDoc.createElement('summary');
        cSum.textContent = ctrlSummary || '🎛️ 微折叠控制台';
        const cBody = hostDoc.createElement('div');
        cBody.className = 'ctrl-body';
        buildCtrl(cBody, refreshPills);
        cDet.append(cSum, cBody);
        mod.appendChild(cDet);
      }

      body.appendChild(mod);
    };

    /* ---- 模块 01：剧场底座、缓存机制与真随机骰池 ---- */
    appendHubModule({
      title: '01 · 运行架构、缓存提速与真随机骰池',
      pillsBuilder: () => [
        { text: CONFIG.silentOnNonMvu ? '静默待机:开' : '静默待机:关', cls: CONFIG.silentOnNonMvu ? 'ok' : '' },
        { text: CONFIG.debugToast ? '纠错提示:开' : '纠错提示:静默', cls: CONFIG.debugToast ? 'warn' : '' }
      ],
      guideSummary: '📖 机制说明 · 记账分离、五组件分工、前缀缓存与「存在即启用」',
      guideHtml: `
        <p class="guide-p"><b>① 上下文边界与记账分离</b><br>大模型每次响应仅能读取有限字数的<span class="guide-hl">上下文（Token）</span>。长篇对话后，早期数值与背包易滑出视野。MVU 将叙事与记账彻底解耦：AI 在文末输出极简变量指令，由核心引擎通过真实算术落盘，并在下轮请求前将最新账本直接锚定至模型视野最前沿。</p>
        <div class="guide-kv">
          <span class="guide-k">预设 Preset</span><span class="guide-v">定义导演视角、分镜语法与叙事审美观（默认配套 Dramatron）。</span>
          <span class="guide-k">角色卡 Card</span><span class="guide-v">承载舞台背景、核心人设与开场切入点。</span>
          <span class="guide-k">世界书 Lore</span><span class="guide-v">规则法典与按需召回的辞典；静态规则前置，动态档案按词触发。</span>
          <span class="guide-k">正则 Regex</span><span class="guide-v">兼顾前端槽位美化与上下文去噪，屏蔽历史冗余代码。</span>
          <span class="guide-k">四件脚本</span><span class="guide-v"><b>核心引擎</b>司职算术与存档，<b>像素渲染</b>司职只读视觉，<b>地图角色志</b>司职地标与人物归档，可选 <b>副 API 编译</b> 实现双模后台记账。</span>
        </div>
        <div class="guide-box"><b>② 两个核心工程设计：</b><br>• <b>提示词缓存（Prompt Cache）</b>：前半段完全不变的静态规则可命中大模型前缀缓存，显著降低费用并缩短首字延迟；每轮必变的实时账本与骰池仅锚定在最末尾（深度 0），避免破坏缓存命中。<br>• <b>前置真随机骰池</b>：大模型天然倾向生成“顺眼数字”。由酒馆在发送请求前预先掷出真随机骰池，AI 严格按序号领用，确保检定客观公正。</div>
        <div class="guide-box"><b>③ 万用适配原则——「存在即启用」</b><br>无需改动脚本即可适配奇幻、克苏鲁、修仙、末世或都市题材：账本中存在哪些字段，界面与规则即自动启用对应机制。例如在「主角」下成对写入 <b>理智值(底线)</b> 与 <b>最大理智值</b>，归零即自动触发崩溃失控；在状态源码中新增开放顶层分类（如「势力声望」），状态栏将自动生成对应页签。</div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 非状态卡隐身待机与调试提示',
      buildCtrl(box, refreshPills) {
        appendCoreToggle(box, 'silentOnNonMvu', '非 MVU 对话自动隐身待机', '进入未开启状态账本的纯叙事对话时，悬浮球自动半透明退居边缘', refreshPills);
        appendCoreToggle(box, 'debugToast', '显示底层指令拦截提示（调试）', '开启后将弹出引擎拦截 AI 格式异常的细节通知，日常游玩建议保持关闭', refreshPills);
        const row = hostDoc.createElement('div'); row.className = 'row';
        const bEd = hostDoc.createElement('button'); bEd.className = 'btn'; bEd.type = 'button'; bEd.textContent = '📋 前往实时状态编辑器';
        bEd.addEventListener('click', () => { uiState.mainMode = 'editor'; renderModal(); });
        row.appendChild(bEd);
        box.appendChild(row);
      }
    });

    /* ---- 模块 02：算术夺权、规则托管与成长结算 ---- */
    const ARITH_KEYS = ['autoLevelUp', 'autoCombatClose', 'autoSwarmState', 'autoCalcAC', 'autoCalcDC', 'autoCalcConHp'];
    appendHubModule({
      title: '02 · 数值托管、战斗裁判与升级成长',
      pillsBuilder: () => {
        const onCnt = ARITH_KEYS.filter(k => Boolean(CONFIG[k])).length;
        return [
          { text: `托管 ${onCnt}/${ARITH_KEYS.length}`, cls: onCnt === ARITH_KEYS.length ? 'ok' : 'warn' },
          { text: CONFIG.protagonistMinHP > 0 ? `保底HP:${CONFIG.protagonistMinHP}` : '允许重伤归零', cls: CONFIG.protagonistMinHP > 0 ? 'cyan' : '' }
        ];
      },
      guideSummary: '📖 机制说明 · 算术夺权原理、常见缩写 (HP/AC/DC/PB) 与六类尾标',
      guideHtml: `
        <p class="guide-p"><b>① 算术夺权原则</b><br>让模型专注剧情演绎与极简意图声明，将全部易出错的衍生计算收归程序托管：受击自动按 <span class="guide-hl">(护盾) → (载具) → 生命值</span> 逐层结算；穿脱防具与护甲 Buff 自动重算 AC；体质与等级变动自动联动生命上限与抵抗 DC；敌方全灭自动清盘并回写友方血量。</p>
        <div class="guide-kv">
          <span class="guide-k">HP / MP</span><span class="guide-v">生命值与精力/法力。下方可设保底生命值：<b>0</b> 允许归零重伤脱战，<b>1</b> 即开启锁血保底。</span>
          <span class="guide-k">AC / DC</span><span class="guide-v"><b>AC</b> 为受击防御阈值；<b>DC</b> 为异常与控制抵抗难度（公式 <code>8 + PB + max(感调, 体调)</code>）。</span>
          <span class="guide-k">PB / 优劣势</span><span class="guide-v"><b>PB</b> 为随等级成长的熟练加值；<b>优劣势</b>恒定 ±3、同存抵消，自然 20 大成功、自然 1 大失败。</span>
          <span class="guide-k">六类尾标</span><span class="guide-v"><b>(护盾)</b> 外层吸伤 · <b>(载具)</b> 外甲耐久 · <b>(战时)</b> 脱战即清 · <b>(负面)</b> 长休可清 · <b>(永久)</b> 常驻不消 · <b>(底线)</b> 归零强制失控退场。</span>
        </div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 题材规则包、6 项自动结算开关、锁血保底与升级奖励',
      buildCtrl(box, refreshPills) {
        const rpDiag = getRulePackDiagnostics();
        const rpRow = hostDoc.createElement('div'); rpRow.className = 'opt-row';
        const rpInfo = hostDoc.createElement('div'); rpInfo.className = 'opt-info';
        const rpLbl = hostDoc.createElement('span'); rpLbl.className = 'opt-lbl';
        rpLbl.textContent = rpDiag.chatLocked ? '题材规则包 🔒本卡锁定' : '题材规则包';
        const rpSub = hostDoc.createElement('span'); rpSub.className = 'opt-sub';
        let rpSubText = `当前：${rpDiag.activeLabel || rpDiag.activeId} (${rpDiag.activeId}${rpDiag.activeVersion ? ' · v' + rpDiag.activeVersion : ''})`;
        if (rpDiag.chatRequestedId && !rpDiag.chatLocked) {
          rpSubText += ` · 本卡请求「${rpDiag.chatRequestedId}」未注册，已回退`;
        }
        rpSub.textContent = rpSubText;
        rpInfo.append(rpLbl, rpSub);
        const rpSel = hostDoc.createElement('select');
        rpSel.className = 'inp';
        rpSel.setAttribute('data-mvu-role', 'rulepack-select');
        rpSel.style.cssText = 'width:auto;max-width:190px;flex-shrink:0;';
        for (const p of listRulePacks()) {
          const opt = hostDoc.createElement('option');
          opt.value = p.id;
          opt.textContent = `${p.label || p.id} (${p.id})`;
          if (p.id === rpDiag.activeId) opt.selected = true;
          rpSel.appendChild(opt);
        }
        rpSel.value = rpDiag.activeId;
        if (rpDiag.chatLocked) {
          rpSel.disabled = true;
          rpSel.title = '由当前角色卡专属设定锁定';
        } else {
          rpSel.addEventListener('change', () => {
            const nextId = rpSel.value;
            if (setActiveRulePack(nextId)) {
              const cur = getActiveRulePack();
              notify('success', `已切换题材规则包：${cur?.label || nextId}`);
              updateFabBadge();
              renderModal();
            } else {
              rpSel.value = getRulePackDiagnostics().activeId;
            }
          });
        }
        rpRow.append(rpInfo, rpSel);
        box.appendChild(rpRow);
        appendCoreToggle(box, 'autoLevelUp', '经验达标自动升级', '经验满自动升级、增长血蓝上限并按下方配置发放成长道具', refreshPills);
        appendCoreToggle(box, 'autoCombatClose', '敌方清零自动结束战斗', '所有敌方 HP 归零后自动清空战场、清除战时 Buff 并回写友方血量', refreshPills);
        appendCoreToggle(box, 'autoSwarmState', '敌群半血自动切换「崩溃」', '集群敌人生命值降至 50% 及以下时自动解除围攻加成', refreshPills);
        appendCoreToggle(box, 'autoCalcAC', '装备与 Buff 自动重算护甲 (AC)', '穿脱防具或增减自身 AC 词条时自动接管护甲计算', refreshPills);
        appendCoreToggle(box, 'autoCalcDC', '属性变动自动重算抵抗 (DC)', '感知、体质或熟练加值变化时自动更新异常抵抗难度', refreshPills);
        appendCoreToggle(box, 'autoCalcConHp', '体质变动自动联动生命上限', '体质调整值升降时按当前等级自动增减最大生命值', refreshPills);
        appendCoreNum(box, 'protagonistMinHP', '主角保底生命值（锁血保护）', '默认 0（允许归零触发重伤/退场）；设为 1 则开启不死保底', 0, 999, refreshPills);
        appendCoreText(box, 'levelUpSkillItem', '每次升级发放道具（留空=不发放）', '例：【精良】技能领悟卷轴(领悟或强化1技能)');
        appendCoreText(box, 'levelUpStatItem', '每升 2 级发放道具（留空=不发放）', '例：【稀有】属性潜能结晶(任意属性+1)');
      }
    });

    /* ---- 模块 03：三类深度、正则边界与视觉控制 ---- */
    appendHubModule({
      title: '03 · 视觉外观快捷项、深度概念与正则红线',
      pillsBuilder: () => {
        const ren = hostWin.__MVU_RENDER__;
        if (typeof ren?.getPrefs === 'function') {
          const rp = ren.getPrefs();
          const tList = typeof ren.getThemes === 'function' ? ren.getThemes() : [];
          const tName = tList.find(t => t.key === rp.theme)?.name || rp.theme;
          const extSkinPill = typeof ren.getActiveCardSkin === 'function' ? ren.getActiveCardSkin() : null;
          return [
            { text: extSkinPill ? '皮肤:外部融合接管' : `皮肤:${tName}`, cls: 'cyan' },
            { text: rp.enablePixelTheater ? '像素剧场:开' : '像素剧场:关', cls: rp.enablePixelTheater ? 'ok' : '' }
          ];
        }
        return [{ text: hasRender ? '渲染已连接' : '未启用渲染', cls: hasRender ? 'ok' : 'warn' }];
      },
      guideSummary: '📖 机制说明 · 发言身份层级、三类「深度」辨析与 13 条正则红线',
      guideHtml: `
        <p class="guide-p"><b>① 三种发言身份（权威层级）</b></p>
        <div class="guide-kv">
          <span class="guide-k">System 系统</span><span class="guide-v">最高权威法则。规则书、实时账本与世界书档案均以此身份注入，约束力最强。</span>
          <span class="guide-k">User 用户</span><span class="guide-v">舞台行动申报，经现实处境与资源校验后进入叙事裁决。</span>
          <span class="guide-k">Assistant 助手</span><span class="guide-v">既定演出历史，模型沿此文风与事实续写。</span>
        </div>
        <p class="guide-p"><b>② 三种彼此独立的「深度」</b></p>
        <ul class="guide-list">
          <li><span class="guide-em">世界书插入深度</span>：决定内容位于上下文的相对位置。最新一句为 <b>深度 0</b>（锚定实时账本与骰池）；<b>深度 3</b> 用于地标与人物辞典；<b>角色定义后</b> 存放静态规则以吃满缓存。</li>
          <li><span class="guide-em">酒馆正则去噪深度（D2+ / D4+）</span>：仅作用于发给 AI 的幕后提示词，屏幕显示不受影响。<b>D2+</b> 抽离 2 楼以前的旧变量指令与旧导演手记；<b>D4+</b> 抽离 4 楼以前的旧战报与旧角色卡，防止长局 Token 膨胀与注意力漂移。</li>
          <li><span class="guide-em">画面展开楼数（外观收起）</span>：纯本地前端省电设置。将较早楼层的面板折成轻量横条，点击即可展开，<b>不删除任何数据，也不影响 AI 记忆</b>。</li>
        </ul>
        <div class="guide-box danger"><b>③ 酒馆原生正则 · 绝对不可关闭的 6 条显示/哑占位红线：</b><br>MVU 的 <b>&lt;UpdateVariable&gt; / &lt;fight&gt; / &lt;character&gt; 哑占位</b> 与 Dramatron 的 <b>&lt;director_notes&gt; / &lt;time&gt; / &lt;world&gt; 美化</b> 属于「仅影响显示」正则，必须保持开启；一旦误关，战报与角色卡将失去挂载槽位，末尾变量指令会直接裸露在正文中。</div>
        <div class="guide-box warn"><b>④ 酒馆原生正则 · 提示词去噪联动与长局可选清单：</b><br>• <b>默认常开（单模）</b>：导演手记 (D2+)、历史变量 (D2+)、旧战报 &lt;fight&gt; (D4+)。<br>• <b>双 API 卸载切换</b>：启用「⚡ 副API」双模时，请在酒馆正则面板<b>关闭</b>历史变量 (D2+)、<b>开启</b>双模剥离全部变量 (D0+)，避免主 AI 偷看历史代码。<br>• <b>图志联动注意</b>：<b>旧角色卡 &lt;character&gt; (D4+)</b> 依赖「地图与角色志」自动将角色归档入世界书；若你<b>未启用地图与角色志脚本</b>，请在酒馆原生正则面板关闭该条，以免 4 楼后 AI 遗忘角色设定。<br>• <b>百层长局可选（默认关闭）</b>：超过百楼可在酒馆正则面板按需开启 <b>旧场记板 &lt;time&gt; (D10+)</b>；仅当在预设中开启「平行世界」并跑长局时，再开启 <b>旧平行蒙太奇 &lt;world&gt; (D6+)</b>。</div>
        <div class="guide-box"><b>⑤ 职责划界：酒馆原生正则 vs 渲染内置「自定义文字替换」</b><br>为保证跨版本兼容，上述 13 条酒馆原生正则统一在酒馆「正则」面板管理，脚本不越权修改；而「🎨 外观」中的 <b>自定义文字替换</b> 仅对屏幕正文普通文字做完全可逆的显示替换（自动跳过代码与系统槽位，内置防卡死熔断），<b>丝毫不影响发给 AI 的内容</b>，请勿将提示词去噪规则填入其中。</div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 常用皮肤、像素剧场与展开楼数（完整项见「🎨 外观」）',
      buildCtrl(box, refreshPills) {
        const ren = hostWin.__MVU_RENDER__;
        if (ren && typeof ren.getPrefs === 'function' && typeof ren.setPref === 'function') {
          const prefs = ren.getPrefs();
          const themes = typeof ren.getThemes === 'function' ? ren.getThemes() : [];
          const activeExtSkin = typeof ren.getActiveCardSkin === 'function' ? ren.getActiveCardSkin() : null;
          if (activeExtSkin) {
            const skinHint = hostDoc.createElement('div');
            skinHint.className = 'guide-box';
            skinHint.style.cssText = 'display:flex;flex-direction:column;gap:5px;';
            const shTxt = hostDoc.createElement('div');
            shTxt.textContent = `🎭 卡片外观当前由「${activeExtSkin.label || activeExtSkin.id}」接管；下方主题仅影响底座与未接管界面，切回内置色盘请在剧场设置关闭融合皮肤。`;
            skinHint.appendChild(shTxt);
            if (typeof activeExtSkin.onOpenSettings === 'function') {
              const shRow = hostDoc.createElement('div'); shRow.className = 'row';
              const shBtn = hostDoc.createElement('button');
              shBtn.className = 'btn cyan'; shBtn.type = 'button'; shBtn.textContent = '🎬 打开剧场皮肤设置';
              shBtn.addEventListener('click', () => {
                closeCoreModal();
                try { activeExtSkin.onOpenSettings(); } catch (_) {}
              });
              shRow.appendChild(shBtn);
              skinHint.appendChild(shRow);
            }
            box.appendChild(skinHint);
          }
          if (themes.length > 0) {
            const row = hostDoc.createElement('div'); row.className = 'opt-row';
            const info = hostDoc.createElement('div'); info.className = 'opt-info';
            info.innerHTML = '<span class="opt-lbl">全局主题皮肤</span><span class="opt-sub">三件套界面与像素剧场一键同步换肤</span>';
            const sel = hostDoc.createElement('select'); sel.className = 'sel compact';
            themes.forEach(t => {
              const o = hostDoc.createElement('option'); o.value = t.key; o.textContent = t.name;
              if (prefs.theme === t.key) o.selected = true;
              sel.appendChild(o);
            });
            sel.addEventListener('change', () => {
              if (ren.setPref('theme', sel.value)) {
                refreshPills();
                const tName = themes.find(t => t.key === sel.value)?.name || sel.value;
                const extNow = typeof ren.getActiveCardSkin === 'function' ? ren.getActiveCardSkin() : null;
                if (extNow) {
                  notify('warn', `已保存底座主题「${tName}」（当前卡片由「${extNow.label || extNow.id}」接管显示）`);
                } else {
                  notify('success', `已切换主题：${tName}`);
                }
              }
            });
            row.append(info, sel);
            box.appendChild(row);
          }

          const addRenToggle = (rk, lbl, sub) => {
            const row = hostDoc.createElement('div'); row.className = 'opt-row';
            const info = hostDoc.createElement('div'); info.className = 'opt-info';
            const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = lbl;
            const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
            info.append(sp, sb);
            let cur = Boolean(ren.getPrefs()?.[rk]);
            const tb = hostDoc.createElement('button'); tb.className = `btn${cur ? ' on' : ''}`; tb.type = 'button';
            tb.style.flexShrink = '0';
            tb.textContent = cur ? '● 开启' : '○ 关闭';
            tb.addEventListener('click', () => {
              const nextVal = !Boolean(ren.getPrefs()?.[rk]);
              if (ren.setPref(rk, nextVal)) {
                tb.className = `btn${nextVal ? ' on' : ''}`;
                tb.textContent = nextVal ? '● 开启' : '○ 关闭';
                refreshPills();
                notify('info', `${lbl}：已${nextVal ? '开启' : '关闭'}`);
              }
            });
            row.append(info, tb);
            box.appendChild(row);
          };

          addRenToggle('enableHud', '渲染角色状态栏 (HUD)', '在楼层底部展示可切换页签的状态栏');
          addRenToggle('enablePixelTheater', '启用 HD-2D 像素剧场', '战斗、检定、收益与角色登场卡片内置动态像素演出');
          addRenToggle('theaterAutoPlay', '像素剧场自动播放', '关闭时常态定格在高光关键帧，点击播放（推荐省电）');

          const addRenDepth = (rk, lbl, sub) => {
            const row = hostDoc.createElement('div'); row.className = 'opt-row';
            const info = hostDoc.createElement('div'); info.className = 'opt-info';
            const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = lbl;
            const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
            info.append(sp, sb);
            const inp = hostDoc.createElement('input'); inp.type = 'number'; inp.className = 'inp';
            inp.style.width = '68px'; inp.style.flexShrink = '0'; inp.min = '1'; inp.max = '99';
            inp.value = String(Math.max(1, (Number(ren.getPrefs()?.[rk]) || 0) + 1));
            inp.addEventListener('change', () => {
              const displayFloors = Math.max(1, Math.min(99, Math.floor(Number(inp.value) || 1)));
              inp.value = String(displayFloors);
              if (ren.setPref(rk, displayFloors - 1)) notify('success', `${lbl}：已设为展开最近 ${displayFloors} 楼`);
            });
            row.append(info, inp);
            box.appendChild(row);
          };
          addRenDepth('hudMaxDepth', '状态栏展开最近几楼', '纯本地省电折叠，更早楼层不渲染完整状态栏（默认 2）');
          addRenDepth('panelMaxDepth', '战报与奖励展开最近几楼', '更早楼层自动折成横条，点击随时展开（默认 6）');
          addRenDepth('charMaxDepth', '角色档案卡展开最近几楼', '更早楼层自动折成横条，点击随时展开（默认 9）');
        } else {
          const note = hostDoc.createElement('div');
          note.className = 'ctrl-sec-note';
          note.textContent = hasRender
            ? '检测到旧版渲染引擎，请点下方按钮打开外观面板进行调整。'
            : '当前未启用「像素渲染引擎」脚本，仅使用酒馆原生降级卡片显示。';
          box.appendChild(note);
        }

        const actR = hostDoc.createElement('div'); actR.className = 'row';
        if (hasRender) {
          const bRef = hostDoc.createElement('button'); bRef.className = 'btn'; bRef.type = 'button'; bRef.textContent = '↻ 刷新页面渲染';
          bRef.addEventListener('click', () => {
            hostWin.__MVU_RENDER__?.refresh?.();
            notify('success', '已触发全页视觉卡片重绘');
          });
          const bFull = hostDoc.createElement('button'); bFull.className = 'btn cyan'; bFull.type = 'button'; bFull.textContent = '🎨 完整外观与文字替换';
          bFull.addEventListener('click', () => {
            closeCoreModal();
            hostWin.__MVU_RENDER__?.openConsole?.();
          });
          actR.append(bRef, bFull);
          box.appendChild(actR);
        }
      }
    });

    /* ---- 模块 04：世界书蓝绿灯、防重抽与分支隔离 ---- */
    appendHubModule({
      title: '04 · 专属世界书、防重抽污染与分支隔离',
      pillsBuilder: () => [
        { text: CONFIG.autoWorldbookSync ? '自动同步:开' : '自动同步:关', cls: CONFIG.autoWorldbookSync ? 'ok' : 'warn' },
        { text: hasAtlas ? '图志已连接' : '图志未启用', cls: hasAtlas ? 'cyan' : '' }
      ],
      guideSummary: '📖 机制说明 · 蓝绿灯条目分工、延迟定稿防重抽与多分支防串台',
      guideHtml: `
        <div class="guide-kv">
          <span class="guide-k">蓝灯 · 常驻</span><span class="guide-v">每轮必发给 AI 的铁律（通用规则书、实时账本与骰池）。保持精简即可压低每轮 Token 成本。</span>
          <span class="guide-k">绿灯 · 索引</span><span class="guide-v">仅当近期对话命中关键词（地名、人名）时按需召回。地图地标与登场角色均自动存为绿灯，平时零开销，提及旧地故人时精准唤起记忆。</span>
        </div>
        <div class="guide-box"><b>防重抽（Swipe）延迟定稿：</b>新出现的地标与角色在当前最新楼暂缓写入世界书，避免反复重抽废弃草稿污染辞典；一旦你发送下一条消息，引擎立即定稿入库，消除滞后。如需锁定某位重要角色使其在回档删楼时也不移除，在角色志中开启 <b>「📌 永久保留」</b> 即可。</div>
        <div class="guide-box"><b>多分支（Branch）零串台保障：</b>每段独立对话均绑定专属聊天世界书。从剧情中途创建平行分支时，引擎会自动识别父聊天世界书并克隆独立副本，各世界线完全隔离、绝不污染通用规则底座。</div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 世界书自动同步、手动强同步与图志入口',
      buildCtrl(box, refreshPills) {
        appendCoreToggle(box, 'autoWorldbookSync', '地标与角色自动同步至专属世界书', '每轮定稿后自动更新本对话专属绿灯世界书条目', refreshPills);
        const row = hostDoc.createElement('div'); row.className = 'row';
        const bSyncNow = hostDoc.createElement('button'); bSyncNow.className = 'btn cyan'; bSyncNow.type = 'button'; bSyncNow.textContent = '💾 立即强制同步世界书';
        bSyncNow.addEventListener('click', async () => {
          if (!hasAtlas && !hasCoreListeners('wb_sync_requested')) {
            notify('warn', '未启用「地图与角色志」扩展脚本');
            return;
          }
          bSyncNow.disabled = true; bSyncNow.textContent = '同步中…';
          try {
            await dispatchWbSync(true, false);
          } finally {
            if (bSyncNow.isConnected) { bSyncNow.disabled = false; bSyncNow.textContent = '💾 立即强制同步世界书'; }
          }
        });
        const bMap = hostDoc.createElement('button'); bMap.className = 'btn'; bMap.type = 'button'; bMap.textContent = '🗺️ 探索地图';
        bMap.addEventListener('click', () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('atlas'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        });
        const bRos = hostDoc.createElement('button'); bRos.className = 'btn'; bRos.type = 'button'; bRos.textContent = '♟ 角色志';
        bRos.addEventListener('click', () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('roster'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        });
        row.append(bSyncNow, bMap, bRos);
        box.appendChild(row);
      }
    });

    /* ---- 模块 05：历史快照瘦身、回档保障与排障急救 ---- */
    appendHubModule({
      title: '05 · 回档维护、存档瘦身与排障指南',
      pillsBuilder: () => [
        { text: CONFIG.keepRecentFloors > 0 ? `保留近 ${CONFIG.keepRecentFloors} 楼` : '快照:全部保留', cls: CONFIG.keepRecentFloors > 0 ? 'warn' : 'ok' }
      ],
      guideSummary: '📖 机制说明 · 重抽/改楼/删楼维护、旧楼清理权衡与常见排障',
      guideHtml: `
        <p class="guide-p"><b>① 重抽、编辑与删楼的自动维护</b></p>
        <ul class="guide-list">
          <li><span class="guide-em">重抽（Swipe）或重新生成</span>：自动回退至上一楼账本重算，并清理废弃草稿产生的幽灵地标与角色。</li>
          <li><span class="guide-em">编辑历史楼层</span>：仅修正正文错别字时，源码与标签指纹未变，直接跳过零开销；若修改变量指令或在「📋 状态」中手动修订旧楼，引擎将自动顺延重算后续全部楼层。</li>
          <li><span class="guide-em">删除楼层</span>：尾删走 O(1) 极速路径；删除中间楼层时自动检测位移并顺延重算状态与地图坐标。</li>
        </ul>
        <div class="guide-box warn"><b>② 「清理历史变量」的意义与代价：</b>引擎默认在每一楼保存完整状态快照以支持任意回档。仅当超长剧目（超过 200 楼）导致移动端加载迟滞时，再考虑将保留楼数设为 <b>30～50</b> 释放存档体积。代价是已被清理的早期楼层<b>不可再编辑重算或回档退回</b>（当前最新状态、地图与世界书均不受影响）。日常建议保持 <b>0（全部保留）</b>。</div>
        <p class="guide-p"><b>③ 常见排障速查</b></p>
        <ul class="guide-list">
          <li><b>新对话未显示状态栏</b>：于顶部即时操作区选择「⚔️ 冒险模式」或「📖 剧情模式」一键初始化。</li>
          <li><b>卡片未更新或停留在“更新中”</b>：点击下方「🔄 刷新最新楼层状态」；若仅视觉未刷新，点击「↻ 刷新页面渲染」。</li>
          <li><b>纯日常 / 恋爱 / 悬疑题材不希望触发战斗</b>：启用「📖 剧情模式」，并在世界书中关闭带 <b>「战斗」</b> 字样的三件组条目（UID 2/5/8，即 GM/DSL/伤害骰池）以节省 Token。</li>
        </ul>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 历史快照保留楼数与状态急救刷新',
      buildCtrl(box, refreshPills) {
        appendCoreNum(
          box,
          'keepRecentFloors',
          '历史变量保留楼数（存档瘦身）',
          '0 = 全部保留（默认推荐）；非零最低 6 楼以保障重抽与续写。超 200 楼移动端承压时可设为 30～50；已清理旧楼不可回档重算。',
          0, 500, refreshPills,
          (v) => (v > 0 ? Math.max(6, v) : 0)
        );
        const row = hostDoc.createElement('div'); row.className = 'row';
        const bFix = hostDoc.createElement('button'); bFix.className = 'btn gold'; bFix.type = 'button'; bFix.textContent = '🔄 刷新最新楼层状态';
        bFix.addEventListener('click', async () => {
          const myToken = chatSessionToken;
          bFix.disabled = true; bFix.textContent = '刷新中…';
          try {
            const id = await getLatestAiFloorId();
            if (!isSessionAlive(myToken)) return;
            if (id >= 0) {
              const ok = await processMessage(id, false, true);
              if (!isSessionAlive(myToken)) return;
              if (ok) {
                await loadFloorIntoEditor(id, { silentInConsole: true });
                if (isSessionAlive(myToken)) notify('success', `已刷新第 ${id} 楼状态`);
              } else if (initVarMissingForChat && !lastInitVarSource) {
                notify('warn', '本对话尚未启用状态账本，请先于顶部点击「⚔️ 冒险模式」或「📖 剧情模式」启用');
              }
            } else {
              notify('warn', '当前对话暂无可刷新的楼层');
            }
          } finally {
            if (bFix.isConnected) { bFix.disabled = false; bFix.textContent = '🔄 刷新最新楼层状态'; }
          }
        });
        row.appendChild(bFix);
        if (hasRender) {
          const bRenRef = hostDoc.createElement('button'); bRenRef.className = 'btn'; bRenRef.type = 'button'; bRenRef.textContent = '↻ 刷新页面渲染';
          bRenRef.addEventListener('click', () => {
            hostWin.__MVU_RENDER__?.refresh?.();
            notify('success', '已触发全页视觉卡片重绘');
          });
          row.appendChild(bRenRef);
        }
        box.appendChild(row);

        const bkFold = hostDoc.createElement('details');
        bkFold.className = 'hub-fold';
        bkFold.style.marginTop = '4px';
        const bkSum = hostDoc.createElement('summary');
        bkSum.textContent = '📦 全家桶本地配置备份 / 恢复（防手机清缓存丢失）';
        const bkBody = hostDoc.createElement('div');
        bkBody.className = 'ctrl-body';
        const bkNote = hostDoc.createElement('div');
        bkNote.className = 'ctrl-sec-note';
        bkNote.textContent = '一键打包本机保存的 Core / 渲染外观 / 自定义正则 / 黑白剧场 / 图志 / 副API 偏好；恢复脱敏备份时不会覆盖本机已填 API Key。';
        const stripLbl = hostDoc.createElement('label');
        stripLbl.className = 'chk-lbl';
        const stripChk = hostDoc.createElement('input');
        stripChk.type = 'checkbox';
        stripChk.checked = true;
        const stripTxt = hostDoc.createElement('span');
        stripTxt.textContent = '导出时脱敏移除副 API Key（推荐，防误分享泄露）';
        stripLbl.append(stripChk, stripTxt);

        const bkTa = hostDoc.createElement('textarea');
        bkTa.className = 'ta';
        bkTa.style.minHeight = '108px';
        bkTa.placeholder = '点击「导出配置」生成备份 JSON，或在此粘贴备份 JSON 后点「导入恢复」…';

        const bkRow = hostDoc.createElement('div');
        bkRow.className = 'row';
        const bGenBk = hostDoc.createElement('button');
        bGenBk.className = 'btn cyan'; bGenBk.type = 'button'; bGenBk.textContent = '📤 生成配置备份';
        bGenBk.addEventListener('click', () => {
          const bundle = exportSuiteConfigBundle({ stripApiKey: stripChk.checked });
          bkTa.value = JSON.stringify(bundle, null, 2);
          notify('success', `已生成 ${bundle.count} 项配置备份${bundle.apiKeyStripped ? '（已脱敏）' : ''}`);
        });
        const bCopyBk = hostDoc.createElement('button');
        bCopyBk.className = 'btn'; bCopyBk.type = 'button'; bCopyBk.textContent = '📋 复制备份';
        bCopyBk.addEventListener('click', async () => {
          if (!bkTa.value.trim()) {
            const bundle = exportSuiteConfigBundle({ stripApiKey: stripChk.checked });
            bkTa.value = JSON.stringify(bundle, null, 2);
          }
          const copied = await copyTextWithFallback(bkTa.value);
          if (copied) {
            notify('success', '已复制配置备份 JSON 到剪贴板');
          } else {
            bkTa.focus(); bkTa.select();
            notify('warn', '当前浏览器不支持一键复制，已全选文本框请手动复制');
          }
        });
        const bImpBk = hostDoc.createElement('button');
        bImpBk.className = 'btn gold'; bImpBk.type = 'button'; bImpBk.textContent = '📥 导入恢复';
        bindTwoStepAction(bImpBk, '📥 导入恢复', '⚠ 确认覆盖本地配置?', () => {
          const res = importSuiteConfigBundle(bkTa.value);
          notify(res.ok ? 'success' : 'error', res.message);
          if (res.ok && uiState.open && uiState.mainMode === 'console') renderModal();
        });
        bkRow.append(bGenBk, bCopyBk, bImpBk);
        bkBody.append(bkNote, stripLbl, bkRow, bkTa);
        bkFold.append(bkSum, bkBody);
        box.appendChild(bkFold);
      }
    });
  }

  function renderModal() {
    if (!backdropEl || !uiState.open) return;
    uiState.mainMode = normalizeMainMode(uiState.mainMode);
    const dlg = backdropEl.querySelector('.dialog');
    const renderKey = `${uiState.mainMode}|${uiState.activeTab}|${uiState.selectedFloorId}`;
    const prevBody = dlg.querySelector('.body');
    const prevScrollTop = (prevBody && uiState._lastRenderKey === renderKey) ? prevBody.scrollTop : 0;
    uiState._lastRenderKey = renderKey;

    dlg.innerHTML = '';
    const hdr = hostDoc.createElement('div'); hdr.className = 'hdr';
    const hdrLeft = hostDoc.createElement('div'); hdrLeft.className = 'row';
    const titleSpan = hostDoc.createElement('span');
    titleSpan.textContent = '◈ 冒险中枢';
    hdrLeft.appendChild(titleSpan);

    // 楼层切换下拉框（仅状态编辑页展示）
    if (uiState.mainMode === 'editor' && Array.isArray(uiState.floorList) && uiState.floorList.length > 0) {
      const fSel = hostDoc.createElement('select');
      fSel.className = 'sel compact';
      uiState.floorList.forEach((fid, idx) => {
        const o = hostDoc.createElement('option');
        o.value = String(fid);
        o.textContent = idx === 0 && fid > 0 ? `第${fid}楼 (最新)` : (fid === 0 ? '开场白' : `第${fid}楼`);
        if (fid === uiState.selectedFloorId) o.selected = true;
        fSel.appendChild(o);
      });
      fSel.addEventListener('change', () => {
        const nextFid = Number(fSel.value);
        if (nextFid === uiState.selectedFloorId) return;
        if (hasPendingJsonEdit() && !commitPendingJsonDraft(false)) {
          fSel.value = String(uiState.selectedFloorId);
          return;
        }
        if (isDraftDirty()) {
          uiState.pendingFloorSwitch = nextFid;
          fSel.value = String(uiState.selectedFloorId);
          renderModal();
          return;
        }
        loadFloorIntoEditor(nextFid);
      });
      hdrLeft.appendChild(fSel);
    }

    const cls = hostDoc.createElement('button'); cls.className = 'btn red'; cls.type = 'button'; cls.textContent = '✕ 关闭';
    cls.addEventListener('click', () => { uiState.open = false; backdropEl.classList.remove('open'); });
    hdr.append(hdrLeft, cls); dlg.appendChild(hdr);

    const closeCoreModal = () => { uiState.open = false; backdropEl?.classList.remove('open'); };
    const invokeTerminalAction = (act) => {
      if (!act || typeof act.onClick !== 'function') return;
      if (!act.keepOpen) closeCoreModal();
      try { act.onClick({ close: closeCoreModal, notify, openModal }); }
      catch (err) { console.warn('[SimpleMVU7.8.44-Core] 终端扩展入口异常:', act.id, err); }
    };

    const railItems = [];
    for (const act of customTerminalActions.values()) {
      if (act.slot === 'rail') railItems.push(act);
    }
    if (!customTerminalActions.has('atlas')) {
      railItems.push({
        id: 'atlas', label: '🗺️ 地图', slot: 'rail', order: 10, keepOpen: true,
        onClick: () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('atlas'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      });
    }
    if (!customTerminalActions.has('roster')) {
      railItems.push({
        id: 'roster', label: '♟ 角色', slot: 'rail', order: 20, keepOpen: true,
        onClick: () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('roster'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      });
    }
    if (!customTerminalActions.has('render')) {
      railItems.push({
        id: 'render', label: '🎨 外观', slot: 'rail', order: 25, keepOpen: true,
        onClick: () => {
          if (hostWin.__MVU_RENDER__?.openConsole) { closeCoreModal(); hostWin.__MVU_RENDER__.openConsole(); }
          else notify('warn', '未启用「像素渲染引擎」扩展脚本');
        }
      });
    }
    railItems.push(
      { id: 'editor', label: '📋 状态', slot: 'rail', order: 30, builtinMode: true },
      { id: 'console', label: '⚙️ 总控', slot: 'rail', order: 40, builtinMode: true }
    );
    railItems.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || String(a.id || '').localeCompare(String(b.id || '')));

    const rail = hostDoc.createElement('div'); rail.className = 'rail';
    railItems.forEach((item) => {
      const b = hostDoc.createElement('button');
      b.type = 'button';
      b.className = `rbtn${item.builtinMode && uiState.mainMode === item.id ? ' active' : ''}`;
      b.textContent = item.label;
      b.addEventListener('click', () => {
        if (item.builtinMode) {
          if (uiState.mainMode === item.id) return;
          if (uiState.mainMode === 'editor' && hasPendingJsonEdit() && !commitPendingJsonDraft(false)) return;
          uiState.mainMode = item.id;
          renderModal();
          if (item.id === 'console') {
            const prevMode = lastRulesetScan?.mode || '';
            const prevBook = lastRulesetScan?.sourceBook || '';
            scanRulesetWbReadOnly().then((nextRes) => {
              if (uiState.open && uiState.mainMode === 'console' && nextRes && (nextRes.mode !== prevMode || nextRes.sourceBook !== prevBook || !prevMode)) {
                renderModal();
              }
            }).catch(() => {});
          }
        } else {
          invokeTerminalAction(item);
        }
      });
      rail.appendChild(b);
    });
    dlg.appendChild(rail);

    const body = hostDoc.createElement('div'); body.className = 'body';
    const runModeInstall = async (btnEl, tplObj, label) => {
      const prevTxt = btnEl.textContent;
      const wasInCombat = isPlainObj(uiState.originalData?.['战斗']) && Object.keys(uiState.originalData['战斗']).length > 0;
      const isNonCombatTpl = isPlainObj(tplObj) && !('战斗' in tplObj);
      btnEl.disabled = true;
      btnEl.textContent = '启用中…';
      try {
        const r = await installInitVarToWorldbook(true, tplObj);
        notify(r.status === 'error' ? 'error' : 'success', r.status === 'error' ? r.message : `已启用「${label}」${r.cascaded > 0 ? `，已同步重算后续 ${r.cascaded} 楼` : '，状态账本已就绪'}`);
        if (r.status !== 'error') {
          if (isNonCombatTpl) {
            notify('info', (wasInCombat || r.cascaded > 0)
              ? '历史楼层已生成的战报卡片会保留；如需彻底停用战斗规则，请同步在世界书关闭战斗三件组（GM/DSL/伤害骰池）'
              : '纯剧情游玩建议同步在世界书关闭战斗三件组（GM/DSL/伤害骰池），既防误入战斗又省上下文');
          }
          uiState.mainMode = 'editor';
          const targetFid = (typeof r.finalFloorId === 'number' && r.finalFloorId >= 0)
            ? r.finalFloorId
            : await resolveBestEditorFloorId();
          await loadFloorIntoEditor(targetFid, isPlainObj(r.finalStat) ? { explicitStat: r.finalStat } : {});
        }
      } finally {
        if (btnEl.isConnected) { btnEl.disabled = false; btnEl.textContent = prevTxt; }
      }
    };

    if (uiState.mainMode === 'console') {
      renderUniversalConsole(body, { runModeInstall, closeCoreModal, invokeTerminalAction });
      dlg.appendChild(body);
      if (prevScrollTop > 0) body.scrollTop = prevScrollTop;
      return;
    }

    if (!isPlainObj(uiState.draftData)) {
      const em = hostDoc.createElement('div'); em.className = 'guide-hero';
      const emTitle = hostDoc.createElement('div'); emTitle.className = 'guide-hero-title';
      emTitle.textContent = '◈ 本对话尚未启用实时状态账本';
      const emTxt = hostDoc.createElement('div');
      emTxt.className = 'guide-hero-sub';
      emTxt.textContent = '启用后，引擎将在每轮自动维护生命、资源、行囊、任务与人物关系，并在上下文前沿锚定实时档案。选择下方模式即可启程：';
      const emRow = hostDoc.createElement('div'); emRow.className = 'row'; emRow.style.marginTop = '4px';
      const qStd = hostDoc.createElement('button'); qStd.className = 'btn gold'; qStd.type = 'button'; qStd.textContent = '⚔️ 启用冒险模式（战斗与成长）';
      qStd.addEventListener('click', () => runModeInstall(qStd, STANDARD_INIT_TEMPLATE, '冒险模式'));
      const qLight = hostDoc.createElement('button'); qLight.className = 'btn cyan'; qLight.type = 'button'; qLight.textContent = '📖 启用剧情模式（轻量状态）';
      qLight.addEventListener('click', () => runModeInstall(qLight, LIGHT_INIT_TEMPLATE, '剧情模式'));
      emRow.append(qStd, qLight);
      for (const [, tpl] of customInitTemplates.entries()) {
        const bc = hostDoc.createElement('button');
        bc.className = 'btn';
        bc.type = 'button';
        bc.textContent = `📦 启用「${tpl.label}」`;
        bc.addEventListener('click', () => runModeInstall(bc, tpl.template, tpl.label));
        emRow.appendChild(bc);
      }
      const qConsole = hostDoc.createElement('button'); qConsole.className = 'btn'; qConsole.type = 'button'; qConsole.textContent = '⚙️ 进入总控与机制说明';
      qConsole.addEventListener('click', () => {
        uiState.mainMode = 'console';
        renderModal();
        const prevMode = lastRulesetScan?.mode || '';
        const prevBook = lastRulesetScan?.sourceBook || '';
        scanRulesetWbReadOnly().then((nextRes) => {
          if (uiState.open && uiState.mainMode === 'console' && nextRes && (nextRes.mode !== prevMode || nextRes.sourceBook !== prevBook || !prevMode)) {
            renderModal();
          }
        }).catch(() => {});
      });
      emRow.appendChild(qConsole);
      em.append(emTitle, emTxt, emRow);
      body.appendChild(em);
    } else {
      if (uiState.pendingFloorSwitch !== null && isDraftDirty()) {
        const targetFid = uiState.pendingFloorSwitch;
        const curLbl = uiState.selectedFloorId === 0 ? '开场白' : `第 ${uiState.selectedFloorId} 楼`;
        const tgtLbl = targetFid === 0 ? '开场白' : `第 ${targetFid} 楼`;
        const warnBox = hostDoc.createElement('div');
        warnBox.className = 'guide-hero';
        const wTxt = hostDoc.createElement('div');
        wTxt.className = 'guide-hero-sub';
        wTxt.style.color = 'var(--gold-hi)';
        wTxt.textContent = `⚠ ${curLbl} 存在未保存改动，直接切至「${tgtLbl}」将放弃当前草稿：`;
        const wRow = hostDoc.createElement('div');
        wRow.className = 'row';
        const bSaveGo = hostDoc.createElement('button');
        bSaveGo.className = 'btn gold'; bSaveGo.type = 'button'; bSaveGo.textContent = '💾 保存后切换';
        bSaveGo.addEventListener('click', async () => {
          if (!commitPendingJsonDraft(false)) return;
          const curFid = uiState.selectedFloorId;
          const myTok = chatSessionToken;
          bSaveGo.disabled = true; bSaveGo.textContent = '保存中…';
          uiState.pendingFloorSwitch = null;
          await saveDraftToFloor(curFid);
          if (isSessionAlive(myTok) && uiState.open) await loadFloorIntoEditor(targetFid);
        });
        const bDropGo = hostDoc.createElement('button');
        bDropGo.className = 'btn red'; bDropGo.type = 'button'; bDropGo.textContent = `放弃改动并切至${tgtLbl}`;
        bDropGo.addEventListener('click', () => {
          uiState.pendingFloorSwitch = null;
          loadFloorIntoEditor(targetFid);
        });
        const bCancel = hostDoc.createElement('button');
        bCancel.className = 'btn'; bCancel.type = 'button'; bCancel.textContent = '继续编辑';
        bCancel.addEventListener('click', () => {
          uiState.pendingFloorSwitch = null;
          renderModal();
        });
        wRow.append(bSaveGo, bDropGo, bCancel);
        warnBox.append(wTxt, wRow);
        body.appendChild(warnBox);
      }
      const tabRow = hostDoc.createElement('div'); tabRow.className = 'row';
      Object.keys(uiState.draftData).forEach(rk => {
        const b = hostDoc.createElement('button');
        b.type = 'button';
        b.className = `btn${uiState.activeTab === rk ? ' gold' : ''}`;
        b.textContent = rk;
        b.addEventListener('click', () => {
          if (hasPendingJsonEdit() && !commitPendingJsonDraft(false)) return;
          uiState.activeTab = rk;
          renderModal();
        });
        tabRow.appendChild(b);
      });
      const jTab = hostDoc.createElement('button'); jTab.type = 'button'; jTab.className = `btn${uiState.activeTab === '__JSON__' ? ' gold' : ''}`; jTab.textContent = '高级源码';
      jTab.addEventListener('click', () => { uiState.activeTab = '__JSON__'; renderModal(); });
      tabRow.appendChild(jTab);
      body.appendChild(tabRow);

      if (uiState.activeTab === '__JSON__') {
        const ta = hostDoc.createElement('textarea'); ta.className = 'ta mvu-json-ta'; ta.style.minHeight = '220px';
        ta.value = JSON.stringify(uiState.draftData, null, 2);
        ta.addEventListener('input', syncUnsavedSaveBtn);
        const ap = hostDoc.createElement('button'); ap.className = 'btn'; ap.type = 'button'; ap.textContent = '✓ 校验并格式化源码（亦可直接点底部保存）';
        ap.addEventListener('click', () => {
          if (commitPendingJsonDraft(false)) {
            renderModal();
            notify('success', '源码校验通过并已写入草稿，请点底部「💾 保存修改」落盘');
          }
        });
        body.append(ta, ap);
      } else {
        const sec = uiState.draftData[uiState.activeTab];
        const allowDel = !FIXED_STRUCT_ROOTS.has(uiState.activeTab);
        if (isPlainObj(sec)) {
          const keys = Object.keys(sec);
          if (!keys.length) {
            const em = hostDoc.createElement('div'); em.className = 'card'; em.textContent = '（当前分类为空）';
            body.appendChild(em);
          }
          keys.forEach(k => {
            const v = sec[k];
            if (isPlainObj(v)) {
              const subKeys = Object.keys(v);
              if (!subKeys.length) {
                const em = hostDoc.createElement('div'); em.className = 'card subgrp';
                em.textContent = `${k}：（空）`;
                body.appendChild(em);
                return;
              }
              subKeys.forEach(sk => {
                if (typeof v[sk] === 'object' && v[sk] !== null) return;
                appendFieldEditorCard(body, v, sk, `${k} · ${sk}`, 'subgrp', allowDel);
              });
              return;
            }
            if (typeof v === 'object' && v !== null) return;
            appendFieldEditorCard(body, sec, k, null, '', allowDel);
          });
          appendAddFieldCard(body, uiState.activeTab, sec);
        }
      }
    }
    dlg.appendChild(body);
    if (prevScrollTop > 0) body.scrollTop = prevScrollTop;

    if (!isPlainObj(uiState.draftData)) return;
    const foot = hostDoc.createElement('div'); foot.className = 'foot';
    const sv = hostDoc.createElement('button'); sv.className = 'btn gold mvu-save-btn'; sv.type = 'button';
    const initDirty = computeDiffs(uiState.originalData || {}, uiState.draftData).length > 0;
    sv.textContent = initDirty ? '💾 保存修改 · 有未保存改动' : '💾 保存修改';
    if (initDirty) sv.classList.add('unsaved');
    sv.addEventListener('click', async () => {
      if (!commitPendingJsonDraft(false)) return;
      sv.disabled = true; sv.textContent = '保存中…'; sv.classList.remove('unsaved');
      try { await saveDraftToFloor(uiState.selectedFloorId); }
      finally { if (sv.isConnected) { sv.disabled = false; syncUnsavedSaveBtn(); } }
    });
    const rc = hostDoc.createElement('button'); rc.className = 'btn'; rc.type = 'button'; rc.textContent = '↻ 刷新此楼状态';
    rc.addEventListener('click', async () => {
      const target = uiState.selectedFloorId;
      if (target < 0) return;
      rc.disabled = true; rc.textContent = '刷新中…';
      try {
        const myToken = chatSessionToken;
        const cnt = await enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return -1;
          const latestAi = await getLatestAiFloorId();
          if (!isSessionAlive(myToken)) return -1;
          const hasFollowing = latestAi > target;
          dispatchPruneGhost(target, true);
          const stepOut = { statData: null };
          const ok = await processMessageCore(target, false, false, hasFollowing, myToken, null, stepOut);
          if (!ok || !isSessionAlive(myToken)) return -1;
          if (hasFollowing) {
            const c = await recalcSubsequentAiFloors(target, myToken, stepOut.statData);
            if (c === 0 && isSessionAlive(myToken)) {
              if (isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
              await syncLatestStatToChatVar(stepOut.statData, null, myToken);
              if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
              broadcastHudUpdate(target);
              updateFabBadge();
            }
            return c;
          }
          return 0;
        });
        if (cnt < 0) return;
        notify('success', cnt > 0 ? `已刷新第 ${target} 楼及后续 ${cnt} 楼状态` : `已刷新第 ${target} 楼状态`);
        await loadFloorIntoEditor(target);
      } finally {
        if (rc.isConnected) { rc.disabled = false; rc.textContent = '↻ 刷新此楼状态'; }
      }
    });
    const sanBtn = hostDoc.createElement('button');
    sanBtn.className = `btn${uiState.autoSanitizeOnSave ? ' cyan' : ''}`;
    sanBtn.type = 'button';
    sanBtn.textContent = uiState.autoSanitizeOnSave ? '⚙ 联动护甲/升级:开' : '⚙ 联动护甲/升级:关';
    sanBtn.title = '开启时保存会自动联动护甲和升级（保留手动改的数值）；关闭时完全按当前输入保存';
    sanBtn.addEventListener('click', () => {
      uiState.autoSanitizeOnSave = !uiState.autoSanitizeOnSave;
      sanBtn.className = `btn${uiState.autoSanitizeOnSave ? ' cyan' : ''}`;
      sanBtn.textContent = uiState.autoSanitizeOnSave ? '⚙ 联动护甲/升级:开' : '⚙ 联动护甲/升级:关';
      notify('info', `保存时联动护甲/升级：已${uiState.autoSanitizeOnSave ? '开启' : '关闭'}`);
    });
    foot.append(sv, sanBtn, rc); dlg.appendChild(foot);
  }

  async function openModal(mode = 'editor') {
    if (!ensureMountedUI()) return;
    uiState.open = true;
    uiState.mainMode = normalizeMainMode(mode);
    modalOpenedAt = Date.now();
    syncBackdropViewport();
    backdropEl.classList.add('open');
    renderModal();
    if (uiState.mainMode === 'console') {
      const prevMode = lastRulesetScan?.mode || '';
      const prevBook = lastRulesetScan?.sourceBook || '';
      scanRulesetWbReadOnly().then((nextRes) => {
        if (uiState.open && uiState.mainMode === 'console' && nextRes && (nextRes.mode !== prevMode || nextRes.sourceBook !== prevBook || !prevMode)) {
          renderModal();
        }
      }).catch(() => {});
    }
    try {
      await loadFloorIntoEditor(await resolveBestEditorFloorId(), { silentInConsole: true });
    } catch (_) {
      if (uiState.mainMode !== 'console') renderModal();
    }
  }

  function onViewportResize() {
    if (!isOwner()) return;
    syncBackdropViewport();
    clampFabPosition();
  }

  function cleanupUI(force = false) {
    if (!force && hostWin.__SIMPLE_MVU_V5_OWNER__ !== INSTANCE_ID) return;
    clearTimeout(tailRecoverTimer);
    tailRecoverTimer = null;
    pendingTailRollback = null;
    clearTimeout(continueRecoverTimer);
    continueRecoverTimer = null;
    pendingContinueFloor = null;
    batchMinFloor = -1; batchLastFloor = -1; batchPrunedFrom = -1; batchProcessedFloors.clear();
    lastRulesetScan = null;
    if (activeDragCleanup) activeDragCleanup();
    hostWin.removeEventListener('resize', onViewportResize);
    hostWin.removeEventListener('orientationchange', onViewportResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onViewportResize);
      hostWin.visualViewport.removeEventListener('scroll', onViewportResize);
    }
    while (cleanupListeners.length) { try { cleanupListeners.pop()(); } catch (_) {} }
    try { rootHostEl?.remove(); } catch (_) {}
    coreListeners.clear(); customCommands.clear(); customSanitizers.clear(); customInitTemplates.clear(); customTerminalActions.clear(); customBackupKeys.clear();
    customRosterProvider = null; customLevelUpHandler = null; EXP_THRESHOLDS = DEFAULT_EXP_THRESHOLDS.map(r => ({ ...r }));
    lastFabClampW = 0; lastFabClampH = 0;
    rootHostEl = null; shadowRoot = null; fabEl = null; backdropEl = null;
  }
  hostWin.__SIMPLE_MVU_V5_CLEANUP__ = cleanupUI;

