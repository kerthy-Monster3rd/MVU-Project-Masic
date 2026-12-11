  function inferBiome(locName) {
    const s = String(locName || '');
    if (/地铁|地下|隧道|轨道|下水道|矿洞|地牢|密道|地窟/.test(s)) return 'metro';
    if (/城堡|要塞|堡垒|王宫|皇宫|高塔|哨塔|城墙|关隘|军营/.test(s)) return 'castle';
    if (/森林|树林|密林|荒野|草原|山谷|沼泽|丛林|原野|林地/.test(s)) return 'forest';
    if (/港口|码头|海湾|海岸|船|渡口|河畔|湖畔|群岛|大桥/.test(s)) return 'port';
    if (/遗迹|神殿|废墟|古庙|祭坛|墓地|圣所|教堂|古代/.test(s)) return 'ruin';
    if (/雪山|山脉|山峰|悬崖|高原|火山|冰原|峡谷/.test(s)) return 'mountain';
    if (/据点|营地|集市|酒馆|旅馆|城镇|村|街|商业|广场|驿站|基地|学院/.test(s)) return 'town';
    return 'landmark';
  }

  function findFreeCoord(origin, locName = '', nodesMap = atlasState.nodes) {
    const ox = origin ? Math.round(origin.x) : 0, oy = origin ? Math.round(origin.y) : 0;
    const occ = new Set(Object.values(nodesMap || {}).map(n => `${Math.round(n.x)},${Math.round(n.y)}`));
    if (!origin && !occ.has('0,0')) return { x: 0, y: 0 };
    const baseDirs = [[1,0],[0,-1],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]];
    const dirOffset = locName ? (parseInt(shortHash(locName), 36) % baseDirs.length) : 0;
    const dirs = dirOffset > 0 ? baseDirs.slice(dirOffset).concat(baseDirs.slice(0, dirOffset)) : baseDirs;
    for (const [dx, dy] of dirs) {
      const cx = ox + dx, cy = oy + dy;
      if (!occ.has(`${cx},${cy}`)) return { x: cx, y: cy };
    }
    for (let r = 2; r <= 64; r++) {
      // 优先检查当前环的八方向主轴，再扫描整圈边界，兼顾小图规整性与百层超长局永不重叠
      for (const [dx, dy] of dirs) {
        const cx = ox + dx * r, cy = oy + dy * r;
        if (!occ.has(`${cx},${cy}`)) return { x: cx, y: cy };
      }
      for (let d = -r + 1; d <= r - 1; d++) {
        if (d === 0) continue;
        const ringPts = [[ox + r, oy + d], [ox - r, oy + d], [ox + d, oy - r], [ox + d, oy + r]];
        for (const [cx, cy] of ringPts) {
          if (!occ.has(`${cx},${cy}`)) return { x: cx, y: cy };
        }
      }
    }
    return { x: ox + 65, y: oy };
  }

  function extractLocationKeywords(locName) {
    const raw = String(locName || '').trim();
    if (!raw) return [];
    const set = new Set();
    const tierParts = raw.split(/[·•]+/).map(s => s.trim()).filter(Boolean);
    const targetScope = tierParts.length >= 2 ? tierParts.slice(1).join('·') : raw;
    // A-E: 拦截纯黑名单单层泛词（如漏写大区域只写「大厅」「森林」），防止成为全剧高频误触发绿灯词
    if (tierParts.length >= 2 || (raw.length >= 2 && !GENERIC_LOC_BLACKLIST.has(raw))) {
      set.add(raw);
    }
    for (const pt of targetScope.split(/[·•\-\/\\|\s、，,：:]+/).map(s => s.trim()).filter(Boolean)) {
      if (pt.length >= 2 && !GENERIC_LOC_BLACKLIST.has(pt)) set.add(pt);
    }
    if (set.size === 0 && (raw.length >= 3 || tierParts.length >= 2)) {
      set.add(raw);
    }
    return [...set];
  }

  function cleanCharKeywords(rawList, charName) {
    const out = [], seen = new Set();
    const core = parseKeyMeta(charName).core;
    const push = (t, force = false) => {
      const c = String(t || '').replace(/\*\*|__/g, '').replace(/[「」『』"'`]/g, '').trim();
      if (!c) return;
      if (!force && (c.length < 2 || GENERIC_CHAR_BLACKLIST.has(c))) return;
      if (!seen.has(c)) { seen.add(c); out.push(c); }
    };
    // A-C: 单字角色名仅在无任何 ≥2 字专有触发词时兜底入库，防绿灯高频误触发污染上下文
    if (core && core.length >= 2) push(core, true);
    const arr = Array.isArray(rawList) ? rawList : String(rawList || '').split(/[,，、\/|;；\n]+/);
    for (const it of arr) push(it, false);
    if (out.length === 0 && core) push(core, true);
    return out.slice(0, 8);
  }

  function mergeChronicleEntries(existingList, incomingList) {
    const merged = Array.isArray(existingList) ? existingList.slice() : [];
    for (const ev of (Array.isArray(incomingList) ? incomingList : [])) {
      if (!ev || !ev.text) continue;
      if (!merged.some(x => x.floorId === ev.floorId && x.text === ev.text)) {
        merged.push({ time: ev.time || '近期', text: ev.text, floorId: ev.floorId });
      }
    }
    return merged.length > 6 ? merged.slice(-6) : merged;
  }

  function upsertRevision(list, entry, maxKeep = 6) {
    const arr = Array.isArray(list) ? list.slice() : [];
    if (!entry || typeof entry.floorId !== 'number') return arr;
    const idx = arr.findIndex(r => r && r.floorId === entry.floorId);
    if (idx >= 0) arr[idx] = entry;
    else arr.push(entry);
    arr.sort((a, b) => (a.floorId ?? 0) - (b.floorId ?? 0));
    if (arr.length > maxKeep) {
      // 始终保留最早初版快照 + 最新 (maxKeep - 1) 个修订版，兼顾回滚完整性与体积控制
      return [arr[0], ...arr.slice(-(maxKeep - 1))];
    }
    return arr;
  }

  function pruneGhost(maxFloor, inclusive = false, scope = 'all', forceDropLocked = false) {
    ensureScopeLoaded();
    const stale = (bf) => typeof bf === 'number' && (inclusive ? bf >= maxFloor : bf > maxFloor);
    const pruneMap = scope !== 'roster_only';
    const pruneRoster = scope !== 'map_only';
    let chg = false;
    let rosterChg = false;

    let wbImpact = false;
    let anyLastFloorRolledBack = false;
    const nextLastFloor = typeof maxFloor === 'number'
      ? (inclusive ? Math.max(-1, maxFloor - 1) : maxFloor)
      : null;

    if (pruneMap) {
    for (const [k, n] of Object.entries(atlasState.nodes)) {
      if (stale(n.bornFloor) && (forceDropLocked || !n.wbLocked)) {
        if (n.syncedToWb) wbImpact = true;
        delete atlasState.nodes[k];
        chg = true;
        continue;
      }
      // wbLocked 仅豁免节点本体不被删除，不阻断 revisions 按楼层回滚
      if (Array.isArray(n.revisions) && n.revisions.length > 0) {
        const nextRevs = n.revisions.filter(r => !stale(r.floorId));
        if (nextRevs.length !== n.revisions.length) {
          n.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            n.summary = latestRev.summary || '';
            n.danger = latestRev.danger || 'normal';
            if (latestRev.time) n.lastTime = latestRev.time;
            n.lastFloor = latestRev.floorId;
          }
          n.syncedToWb = false;
          wbImpact = true;
          anyLastFloorRolledBack = true;
          chg = true;
        }
      }
      // A-1: 即使未改 revisions，回退时也须同步回退幸存节点的 lastFloor，防重写该楼时被误判为旧层拒更简记
      if (stale(n.lastFloor)) {
        const latestSurvivingRev = Array.isArray(n.revisions) && n.revisions.length > 0
          ? n.revisions[n.revisions.length - 1]
          : null;
        const fallbackFloor = latestSurvivingRev && typeof latestSurvivingRev.floorId === 'number'
          ? latestSurvivingRev.floorId
          : (typeof n.bornFloor === 'number' ? n.bornFloor : -1);
        n.lastFloor = nextLastFloor !== null ? Math.min(nextLastFloor, fallbackFloor) : fallbackFloor;
        anyLastFloorRolledBack = true;
        chg = true;
      }
      // A-2: 锁定节点随删楼/Swipe 回退时同步钳制 bornFloor 与 wbLockedFloor，杜绝重载误判未来幽灵及解锁蒸发
      if (typeof n.bornFloor === 'number' && stale(n.bornFloor) && nextLastFloor !== null) {
        n.bornFloor = Math.max(0, nextLastFloor);
        chg = true;
      }
      if (typeof n.wbLockedFloor === 'number' && stale(n.wbLockedFloor) && nextLastFloor !== null) {
        n.wbLockedFloor = nextLastFloor;
        n.syncedToWb = false;
        wbImpact = true;
        chg = true;
      }
    }
    const prevEdgeLen = atlasState.edges.length;
    atlasState.edges = atlasState.edges.filter(e => atlasState.nodes[e.from] && atlasState.nodes[e.to] && !stale(e.bornFloor));
    if (atlasState.edges.length !== prevEdgeLen) chg = true;
    if ((atlasState.currentLoc && !atlasState.nodes[atlasState.currentLoc]) || (anyLastFloorRolledBack && nextLastFloor !== null)) {
      // A-1: 删除当前点或重访旧点回退时，按剩余节点最大 lastFloor 退回最近有效位置
      const nextLoc = pickFallbackCurrentLoc();
      if (nextLoc !== atlasState.currentLoc) {
        atlasState.currentLoc = nextLoc;
        chg = true;
      }
    }
    if (mapView.selectedLoc && !atlasState.nodes[mapView.selectedLoc]) {
      mapView.selectedLoc = atlasState.currentLoc || '';
    }

    // 删楼/回退时同步回退 lastFloorId，杜绝 bornFloor < lastFloorId 误判导致幽灵节点提前同步世界书
    if (nextLastFloor !== null && atlasState.lastFloorId > nextLastFloor) {
      atlasState.lastFloorId = nextLastFloor;
      chg = true;
    }
    }

    // 同步清理已删/重写楼层对应的幽灵角色、蜕变档案修订与角色经历
    if (pruneRoster) {
    for (const [ck, ch] of Object.entries(rosterState.chars)) {
      if ((forceDropLocked || !ch.wbLocked) && stale(ch.bornFloor)) {
        // 删楼回退导致角色本体移除前，将尚未过期的早期经历退回 pendingLore，避免数据蒸发
        if (Array.isArray(ch.chronicle) && ch.chronicle.length > 0) {
          const survivingLore = ch.chronicle.filter(ev => ev && ev.text && !stale(ev.floorId));
          if (survivingLore.length > 0) {
            const coreName = parseKeyMeta(ch.name || ck).core || ck;
            if (!isPlainObj(rosterState.pendingLore)) rosterState.pendingLore = {};
            rosterState.pendingLore[coreName] = mergeChronicleEntries(rosterState.pendingLore[coreName], survivingLore);
          }
        }
        if (ch.syncedToWb) wbImpact = true;
        delete rosterState.chars[ck];
        chg = true;
        rosterChg = true;
        continue;
      }
      // wbLocked 仅豁免角色本体不被删，不阻断未来楼层的 revisions 蜕变回滚
      if (Array.isArray(ch.revisions) && ch.revisions.length > 0) {
        const nextRevs = ch.revisions.filter(r => !stale(r.floorId));
        if (nextRevs.length !== ch.revisions.length) {
          ch.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            ch.dossier = latestRev.dossier || '';
            ch.keywords = Array.isArray(latestRev.keywords) ? latestRev.keywords.slice() : ch.keywords;
          }
          ch.syncedToWb = false;
          wbImpact = true;
          chg = true;
          rosterChg = true;
        }
      }
      if (Array.isArray(ch.chronicle)) {
        const nextChr = ch.chronicle.filter(ev => !stale(ev.floorId));
        if (nextChr.length !== ch.chronicle.length) {
          ch.chronicle = nextChr;
          ch.syncedToWb = false;
          wbImpact = true;
          chg = true;
        }
      }
      // A-2: 锁定角色随删楼/Swipe 回退时同步钳制 bornFloor 与 wbLockedFloor，杜绝重载误判未来幽灵及解锁蒸发
      if (typeof ch.bornFloor === 'number' && stale(ch.bornFloor) && nextLastFloor !== null) {
        ch.bornFloor = Math.max(0, nextLastFloor);
        chg = true;
      }
      if (typeof ch.wbLockedFloor === 'number' && stale(ch.wbLockedFloor) && nextLastFloor !== null) {
        ch.wbLockedFloor = nextLastFloor;
        ch.syncedToWb = false;
        wbImpact = true;
        chg = true;
      }
    }

    if (isPlainObj(rosterState.pendingLore)) {
      for (const [pk, list] of Object.entries(rosterState.pendingLore)) {
        if (!Array.isArray(list)) { delete rosterState.pendingLore[pk]; chg = true; continue; }
        const nextList = list.filter(ev => !stale(ev.floorId));
        if (nextList.length !== list.length) {
          if (nextList.length > 0) rosterState.pendingLore[pk] = nextList;
          else delete rosterState.pendingLore[pk];
          chg = true;
        }
      }
    }
    }

    if (wbImpact) {
      wbStructuralDirty = true;
      lastSyncedPayloadSig = '';
    }
    if (chg) saveState();
    if (rosterChg) emitRosterChanged();
    return chg;
  }

  // A-1: 配套核心 floor_shifted 事件，优先采用核心透传的精确删除起点 delStart，防跳过用户楼漏删被删 AI 楼幽灵
  function shiftFloors(fromOldFloor, delta, explicitDelStart = null) {
    ensureScopeLoaded();
    if (typeof fromOldFloor !== 'number' || typeof delta !== 'number' || delta <= 0) return false;
    const delStart = (typeof explicitDelStart === 'number' && explicitDelStart >= 0 && explicitDelStart < fromOldFloor)
      ? explicitDelStart
      : Math.max(0, fromOldFloor - delta);
    const inDel = (fid) => typeof fid === 'number' && fid >= delStart && fid < fromOldFloor;
    const shiftVal = (fid) => (typeof fid === 'number' && fid >= fromOldFloor) ? (fid - delta) : fid;
    const clampFloor = (fid, minVal = -1) => inDel(fid) ? Math.max(minVal, delStart - 1) : shiftVal(fid);
    let chg = false;
    let rosterChg = false;
    let wbImpact = false;

    for (const [k, n] of Object.entries(atlasState.nodes)) {
      if (!n.wbLocked && inDel(n.bornFloor)) {
        if (n.syncedToWb) wbImpact = true;
        delete atlasState.nodes[k];
        chg = true;
        continue;
      }
      if (typeof n.bornFloor === 'number') {
        const nb = clampFloor(n.bornFloor, 0);
        if (nb !== n.bornFloor) { n.bornFloor = nb; chg = true; }
      }
      if (typeof n.lastFloor === 'number') {
        const nl = clampFloor(n.lastFloor, -1);
        if (nl !== n.lastFloor) { n.lastFloor = nl; chg = true; }
      }
      if (typeof n.wbLockedFloor === 'number') {
        const nw = clampFloor(n.wbLockedFloor, -1);
        if (nw !== n.wbLockedFloor) { n.wbLockedFloor = nw; chg = true; }
      }
      if (Array.isArray(n.revisions) && n.revisions.length > 0) {
        let revTouched = false;
        const nextRevs = [];
        for (const r of n.revisions) {
          if (!r) continue;
          if (inDel(r.floorId)) { revTouched = true; continue; }
          const nf = shiftVal(r.floorId);
          if (nf !== r.floorId) { nextRevs.push({ ...r, floorId: nf }); chg = true; }
          else nextRevs.push(r);
        }
        if (revTouched || nextRevs.length !== n.revisions.length) {
          n.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            n.summary = latestRev.summary || '';
            n.danger = latestRev.danger || 'normal';
            if (latestRev.time) n.lastTime = latestRev.time;
            n.lastFloor = latestRev.floorId;
          }
          n.syncedToWb = false;
          wbImpact = true;
          chg = true;
        } else {
          n.revisions = nextRevs;
        }
      }
    }

    const nextEdges = [];
    for (const e of atlasState.edges) {
      if (!atlasState.nodes[e.from] || !atlasState.nodes[e.to] || inDel(e.bornFloor)) { chg = true; continue; }
      const nf = shiftVal(e.bornFloor);
      if (nf !== e.bornFloor) { nextEdges.push({ ...e, bornFloor: nf }); chg = true; }
      else nextEdges.push(e);
    }
    atlasState.edges = nextEdges;

    if (atlasState.currentLoc && !atlasState.nodes[atlasState.currentLoc]) {
      const remNodes = Object.values(atlasState.nodes);
      if (remNodes.length > 0) {
        remNodes.sort((a, b) => {
          const la = typeof a.lastFloor === 'number' ? a.lastFloor : (typeof a.bornFloor === 'number' ? a.bornFloor : -1);
          const lb = typeof b.lastFloor === 'number' ? b.lastFloor : (typeof b.bornFloor === 'number' ? b.bornFloor : -1);
          return lb !== la ? (lb - la) : ((b.bornFloor ?? -1) - (a.bornFloor ?? -1));
        });
        atlasState.currentLoc = remNodes[0].name;
      } else {
        atlasState.currentLoc = '';
      }
      chg = true;
    }
    if (mapView.selectedLoc && !atlasState.nodes[mapView.selectedLoc]) {
      mapView.selectedLoc = atlasState.currentLoc || '';
    }
    if (typeof atlasState.lastFloorId === 'number') {
      const nLast = clampFloor(atlasState.lastFloorId, -1);
      if (nLast !== atlasState.lastFloorId) { atlasState.lastFloorId = nLast; chg = true; }
    }

    for (const [ck, ch] of Object.entries(rosterState.chars)) {
      if (!ch.wbLocked && inDel(ch.bornFloor)) {
        if (Array.isArray(ch.chronicle) && ch.chronicle.length > 0) {
          const survivingLore = ch.chronicle
            .filter(ev => ev && ev.text && !inDel(ev.floorId))
            .map(ev => ({ ...ev, floorId: shiftVal(ev.floorId) }));
          if (survivingLore.length > 0) {
            const coreName = parseKeyMeta(ch.name || ck).core || ck;
            if (!isPlainObj(rosterState.pendingLore)) rosterState.pendingLore = {};
            rosterState.pendingLore[coreName] = mergeChronicleEntries(rosterState.pendingLore[coreName], survivingLore);
          }
        }
        if (ch.syncedToWb) wbImpact = true;
        delete rosterState.chars[ck];
        chg = true;
        rosterChg = true;
        continue;
      }
      if (typeof ch.bornFloor === 'number') {
        const nb = clampFloor(ch.bornFloor, 0);
        if (nb !== ch.bornFloor) { ch.bornFloor = nb; chg = true; }
      }
      if (typeof ch.wbLockedFloor === 'number') {
        const nw = clampFloor(ch.wbLockedFloor, -1);
        if (nw !== ch.wbLockedFloor) { ch.wbLockedFloor = nw; chg = true; }
      }
      if (Array.isArray(ch.revisions) && ch.revisions.length > 0) {
        let revTouched = false;
        const nextRevs = [];
        for (const r of ch.revisions) {
          if (!r) continue;
          if (inDel(r.floorId)) { revTouched = true; continue; }
          const nf = shiftVal(r.floorId);
          if (nf !== r.floorId) { nextRevs.push({ ...r, floorId: nf }); chg = true; }
          else nextRevs.push(r);
        }
        if (revTouched || nextRevs.length !== ch.revisions.length) {
          ch.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            ch.dossier = latestRev.dossier || '';
            ch.keywords = Array.isArray(latestRev.keywords) ? latestRev.keywords.slice() : ch.keywords;
          }
          ch.syncedToWb = false;
          wbImpact = true;
          chg = true;
          rosterChg = true;
        } else {
          ch.revisions = nextRevs;
        }
      }
      if (Array.isArray(ch.chronicle)) {
        let chrTouched = false;
        const nextChr = [];
        for (const ev of ch.chronicle) {
          if (!ev) continue;
          if (inDel(ev.floorId)) { chrTouched = true; continue; }
          const nf = shiftVal(ev.floorId);
          if (nf !== ev.floorId) { nextChr.push({ ...ev, floorId: nf }); chg = true; }
          else nextChr.push(ev);
        }
        if (chrTouched) { ch.syncedToWb = false; wbImpact = true; chg = true; }
        ch.chronicle = nextChr;
      }
    }

    if (isPlainObj(rosterState.pendingLore)) {
      for (const [pk, list] of Object.entries(rosterState.pendingLore)) {
        if (!Array.isArray(list)) { delete rosterState.pendingLore[pk]; chg = true; continue; }
        const nextList = [];
        for (const ev of list) {
          if (!ev || inDel(ev.floorId)) { chg = true; continue; }
          const nf = shiftVal(ev.floorId);
          if (nf !== ev.floorId) { nextList.push({ ...ev, floorId: nf }); chg = true; }
          else nextList.push(ev);
        }
        if (nextList.length > 0) rosterState.pendingLore[pk] = nextList;
        else delete rosterState.pendingLore[pk];
      }
    }

    if (wbImpact) {
      wbStructuralDirty = true;
      lastSyncedPayloadSig = '';
    }
    if (chg) saveState();
    if (rosterChg) emitRosterChanged();
    return chg;
  }

  function recordStat(statData, floorId, isFrontier = true, prevLoc = null, batchMode = false) {
    ensureScopeLoaded();
    if (!isPlainObj(statData?.['环境'])) return;
    const loc = String(statData['环境']['地点'] || '').trim();
    if (!loc || loc === '无' || loc === '未知') return;
    const time = String(statData['环境']['时间'] || '').trim();
    const summary = String(statData['环境']['地点简记'] || statData['环境']['场景简记'] || '').trim();
    const inWar = isPlainObj(statData['战斗']) && Object.keys(statData['战斗']).length > 0;
    const isStaleHistoryCall = typeof floorId === 'number' && atlasState.lastFloorId >= 0 && floorId < atlasState.lastFloorId && !batchMode;
    const effectiveFrontier = Boolean(isFrontier) && !isStaleHistoryCall;
    // 仅在有效前沿层或显式传入 prevLoc（含级联重算中间层）时确定上游地标，防止旧层回放误连到当前前沿层
    const prev = (prevLoc && atlasState.nodes[prevLoc])
      ? prevLoc
      : ((effectiveFrontier && atlasState.currentLoc && atlasState.nodes[atlasState.currentLoc]) ? atlasState.currentLoc : null);

    let changed = false;
    if (!atlasState.nodes[loc]) {
      const c = findFreeCoord(prev && atlasState.nodes[prev] ? atlasState.nodes[prev] : null, loc);
      const initDanger = inWar ? 'danger' : 'normal';
      const initRevs = typeof floorId === 'number'
        ? [{ floorId, summary, danger: initDanger, time: time || '未知' }]
        : [];
      atlasState.nodes[loc] = {
        name: loc, x: c.x, y: c.y, biome: inferBiome(loc),
        bornFloor: floorId, lastFloor: floorId, firstTime: time || '未知', lastTime: time || '未知',
        summary, danger: initDanger, revisions: initRevs, syncedToWb: false, wbLocked: false
      };
      changed = true;
    } else {
      const nd = atlasState.nodes[loc];
      const isNewerOrSameFloor = typeof floorId !== 'number' || floorId >= (typeof nd.lastFloor === 'number' ? nd.lastFloor : -1);
      if (typeof floorId === 'number') {
        const nextLast = Math.max(typeof nd.lastFloor === 'number' ? nd.lastFloor : floorId, floorId);
        if (nextLast !== nd.lastFloor) { nd.lastFloor = nextLast; changed = true; }
      }
      let revChanged = false;
      if (isNewerOrSameFloor) {
        if (time && nd.lastTime !== time) { nd.lastTime = time; changed = true; }
        if (summary && nd.summary !== summary) { nd.summary = summary; nd.syncedToWb = false; revChanged = true; changed = true; }
        if (inWar && nd.danger !== 'danger') { nd.danger = 'danger'; nd.syncedToWb = false; revChanged = true; changed = true; }
      }
      if (typeof floorId === 'number' && (revChanged || !Array.isArray(nd.revisions) || nd.revisions.length === 0)) {
        nd.revisions = upsertRevision(nd.revisions, {
          floorId,
          summary: (isNewerOrSameFloor ? nd.summary : summary) || nd.summary || '',
          danger: (inWar || (isNewerOrSameFloor && nd.danger === 'danger')) ? 'danger' : 'normal',
          time: time || nd.lastTime || '未知'
        });
        changed = true;
      }
    }

    if (prev && prev !== loc && atlasState.nodes[prev]) {
      const exists = atlasState.edges.some(e => (e.from === prev && e.to === loc) || (e.from === loc && e.to === prev));
      if (!exists) { atlasState.edges.push({ from: prev, to: loc, bornFloor: floorId }); changed = true; }
    }
    if (effectiveFrontier || (batchMode && typeof floorId === 'number' && floorId >= atlasState.lastFloorId)) {
      if (atlasState.currentLoc !== loc) { atlasState.currentLoc = loc; changed = true; }
      if (typeof floorId === 'number') {
        const nextAtlasLast = Math.max(atlasState.lastFloorId, floorId);
        if (nextAtlasLast !== atlasState.lastFloorId) { atlasState.lastFloorId = nextAtlasLast; changed = true; }
      }
    }
    if (changed) saveState(false, false);
  }

  function findRosterCharKey(charName, allowSubstr = true) {
    const raw = String(charName || '').trim();
    const reqCore = parseKeyMeta(raw).core;
    if (!reqCore) return null;
    const keys = Object.keys(rosterState.chars || {});
    if (Object.prototype.hasOwnProperty.call(rosterState.chars, raw)) return raw;
    const exact = keys.find(k => parseKeyMeta(k).core === reqCore);
    if (exact) return exact;
    if (allowSubstr && reqCore.length >= 2) {
      const fuzzy = keys.filter(k => {
        const kc = parseKeyMeta(k).core;
        return kc.length >= 2 && (kc.includes(reqCore) || reqCore.includes(kc));
      });
      if (fuzzy.length === 1) return fuzzy[0];
    }
    return null;
  }

  function appendLore(charName, eventText, timeStr, floorId) {
    ensureScopeLoaded();
    const cleanText = String(eventText || '').trim();
    const reqCore = parseKeyMeta(charName).core;
    if (!reqCore || !cleanText) return false;
    const key = findRosterCharKey(charName, true);
    if (key) {
      const ch = rosterState.chars[key];
      ch.chronicle = Array.isArray(ch.chronicle) ? ch.chronicle : [];
      if (!ch.chronicle.some(x => x.floorId === floorId && x.text === cleanText)) {
        ch.chronicle.push({ time: timeStr || '近期', text: cleanText, floorId });
        if (ch.chronicle.length > 6) ch.chronicle = ch.chronicle.slice(-6);
        ch.syncedToWb = false;
        saveState();
      }
      return true;
    }
    // 未入库角色先入 pendingLore 待合并队列，待 <character> 入库时自动合并，杜绝静默丢数据
    if (!isPlainObj(rosterState.pendingLore)) rosterState.pendingLore = {};
    const queue = Array.isArray(rosterState.pendingLore[reqCore]) ? rosterState.pendingLore[reqCore] : [];
    if (!queue.some(x => x.floorId === floorId && x.text === cleanText)) {
      queue.push({ time: timeStr || '近期', text: cleanText, floorId });
      rosterState.pendingLore[reqCore] = queue.length > 6 ? queue.slice(-6) : queue;
      saveState();
    }
    return false;
  }

  async function ensureAtlasBook(createIfMissing = true) {
    const scope = getChatScopeKey();
    // 命名规则须与 core 引擎 installInitVarToWorldbook 保持一致
    const expectedBook = `MVU_Atlas_${scope.slice(0, 16)}_${shortHash(scope)}`;
    let currentBook = '';
    try {
      if (typeof getChatWorldbookName === 'function') {
        currentBook = await Promise.resolve(getChatWorldbookName('current')) || '';
      }
    } catch (_) {}
    // A-A: 识别 ST 建分支拷贝的父聊天图志世界书，无论当前分支是否已有新数据，均强制克隆非托管条目并重绑本分支专属世界书，杜绝双分支串台覆写
    if (currentBook && currentBook.startsWith('MVU_Atlas_') && currentBook !== expectedBook) {
      if (typeof rebindChatWorldbook === 'function') {
        try {
          let inheritedEntries = [];
          if (typeof getWorldbook === 'function') {
            const oldEntries = await Promise.resolve(getWorldbook(currentBook));
            if (Array.isArray(oldEntries)) {
              inheritedEntries = oldEntries.filter(e => {
                const nm = String(e?.name || '').trim();
                return nm !== '[MVU_ATLAS_MAP]' && !nm.startsWith('[MVU_LOC_') && !nm.startsWith('[MVU_CHAR_');
              });
            }
          }
          if (!isOwner() || getChatScopeKey() !== scope) return null;
          if (typeof createWorldbook === 'function') {
            try { await Promise.resolve(createWorldbook(expectedBook, inheritedEntries)); } catch (_) {}
          }
          await Promise.resolve(rebindChatWorldbook('current', expectedBook));
          if (inheritedEntries.length > 0 && typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
            try {
              const curNew = await Promise.resolve(getWorldbook(expectedBook));
              if (!Array.isArray(curNew) || curNew.length === 0) {
                await Promise.resolve(replaceWorldbook(expectedBook, inheritedEntries));
              }
            } catch (_) {}
          }
          wbStructuralDirty = true;
          lastSyncedPayloadSig = '';
          lastSyncedBookName = '';
          return expectedBook;
        } catch (err) {
          console.warn('[MVU-Map] 分支拆书重绑失败:', err);
        }
      }
      if (branchWarnedBook !== currentBook) {
        branchWarnedBook = currentBook;
        notify('warn', `检测到分支沿用原聊天世界书 [${currentBook}]，已拦截覆写以保护原分支（请升级酒馆助手或手动新建本分支聊天世界书）`);
      }
      return null;
    }
    if (currentBook) return currentBook;
    if (!createIfMissing) {
      const cached = atlasState.lastWbBookName || '';
      if (cached && cached.startsWith('MVU_Atlas_') && cached !== expectedBook) return null;
      return cached || null;
    }
    try { if (typeof getOrCreateChatWorldbook === 'function') { const b = await Promise.resolve(getOrCreateChatWorldbook('current', expectedBook)); if (b) return b; } } catch (_) {}
    return null;
  }

  function syncWorldbookDetailed(forceAll = false, silent = false, opts = null) {
    const skipSave = Boolean(opts && opts.skipSave);
    const noCreateBook = Boolean(opts && opts.noCreateBook);
    return enqueueWbSync(async () => {
      const snapScope = ensureScopeLoaded();
      // A1: 冷启动/跨端清缓存时须等待聊天备份水合完成，杜绝拿空态覆写清空既有世界书条目
      if (!hydrationReady) await hydrateFromChatVarsAsync();
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      // A-2: 以真实最新楼层号为准，避免本地缓存残留偏大 lastFloorId 导致最新层被误判提前剧透
      const realLatest = await getLatestFloorId();
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      const latestFloor = realLatest >= 0 ? realLatest : atlasState.lastFloorId;
      const isFloorSettledFor = (fid, item) => {
        if (forceAll) return true;
        if (typeof fid !== 'number') return true;
        if (fid < latestFloor) return true;
        if (item?.wbLocked) {
          return typeof item.wbLockedFloor === 'number' ? fid <= item.wbLockedFloor : true;
        }
        return false;
      };
      const isSettled = (item) => forceAll || item.wbLocked || (typeof item.bornFloor === 'number' && item.bornFloor < latestFloor);
      const nodes = Object.values(atlasState.nodes).filter(isSettled);
      // 角色与地标统一延迟同步保护（不仅过滤 bornFloor，更按 floorId < latestFloor 裁剪最新层修订与经历），彻底堵死老角色更新时的 Swipe 异步剧透
      const chars = Object.values(rosterState.chars).filter(isSettled);

      // A-3b: 实时检测当前是否仍绑定着父聊天的 MVU_Atlas_ 世界书，放行所有早退以立即完成空分支自动拆书
      const expectedBookNow = `MVU_Atlas_${snapScope.slice(0, 16)}_${shortHash(snapScope)}`;
      let liveBoundBook = '';
      try {
        if (typeof getChatWorldbookName === 'function') {
          liveBoundBook = await Promise.resolve(getChatWorldbookName('current')) || '';
        }
      } catch (_) {}
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      const isForeignBoundBook = Boolean(
        liveBoundBook && liveBoundBook.startsWith('MVU_Atlas_') && liveBoundBook !== expectedBookNow
      );

      // A-3: 脏检查快返（配合核心 MESSAGE_SENT 即时定稿：无待同步定稿项且无删除/解锁/异书结构变更时零 I/O 直返）
      const hasUnsyncedSettled = nodes.some(n => !n.syncedToWb && !n.wbSkippedGeneric) || chars.some(c => !c.syncedToWb);
      if (!forceAll && !wbStructuralDirty && !hasUnsyncedSettled && !isForeignBoundBook) {
        return { written: false, syncedOk: Boolean(atlasState.lastWbBookName) };
      }

      // 若地标与角色均为空，仅在之前同步过世界书（需清理旧托管条目）、存在异书拆书需求或显式强同步时继续执行
      const hasAnyData = nodes.length > 0 || chars.length > 0;
      if (!hasAnyData && !atlasState.lastWbBookName && !wbStructuralDirty && !isForeignBoundBook && !forceAll) {
        wbStructuralDirty = false;
        return { written: false, syncedOk: false };
      }

      // 精简绿灯条目：移除冗余蓝灯 [MVU_ATLAS_MAP] 与无剧情意义的画布坐标 (x,y)，零 Token 浪费
      const entries = [];
      const fullySyncedNodes = new Set();
      const fullySyncedChars = new Set();

      for (const n of nodes) {
        let exportSummary = n.summary || '';
        let exportDanger = n.danger || 'normal';
        let hasUnsettledRev = false;
        if (!forceAll && Array.isArray(n.revisions) && n.revisions.length > 0) {
          const settledRevs = n.revisions.filter(r => isFloorSettledFor(r?.floorId, n));
          hasUnsettledRev = settledRevs.length < n.revisions.length;
          if (settledRevs.length > 0) {
            const latestRev = settledRevs[settledRevs.length - 1];
            exportSummary = latestRev.summary || '';
            exportDanger = latestRev.danger || 'normal';
          }
        }
        const locKeys = extractLocationKeywords(n.name);
        if (locKeys.length === 0) {
          n.wbSkippedGeneric = true;
          n.syncedToWb = false;
          continue;
        }
        delete n.wbSkippedGeneric;
        if (!hasUnsettledRev) fullySyncedNodes.add(n);
        const desc = exportSummary ? ` ${exportSummary}` : ' 已探索地标';
        const dangerTag = exportDanger === 'danger' ? ' [曾发生交锋]' : '';
        entries.push({
          name: `[MVU_LOC_${n.name}]`, enabled: true,
          strategy: { type: 'selective', keys: locKeys, keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'at_depth', role: 'system', depth: 3, order: 100 },
          content: `[LOC_DOSSIER // ${n.name}]${desc}${dangerTag}`,
          probability: 100, recursion: { prevent_incoming: false, prevent_outgoing: true, delay_until: null }
        });
      }
      for (const c of chars) {
        let exportDossier = c.dossier || '';
        let exportKeywords = Array.isArray(c.keywords) ? c.keywords : [];
        let hasUnsettled = false;
        if (!forceAll && Array.isArray(c.revisions) && c.revisions.length > 0) {
          const settledRevs = c.revisions.filter(r => isFloorSettledFor(r?.floorId, c));
          if (settledRevs.length < c.revisions.length) hasUnsettled = true;
          if (settledRevs.length > 0) {
            const latestRev = settledRevs[settledRevs.length - 1];
            exportDossier = latestRev.dossier || '';
            if (Array.isArray(latestRev.keywords) && latestRev.keywords.length > 0) exportKeywords = latestRev.keywords;
          }
        }
        const rawChronicle = Array.isArray(c.chronicle) ? c.chronicle : [];
        const exportChronicle = forceAll
          ? rawChronicle
          : rawChronicle.filter(ev => isFloorSettledFor(ev?.floorId, c));
        if (exportChronicle.length < rawChronicle.length) hasUnsettled = true;
        if (!hasUnsettled) fullySyncedChars.add(c);

        const chronicleLines = exportChronicle.length > 0
          ? `\n【近期经历】\n${exportChronicle.map(ev => `- [${ev.time || '近期'}] ${ev.text}`).join('\n')}`
          : '';
        entries.push({
          name: `[MVU_CHAR_${c.name}]`, enabled: true,
          strategy: { type: 'selective', keys: cleanCharKeywords(exportKeywords, c.name), keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'at_depth', role: 'system', depth: 3, order: 102 },
          content: `[CHAR_DOSSIER // ${c.name}]\n${exportDossier}${chronicleLines}`,
          probability: 100, recursion: { prevent_incoming: false, prevent_outgoing: true, delay_until: null }
        });
      }

      // A-3/A-4: 若当前仅因最新层存在未定稿修订导致 hasUnsyncedSettled 为真，但导出载荷与上次写入完全一致，跳过无谓世界书 I/O（保持 syncedToWb=false 待下一轮定稿）
      const payloadRaw = JSON.stringify(entries);
      const payloadSig = `${shortHash(payloadRaw)}_${payloadRaw.length}`;
      if (!forceAll && !wbStructuralDirty && !isForeignBoundBook && atlasState.lastWbBookName && lastSyncedBookName === atlasState.lastWbBookName && payloadSig === lastSyncedPayloadSig) {
        for (const n of nodes) n.syncedToWb = fullySyncedNodes.has(n);
        for (const c of chars) c.syncedToWb = fullySyncedChars.has(c);
        return { written: false, syncedOk: true };
      }

      const book = await ensureAtlasBook(!noCreateBook && (hasAnyData || isForeignBoundBook || wbStructuralDirty));
      if (!book || !isOwner() || getChatScopeKey() !== snapScope) {
        if (!silent && isOwner() && getChatScopeKey() === snapScope) {
          notify('info', hasAnyData ? '未能获取聊天世界书，请确认已开启酒馆助手' : '当前还没有已探索的地点或角色可存入世界书');
        }
        return { written: false, syncedOk: false };
      }

      // 保留对旧版 [MVU_ATLAS_MAP] 的托管识别，并按条目 name 原地更新，保留原 uid 及用户手动调整的 enabled/order/probability
      const isManaged = (e) => {
        const nm = String(e?.name || '').trim();
        return nm === '[MVU_ATLAS_MAP]' || nm.startsWith('[MVU_LOC_') || nm.startsWith('[MVU_CHAR_');
      };
      const merge = (list) => {
        const srcList = Array.isArray(list) ? list : [];
        const desiredByName = new Map(entries.map(d => [d.name, d]));
        const matchedNames = new Set();
        const arr = [];
        let maxUid = srcList.reduce((m, e) => Math.max(m, Number(e?.uid) || 0), 0);

        for (const e of srcList) {
          if (!isManaged(e)) {
            arr.push(e);
            continue;
          }
          const nm = String(e?.name || '').trim();
          const desired = desiredByName.get(nm);
          if (!desired || matchedNames.has(nm)) continue; // 清理已过期/重复/旧版 [MVU_ATLAS_MAP] 托管条目
          matchedNames.add(nm);
          const mergedStrategy = isPlainObj(e.strategy)
            ? { ...e.strategy, keys: desired.strategy.keys }
            : desired.strategy;
          arr.push({
            ...e,
            name: desired.name,
            content: desired.content,
            strategy: mergedStrategy
          });
        }

        for (const d of entries) {
          if (matchedNames.has(d.name)) continue;
          maxUid += 1;
          arr.push({ uid: maxUid, ...d });
        }
        return arr;
      };
      if (typeof updateWorldbookWith === 'function') {
        await Promise.resolve(updateWorldbookWith(book, merge));
      } else if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
        const cur = await Promise.resolve(getWorldbook(book));
        if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
        await Promise.resolve(replaceWorldbook(book, merge(cur)));
      }
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      for (const n of nodes) n.syncedToWb = fullySyncedNodes.has(n);
      for (const c of chars) c.syncedToWb = fullySyncedChars.has(c);
      wbStructuralDirty = false;
      lastSyncedPayloadSig = payloadSig;
      lastSyncedBookName = book;
      atlasState.lastWbBookName = book;
      const syncedLocCount = nodes.filter(n => !n.wbSkippedGeneric).length;
      atlasState.lastWbStatus = `已存入 ${syncedLocCount} 处地点 + ${chars.length} 位角色`;
      if (!skipSave) saveState();
      if (!silent) notify('success', atlasState.lastWbStatus);
      return { written: true, syncedOk: true };
    });
  }

  function syncWorldbook(forceAll = false, silent = false) {
    return syncWorldbookDetailed(forceAll, silent).then(res => Boolean(res?.written));
  }

  async function clearCurrentScope({ syncWb = true } = {}) {
    const scope = ensureScopeLoaded();
    if (hydrationPromise) {
      try { await hydrationPromise; } catch (_) {}
    }
    if (!isOwner() || getChatScopeKey() !== scope) return false;
    const resetTimers = () => {
      clearTimeout(localSaveTimer);
      localSaveTimer = null;
      localSaveDirty = false;
      localSaveDirtyScope = '';
      clearTimeout(chatBackupTimer);
      chatBackupTimer = null;
      pendingChatBackup = false;
    };
    resetTimers();
    hydrationReady = true;
    startedFromEmptyCache = false;
    const prevBookName = atlasState.lastWbBookName || '';
    atlasState = createEmptyAtlas(scope);
    rosterState = createEmptyRoster(scope);
    if (prevBookName) atlasState.lastWbBookName = prevBookName;
    mapView.selectedLoc = '';
    mapView.hasUserPanned = false;
    wbStructuralDirty = true;
    lastSyncedPayloadSig = '';
    lastSyncedBookName = '';
    branchWarnedBook = '';
    if (syncWb) {
      try { await syncWorldbookDetailed(false, true, { skipSave: true, noCreateBook: true }); } catch (_) {}
    }
    if (!isOwner() || getChatScopeKey() !== scope) return false;
    resetTimers();
    atlasState = createEmptyAtlas(scope);
    rosterState = createEmptyRoster(scope);
    wbStructuralDirty = false;
    lastSyncedPayloadSig = '';
    lastSyncedBookName = '';
    try {
      hostWin.localStorage.removeItem(ATLAS_PREFIX + scope);
      hostWin.localStorage.removeItem(ROSTER_PREFIX + scope);
    } catch (_) {}
    centerOnCurrentLoc();
    emitRosterChanged();
    if (extOpen) refreshModalOnDataChange();
    return true;
  }

