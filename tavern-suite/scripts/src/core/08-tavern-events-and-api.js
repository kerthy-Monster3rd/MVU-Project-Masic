  function bindTavernEvent(evName, handler) {
    if (!evName || typeof eventOn !== 'function') return;
    const maybeUnsub = eventOn(evName, handler);
    cleanupListeners.push(() => {
      try {
        if (typeof maybeUnsub === 'function') maybeUnsub();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, handler);
      } catch (_) {}
    });
  }

  hostWin.addEventListener('resize', onViewportResize);
  hostWin.addEventListener('orientationchange', onViewportResize);
  if (hostWin.visualViewport) {
    hostWin.visualViewport.addEventListener('resize', onViewportResize);
    hostWin.visualViewport.addEventListener('scroll', onViewportResize);
  }

  if (typeof tavern_events !== 'undefined') {
    bindTavernEvent(tavern_events.CHAT_CHANGED, () => {
      if (!isOwner()) return;
      chatSessionToken += 1;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      batchMinFloor = -1; batchLastFloor = -1; batchPrunedFrom = -1; batchProcessedFloors.clear();
      uiState.open = false;
      backdropEl?.classList.remove('open');
      uiState.selectedFloorId = -1;
      uiState.pendingFloorSwitch = null;
      uiState.floorList = [];
      uiState.originalData = null;
      uiState.draftData = null;
      applyChatConfigOverrides(null);
      warnedMissing = false; warnedTagWithoutInit = false; initVarMissingForChat = false; chatPurgedForSession = false; lastInitVarSource = ''; cachedInitVar = null; lastPrunedFloor = 0; lastRulesetScan = null;
      const myToken = chatSessionToken;
      ensureMountedUI();
      enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        await ensureInitData(false, myToken);
        await syncLatestStatToChatVar(null, null, myToken);
        if (isSessionAlive(myToken)) updateFabBadge();
      });
    });
    if (tavern_events.MESSAGE_SENT) {
      bindTavernEvent(tavern_events.MESSAGE_SENT, () => {
        if (!isOwner() || !CONFIG.autoWorldbookSync) return;
        if (initVarMissingForChat && !lastInitVarSource) return;
        const myToken = chatSessionToken;
        // 玩家发出新消息瞬间即定稿上一 AI 楼的世界书条目（地标/角色/蜕变/经历），消除 1 轮滞后
        return enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return;
          await dispatchWbSync(false, true);
        });
      });
    }
    bindTavernEvent(tavern_events.GENERATION_STARTED, (type, _opts, dryRun) => {
      if (!isOwner() || dryRun || type === 'quiet' || type === 'impersonate') return;
      const myToken = chatSessionToken;
      const isSwipe = type === 'swipe';
      const isRegen = type === 'regenerate';
      const isContinue = type === 'continue';
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      let contAi = -1;
      let isTailAiContinue = false;
      if (isContinue) {
        const ctxNow = getSTContext();
        const lastIdx = Array.isArray(ctxNow?.chat) ? ctxNow.chat.length - 1 : -1;
        if (lastIdx >= 0 && !ctxNow.chat[lastIdx]?.is_user) {
          contAi = lastIdx;
          isTailAiContinue = true;
        }
        pendingContinueFloor = isTailAiContinue ? { token: myToken, floorId: contAi, rolledBack: true, ts: Date.now() } : null;
      } else {
        pendingContinueFloor = null;
      }
      // 精准区分 swipe 与 regenerate：regenerate 时酒馆可能已先弹出末位 AI 楼，严禁多回退一层误伤前楼
      const detectTailPlan = () => {
        const ctx = getSTContext();
        const latestIdx = Array.isArray(ctx?.chat) ? ctx.chat.length - 1 : -1;
        if (latestIdx < 0) return { mode: 'init', baseFloor: -1, pruneFloor: 0, inclusive: true };
        if (isSwipe) {
          return latestIdx === 0
            ? { mode: 'init', baseFloor: -1, pruneFloor: 0, inclusive: true }
            : { mode: 'rollback', baseFloor: latestIdx - 1, pruneFloor: latestIdx, inclusive: true };
        }
        if (isRegen) {
          const lastMsg = ctx.chat[latestIdx];
          const alreadyPopped = Boolean(lastMsg?.is_user) || (Date.now() - lastDeletedTs < 150);
          if (alreadyPopped) {
            return { mode: 'keep_latest', baseFloor: latestIdx, pruneFloor: latestIdx, inclusive: false };
          }
          return latestIdx === 0
            ? { mode: 'init', baseFloor: -1, pruneFloor: 0, inclusive: true }
            : { mode: 'rollback', baseFloor: latestIdx - 1, pruneFloor: latestIdx, inclusive: true };
        }
        return { mode: 'normal', baseFloor: null, pruneFloor: null, inclusive: false };
      };

      const plan = detectTailPlan();
      const contBaseFloor = isTailAiContinue ? (contAi > 0 ? (contAi - 1) : -1) : null;
      if (isSwipe || isRegen) {
        pendingTailRollback = { token: myToken, mode: plan.mode, pruneFloor: plan.pruneFloor, ts: Date.now() };
        syncChatStatMemoryFast(plan.baseFloor);
        dispatchPruneGhost(plan.pruneFloor, plan.inclusive);
      } else if (isTailAiContinue) {
        pendingTailRollback = null;
        // Continue 续写末位 AI 楼时将注入账本临时回退至续写前状态，防止截断半成品指令导致模型双扣
        syncChatStatMemoryFast(contBaseFloor);
      } else {
        pendingTailRollback = null;
        syncChatStatMemoryFast();
      }
      return enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        await ensureInitData(false, myToken);
        if (!isSessionAlive(myToken)) return;
        if (isSwipe || isRegen) {
          if (plan.mode === 'init') {
            const freshInit = await loadInitVar(true);
            if (freshInit && isSessionAlive(myToken)) await syncLatestStatToChatVar(sanitizeData(deepClone(freshInit)), null, myToken);
            if (isSessionAlive(myToken)) dispatchPruneGhost(0, true);
          } else {
            await syncLatestStatToChatVar(null, plan.baseFloor, myToken);
            if (isSessionAlive(myToken)) dispatchPruneGhost(plan.pruneFloor, plan.inclusive);
          }
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
            await dispatchWbSync(false, true);
          }
        } else if (isTailAiContinue) {
          if (contAi === 0) {
            const freshInit = await loadInitVar(false, true);
            if (freshInit && isSessionAlive(myToken)) {
              await syncLatestStatToChatVar(sanitizeData(deepClone(freshInit)), null, myToken);
            }
          } else {
            await syncLatestStatToChatVar(null, contAi - 1, myToken);
          }
        } else {
          await syncLatestStatToChatVar(null, null, myToken);
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
            await dispatchWbSync(false, true);
          }
        }
      });
    });
    const scheduleTailRollbackRecovery = () => {
      if (!isOwner()) return;
      if (pendingContinueFloor) {
        const contSnap = pendingContinueFloor;
        const contTok = contSnap.token;
        clearTimeout(continueRecoverTimer);
        continueRecoverTimer = setTimeout(() => {
          continueRecoverTimer = null;
          if (!isSessionAlive(contTok) || pendingContinueFloor !== contSnap) return;
          pendingContinueFloor = null;
          enqueueEngineTask(async () => {
            if (!isSessionAlive(contTok)) return;
            try {
              const msgs = await getChatMessages(contSnap.floorId);
              if (!isSessionAlive(contTok)) return;
              const rawMsg = msgs?.[0]?.message || '';
              if (!rawMsg) return;
              const vars = await getVariables({ type: 'message', message_id: contSnap.floorId }).catch(() => null);
              if (!isSessionAlive(contTok)) return;
              const unchanged = isPlainObj(vars?.stat_data)
                && typeof vars.__mvu_src_sig === 'string' && computeUpdateScriptSig(rawMsg) === vars.__mvu_src_sig
                && typeof vars.__mvu_time_sig === 'string' && computeTimeTagSig(rawMsg) === vars.__mvu_time_sig
                && typeof vars.__mvu_char_sig === 'string' && computeCharCardsSig(rawMsg) === vars.__mvu_char_sig;
              if (!unchanged) {
                await processMessageCore(contSnap.floorId, true, true, false, contTok);
              } else if (contSnap.rolledBack && isPlainObj(vars?.stat_data)) {
                // Continue 被取消或仅追加纯正文未改动标签：恢复末楼原账本至 mvu_stat_json
                syncChatStatMemoryFast(null, vars.stat_data);
                await syncLatestStatToChatVar(vars.stat_data, null, contTok);
              }
            } catch (_) {}
          });
        }, 450);
      }
      if (!pendingTailRollback) return;
      const snap = pendingTailRollback;
      const myToken = snap.token;
      clearTimeout(tailRecoverTimer);
      // 延迟 450ms 防移动端慢写盘导致 STOPPED/ENDED 与 MESSAGE_RECEIVED 竞态：若未收到新楼，再自动回补末楼状态与图志
      tailRecoverTimer = setTimeout(() => {
        tailRecoverTimer = null;
        if (!isSessionAlive(myToken) || pendingTailRollback !== snap) return;
        pendingTailRollback = null;
        enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return;
          const latestAi = await getLatestAiFloorId();
          if (!isSessionAlive(myToken) || latestAi < 0) return;
          const vars = await getVariables({ type: 'message', message_id: latestAi }).catch(() => null);
          if (!isSessionAlive(myToken)) return;
          if (vars && isPlainObj(vars.stat_data)) {
            syncChatStatMemoryFast(null, vars.stat_data);
            await syncLatestStatToChatVar(vars.stat_data, null, myToken);
            let prevFloorLoc = null;
            if (latestAi > 0) {
              const prevFast = await findLatestStatFast(latestAi - 1);
              prevFloorLoc = String(prevFast?.statData?.['环境']?.['地点'] || '').trim() || null;
            }
            if (!isSessionAlive(myToken)) return;
            dispatchRecordStat(vars.stat_data, latestAi, true, prevFloorLoc, false);
            try {
              const msgs = await getChatMessages(latestAi);
              const rawMsg = msgs?.[0]?.message || '';
              if (rawMsg && isSessionAlive(myToken)) {
                const charCards = extractCharCards(rawMsg);
                if (charCards.length > 0) await dispatchSaveCharCards(charCards, latestAi, true);
                const loreEvents = extractLoreEventsFromMessage(rawMsg);
                if (loreEvents.length > 0) {
                  const curTime = String(vars.stat_data?.['环境']?.['时间'] || '').trim();
                  dispatchLoreEvents(loreEvents, curTime, latestAi);
                }
              }
            } catch (_) {}
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            if (isSessionAlive(myToken)) {
              broadcastHudUpdate(latestAi);
              updateFabBadge();
              dispatchFloorSettled(latestAi, vars.stat_data);
            }
          } else {
            await syncLatestStatToChatVar(null, latestAi, myToken);
            if (isSessionAlive(myToken)) {
              broadcastHudUpdate(null);
              updateFabBadge();
            }
          }
        });
      }, 450);
    };
    if (tavern_events.GENERATION_STOPPED) bindTavernEvent(tavern_events.GENERATION_STOPPED, scheduleTailRollbackRecovery);
    if (tavern_events.GENERATION_ENDED) bindTavernEvent(tavern_events.GENERATION_ENDED, scheduleTailRollbackRecovery);
    bindTavernEvent(tavern_events.MESSAGE_RECEIVED, (msgId) => {
      if (!isOwner()) return;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      processMessage(msgId, true, true);
    });
    bindTavernEvent(tavern_events.MESSAGE_EDITED, (msgId) => {
      if (!isOwner()) return;
      const myToken = chatSessionToken;
      enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        try {
          const msgs = await getChatMessages(msgId);
          if (!isSessionAlive(myToken)) return;
          const msgObj = msgs?.[0];
          if (!msgObj || msgObj.role === 'user') return;
          const vars = await getVariables({ type: 'message', message_id: msgId });
          if (!isSessionAlive(myToken)) return;
          if (isPlainObj(vars?.stat_data) && typeof vars.__mvu_src_sig === 'string') {
            if (computeUpdateScriptSig(msgObj.message) === vars.__mvu_src_sig) {
              const curTimeSig = computeTimeTagSig(msgObj.message);
              const curCharSig = computeCharCardsSig(msgObj.message);
              if (
                typeof vars.__mvu_time_sig === 'string' && curTimeSig === vars.__mvu_time_sig &&
                typeof vars.__mvu_char_sig === 'string' && curCharSig === vars.__mvu_char_sig
              ) return;
            }
          }
        } catch (_) {}
        if (!isSessionAlive(myToken)) return;
        const actualLatestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        const hasFollowing = actualLatestAi > msgId;
        dispatchPruneGhost(msgId, true);
        const stepOut = { statData: null };
        const ok = await processMessageCore(msgId, false, false, hasFollowing, myToken, null, stepOut);
        if (ok && isSessionAlive(myToken)) {
          const cascaded = hasFollowing ? await recalcSubsequentAiFloors(msgId, myToken, stepOut.statData) : 0;
          if (hasFollowing && cascaded === 0 && isSessionAlive(myToken)) {
            if (isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
            await syncLatestStatToChatVar(stepOut.statData, null, myToken);
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            broadcastHudUpdate(msgId);
            updateFabBadge();
          }
          if (cascaded > 0 && isSessionAlive(myToken)) notify('info', `已修改第 ${msgId} 楼，并自动顺延重算后续 ${cascaded} 楼状态`);
        }
      });
    });
    bindTavernEvent(tavern_events.MESSAGE_SWIPED, (msgId) => {
      if (!isOwner()) return;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      const myToken = chatSessionToken;
      enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        const actualLatestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        const isFrontier = actualLatestAi < 0 || msgId >= actualLatestAi;
        const hasFollowing = !isFrontier && actualLatestAi > msgId;
        try {
          const vars = await getVariables({ type: 'message', message_id: msgId });
          if (!isSessionAlive(myToken)) return;
          if (vars && isPlainObj(vars.stat_data)) {
            // 校验上游状态指纹：若前楼曾被手动编辑或改分支，拒绝复用脏 Swipe 缓存，转入重算
            let parentMatched = true;
            let prevFloorLoc = null;
            if (msgId > 0) {
              const prevFast = await findLatestStatFast(msgId - 1);
              if (!isSessionAlive(myToken)) return;
              prevFloorLoc = String(prevFast?.statData?.['环境']?.['地点'] || '').trim() || null;
              if (typeof vars.__mvu_parent_sig === 'string' && prevFast?.statData) {
                parentMatched = computeStatSig(prevFast.statData) === vars.__mvu_parent_sig;
              }
            }
            if (parentMatched) {
              dispatchPruneGhost(msgId, true);
              if (isFrontier) {
                syncChatStatMemoryFast(null, vars.stat_data);
                await syncLatestStatToChatVar(vars.stat_data, null, myToken);
              }
              if (!isSessionAlive(myToken)) return;
              dispatchRecordStat(vars.stat_data, msgId, isFrontier, prevFloorLoc, hasFollowing);
              try {
                const msgs = await getChatMessages(msgId);
                const rawMsg = msgs?.[0]?.message || '';
                if (rawMsg && isSessionAlive(myToken)) {
                  const charCards = extractCharCards(rawMsg);
                  if (charCards.length > 0) await dispatchSaveCharCards(charCards, msgId, true);
                  const loreEvents = extractLoreEventsFromMessage(rawMsg);
                  if (loreEvents.length > 0) {
                    const curTime = String(vars.stat_data?.['环境']?.['时间'] || '').trim();
                    dispatchLoreEvents(loreEvents, curTime, msgId);
                  }
                }
              } catch (_) {}
              if (!isSessionAlive(myToken)) return;
              if (hasFollowing) {
                const cascaded = await recalcSubsequentAiFloors(msgId, myToken, vars.stat_data);
                if (cascaded === 0 && isSessionAlive(myToken)) {
                  syncChatStatMemoryFast(null, vars.stat_data);
                  await syncLatestStatToChatVar(vars.stat_data, null, myToken);
                  if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
                  broadcastHudUpdate(msgId);
                  updateFabBadge();
                }
              } else {
                if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
                if (isSessionAlive(myToken)) {
                  broadcastHudUpdate(msgId);
                  updateFabBadge();
                  dispatchFloorSettled(msgId, vars.stat_data);
                }
              }
              return;
            }
          }
        } catch (_) {}
        if (!isSessionAlive(myToken)) return;
        dispatchPruneGhost(msgId, true);
        const stepOut = { statData: null };
        const ok = await processMessageCore(msgId, false, false, hasFollowing, myToken, null, stepOut);
        if (ok && hasFollowing && isSessionAlive(myToken)) {
          const cascaded = await recalcSubsequentAiFloors(msgId, myToken, stepOut.statData);
          if (cascaded === 0 && isSessionAlive(myToken)) {
            if (isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
            await syncLatestStatToChatVar(stepOut.statData, null, myToken);
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            broadcastHudUpdate(msgId);
            updateFabBadge();
          }
        }
      });
    });
    if (tavern_events.MESSAGE_DELETED) {
      bindTavernEvent(tavern_events.MESSAGE_DELETED, () => {
        if (!isOwner()) return;
        lastDeletedTs = Date.now();
        // 非 MVU 纯叙事卡直接早退，杜绝百层异步遍历卡顿
        if (initVarMissingForChat && !lastInitVarSource) return;
        const myToken = chatSessionToken;
        enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return;
          const latest = await getLatestFloorId();
          if (!isSessionAlive(myToken)) return;
          if (latest < 0) {
            dispatchPruneGhost(0, true);
            if (CONFIG.autoWorldbookSync) await dispatchWbSync(false, true);
            broadcastHudUpdate(null);
            updateFabBadge();
            return;
          }

          // C-1: 检测删除中间楼层并锚定最后完好 AI 楼；防止跳过用户楼导致被删 AI 楼的地标/角色成永久幽灵
          let firstShiftedFloor = -1;
          let firstShiftOldFloor = -1;
          let shiftDelta = 0;
          let realignedPrunedCount = 0;
          let lastIntactAiFloor = 0;
          const ctx = getSTContext();
          const realignRangeFloorIds = async (fromIdx) => {
            let aligned = 0;
            for (let j = fromIdx; j <= latest; j++) {
              if (!isSessionAlive(myToken)) return aligned;
              if (ctx && Array.isArray(ctx.chat) && ctx.chat[j]?.is_user) continue;
              const fv = readFloorVarsSync(j);
              const v = fv || await getVariables({ type: 'message', message_id: j }).catch(() => null);
              if (!isSessionAlive(myToken)) return aligned;
              if (v && typeof v.__mvu_floor_id === 'number' && v.__mvu_floor_id !== j) {
                await replaceVariables({ ...v, __mvu_floor_id: j }, { type: 'message', message_id: j }).catch(() => {});
                aligned++;
              }
            }
            return aligned;
          };

          // C-E: 尾删 O(1) 短路——仅检验最新 AI 楼编号未前移即确认无中间删楼，免除百层长局全量遍历
          const tailAi = await getLatestAiFloorId();
          if (!isSessionAlive(myToken)) return;
          let skipShiftScan = tailAi <= 0;
          let tailV = null;
          if (!skipShiftScan) {
            tailV = readFloorVarsSync(tailAi) || await getVariables({ type: 'message', message_id: tailAi }).catch(() => null);
            if (!isSessionAlive(myToken)) return;
            if (tailV && typeof tailV.__mvu_floor_id === 'number' && tailV.__mvu_floor_id === tailAi) {
              skipShiftScan = true;
            }
          }

          for (let i = 1; !skipShiftScan && i <= latest; i++) {
            if (!isSessionAlive(myToken)) return;
            if (ctx && Array.isArray(ctx.chat) && ctx.chat[i]?.is_user) continue;
            const fastV = readFloorVarsSync(i);
            const vars = fastV || await getVariables({ type: 'message', message_id: i }).catch(() => null);
            if (!isSessionAlive(myToken)) return;
            if (vars && typeof vars.__mvu_floor_id === 'number') {
              if (vars.__mvu_floor_id === i) {
                if (firstShiftOldFloor < 0) lastIntactAiFloor = i;
                continue;
              }
              if (firstShiftOldFloor < 0 && vars.__mvu_floor_id > i) {
                firstShiftOldFloor = vars.__mvu_floor_id;
                shiftDelta = vars.__mvu_floor_id - i;
              }
              if (vars.__mvu_pruned) {
                await replaceVariables({ ...vars, __mvu_floor_id: i }, { type: 'message', message_id: i }).catch(() => {});
                realignedPrunedCount++;
                continue;
              }
              firstShiftedFloor = i;
              break;
            } else if (firstShiftOldFloor < 0 && (isPlainObj(vars?.stat_data) || vars?.__mvu_pruned)) {
              lastIntactAiFloor = i;
            }
          }

          if (!isSessionAlive(myToken)) return;
          if (firstShiftedFloor >= 1) {
            const preCheck = await findLatestStatFast(firstShiftedFloor - 1);
            if (!isSessionAlive(myToken)) return;
            if (preCheck?.prunedHit) {
              // 前驱已被旧层清理：不可跨清理区重算历史，原地对齐剩余楼层编号并同步通知图志按精确删除区间平移
              const alignedActive = await realignRangeFloorIds(firstShiftedFloor);
              if (!isSessionAlive(myToken)) return;
              if (firstShiftOldFloor >= 1 && shiftDelta > 0) {
                lastPrunedFloor = Math.max(0, lastPrunedFloor - shiftDelta);
                const delStartFloor = Math.min(firstShiftOldFloor - shiftDelta, lastIntactAiFloor + 1);
                dispatchFloorShifted(firstShiftOldFloor, shiftDelta, delStartFloor);
              }
              if (realignedPrunedCount > 0 || alignedActive > 0) {
                notify('warn', `检测到删除已清理的早期楼层，已自动对齐后续楼层编号与地图坐标（已清理区无法重算历史）`);
              }
            } else {
              const actualLatestAi = await getLatestAiFloorId();
              if (!isSessionAlive(myToken)) return;
              const hasFollowing = actualLatestAi > firstShiftedFloor;
              // 清理最后完好 AI 楼之后的全部旧图志与角色卡（覆盖已被删掉的中间 AI 楼）
              dispatchPruneGhost(lastIntactAiFloor, false);
              const stepOut = { statData: null };
              const ok = await processMessageCore(firstShiftedFloor, false, false, hasFollowing, myToken, null, stepOut);
              let cascaded = 0;
              if (ok && hasFollowing && isSessionAlive(myToken)) {
                cascaded = await recalcSubsequentAiFloors(firstShiftedFloor, myToken, stepOut.statData);
              } else if (!ok && isSessionAlive(myToken)) {
                await realignRangeFloorIds(firstShiftedFloor);
              }
              if ((!ok || !hasFollowing || cascaded === 0) && isSessionAlive(myToken)) {
                if (ok && isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
                await syncLatestStatToChatVar(ok ? stepOut.statData : null, null, myToken);
                if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
                broadcastHudUpdate(null);
                updateFabBadge();
              }
              if (ok && isSessionAlive(myToken)) {
                notify('info', `检测到删除中间楼层，已自动顺延重算第 ${firstShiftedFloor} 楼及后续 ${cascaded} 楼状态`);
              }
              return;
            }
          } else if (realignedPrunedCount > 0 && firstShiftOldFloor >= 1 && shiftDelta > 0) {
            lastPrunedFloor = Math.max(0, lastPrunedFloor - shiftDelta);
            const delStartFloor = Math.min(firstShiftOldFloor - shiftDelta, lastIntactAiFloor + 1);
            dispatchFloorShifted(firstShiftOldFloor, shiftDelta, delStartFloor);
          }

          dispatchPruneGhost(Math.max(0, tailAi), tailAi < 0);
          let tailStat = isPlainObj(tailV?.stat_data) ? tailV.stat_data : null;
          let tailStatFloor = tailStat ? tailAi : -1;
          if (!tailStat && tailAi >= 0) {
            const tailFast = await findLatestStatFast(tailAi);
            if (!isSessionAlive(myToken)) return;
            if (isPlainObj(tailFast?.statData)) {
              tailStat = tailFast.statData;
              tailStatFloor = tailFast.floorId;
            }
          }
          if (tailStatFloor >= 0 && isPlainObj(tailStat)) {
            let prevLoc = null;
            if (tailStatFloor > 0) {
              const prevFast = await findLatestStatFast(tailStatFloor - 1);
              if (!isSessionAlive(myToken)) return;
              prevLoc = String(prevFast?.statData?.['环境']?.['地点'] || '').trim() || null;
            }
            dispatchRecordStat(tailStat, tailStatFloor, true, prevLoc, false);
            syncChatStatMemoryFast(null, tailStat);
          }
          await syncLatestStatToChatVar(tailStat, null, myToken);
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
            await dispatchWbSync(false, true);
          }
          if (isSessionAlive(myToken)) {
            broadcastHudUpdate(null);
            updateFabBadge();
          }
        });
      });
    }
  }

  /* ==================== 6. 单源 ViewModel & 外部总线 (__MVU_CORE__) ==================== */

  function detectAtmosphereCore(timeStr, inWar) {
    if (inWar) return { id: 'war', icon: '⚔', label: 'COMBAT ALERT' };
    const t = String(timeStr || '');
    const hm = t.match(/(\d{1,2})\s*[:：]\s*\d{2}/);
    const hour = hm ? Number(hm[1]) : -1;
    if (/夜|凌晨|午夜|深夜|子时|亥时|丑时/.test(t) || (hour >= 20 || (hour >= 0 && hour < 5))) {
      return { id: 'night', icon: '☾', label: 'NIGHTFALL' };
    }
    if (/黄昏|傍晚|夕阳|日落|暮|酉时/.test(t) || (hour >= 17 && hour < 20)) {
      return { id: 'dusk', icon: '🌇', label: 'TWILIGHT' };
    }
    return { id: 'day', icon: '☀', label: 'CLEAR' };
  }

  function buildViewModel(statData, turnDelta = null) {
    if (!isPlainObj(statData)) return null;
    const p = isPlainObj(statData['主角']) ? statData['主角'] : {};
    const a = isPlainObj(statData['属性']) ? statData['属性'] : {};
    const env = isPlainObj(statData['环境']) ? statData['环境'] : {};
    const buff = isPlainObj(statData['状态Buff']) ? statData['状态Buff'] : {};
    const combat = isPlainObj(statData['战斗']) ? statData['战斗'] : {};
    const npcs = isPlainObj(statData['角色']) ? statData['角色'] : {};
    const inWar = Object.keys(combat).length > 0;

    const vmRoleKey = findRoleLevelKey(p);
    const lvl = getLevelFromRole(vmRoleKey ? p[vmRoleKey] : '');
    const exp = Number(p['经验值']) || 0;
    const curRow = EXP_THRESHOLDS.find(r => r.lvl === lvl) || EXP_THRESHOLDS[0];
    const nextRow = EXP_THRESHOLDS.find(r => r.lvl === lvl + 1);
    const expPct = !nextRow ? 100 : Math.max(0, Math.min(100, Math.round(((exp - curRow.exp) / Math.max(1, nextRow.exp - curRow.exp)) * 100)));
    const parseFiniteNum = (raw, fallback) => {
      if (raw === undefined || raw === null || raw === '') return fallback;
      const n = Number(raw);
      return Number.isFinite(n) ? n : fallback;
    };
    const vmPbMatch = String((vmRoleKey ? p[vmRoleKey] : '') || '').match(RE_PB);
    const pb = '熟练加值' in p
      ? parseFiniteNum(p['熟练加值'], curRow.pb)
      : (vmPbMatch ? parseFiniteNum(vmPbMatch[1], 0) : 0);
    const calcM = (v) => Math.floor((parseFiniteNum(v, 10) - 10) / 2);
    const mods = {
      STR: calcM(a['力量STR'] ?? a['力量']), DEX: calcM(a['敏捷DEX'] ?? a['敏捷']),
      CON: calcM(a['体质CON'] ?? a['体质']), INT: calcM(a['智力INT'] ?? a['智力']),
      WIS: calcM(a['感知WIS'] ?? a['感知']), CHA: calcM(a['魅力CHA'] ?? a['魅力'])
    };
    const ac = parseFiniteNum(p['护甲等级AC'] ?? p['AC'], 10);
    const dc = parseFiniteNum(p['异常DC'], 8 + pb + Math.max(mods.WIS, mods.CON));

    let shieldTotal = 0, hasShieldNum = false, hasShieldAny = false, hasDebuff = false;
    for (const [k, v] of Object.entries(buff)) {
      if (isOuterShieldBuff(k, v) || isVehicleBuff(k, v)) {
        hasShieldAny = true;
        const parsedSh = parseShieldPoints(String(v || ''));
        if (parsedSh && !Number.isNaN(parsedSh.value)) { shieldTotal += parsedSh.value; hasShieldNum = true; }
      }
      if (isDebuffAlert(k, v)) hasDebuff = true;
    }

    const STANDARD_ROOTS = new Set(['环境', '主角', '属性', '状态Buff', '战斗', '技能', '道具', '任务', '角色']);
    const customRoots = Object.keys(statData).filter(k => !STANDARD_ROOTS.has(k) && isPlainObj(statData[k]));

    return {
      raw: statData,
      inWar,
      atmosphere: detectAtmosphereCore(String(env['时间'] || ''), inWar),
      lvl, pb, ac, dc, mods, exp,
      nextExp: nextRow ? nextRow.exp : 'MAX',
      expPct,
      shield: hasShieldAny ? (hasShieldNum ? String(shieldTotal) : 'ON') : null,
      hasDebuff,
      extraMeters: getExtraVitalMeters(p),
      alliesCount: Object.values(npcs).filter(v => isAllyCamp(v)).length,
      time: String(env['时间'] || ''),
      loc: String(env['地点'] || '未知区域'),
      locSummary: String(env['地点简记'] || env['场景简记'] || ''),
      objective: String(env['当前目标'] || ''),
      customRoots,
      features: {
        hasHp: typeof p['生命值'] === 'number' || typeof p['最大生命值'] === 'number',
        hasMp: typeof p['精力或法力'] === 'number' || typeof p['最大精力或法力'] === 'number',
        hasAc: '护甲等级AC' in p || 'AC' in p,
        hasDc: '异常DC' in p,
        hasExp: typeof p['经验值'] === 'number',
        hasGold: typeof p['金钱'] === 'number',
        hasAttrs: isPlainObj(statData['属性']) && Object.keys(statData['属性']).length > 0,
        hasCombat: '战斗' in statData,
        hasSkills: '技能' in statData,
        hasBag: '道具' in statData,
        hasBuffs: '状态Buff' in statData,
        hasQuests: '任务' in statData,
        hasRoles: '角色' in statData,
        hasEquip: '当前武器' in p || '当前防具' in p,
        hasCustomRoots: customRoots.length > 0
      },
      turnDelta: isPlainObj(turnDelta) ? deepClone(turnDelta) : null
    };
  }

  hostWin.__MVU_CORE__ = {
    version: ENGINE_VER,
    getRulesetStatus(forceRefresh = false) {
      return (forceRefresh || !lastRulesetScan) ? scanRulesetWbReadOnly() : Promise.resolve(lastRulesetScan);
    },
    getDiagnosticReport() {
      return buildDiagnosticReport();
    },
    exportSuiteConfig(opts = {}) {
      return exportSuiteConfigBundle(opts);
    },
    importSuiteConfig(rawJsonText) {
      return importSuiteConfigBundle(rawJsonText);
    },
    registerBackupKey(storageKey, spec = {}) {
      const k = String(storageKey || '').trim();
      if (!k || FORBIDDEN_KEYS.has(k)) return () => {};
      const entry = {
        key: k,
        label: String(spec?.label || k),
        sanitizeExport: typeof spec?.sanitizeExport === 'function' ? spec.sanitizeExport : null,
        beforeImport: typeof spec?.beforeImport === 'function' ? spec.beforeImport : null,
        onImport: typeof spec?.onImport === 'function' ? spec.onImport : null
      };
      customBackupKeys.set(k, entry);
      return () => {
        if (customBackupKeys.get(k) === entry) customBackupKeys.delete(k);
      };
    },
    resetChatSession(opts = {}) {
      return resetChatSession(opts);
    },
    patchChatVars(patchObj) {
      if (!isPlainObj(patchObj)) return Promise.resolve();
      return patchChatVars(patchObj);
    },
    async getStat(floorId = null) {
      if (floorId !== null && floorId !== undefined && Number(floorId) >= 0) {
        const fastVars = readFloorVarsSync(Number(floorId));
        if (fastVars && isPlainObj(fastVars.stat_data)) return deepClone(fastVars.stat_data);
        try {
          const v = await getVariables({ type: 'message', message_id: Number(floorId) });
          return (v && isPlainObj(v.stat_data)) ? deepClone(v.stat_data) : null;
        } catch (_) { return null; }
      }
      const fast = await findLatestStatFast();
      return fast.statData ? deepClone(fast.statData) : null;
    },
    async getTurnDelta(floorId) {
      const fid = Number(floorId);
      if (!Number.isInteger(fid) || fid < 0) return null;
      const fastVars = readFloorVarsSync(fid);
      if (fastVars) return isPlainObj(fastVars.__mvu_turn_delta) ? deepClone(fastVars.__mvu_turn_delta) : null;
      try {
        const v = await getVariables({ type: 'message', message_id: fid });
        return (v && isPlainObj(v.__mvu_turn_delta)) ? deepClone(v.__mvu_turn_delta) : null;
      } catch (_) { return null; }
    },
    async getViewModel(floorId = null) {
      let stat = null, delta = null;
      if (floorId !== null && floorId !== undefined && Number(floorId) >= 0) {
        const fid = Number(floorId);
        const fastVars = readFloorVarsSync(fid);
        if (fastVars && isPlainObj(fastVars.stat_data)) {
          stat = deepClone(fastVars.stat_data);
          delta = isPlainObj(fastVars.__mvu_turn_delta) ? deepClone(fastVars.__mvu_turn_delta) : null;
        } else {
          try {
            const v = await getVariables({ type: 'message', message_id: fid });
            if (v && isPlainObj(v.stat_data)) {
              stat = deepClone(v.stat_data);
              delta = isPlainObj(v.__mvu_turn_delta) ? deepClone(v.__mvu_turn_delta) : null;
            }
          } catch (_) { return null; }
        }
      } else {
        const fast = await findLatestStatFast();
        if (fast.statData) {
          stat = deepClone(fast.statData);
          if (fast.floorId >= 0) {
            const fastVars = readFloorVarsSync(fast.floorId);
            if (fastVars && isPlainObj(fastVars.__mvu_turn_delta)) {
              delta = deepClone(fastVars.__mvu_turn_delta);
            } else {
              try {
                const v = await getVariables({ type: 'message', message_id: fast.floorId });
                if (v && isPlainObj(v.__mvu_turn_delta)) delta = deepClone(v.__mvu_turn_delta);
              } catch (_) {}
            }
          }
        }
      }
      return buildViewModel(stat, delta);
    },
    getRosterNames() {
      if (typeof customRosterProvider?.getRosterNames === 'function') return customRosterProvider.getRosterNames();
      return hostWin.__MVU_MAP_ATLAS__?.getRosterNames ? hostWin.__MVU_MAP_ATLAS__.getRosterNames() : [];
    },
    async saveChar(rawText, options = {}) {
      const saveFn = typeof customRosterProvider?.saveChar === 'function'
        ? customRosterProvider.saveChar
        : hostWin.__MVU_MAP_ATLAS__?.saveChar;
      if (typeof saveFn === 'function') {
        const res = await saveFn(rawText, { manual: true, ...options });
        emitCoreEvent('roster_changed', { names: this.getRosterNames(), ts: Date.now() });
        return res;
      }
      return { name: '角色', synced: false };
    },
    openTerminal(mode = 'editor') {
      if (mode === 'back') {
        openModal(normalizeMainMode(uiState.mainMode));
        return;
      }
      const act = customTerminalActions.get(String(mode || ''));
      if (act && typeof act.onClick === 'function') {
        act.onClick({ close: () => { uiState.open = false; backdropEl?.classList.remove('open'); }, notify, openModal });
      } else if ((mode === 'atlas' || mode === 'roster') && hostWin.__MVU_MAP_ATLAS__?.openModal) {
        hostWin.__MVU_MAP_ATLAS__.openModal(mode);
      } else {
        openModal(normalizeMainMode(mode));
      }
    },
    registerTerminalAction(id, cfgOrLabel, fn = null, opts = {}) {
      const aid = String(id || '').trim();
      if (!aid) return () => {};
      const cfg = isPlainObj(cfgOrLabel)
        ? { id: aid, slot: 'ops', order: 50, btnClass: '', keepOpen: false, ...cfgOrLabel }
        : { id: aid, label: String(cfgOrLabel || aid), onClick: fn, slot: 'ops', order: 50, btnClass: '', keepOpen: false, ...(isPlainObj(opts) ? opts : {}) };
      if (!cfg.label || typeof cfg.onClick !== 'function') return () => {};
      cfg.slot = cfg.slot === 'rail' ? 'rail' : 'ops';
      customTerminalActions.set(aid, cfg);
      if (uiState.open) renderModal();
      return () => {
        if (customTerminalActions.get(aid) === cfg) {
          customTerminalActions.delete(aid);
          if (uiState.open) renderModal();
        }
      };
    },
    registerRosterProvider(provider) {
      if (!isPlainObj(provider)) return () => {};
      customRosterProvider = provider;
      return () => { if (customRosterProvider === provider) customRosterProvider = null; };
    },
    emit(evt, payload) { emitCoreEvent(evt, payload); },
    registerCommand(name, fn) {
      const cmd = String(name || '').trim();
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(cmd) || ALLOWED_METHODS.has(cmd) || typeof fn !== 'function') {
        console.warn('[SimpleMVU7.8.44-Core] registerCommand 拒绝非法或保留指令名:', name);
        return () => {};
      }
      customCommands.set(cmd, fn);
      return () => customCommands.delete(cmd);
    },
    registerSanitizer(id, fn) {
      const sid = String(id || '').trim();
      if (!sid || typeof fn !== 'function') return () => {};
      customSanitizers.set(sid, fn);
      return () => customSanitizers.delete(sid);
    },
    registerExpCurve(curveArray) {
      if (!Array.isArray(curveArray) || curveArray.length === 0) {
        EXP_THRESHOLDS = DEFAULT_EXP_THRESHOLDS.map(r => ({ ...r }));
        return true;
      }
      const cleaned = curveArray
        .filter(r => r && typeof r === 'object' && Number.isFinite(Number(r.lvl)) && Number.isFinite(Number(r.exp)))
        .map(r => ({ lvl: Math.max(1, Math.floor(Number(r.lvl))), exp: Math.max(0, Number(r.exp)), pb: Math.max(0, Math.floor(Number(r.pb ?? 2))) }))
        .sort((a, b) => a.lvl - b.lvl);
      if (cleaned.length === 0) return false;
      EXP_THRESHOLDS = cleaned;
      return true;
    },
    registerInitTemplate(id, label, templateObj) {
      const tid = String(id || '').trim();
      if (!tid || !isPlainObj(templateObj)) return () => {};
      customInitTemplates.set(tid, { label: String(label || tid), template: deepClone(templateObj) });
      return () => customInitTemplates.delete(tid);
    },
    registerLevelUpHandler(fn) {
      customLevelUpHandler = typeof fn === 'function' ? fn : null;
      return () => { if (customLevelUpHandler === fn) customLevelUpHandler = null; };
    },
    getAllowedMethods() {
      return [...ALLOWED_METHODS, ...customCommands.keys()];
    },
    validateUpdateScript(scriptText) {
      const res = parseUpdateCalls(scriptText, { strict: true });
      if (res.error || res.skippedCount > 0) {
        return { ok: false, reason: res.error || '包含无法解析的语法片段', callCount: res.calls.length };
      }
      return { ok: true, callCount: res.calls.length };
    },
    processBatchFloor(floorId) {
      const fid = Math.floor(Number(floorId));
      if (!Number.isInteger(fid) || fid < 0) return Promise.resolve(false);
      const myToken = chatSessionToken;
      return enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return false;
        // P1: 批次首次触及最小起始楼层时先清理该楼及之后的图志/角色志幽灵，防区间重编后旧地标与旧经历残留
        if (batchPrunedFrom < 0 || fid < batchPrunedFrom) {
          dispatchPruneGhost(fid, true);
          batchPrunedFrom = fid;
        }
        const ok = await processMessageCore(fid, false, false, true, myToken);
        if (ok && isSessionAlive(myToken)) {
          batchMinFloor = batchMinFloor < 0 ? fid : Math.min(batchMinFloor, fid);
          batchLastFloor = Math.max(batchLastFloor, fid);
          batchProcessedFloors.add(fid);
        }
        return ok;
      });
    },
    finalizeBatchSync() {
      const myToken = chatSessionToken;
      return enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return false;
        const minTouched = batchMinFloor;
        const lastTouched = batchLastFloor;
        const prunedFrom = batchPrunedFrom;
        const processedSet = new Set(batchProcessedFloors);
        batchMinFloor = -1;
        batchLastFloor = -1;
        batchPrunedFrom = -1;
        batchProcessedFloors.clear();
        const effectiveMin = (minTouched >= 0 && prunedFrom >= 0)
          ? Math.min(minTouched, prunedFrom)
          : (minTouched >= 0 ? minTouched : prunedFrom);
        if (effectiveMin < 0) return false;
        const latestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return false;
        let firstUncoveredAi = -1;
        const ctx = getSTContext();
        if (ctx && Array.isArray(ctx.chat)) {
          for (let i = Math.max(1, effectiveMin); i <= latestAi; i++) {
            if (ctx.chat[i]?.is_user) continue;
            if (!processedSet.has(i)) { firstUncoveredAi = i; break; }
          }
        } else if (minTouched < 0 && prunedFrom >= 0 && latestAi >= prunedFrom) {
          firstUncoveredAi = prunedFrom;
        } else if (latestAi > lastTouched) {
          firstUncoveredAi = lastTouched + 1;
        }
        if (firstUncoveredAi > 0) {
          const cascaded = await recalcSubsequentAiFloors(firstUncoveredAi - 1, myToken);
          if (cascaded > 0) return true;
        }
        const fast = await findLatestStatFast();
        if (!isSessionAlive(myToken)) return false;
        if (isPlainObj(fast?.statData)) {
          syncChatStatMemoryFast(null, fast.statData);
          await syncLatestStatToChatVar(fast.statData, null, myToken);
        } else {
          syncChatStatMemoryFast();
          await syncLatestStatToChatVar(null, null, myToken);
        }
        if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
          await dispatchWbSync(false, true);
        }
        if (isSessionAlive(myToken)) {
          broadcastHudUpdate(null);
          ensureMountedUI();
          updateFabBadge();
          dispatchFloorSettled(fast?.floorId ?? latestAi, fast?.statData || null);
        }
        return true;
      });
    },
    on(evt, fn) {
      if (!coreListeners.has(evt)) coreListeners.set(evt, new Set());
      coreListeners.get(evt).add(fn);
      return () => coreListeners.get(evt)?.delete(fn);
    }
  };
  try { hostWin.dispatchEvent(new CustomEvent('mvu:core-ready', { detail: { version: ENGINE_VER } })); } catch (_) {}

  setTimeout(() => {
    if (isOwner() && ensureMountedUI()) updateFabBadge();
  }, 600);
  const bootToken = chatSessionToken;
  enqueueEngineTask(async () => {
    if (!isSessionAlive(bootToken)) return;
    await ensureInitData(false, bootToken);
    await syncLatestStatToChatVar(null, null, bootToken);
    if (isSessionAlive(bootToken)) updateFabBadge();
  });
})();
