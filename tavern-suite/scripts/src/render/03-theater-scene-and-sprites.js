  /* ==================== 5. 文本驱动可组合 HD-2D 立体像素剧场架构 ==================== */
  // 判别式意图提取（零穷举，支持任意题材动作文本动态组合）
  function classifyMoveIntent(text) {
    const s = String(text || '');
    if (/治|愈|疗|恢复|回复|回血|回蓝|回春|复苏|药水|药剂|草药|丹药|止血|绷带|急救|包扎|休整|补血|补蓝/.test(s)) return 'heal';
    if (/防御|防守|防备|守备|坚守|守护|护盾|护体|护身|保护|庇护|盾|格挡|抵挡|挡|招架|铁壁|冰壁|光壁|壁垒|屏障/.test(s)) return 'shield';
    if (/法|术|火|冰|雷|毒|光|暗|精神|异变|召唤|控制|咒|魔|灵|阵|气|波|爆|灼|电/.test(s)) return 'cast';
    if (/刺|枪|箭|射|狙|穿|突|弹幕|弩|镖/.test(s)) return 'pierce';
    if (/斩|砍|劈|剑|刀|挥|扫|刃|割/.test(s)) return 'slash';
    if (/潜|隐|撬|偷|藏|匿|开锁|撬锁/.test(s)) return 'stealth';
    if (/察|侦|看|查|寻|听|感|看破|识破|破译|破解|识|找/.test(s)) return 'observe';
    if (/说|劝|魅|骗|交|谈|威|唬/.test(s)) return 'social';
    return 'strike';
  }

  function classifyOutcome(text, rollStr = '') {
    const s = `${text || ''} ${rollStr || ''}`;
    if (/大成功|暴击|CRIT|自然20|d20\(20\)/i.test(s)) return 'crit';
    if (/大失败|FUMBLE|自然1|d20\(1\)/i.test(s)) return 'fumble';
    if (/失败|未通过|闪避|未命中|未破防|格挡|MISS|FAIL/i.test(s)) return 'miss';
    return 'hit';
  }

  function inferPropStyle(text) {
    const s = String(text || '');
    if (/森林|树|林|草|荒野|沼泽|花|山谷|丛林|原野/.test(s)) return 'forest';
    if (/遗迹|神殿|祭坛|废墟|古|庙|教堂|墓|符文|法阵/.test(s)) return 'ruin';
    if (/(?:Site|Area|Sector|Zone|Lab|Wing|Facility)[-\s]?\w+|地铁|地下|隧道|霓虹|赛博|街道|都市|城区|街区|车站|站台|站点|翼区|收容|实验|设施|机房|机甲|科技|枪|下水道/i.test(s)) return 'metro';
    if (/城堡|王宫|皇宫|要塞|城墙|高塔|塔|酒馆|书店|屋|室|殿/.test(s)) return 'castle';
    return 'pillars';
  }

  // 判别式角色原型提取（供外部 SpritePack 按题材自动换装，内置零冗余回退）
  function inferActorArchetype(text) {
    const s = String(text || '');
    if (/机甲|义体|装甲车|无人机|机械|机器|机兵|构造体|泰坦|赛博|傀儡|伺服|自动机|炮台/.test(s)) return 'mech';
    if (/首领|BOSS|魔王|领主|古龙|巨兽|统帅|霸主|灾难/i.test(s)) return 'boss';
    if (/法|术|咒|魔|灵|巫|牧|祭司|圣光|元素|炼金|符文|道士|修真/.test(s)) return 'mage';
    if (/弓|箭|枪|狙|弩|射|游侠|刺客|暗杀|斥候|猎人|火器/.test(s)) return 'ranger';
    if (/盾|重甲|骑士|圣骑|卫士|护卫|堡垒|铁壁|守护/.test(s)) return 'tank';
    if (/兽|狼|虎|熊|虫|蛛|蛇|畸变|异形|魔物|史莱姆|丧尸|亡灵|骷髅|触手|血肉|异常体/.test(s)) return 'beast';
    return 'default';
  }

  function hashToInt(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function detectAtmoFromTimeText(timeStr) {
    const t = String(timeStr || '');
    if (!t) return '';
    const hm = t.match(/(\d{1,2})\s*[:：]\s*\d{2}/);
    const hour = hm ? Number(hm[1]) : -1;
    if (/夜|凌晨|午夜|深夜|子时|亥时|丑时/.test(t) || (hour >= 20 || (hour >= 0 && hour < 5))) return 'night';
    if (/黄昏|傍晚|夕阳|日落|暮|酉时/.test(t) || (hour >= 17 && hour < 20)) return 'dusk';
    return 'day';
  }

  function detectFloorEnvSync(floorId, mesEl = null) {
    let atmo = '';
    let loc = '';
    let heroRole = '';
    let hasStat = false;
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const msg = (typeof floorId === 'number' && floorId >= 0) ? ctx?.chat?.[floorId] : null;
      if (msg && Array.isArray(msg.variables)) {
        const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
        const st = msg.variables[sw]?.stat_data;
        if (isObj(st)) hasStat = true;
        if (isObj(st?.['环境'])) {
          if (st['环境']['时间']) atmo = detectAtmoFromTimeText(st['环境']['时间']) || '';
          const rawLoc = String(st['环境']['地点'] || '').trim();
          if (rawLoc && rawLoc !== '无' && rawLoc !== '未知' && rawLoc !== '未知区域') loc = rawLoc;
        }
        if (isObj(st?.['主角'])) {
          const rk = findRoleLevelKey(st['主角']);
          heroRole = `${rk ? String(st['主角'][rk] || '') : ''} ${String(st['主角']['姓名'] || st['主角']['名称'] || '')}`.trim();
        }
      }
    } catch (_) {}
    if (!atmo || !loc) {
      try {
        const tBar = mesEl?.querySelector?.('.dramatron-time-bar, .custom-dramatron-time-bar');
        const txt = String(tBar?.textContent || '').replace(/^\s*⏱\s*/, '').trim();
        if (txt) {
          const segs = txt.split(/[|｜]/).map(s => s.trim());
          if (!atmo) atmo = detectAtmoFromTimeText(segs[0] || txt) || '';
          if (!loc && segs[1] && segs[1] !== '地点' && segs[1] !== '无' && segs[1] !== '未知') loc = segs[1];
        }
      } catch (_) {}
    }
    return { atmo: atmo || 'day', loc, heroRole, hasStat };
  }

  function detectFloorHasDeltaSync(floorId) {
    if (typeof floorId !== 'number' || floorId <= 0) return false;
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const msg = ctx?.chat?.[floorId];
      if (!msg || !Array.isArray(msg.variables)) return false;
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return isObj(msg.variables[sw]?.__mvu_turn_delta);
    } catch (_) {
      return false;
    }
  }

  function detectFloorHasStatSync(floorId) {
    if (typeof floorId !== 'number' || floorId < 0) return false;
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const msg = ctx?.chat?.[floorId];
      if (!msg || !Array.isArray(msg.variables)) return false;
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return isObj(msg.variables[sw]?.stat_data);
    } catch (_) {
      return false;
    }
  }

  function buildTheaterScene(kind, parsed, extra = {}) {
    const themeKey = THEMES[PREFS.theme] ? PREFS.theme : 'hd2d';
    const pal = (THEMES[themeKey] || THEMES.hd2d).palette;
    const floorEnv = (extra.atmo && extra.loc !== undefined && extra.heroRole !== undefined)
      ? { atmo: extra.atmo, loc: String(extra.loc || '').trim(), heroRole: String(extra.heroRole || '').trim() }
      : detectFloorEnvSync(extra.floorId, extra.mesEl);
    const resolvedAtmo = extra.atmo || floorEnv.atmo || 'day';
    const resolvedLoc = String(extra.loc || floorEnv.loc || '').trim();
    const resolvedHeroRole = String(extra.heroRole || floorEnv.heroRole || '').trim();
    // R-D: 接入楼层真实地标文本，优先按真实地点决定 HD-2D 远景风格并参与哈希组合，告别千篇一律石柱
    const seedSrc = `${kind}|${extra.floorId ?? ''}|${resolvedLoc}|${parsed?.round || ''}|${parsed?.topic || ''}|${parsed?.coreName || ''}|${parsed?.title || ''}|${(parsed?.rawLines || []).join(' ')}|${(parsed?.details || []).map(d => d.v).join(' ')}`;
    const locPropStyle = resolvedLoc ? inferPropStyle(resolvedLoc) : 'pillars';
    const resolvedPropStyle = locPropStyle !== 'pillars' ? locPropStyle : inferPropStyle(seedSrc);
    const scene = {
      kind,
      theme: themeKey,
      palette: pal,
      seed: hashToInt(seedSrc),
      propStyle: resolvedPropStyle,
      atmo: kind === 'combat' ? (resolvedAtmo === 'night' || resolvedAtmo === 'dusk' ? resolvedAtmo : 'war') : resolvedAtmo,
      loc: resolvedLoc,
      actors: [],
      beats: [],
      meta: {}
    };

    if (kind === 'combat' && isObj(parsed)) {
      const allyStatuses = (parsed.statuses || []).filter(s => s.side === 'ally');
      const allyStatus = allyStatuses[0];
      const foeStatuses = (parsed.statuses || []).filter(s => s.side === 'foe');
      const allyMoves = (parsed.actions || []).filter(a => a.isCompanion).map(a => a.move).join(' ');
      const compStatuses = allyStatuses.slice(1, 3);
      const heroName = String(allyStatus?.actorName || allyStatus?.name || '主角').trim();
      scene.actors.push({
        id: 'hero', side: 'ally', name: heroName, sprite: 'hero',
        archetype: inferActorArchetype(`${resolvedHeroRole} ${heroName}`),
        hpPct: allyStatus && allyStatus.maxHp ? pct(allyStatus.hp, allyStatus.maxHp) : 100,
        tag: allyStatus?.tag || ''
      });
      // 对称 3 友方槽位（主角 + 至多 2 名伴随/异质造物），透传真实单位名与集群标记供下游剧场精确匹配攻防
      const compList = compStatuses.length > 0 ? compStatuses : (allyMoves ? [null] : []);
      compList.forEach((compSt, cIdx) => {
        const compName = compSt ? String(compSt.actorName || compSt.name || `同伴${cIdx + 1}`).trim() : `同伴${cIdx + 1}`;
        const isAllySwarm = Boolean(compSt && (/群|集群|围攻|崩溃/.test(`${compSt.name} ${compSt.tag}`)));
        scene.actors.push({
          id: cIdx === 0 ? 'ally' : `ally_${cIdx}`,
          side: 'ally',
          name: compName,
          sprite: isAllySwarm ? 'swarm' : 'ally',
          archetype: isAllySwarm ? 'default' : inferActorArchetype(compName),
          hpPct: compSt && compSt.maxHp ? pct(compSt.hp, compSt.maxHp) : 100,
          tag: compSt?.tag || ''
        });
      });
      const foeList = foeStatuses.length > 0 ? foeStatuses.slice(0, 3) : [null];
      foeList.forEach((foeItem, fIdx) => {
        const isSwarm = Boolean(foeItem && (/群|集群|围攻|崩溃/.test(`${foeItem.name} ${foeItem.tag}`)));
        const archSrc = foeItem ? String(foeItem.actorName || foeItem.name || '') : '';
        scene.actors.push({
          id: fIdx === 0 ? 'foe' : `foe_${fIdx}`,
          side: 'foe',
          name: archSrc || `敌方${fIdx + 1}`,
          sprite: isSwarm ? 'swarm' : 'foe',
          archetype: isSwarm ? 'default' : inferActorArchetype(archSrc),
          hpPct: foeItem && foeItem.maxHp ? pct(foeItem.hp, foeItem.maxHp) : 100,
          tag: foeItem?.tag || ''
        });
      });
      for (const a of (parsed.actions || [])) {
        const dmgM = String(a.dmg || '').match(/-?\d+/);
        scene.beats.push({
          side: a.side,
          isCompanion: Boolean(a.isCompanion),
          move: a.move || '交锋',
          intent: classifyMoveIntent(a.move),
          outcome: classifyOutcome(a.result, a.roll),
          dmgNum: dmgM ? Math.abs(Number(dmgM[0])) : 0
        });
      }
      if (scene.beats.length === 0) {
        scene.beats.push({ side: 'ally', move: '对峙', intent: 'strike', outcome: 'hit', dmgNum: 0 });
      }
    } else if (kind === 'check' && isObj(parsed)) {
      const ck = (parsed.checks && parsed.checks[0]) || { topic: parsed.topic, formula: parsed.formula, result: parsed.result, effect: parsed.effect };
      scene.actors.push({ id: 'hero', side: 'ally', sprite: 'hero', archetype: inferActorArchetype(resolvedHeroRole), hpPct: 100, tag: '' });
      scene.beats.push({
        side: 'ally',
        move: ck.topic || '检定',
        intent: classifyMoveIntent(`${ck.topic || ''} ${ck.effect || ''}`),
        outcome: classifyOutcome(ck.result, ck.formula),
        dmgNum: 0
      });
    } else if (kind === 'loot' || kind === 'lvup') {
      scene.actors.push({ id: 'hero', side: 'ally', sprite: 'hero', archetype: inferActorArchetype(resolvedHeroRole), hpPct: 100, tag: '' });
      scene.meta = {
        isLvUp: kind === 'lvup' || Boolean(parsed?.levelUp),
        isSettlement: Boolean(parsed?.isSettlement),
        topic: String(parsed?.topic || ''),
        expDelta: Number(parsed?.expDelta) || 0,
        goldDelta: Number(parsed?.goldDelta) || 0,
        itemCount: Array.isArray(parsed?.itemsGained) ? parsed.itemsGained.length : (Array.isArray(parsed?.changes) ? parsed.changes.length : 0),
        toLvl: parsed?.levelUp?.toLvl || parsed?.lvl || 1
      };
      scene.beats.push({ side: 'ally', move: scene.meta.isLvUp ? 'LEVEL UP' : (scene.meta.isSettlement ? (scene.meta.topic || 'SETTLEMENT') : 'LOOT'), intent: scene.meta.isLvUp ? 'cast' : 'observe', outcome: 'crit', dmgNum: 0 });
    } else if (kind === 'character' && isObj(parsed)) {
      const isEnemy = /敌方|敌对|首领|反派|BOSS/i.test(parsed.camp || '');
      const charText = `${parsed.target || ''} ${parsed.role || ''} ${(parsed.details || []).map(d => d.v).join(' ')}`;
      scene.actors.push({
        id: 'target', side: isEnemy ? 'foe' : 'ally',
        sprite: isEnemy ? 'foe' : 'ally',
        archetype: inferActorArchetype(charText),
        hpPct: 100, tag: parsed.camp || ''
      });
      scene.meta = { name: parsed.coreName || '角色', role: parsed.role || '登场', camp: parsed.camp || '中立', isEnemy };
      scene.beats.push({ side: isEnemy ? 'foe' : 'ally', move: `${parsed.coreName || '角色'} · ${parsed.role || '登场'}`, intent: 'observe', outcome: isEnemy ? 'fumble' : 'crit', dmgNum: 0 });
    }
    return scene;
  }

  // 内置 12x12 HD-2D 高清像素矩阵库（支持 6 大判别式原型与阵营主色 P；外部可通过 registerSpritePack 替换任意尺寸矩阵）
  const DEFAULT_SPRITES = {
    hero: [
      '....YYYY....',
      '...YCCCCY...',
      '..YCTTTTTY..',
      '...TTTTTT...',
      '..DGGGGGGD..',
      '.DGGYYYYGGD.',
      '.GGKGGGGKGG.',
      '.W.GGGGGG.S.',
      '...GG..GG...',
      '...GG..GG...',
      '..DD....DD..',
      '..YY....YY..'
    ],
    ally: [
      '....PPPP....',
      '...PTTTTPP..',
      '..PTTTTTTP..',
      '...TTTTTT...',
      '..DPPPPPP...',
      '.PPYYYYPP...',
      '.PKPPPPKPW..',
      '...PPPPPPW..',
      '...PP..PP...',
      '...PP..PP...',
      '..DD....DD..',
      '..PP....PP..'
    ],
    foe: [
      '..RR....RR..',
      '.RRRR..RRRR.',
      '..RRRRRRRR..',
      '.RRYRRRRYRR.',
      '.RRRRRRRRRR.',
      '..KRRRRRRK..',
      '.RRKRRRRKRR.',
      'RRR.RRRR.RRR',
      '...RR..RR...',
      '..RR....RR..',
      '..KK....KK..',
      '.RR......RR.'
    ],
    swarm: [
      '.RR..RR.....',
      'RYRRRYRR....',
      '.RRRRRR..RR.',
      '..R..R..RYRR',
      '.....RR..RR.',
      '..RR.RYR....',
      '.RYR.RRRR...',
      '..RR..RR.RR.',
      '.R..R...RYRR',
      '....RR...RR.',
      '...RYR..R..R',
      '....RR......'
    ],
    chest_closed: [
      '............',
      '............',
      '..YYYYYYYY..',
      '.YBBBBBBBBY.',
      '.YBBOOOOBBY.',
      '.YBBYYYYBBY.',
      '.YYYYYYYYYY.',
      '.YBBYKKYBBY.',
      '.YBBBBBBBBY.',
      '.YBBOOOOBBY.',
      '.YBBBBBBBBY.',
      '..YYYYYYYY..'
    ],
    chest_open: [
      '..YYYYYYYY..',
      '.YGGGGGGGGY.',
      '.YG......GY.',
      '.Y..YYYY..Y.',
      '.YYYYYYYYYY.',
      '.YBBBBBBBBY.',
      '.YBBYYYYBBY.',
      '.YBBYKKYBBY.',
      '.YBBBBBBBBY.',
      '.YBBOOOOBBY.',
      '.YBBBBBBBBY.',
      '..YYYYYYYY..'
    ],
    mage: [
      '.....VV.....',
      '....VVVV....',
      '...VVVVVV...',
      '..VVVVVVVV.C',
      '...TTTTTT.CY',
      '..DPPVVPPD.B',
      '.DPPPPPPPD.B',
      '.VPPPPPPPV.B',
      '..PPPPPPPP.B',
      '...PP..PP..B',
      '...VV..VV...',
      '..KK....KK..'
    ],
    ranger: [
      '...PPPPPP...',
      '..PPTTTTPP..',
      '..PTTTTTTP.W',
      '...TTTTTT.W.',
      '..DPPPPPPDW.',
      '.PPPYPPYPPW.',
      '.P.PPPPPP.W.',
      '...PPPPPPW..',
      '...PP..PP...',
      '..PP....PP..',
      '..BB....BB..',
      '..KK....KK..'
    ],
    tank: [
      '...WWWWWW...',
      '..WWYYYYWW..',
      '..WTTTTTTW..',
      '.WWKTTTTKWW.',
      'WWPPPPPPPPWW',
      'WWYPPPPPPYWW',
      'WWPPPPPPPPWW',
      'WWKPPPPPPKWW',
      '..WWPPPPWW..',
      '...WW..WW...',
      '..WW....WW..',
      '..KK....KK..'
    ],
    beast: [
      '............',
      '..PP....PP..',
      '.PPPK..KPPP.',
      '.PPYPPPPYPP.',
      '.PPPPPPPPPP.',
      'PPPKPPPPKPPP',
      'PPPPPPPPPPPP',
      '.PP.PPPP.PP.',
      '.P..PPPP..P.',
      '.P..P..P..P.',
      'KK..K..K..KK',
      '............'
    ],
    boss: [
      'Y..Y....Y..Y',
      '.YY.YYYY.YY.',
      '.YYYYYYYYYY.',
      'PPRRRRRRRRPP',
      'PPRRYRRYRRPP',
      '.PRRRRRRRRP.',
      'PPRRYYYYRRPP',
      'PP.RRRRRR.PP',
      'P..RRRRRR..P',
      '...RR..RR...',
      '..KK....KK..',
      '.YY......YY.'
    ],
    mech: [
      '..WWWWWWWW..',
      '.WWCCCCCCWW.',
      '.WWCYYYYCWW.',
      '..WWPPPPWW..',
      'WWWPPPPPPWWW',
      'WWPPCCCCPPWW',
      'WWPPPPPPPPWW',
      '.WW.WWWW.WW.',
      '...WW..WW...',
      '..WW....WW..',
      '..WW....WW..',
      '.KKK....KKK.'
    ]
  };

  const SPRITE_PACKS = new Map([['builtin', DEFAULT_SPRITES]]);
  const pendingSpriteImages = new WeakSet();
  function isDrawableImage(src) {
    if (!src || typeof src !== 'object') return false;
    const tag = String(src.tagName || '').toUpperCase();
    return tag === 'IMG' || tag === 'CANVAS'
      || Object.prototype.toString.call(src) === '[object ImageBitmap]'
      || (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap);
  }
  function isValidSpriteEntry(item) {
    return Array.isArray(item) ||
      typeof item === 'function' ||
      isDrawableImage(item) ||
      (isObj(item) && (Array.isArray(item.matrix) || typeof item.matrix === 'function' || isDrawableImage(item.image)));
  }
  function resolveSprite(name, archetype = '') {
    const arch = archetype && archetype !== 'default' ? String(archetype) : '';
    const candidates = arch ? [`${name}_${arch}`, arch, name] : [name];
    // R-1: 外部扩展包（逆序后注册优先）逐包匹配 name_arch -> arch -> name，全未命中再回退 builtin，杜绝内置 12x12 原型反向劫持高清外挂素材
    const orderedPacks = [];
    let builtinPack = null;
    for (const [id, pack] of SPRITE_PACKS.entries()) {
      if (id === 'builtin') builtinPack = pack;
      else orderedPacks.push(pack);
    }
    orderedPacks.reverse();
    if (builtinPack) orderedPacks.push(builtinPack);
    for (const pack of orderedPacks) {
      for (const key of candidates) {
        const item = pack?.[key];
        if (isValidSpriteEntry(item)) return item;
      }
    }
    return DEFAULT_SPRITES[name] || DEFAULT_SPRITES.hero;
  }

  function drawPixelSprite(ctx, spriteOrMatrix, x, y, targetBoxPx, colorMap, flipX = false, animCtx = null) {
    if (typeof spriteOrMatrix === 'function') {
      try { spriteOrMatrix = spriteOrMatrix(animCtx || {}); } catch (_) { return; }
    }
    const imgSrc = isDrawableImage(spriteOrMatrix)
      ? spriteOrMatrix
      : (isObj(spriteOrMatrix) && isDrawableImage(spriteOrMatrix.image) ? spriteOrMatrix.image : null);
    if (imgSrc) {
      // R-2: 外挂 IMG 贴图尚未加载完时监听一次性 load 事件，加载完毕自动补画暂停态首帧，杜绝常态暂停画空白板
      if (String(imgSrc.tagName || '').toUpperCase() === 'IMG' && !imgSrc.complete) {
        if (!pendingSpriteImages.has(imgSrc)) {
          pendingSpriteImages.add(imgSrc);
          const onImgReady = () => {
            pendingSpriteImages.delete(imgSrc);
            if (!isOwner()) return;
            for (const ctrl of [...activeStageControllers]) {
              if (!ctrl.canvas?.isConnected) continue;
              if (ctrl.visible) {
                if (!ctrl.timer) ctrl.drawFrame();
              } else {
                ctrl.hasPainted = false;
              }
            }
          };
          imgSrc.addEventListener('load', onImgReady, { once: true });
          imgSrc.addEventListener('error', () => pendingSpriteImages.delete(imgSrc), { once: true });
        }
      } else {
        const iw = Number(imgSrc.naturalWidth || imgSrc.width) || 0;
        const ih = Number(imgSrc.naturalHeight || imgSrc.height) || 0;
        if (iw > 0 && ih > 0) {
          const scale = Math.min(targetBoxPx / iw, targetBoxPx / ih);
          const drawW = Math.max(1, Math.round(iw * scale));
          const drawH = Math.max(1, Math.round(ih * scale));
          const ox = Math.round(x + (targetBoxPx - drawW) / 2);
          const oy = Math.round(y + (targetBoxPx - drawH));
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          if (flipX) {
            ctx.translate(ox + drawW, oy);
            ctx.scale(-1, 1);
            ctx.drawImage(imgSrc, 0, 0, drawW, drawH);
          } else {
            ctx.drawImage(imgSrc, ox, oy, drawW, drawH);
          }
          ctx.restore();
          return;
        }
      }
      if (isObj(spriteOrMatrix) && (Array.isArray(spriteOrMatrix.matrix) || typeof spriteOrMatrix.matrix === 'function')) {
        // 保留外挂对象自带的像素矩阵回退
      } else if (animCtx?.fallbackMatrix) {
        spriteOrMatrix = animCtx.fallbackMatrix;
      } else {
        return;
      }
    }
    const isRich = isObj(spriteOrMatrix) && (Array.isArray(spriteOrMatrix.matrix) || typeof spriteOrMatrix.matrix === 'function');
    let matrix = isRich ? spriteOrMatrix.matrix : spriteOrMatrix;
    if (typeof matrix === 'function') {
      try { matrix = matrix(animCtx || {}); } catch (_) { return; }
    }
    if (!Array.isArray(matrix) || matrix.length === 0) return;
    const rows = matrix.length;
    const cols = matrix[0]?.length || 0;
    if (!cols) return;
    const effectiveColors = (isRich && isObj(spriteOrMatrix.palette))
      ? { ...colorMap, ...spriteOrMatrix.palette }
      : colorMap;
    // R-3: 严格向下取整整数倍缩放（防 24x24 外挂素材放大至 48px 顶穿舞台），底部对齐地面阴影
    const unit = Math.max(1, Math.floor(targetBoxPx / Math.max(rows, cols)));
    const drawW = cols * unit;
    const drawH = rows * unit;
    const ox = Math.round(x + (targetBoxPx - drawW) / 2);
    const oy = Math.round(y + (targetBoxPx - drawH));
    for (let r = 0; r < rows; r++) {
      const line = matrix[r];
      if (!line) continue;
      const lineLen = Math.min(cols, line.length);
      for (let c = 0; c < lineLen; c++) {
        const ch = line[c];
        if (ch === '.' || ch === ' ') continue;
        const col = effectiveColors[ch];
        if (!col) continue;
        const dc = flipX ? (cols - 1 - c) : c;
        ctx.fillStyle = col;
        ctx.fillRect(ox + dc * unit, oy + r * unit, unit, unit);
      }
    }
  }

