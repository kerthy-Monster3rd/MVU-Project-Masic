  /* ==================== 4. 楼层串行处理、级联重算与旧层清理 ==================== */

  async function ensureInitData(forceReset = false, expectedToken = chatSessionToken, explicitInitData = null, explicitSourceName = '', batchMode = false) {
    try {
      if (!isSessionAlive(expectedToken)) return null;
      if (!isPlainObj(explicitInitData) && (await isChatPurgedAsync())) return null;
      const msgs0 = await getChatMessages(0);
      if (!isSessionAlive(expectedToken) || !msgs0 || msgs0.length === 0) return null;
      const vars0 = (await getVariables({ type: 'message', message_id: 0 })) || {};
      if (!isSessionAlive(expectedToken)) return null;
      if (vars0.stat_data && !forceReset) {
        if (!cachedInitVar && !initVarMissingForChat) {
          await loadInitVar(false, true).catch(() => {});
          if (!isSessionAlive(expectedToken)) return null;
        }
        const isL0Frontier = (await getLatestAiFloorId()) <= 0;
        if (!isSessionAlive(expectedToken)) return null;
        if (isL0Frontier) syncChatStatMemoryFast(null, vars0.stat_data);
        return vars0.stat_data;
      }
      let initData = null;
      if (isPlainObj(explicitInitData)) {
        initData = deepClone(explicitInitData);
        let cfgOverride = null;
        if (isPlainObj(initData.__mvu_config)) {
          cfgOverride = deepClone(initData.__mvu_config);
          delete initData.__mvu_config;
        }
        applyChatConfigOverrides(cfgOverride);
        if (explicitSourceName) lastInitVarSource = explicitSourceName;
        chatPurgedForSession = false;
        initVarMissingForChat = false;
        cachedInitVar = deepClone(initData);
        patchChatVars({ __mvu_init_var_v7: deepClone(initData), __mvu_purged_v7: undefined }, expectedToken);
      } else {
        initData = await loadInitVar(forceReset);
      }
      if (!isSessionAlive(expectedToken)) return null;
      if (initData) {
        const extracted0 = extractUpdateScript(msgs0[0].message);
        const time0 = extractTimeTag(msgs0[0].message);
        const charCards0 = extractCharCards(msgs0[0].message);
        const meta0 = { loreEvents: [] };
        const final0 = (extracted0 !== null || time0 !== null)
          ? applyUpdateScript(initData, extracted0?.script || '', 'L0', meta0, time0)
          : sanitizeData(deepClone(initData));
        if (!isSessionAlive(expectedToken)) return null;
        // C-3: 写入 L0 源码/场记/角色卡指纹，防止百层长局修开场白错别字触发全量级联重算
        const nextVars0 = {
          ...vars0,
          stat_data: final0,
          __mvu_floor_id: 0,
          __mvu_src_sig: computeUpdateScriptSig(msgs0[0].message),
          __mvu_time_sig: computeTimeTagSig(msgs0[0].message),
          __mvu_char_sig: computeCharCardsSig(msgs0[0].message)
        };
        delete nextVars0.__mvu_turn_delta;
        delete nextVars0.__mvu_pruned;
        await replaceVariables(nextVars0, { type: 'message', message_id: 0 });
        if (!isSessionAlive(expectedToken)) return null;
        const isL0Frontier = !batchMode && (await getLatestAiFloorId()) <= 0;
        if (!isSessionAlive(expectedToken)) return null;
        if (!batchMode) {
          if (isL0Frontier) {
            syncChatStatMemoryFast(null, final0);
            await syncLatestStatToChatVar(final0, null, expectedToken);
          } else {
            await syncLatestStatToChatVar(null, null, expectedToken);
          }
          if (!isSessionAlive(expectedToken)) return null;
        }
        if (forceReset && isL0Frontier) dispatchPruneGhost(0, true);
        dispatchRecordStat(final0, 0, isL0Frontier, null, batchMode);
        const hasChar0 = charCards0.length > 0;
        const hasLore0 = meta0.loreEvents.length > 0;
        if (hasChar0) {
          await dispatchSaveCharCards(charCards0, 0, true);
        }
        if (hasLore0 && isSessionAlive(expectedToken)) {
          const curTime0 = String(final0?.['环境']?.['时间'] ?? final0?.['世界']?.['时间'] ?? '').trim();
          dispatchLoreEvents(meta0.loreEvents, curTime0, 0);
        }
        if ((hasChar0 || hasLore0) && !batchMode && CONFIG.autoWorldbookSync && isL0Frontier && isSessionAlive(expectedToken)) {
          await dispatchWbSync(false, true);
        }
        if (!batchMode) {
          broadcastHudUpdate(0);
          updateFabBadge();
        }
        return final0;
      }
    } catch (err) {
      notify('error', `初始化失败: ${err.message}`);
    }
    return null;
  }

  async function resetChatSession({ removeChatInitVar = true, markPurged = true } = {}) {
    const myToken = chatSessionToken;
    return enqueueEngineTask(async () => {
      if (!isSessionAlive(myToken)) return false;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      batchMinFloor = -1;
      batchLastFloor = -1;
      batchPrunedFrom = -1;
      batchProcessedFloors.clear();
      cachedInitVar = null;
      lastInitVarSource = '';
      initVarMissingForChat = true;
      warnedMissing = true;
      warnedTagWithoutInit = false;
      lastPrunedFloor = 0;
      chatPurgedForSession = Boolean(markPurged);
      applyChatConfigOverrides(null);
      uiState.originalData = null;
      uiState.draftData = null;
      uiState.pendingFloorSwitch = null;

      await patchChatVars({
        stat_data: undefined,
        mvu_stat_json: undefined,
        __mvu_init_var_v7: undefined,
        __mvu_purged_v7: markPurged ? true : undefined
      }, myToken);

      try {
        const ctx = getSTContext();
        if (isPlainObj(ctx?.chatMetadata?.variables)) {
          delete ctx.chatMetadata.variables.stat_data;
          delete ctx.chatMetadata.variables.mvu_stat_json;
          delete ctx.chatMetadata.variables.__mvu_init_var_v7;
          if (markPurged) ctx.chatMetadata.variables.__mvu_purged_v7 = true;
          else delete ctx.chatMetadata.variables.__mvu_purged_v7;
        }
      } catch (_) {}

      if (removeChatInitVar) {
        try {
          let chatBook = '';
          if (typeof getChatWorldbookName === 'function') {
            chatBook = await Promise.resolve(getChatWorldbookName('current')) || '';
          }
          // REDLINE-6: 仅清理本对话专属 MVU_Atlas_* 聊天世界书中的 [InitVar]，严禁改写角色主世界书
          if (chatBook && chatBook.startsWith('MVU_Atlas_')) {
            const dropInit = (list) => Array.isArray(list) ? list.filter(e => !isInitVarEntry(e)) : list;
            if (typeof updateWorldbookWith === 'function') {
              await Promise.resolve(updateWorldbookWith(chatBook, dropInit));
            } else if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
              const cur = await Promise.resolve(getWorldbook(chatBook));
              if (Array.isArray(cur) && cur.some(isInitVarEntry)) {
                await Promise.resolve(replaceWorldbook(chatBook, dropInit(cur)));
              }
            }
          }
        } catch (_) {}
      }

      if (isSessionAlive(myToken)) {
        broadcastHudUpdate(null);
        updateFabBadge();
        if (uiState.open) renderModal();
      }
      return true;
    });
  }

  async function pruneOldVariables(currentMsgId, expectedToken = chatSessionToken) {
    const rawKeep = Math.floor(Number(CONFIG.keepRecentFloors) || 0);
    const keep = rawKeep > 0 ? Math.max(6, rawKeep) : 0;
    if (keep <= 0 || currentMsgId <= keep || !isSessionAlive(expectedToken)) return 0;
    const cutoff = currentMsgId - keep;
    if (lastPrunedFloor > cutoff) lastPrunedFloor = 0;
    const start = Math.max(1, lastPrunedFloor + 1);
    if (start > cutoff) return 0;
    let cleaned = 0;
    const ctx = getSTContext();
    const hasHeavyKeys = (v) => Boolean(v && ('stat_data' in v || '__mvu_turn_delta' in v || '__mvu_src_sig' in v || '__mvu_time_sig' in v || '__mvu_char_sig' in v || '__mvu_parent_sig' in v));
    for (let i = start; i <= cutoff; i++) {
      if (!isSessionAlive(expectedToken)) return cleaned;
      if (ctx && Array.isArray(ctx.chat) && i > 0 && ctx.chat[i]?.is_user) continue;
      try {
        const fastV = readFloorVarsSync(i);
        if (fastV && !hasHeavyKeys(fastV)) continue;
        const vars = fastV || await getVariables({ type: 'message', message_id: i });
        if (!isSessionAlive(expectedToken)) return cleaned;
        // 保留轻量数字字段 __mvu_floor_id 以维持删中间楼层位移检测，仅清理重型变量与签名
        if (hasHeavyKeys(vars)) {
          const nextVars = { ...vars };
          delete nextVars.stat_data; delete nextVars.__mvu_turn_delta;
          delete nextVars.__mvu_src_sig; delete nextVars.__mvu_time_sig; delete nextVars.__mvu_char_sig; delete nextVars.__mvu_parent_sig;
          nextVars.__mvu_pruned = true;
          await replaceVariables(nextVars, { type: 'message', message_id: i });
          cleaned++;
        }
      } catch (_) {}
    }
    if (isSessionAlive(expectedToken)) lastPrunedFloor = cutoff;
    return cleaned;
  }

  async function processMessageCore(msgId, allowPrune = false, pruneSameFloor = true, batchMode = false, expectedToken = chatSessionToken, explicitBaseData = null, outResult = null) {
    try {
      if (!isSessionAlive(expectedToken) || msgId == null || msgId < 0) return false;
      if (msgId === 0) {
        const l0 = await ensureInitData(true, expectedToken, null, '', batchMode);
        if (outResult && isPlainObj(l0)) outResult.statData = l0;
        return Boolean(l0);
      }

      const msgs = await getChatMessages(msgId);
      if (!isSessionAlive(expectedToken)) return false;
      const msgObj = msgs?.[0];
      if (!msgObj || msgObj.role === 'user') return false;

      const extracted = extractUpdateScript(msgObj.message);
      let baseData = isPlainObj(explicitBaseData) ? explicitBaseData : null;
      if (!baseData) {
        const prevFast = await findLatestStatFast(msgId - 1);
        if (!isSessionAlive(expectedToken)) return false;
        if (prevFast?.prunedHit) {
          notify('error', `第 ${prevFast.floorId} 楼的旧存档已被清理释放，无法从此处重算第 ${msgId} 楼`);
          return false;
        }
        baseData = isPlainObj(prevFast?.statData) ? prevFast.statData : null;
      }
      if (!baseData) {
        const wakeByTag = initVarMissingForChat && extracted !== null;
        baseData = await ensureInitData(wakeByTag, expectedToken);
      }
      if (!isSessionAlive(expectedToken)) return false;
      if (!baseData) {
        if (extracted !== null && !batchMode && !warnedTagWithoutInit && !(await isChatPurgedAsync())) {
          warnedTagWithoutInit = true;
          notify('info', '检测到变量指令但尚未启用状态账本，请点边缘「◈ 菜单」初始化或绑定 [InitVar]');
        }
        return false;
      }

      const timeSync = extractTimeTag(msgObj.message);
      const charCards = extractCharCards(msgObj.message);
      if (extracted?.truncated) notify('warn', `第 ${msgId} 层 <UpdateVariable> 未闭合，已启用截断抢救模式`);
      const updateMeta = { loreEvents: [] };
      const nextData = (extracted !== null || timeSync !== null)
        ? applyUpdateScript(baseData, extracted?.script || '', `L${msgId}_${msgObj.message.length}`, updateMeta, timeSync)
        : deepClone(baseData);

      const turnDelta = computeTurnDelta(baseData, nextData);
      const curVars = (await getVariables({ type: 'message', message_id: msgId })) || {};
      if (!isSessionAlive(expectedToken)) return false;
      const nextVars = {
        ...curVars,
        stat_data: nextData,
        __mvu_floor_id: msgId,
        __mvu_parent_sig: computeStatSig(baseData),
        __mvu_src_sig: computeUpdateScriptSig(msgObj.message),
        __mvu_time_sig: computeTimeTagSig(msgObj.message),
        __mvu_char_sig: computeCharCardsSig(msgObj.message)
      };
      delete nextVars.__mvu_pruned;
      if (turnDelta) nextVars.__mvu_turn_delta = turnDelta;
      else delete nextVars.__mvu_turn_delta;
      await replaceVariables(nextVars, { type: 'message', message_id: msgId });
      if (!isSessionAlive(expectedToken)) return false;

      const actualLatestAi = await getLatestAiFloorId();
      if (!isSessionAlive(expectedToken)) return false;
      const isFrontier = actualLatestAi < 0 || msgId >= actualLatestAi;
      if (isFrontier && !batchMode) {
        syncChatStatMemoryFast(null, nextData);
      }
      // 变量落盘后立即广播 HUD 刷新，彻底消除世界书同步 I/O 导致的手机端灰条闪烁与延迟
      if (!batchMode) {
        broadcastHudUpdate(msgId);
        ensureMountedUI();
        updateFabBadge();
      }
      if (isFrontier && !batchMode) {
        await syncLatestStatToChatVar(nextData, null, expectedToken);
        if (!isSessionAlive(expectedToken)) return false;
        if (pruneSameFloor) dispatchPruneGhost(msgId, true);
      }
      const prevFloorLoc = String(baseData?.['环境']?.['地点'] ?? baseData?.['世界']?.['地点'] ?? '').trim() || null;
      dispatchRecordStat(nextData, msgId, isFrontier, prevFloorLoc, batchMode);

      // 自动解析并归档本层 <character> 卡片（传入 floorId 防删楼幽灵，先入库再追加 _.lore 经历）
      const hasNewCharArchived = await dispatchSaveCharCards(charCards, msgId, true);
      if (!isSessionAlive(expectedToken)) return false;
      if (updateMeta.loreEvents.length > 0) {
        const curTime = String(nextData?.['环境']?.['时间'] ?? nextData?.['世界']?.['时间'] ?? '').trim();
        dispatchLoreEvents(updateMeta.loreEvents, curTime, msgId);
      }
      if (outResult && typeof outResult === 'object') outResult.statData = nextData;
      if (!batchMode) {
        if (CONFIG.autoWorldbookSync && (isFrontier || hasNewCharArchived || updateMeta.loreEvents.length > 0)) {
          await dispatchWbSync(false, true);
        }
        if (allowPrune) await pruneOldVariables(msgId, expectedToken);
        if (isSessionAlive(expectedToken)) dispatchFloorSettled(msgId, nextData);
      }
      return true;
    } catch (err) {
      notify('error', `更新第 ${msgId} 层失败: ${err.message}`);
      return false;
    }
  }

  // 历史楼层编辑/手动保存/删中间层后，批量向后级联重算所有后续 AI 楼层（末尾一次性同步世界书与 HUD，防 I/O 风暴）
  async function recalcSubsequentAiFloors(afterFloorId, expectedToken = chatSessionToken, seedBaseData = null, outSummary = null) {
    if (!isSessionAlive(expectedToken)) return 0;
    const latestId = await getLatestFloorId();
    if (!isSessionAlive(expectedToken) || latestId <= afterFloorId) return 0;
    if (lastPrunedFloor > afterFloorId) lastPrunedFloor = Math.max(0, afterFloorId);
    const ctx = getSTContext();
    dispatchPruneGhost(afterFloorId, false);
    let count = 0;
    let runningBase = isPlainObj(seedBaseData) ? seedBaseData : null;
    let lastAiFloor = afterFloorId;
    const prevSuppressWarn = suppressBatchWarn;
    suppressBatchWarn = true;
    try {
      for (let i = afterFloorId + 1; i <= latestId; i++) {
        if (!isSessionAlive(expectedToken)) return count;
        if (ctx && Array.isArray(ctx.chat) && ctx.chat[i]?.is_user) continue;
        const stepOut = { statData: null };
        const ok = await processMessageCore(i, false, false, true, expectedToken, runningBase, stepOut);
        if (ok) {
          count++;
          lastAiFloor = i;
          if (isPlainObj(stepOut.statData)) runningBase = stepOut.statData;
        }
      }
    } finally {
      suppressBatchWarn = prevSuppressWarn;
    }
    if (outSummary && typeof outSummary === 'object') {
      outSummary.lastStat = runningBase;
      outSummary.lastFloorId = lastAiFloor;
    }
    if (count > 0 && isSessionAlive(expectedToken)) {
      if (isPlainObj(runningBase)) {
        syncChatStatMemoryFast(null, runningBase);
        await syncLatestStatToChatVar(runningBase, null, expectedToken);
      } else {
        syncChatStatMemoryFast();
        await syncLatestStatToChatVar(null, null, expectedToken);
      }
      if (CONFIG.autoWorldbookSync && isSessionAlive(expectedToken)) await dispatchWbSync(false, true);
      if (isSessionAlive(expectedToken)) {
        broadcastHudUpdate(null);
        ensureMountedUI();
        updateFabBadge();
        dispatchFloorSettled(lastAiFloor, runningBase);
      }
    }
    return count;
  }

  function processMessage(msgId, allowPrune = false, pruneSameFloor = true) {
    const myToken = chatSessionToken;
    return enqueueEngineTask(() => processMessageCore(msgId, allowPrune, pruneSameFloor, false, myToken));
  }

