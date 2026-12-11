# CONTRACTS.md — 全项目唯一跨模块契约字典

> 本文档为 `MVU-Project-Masic` 全仓库跨模块通信的**唯一事实来源（Single Source of Truth）**。
> 依据 `GEMINI.md`【契约先行红线】：任何涉及全局挂载名、导出符号、事件名、存储键、数据 Schema、三轴正交词表或 XML 标签协议的改动，均须先通过 `/plan` 评估跨模块影响，并在实现时同步更新本文件。

---

## 0. 目录拓扑与脚本 ID 锚点

| 隔离域 | 路径 | 职责说明 |
| --- | --- | --- |
| 酒馆助手脚本（成品） | `tavern-suite/scripts/dist/script-*.json` | 导入 SillyTavern 的转义 JSON 成品（禁止直接手改） |
| 酒馆助手脚本（源码） | `tavern-suite/scripts/src/script-*.js` | 4 套脚本（`core` / `render` / `atlas` / `subapi`）由各自 `src/<dir>/` 回包生成的受管拼接产物（全部禁止直接手改与删改 `MODULE` 标记） |
| 核心引擎拆包源码 | `tavern-suite/scripts/src/core/` | `core` 核心状态引擎按 8 段 `MODULE` 拆包的可读源码（`01`~`08`）与 `_manifest.json`（`core` 唯一合法编辑入口） |
| 渲染引擎拆包源码 | `tavern-suite/scripts/src/render/` | `render` 独立像素渲染引擎按 7 段 `MODULE` 拆包的可读源码（`01`~`07`）与 `_manifest.json`（`render` 唯一合法编辑入口） |
| 地图角色志拆包源码 | `tavern-suite/scripts/src/atlas/` | `atlas` HD-2D 地图与角色志扩展按 3 段 `MODULE` 拆包的可读源码（`01`~`03`）与 `_manifest.json`（`atlas` 唯一合法编辑入口） |
| 副 API 编译拆包源码 | `tavern-suite/scripts/src/subapi/` | `subapi` 独立副 API 变量编译扩展按 4 段 `MODULE` 拆包的可读源码（`01`~`04`）与 `_manifest.json`（`subapi` 唯一合法编辑入口） |
| 酒馆助手脚本（元数据） | `tavern-suite/scripts/meta/script-*.meta.json` | 拆包保留的脚本元数据与原 `id` 锁 |
| 世界书规则集 | `tavern-suite/worldbook/mvu-ruleset-v8.1.0-worldbook.json` | MVU v8.1.0 双模规则集（10 条目，UID 0~9） |
| 正则合集 | `tavern-suite/regex/mvu-dramatron-regex-v8.0.3-allinone-13.json` | Dramatron v6.6.3 + MVU v8.0.1/v8.0.3 共 13 条正则 |
| 对话预设 | `tavern-suite/preset/dramatron-v6.6.4-pure-st-native.json` | Dramatron v6.6.4 纯 ST 原生叙事预设 |
| 像素剧场与绘画工坊 | `theater-workshop/00-*.js` ~ `05-*.js` | L1 → L1.5 → L2 → UI → L3 总装 单向分层前端/渲染与 A/B 接线包（其中 `01` / `02` / `03` / `04` 成品均由 `theater-workshop/src/` 回包生成，禁止直接手改） |
| 战斗剧场拆包源码 | `theater-workshop/src/01-combat/` | `01` 战斗剧场按 3 段 `MODULE` 拆包的可读源码与 `_manifest.json`（唯一合法修改入口） |
| 绘画引擎拆包源码 | `theater-workshop/src/02-paint-engine/` | `02` 绘画引擎按 7 段 `MODULE` 拆包的可读源码与 `_manifest.json`（唯一合法修改入口） |
| 非战剧场拆包源码 | `theater-workshop/src/03-noncombat-theater/` | `03` 非战剧场按 8 段 `MODULE` 拆包的可读源码与 `_manifest.json`（唯一合法修改入口） |
| 工坊前端拆包源码 | `theater-workshop/src/04-paint-frontend/` | `04` 工坊前端按 3 段 `MODULE` 拆包的可读源码与 `_manifest.json`（唯一合法修改入口） |
| 工程同步工具 | `tools/sync-scripts.mjs` | 自动发现 `src/*/_manifest.json` 的 `unpack` / `pack` / `verify` 拆回包与语法/标记/ID 校验工具 |
| 剧场包同步工具 | `tools/sync-theater.mjs` | 受管剧场包（`01` / `02` / `03` / `04`）`unpack` / `pack` / `verify` 拆回包与语法/标记/sha256 校验工具 |

### 酒馆助手 4 脚本不可变 ID 表（`pack` 强制锁定）

| 文件基名 | 版本 | 固定 `id`（严禁变更） |
| --- | --- | --- |
| `script-MVU核心状态引擎-v7.8.44-core` | `7.8.44-core` | `c7a8b9d0-1234-4567-89ab-cdef01234567` |
| `script-MVU独立像素渲染引擎-v7.8.40-render` | `7.8.40-render` | `e9f1a2b3-4c5d-6e7f-8a9b-0c1d2e3f4a5b` |
| `script-MVU-HD2D地图与面板扩展-v7.8.36-atlas` | `7.8.36-atlas` | `d8b9c0e1-2345-6789-abcd-ef0123456789` |
| `script-MVU副API变量编译扩展-v8.1.0-subapi` | `8.1.0-subapi` | `f4c8e2a1-8000-4b9c-9d3e-1a2b3c4d8000` |

---

## 1. 酒馆全局挂载对象（`hostWin` / `window` / `globalThis`）

### 1.1 `__MVU_CORE__`（核心状态引擎）
- **提供方**：`tavern-suite/scripts/src/core/`（8 片受管拆包源码 + `_manifest.json`，唯一合法编辑入口；受管拼接产物为 `tavern-suite/scripts/src/script-MVU核心状态引擎-v7.8.44-core.js`，`version: '7.8.44-core'`）
- **消费方**：`render`、`atlas`、`subapi` 及外部剧场插件
- **导出成员**：
  - 状态与视图查询：`getStat(floorId?)`、`getTurnDelta(floorId)`、`getViewModel(floorId?)`、`getRulesetStatus(forceRefresh?)`、`getDiagnosticReport()`、`getAllowedMethods()`、`validateUpdateScript(scriptText)`
  - 批处理与会话控制：`processBatchFloor(floorId)`、`finalizeBatchSync()`、`resetChatSession(opts?)`、`patchChatVars(patchObj)`
  - 角色志代理：`getRosterNames()`、`saveChar(rawText, options?)`、`registerRosterProvider(provider)`
  - 套件配置与备份：`exportSuiteConfig(opts?)`、`importSuiteConfig(rawJsonText)`、`registerBackupKey(storageKey, spec?)`
  - 终端与扩展注册：`openTerminal(mode?)`、`registerTerminalAction(id, cfgOrLabel, fn?, opts?)`、`registerCommand(name, fn)`、`registerSanitizer(id, fn)`、`registerExpCurve(curveArray)`、`registerInitTemplate(id, label, templateObj)`、`registerLevelUpHandler(fn)`
  - 题材规则包注册中心：`registerRulePack(packDef)`、`unregisterRulePack(packId)`、`setActiveRulePack(packId, opts?)`、`getActiveRulePack()`、`listRulePacks()`（内置只读默认包 `d20_fantasy`，支持配置项含 `autoSyncPB` / `autoDefaultEquipFill` / `autoEnemyZeroPrune` / `autoProtagonistZeroDown` / `autoBaselineCollapse` / `autoRestFormula` / `defaultRoleTitle`；白名单 `hooks` 支持 `computeAC` / `computeDC` / `onLevelUp` / `applyRest` / `onBaselineCollapse` / `onSanitize` 6 个托管算子，所有钩子异常均 `try/catch` 告警并回退内置 D20 逻辑；支持单聊 `[InitVar].__mvu_config.rulePackId` 绑定——已注册时在单聊内存态锁定生效规则包、不污染全局 `SIMPLE_MVU_V5_PREFS`，锁定期间 `setActiveRulePack` 告警拦截并返回 `false`，未注册时静默回退至全局规则包并在后续 `registerRulePack` 补注时自动激活并派发 `rule_pack_changed`，切聊 / `resetChatSession` / 无 `[InitVar]` 后自动释放回退全局；优先级：`registerLevelUpHandler` > 生效包 `hooks.onLevelUp` > 内置升级，`registerExpCurve` > 生效包 `expCurve` > 默认曲线，生效包 `hooks.onSanitize` 早于 `registerSanitizer` 执行）
  - 内部事件总线：`on(evt, fn)`、`emit(evt, payload)`

### 1.2 `__MVU_RENDER__`（独立像素渲染引擎）
- **提供方**：`tavern-suite/scripts/src/render/`（7 片受管拆包源码 + `_manifest.json`，唯一合法编辑入口；受管拼接产物为 `tavern-suite/scripts/src/script-MVU独立像素渲染引擎-v7.8.40-render.js`，`version: '7.8.40-render'`，纯视觉只读层，零 iframe、全 Shadow DOM、严禁修改 `stat_data`）
- **消费方**：`core`、`subapi` 及外部剧场/皮肤插件
- **导出成员**：
  - 规则与皮肤扩展：`registerRule`、`registerCardSkin`、`syncCardSkins()`、`onShadowMounted`、`getActiveCardSkin()`
  - 像素剧场挂钩：`registerTheaterLayer`、`unregisterTheaterLayer(id)`、`registerSpritePack`、`inferActorArchetype`、`resolveSprite`、`buildTheaterScene`、`setPixelTheater(fn)`
  - 主题与偏好：`getThemes()`、`getPrefs()`、`setPref(key, val)`、`refresh()`、`openConsole()`

### 1.3 `__MVU_MAP_ATLAS__`（HD-2D 地图与角色志扩展）
- **提供方**：`tavern-suite/scripts/src/atlas/`（3 片受管拆包源码 + `_manifest.json`，唯一合法编辑入口；受管拼接产物为 `tavern-suite/scripts/src/script-MVU-HD2D地图与面板扩展-v7.8.36-atlas.js`，`version: '7.8.36-atlas'`）
- **消费方**：`core`、`subapi`
- **导出成员**：`version`、`recordStat`、`pruneGhost`、`shiftFloors`、`appendLore`、`syncWorldbook`、`clearCurrentScope`、`openModal`、`saveChar`、`getRosterNames`、`onFloorSettled()`

### 1.4 `__MVU_SUBAPI__`（独立副 API 变量编译扩展）
- **提供方**：`tavern-suite/scripts/src/subapi/`（4 片受管拆包源码 + `_manifest.json`，唯一合法编辑入口；受管拼接产物为 `tavern-suite/scripts/src/script-MVU副API变量编译扩展-v8.1.0-subapi.js`，`version: '8.1.0-subapi'`，纯独立第四脚本，源码回写 `<UpdateVariable>` 并复用原生 `MESSAGE_EDITED` 链路）
- **消费方**：`core`（终端整合与诊断）及外部调用
- **导出成员**：`version`、`openModal`、`closeModal`、`scanWorldbooks()`、`scanRegexes()`、`compileFloor(floorId, opts?)`、`backfillMissing()`、`withdrawFloorVariables`、`stripBodyTagsAll`、`purgeChatMvuState`、`validateScript(rawText)`、`getConfig()`（隐藏 `apiKey`）

### 1.5 `__MVU_SPRITE_BANK__`（跨模块角色木牌银行 V2）
- **初始化/写入方**：`theater-workshop/00-shared-atomic-kernel.js`（`MVU_ASSET_BRIDGE`）、`theater-workshop/03-noncombat-theater-bundle.js`（`CHARACTER_MODULE`）
- **读取方**：`theater-workshop/01-combat-bundle.js`、`theater-workshop/03-noncombat-theater-bundle.js`（`MVU_NONCOMBAT_ACTOR_HELPER`）、`theater-workshop/04-paint-frontend-bundle.js`
- **数据结构契约**：
  - 实例类型：`Map<string, SpriteTokenEntry>`，挂载于 `hostWin.__MVU_SPRITE_BANK__` / `globalThis.__MVU_SPRITE_BANK__`
  - 附加成员：
    - `__aliases: Map<string, string>`：精确别名索引（`[scopeId::]alias -> [scopeId::]canonicalName`）
    - `resolve(rawName, opts?: { scopeId?: string, allowGlobalFallback?: boolean })`: 作用域优先、全局回退查询器
  - Key 命名约定：作用域隔离键 `${scopeId}::${name}`；全局键 `${name}`
  - 消费方降级约定：当 `bank.resolve` 不存在（如外部仅注入了裸 `Map`）时，消费方须回退到 `Map.get()`——先查作用域键 `${scopeId}::${name}`，再查全局键 `${name}`（并兼容 `__aliases`）。
  - Entry 契约（`schema: 'MVU_CHAR_TOKEN_V2'`）：必须包含 `drawSprite(ctx, centerX, groundY, pal, tone, frameState, opts)` 渲染函数；无命中时各剧场模块自动降级为 `portrait20`（20×20 头像）

### 1.6 辅助全局钩子与防双实例锁
- `__MVU_MONO_THEATER__`：
  - **提供方**：`theater-workshop/05-assembly-wire.js`（`MVU_THEATER_ASSEMBLY`，挂载于 `hostWin.__MVU_MONO_THEATER__`）
  - **消费方**：`core`（诊断报告读取 `version` / `getPrefs()`）与 `render`（卡片皮肤与工坊入口探测 `getPrefs().enableCardSkin` / `openStudio()`），缺失时优雅降级。
  - **导出成员**：`version`、`getPrefs()`、`setPref(key, val)`、`openStudio(opts?)`、`closeStudio()`、`getStatus()`、`enableCardSkin`（getter）
- 清理与所有权锁（用于脚本热重载防重复绑定）：
  - `__MVU_RENDER_CLEANUP__` / `__MVU_RENDER_OWNER__`
  - `__MVU_MAP_ATLAS_CLEANUP__` / `__MVU_MAP_ATLAS_OWNER__`
  - `__MVU_SUBAPI_CLEANUP__` / `__MVU_SUBAPI_OWNER__`
  - `__MVU_THEATER_ASSEMBLY_CLEANUP__` / `__MVU_THEATER_ASSEMBLY_OWNER__`（`05-assembly-wire.js` 总装层热重载清理与拥有权锁）

---

## 2. 剧场工坊分层导出契约（`theater-workshop/`）

> **强制单向依赖方向**：`00 (L1 原子底座)` → `02 (L1.5 绘画引擎)` → `01 / 03 (L2 战斗/非战剧场)` → `04 (UI 绘画前端)` → `05 (L3 A/B 总装接线层)`
> `00` / `01` / `02` / `03` 严禁耦合前端弹窗或工作台 DOM/样式；`01` 与 `03` 对 `02` 的 `CQPixelEngine` 与 `__MVU_SPRITE_BANK__` 保持可选软接入（缺失自动降级）；`05` 对 `00`~`04` 与 A 区全局对象保持可选软探测，任一端缺失时优雅降级回落 A 区内置剧场。

### 2.1 `00-shared-atomic-kernel.js`（L1 共享原子内核 · Zero UI）
| 导出符号 | 层级 | 核心职责与关键接口 |
| --- | --- | --- |
| `MONO_KERNEL` | L1 | 离屏像素栅格、拜耳抖动、线条/火花/冲击环/卡牌/血条/像素字体、全彩 HD-2D 调色盘（`PALETTES` 移除老黑白三皮肤，默认 `octopath_hd2d`，并含 `octopath_cinematic` / `octopath_dawn` 全彩预设，保留 `K0~K3` 及五色系兼容键并扩展 `OUTLINE` / `ELEM_RAMPS` / `STAND_MATS` / `DIORAMA`；`getPal()` 对未知或缺失 `paletteId` 直接回退 `octopath_hd2d`）、四层 HD-2D 昼夜烘焙背景（`getBakedBg`）、多视口安全区度量与舞台控制器（`acquireGrid`, `renderGridRLE`, `drawPxLine`, `drawShockRing`, `drawBeveledCard`, `drawSegmentedBar`, `drawPortrait20`, `drawCornerBadge(ctx, text, pal, tone, maxW?)`, `WEAPON_ICONS_16`, `PX_GLYPH_5`, `computeStageMetrics`, `clampToSafeBox`, `createStageController` 等；`createStageController` 内置 `ResizeObserver` 防抖重绘并在 `fxState.metrics` 中可选透传视口度量） |
| `ATOMIC_UTILS` | L1 | 纯函数解析与语义工具（`ORTHO_AXES`, `extractOrthoTags`, `QUALITY_RULES`, `parseQualityTier`, `classifyWeaponWeight`, `parseRollFormula`, `parseDamageBreakdown`, `parseBuffPool`, `parseUnitStatusString`, `classifyArchetype`, `inferBiomeAndAtmo`, `parseTimebarText`, `stripCampSuffix`, `normalizeWorldDomain`, `detectSettlement`, `normalizeTurnDelta`, `detectVignetteDiff`, `normalizeCharacterProfile`, `readFloorVarsSync`, `findPrevAiFloorVars`, `resolveHostWin`） |
| `WORLD_ADAPTERS` | L1 | v2.2 可拼装世界包注册表（`register`, `unregister`, `setEnabledPacks`, `enablePack`, `disablePack`, `togglePack`, `getEnabledPackIds`, `getEnabledPacks`, `composeEnvelope`, `setActive`, `getActive`, `list`, `getEffectivePalette`, `invoke`, `registerTrajectory`, `registerMaterial`, `getActiveWeaponVariants`, `findActiveWeaponVariant`, `getActiveItems`, `getActiveVfx`, `findActiveVfx`） |
| `MVU_ASSET_BRIDGE` | L1 | v1.1.0 木牌与世界观资产包持久化/编译/广播桥（`STORAGE_KEY_PACKS`, `STORAGE_KEY_SPRITES`, `EVENT_PACK_CHANGED`, `EVENT_SPRITE_CHANGED`, `createWorldPack`, `upsertPackEntry`, `removePackEntry`, `deleteWorldPack`, `setWorldPackEnabled`, `listWorldPacks`, `getWorldPack`, `exportWorldPack`, `importWorldPack`, `saveSpriteToken`, `removeSpriteToken`, `listSpriteTokens`, `resolveSpriteToken`, `onPackChanged`, `onSpriteChanged`, `hydrate`, `destroy`；运行时 `drawSprite` 支持可选 `opts.integerSnap` / `opts.safeRect`） |

> **统一宿主窗口读取约定（`ATOMIC_UTILS.resolveHostWin`）**：`window.top` 的读取统一经由 `00` 的 `resolveHostWin()`——`try/catch` 包裹（跨域 `SecurityError` 不外抛），仅当 `top.localStorage` 可访问时采用 `top`，否则依次回退 `window` / `globalThis`。`01`~`04` 优先调用它；`00` 缺失时各文件保留本地极简兜底（同语义），**不得**因此新增对 `00` 的硬依赖。

### 2.2 `02-paint-engine-bundle.js`（L1.5 / L2 通用 1D 绘画引擎 · Zero UI）
内含 7 个 `/* ===== MODULE: ... ===== */` 分段：
| 导出符号 | 模块标记 | 挂载位置 | 核心职责 |
| --- | --- | --- | --- |
| `CQPixelEngine` | `01-l15-cq-pixel-engine.js` | `root.CQPixelEngine` | 骨骼 Rig v2.1+ 光栅化、动画采样（`samplePose` / `sampleAnimation` / `stepSpringPose`）、色彩与 4 阶 Ramp 派生（`deriveCQRamp` / `classifyPaletteSemantics`）、矢量图元光栅化、Selout 描边与帧缓存 |
| `MVU_SEMANTIC_CODEC` | `02-l2-semantic-codec.js` | `root.MVU_SEMANTIC_CODEC` | v3.5.1 像素语义正/逆向编解码（`parseIsolatedText`, `decompileIsolatedTextToRig`, `translateRigToIsolatedText`, `lintCqRig`, `renderRigToAsciiViewport`, `buildHybridDecompilePrompt`, `buildSlotRepairPrompt`, `mergeSlotRepair`） |
| `MVU_PART_LIB` | `03-l2-rig-lib.js` | `globalThis.MVU_PART_LIB` | v2.1.0 纯净自定义部件插槽协议（`cpart:`、`VALID_SLOTS`、`addPart` / `importRigLayersAsParts` / `removePart` / `listParts`） |
| `MVU_CHARACTER_RIG_LIB` | `03-l2-rig-lib.js` | `globalThis.MVU_CHARACTER_RIG_LIB` | v7.0.0 中性素体底模（12×8 `head_base` + `torso`）、无副 API 中性程序化 3/4 剪影兜底（`fallbackSilhouette !== false`，1D 蓝图反编译自动关闭以保纯净底盘）与阵营/种子语义 4 阶调色板派生（`CQ_COLOR_THEMES`, `buildProceduralPalettes`, `buildHumanRig`, `assemblePartsToRig`, `resolveRigAndPalette`, `sampleTheaterRigPose`） |
| `MVU_CHAR_COMPILER` | `04-l2-char-compiler.js` | `root.MVU_CHAR_COMPILER` | 角色蓝图校验与编译器（`extractStoryAppearance`, `validateBlueprintSemantics`, `normalizeBlueprint`, `compileBlueprint`） |
| `MVU_CARD_ADAPTER` | `05-l2a-card-adapter.js` | 顶层 `const` | SillyTavern PNG/JSON 角色卡与 MVU 角色文本适配器（`extractCharaFromPngBytes`, `parseMvuCharacterText`, `adaptSillyTavernCard`, `parseImportedPayload`） |
| `MVU_IMAGE_TO_RIG` | `06-l2a-image-to-rig.js` | 顶层 `const` | v2.3.0 图片量化去背拆层转 CQPixelEngine 2.1 Rig（`detectPixelGridScale`, `quantizeAndSplitRgba`, `convertImageFile`, `translateImageFileToText`） |
| `MVU_SUBAPI_PAINTER` | `07-l2a-subapi-painter.js` | 顶层 `const` | v3.6.1 双模式副 API 像素创作引擎（复用 `MVU_SUBAPI_V1_CONFIG` 或独立配置；`buildPaintMessages`, `parseAndRepairLlmOutput`, `callSubApiTransport`, `getReservedSlots` / `setReservedSlots`） |

### 2.3 `01-combat-bundle.js`（L2 战斗像素剧场 · Zero UI）
内含 3 个 `/* ===== MODULE: ... ===== */` 分段：
| 导出符号 | 模块标记 | 核心职责与接口 |
| --- | --- | --- |
| `COMBAT_VFX_EXT` | `01-combat-vfx-ext.js` | 武器具现、弹道、斩痕、雷电、魔法阵、寒冰尖刺等像素特效原语 |
| `MVU_COMBAT_PARSER` | `02-l2a-combat-parser.js` | 战斗 `<fight>` 原始块与结构化场景归一化（`ORTHO_AXES`, `WEAPON_ARCHETYPES`, `WEAPON_VARIANTS`, `resolveSemantics`, `normalizeCombatScene`, `parseRawFightBlock`, `calcLiveSwarmCount`） |
| `COMBAT_MODULE` | `03-l2b-combat-renderer.js` | 战斗剧场主渲染器（`BIOME_KEYS`, `LABELS`, `CADENCE_PROFILES`, `normalizeData`, `getDurationMs`, `getPreviewMs`, `getTriggers`, `renderFrame`, `clearCache`） |

### 2.4 `03-noncombat-theater-bundle.js`（L2 非战像素剧场包 · Zero UI）
内含 8 个 `/* ===== MODULE: ... ===== */` 分段（`08`~`15`），统一汇总导出于冻结对象 `NONCOMBAT_THEATER_PACK`（`PACK_VER: '1.1.0-noncombat-pack'`）：
- `CHARACTER_MODULE`（`09-l2b-character-renderer.js`）：角色出场/立绘牌剧场渲染
- `CHECK_MODULE`（`12-l2b-check-renderer.js`）：非战检定骰剧场渲染
- `LOOT_MODULE`（`13-l2b-loot-renderer.js`）：战利品/结算/升级卡剧场渲染
- `VIGNETTE_MODULE`（`14-l2b-vignette-renderer.js`）：抵达/休整/任务/危机过场渲染
- `MVU_CHARACTER_PARSER`（`08-l2a-character-parser.js`）、`MVU_NONCOMBAT_PARSER`（`11-l2a-noncombat-parser.js`）、`MVU_NONCOMBAT_ACTOR_HELPER`（`10-l2-noncombat-actor-helper.js`）
- `clearAllCaches()`：批量释放全部非战模块离屏缓存
- **统一剧场模块标准接口**：`{ MODULE_VER, normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache }`

### 2.5 `04-paint-frontend-bundle.js`（UI 绘画工坊前端壳）
内含 3 个 `/* ===== MODULE: ... ===== */` 分段：
| 导出符号 | 模块标记 | 核心职责 |
| --- | --- | --- |
| `MVU_WORKSHOP_TEMPLATE` | `01-ui-workshop-template.js` | 工坊静态 DOM 模板、作用域隔离样式表（限定在 `#mvu-workshop-frontend-root`，含窄屏断点与移动端 Bottom-Sheet 弹窗）与 `ROOT_ID` 常量 |
| `MVU_DIALOG` / `CQ_FREE_DRAW_STUDIO` | `02-ui-free-draw.js` | 工坊内模态对话框与多帧/发光混合/镜像/自适应 `fit` 缩放自由精修画布（仅依赖 `CQPixelEngine`） |
| `MVU_WORKSHOP_FRONTEND` | `03-ui-workshop-shell.js` | `v10.0.0-unified-frontend` 可挂载工作台总控制器（`FRONTEND_VER`, `mount(targetContainer?, opts?)`, `unmount`, `isMounted()`；`mount` 可选 `opts.embedded` 启用嵌入式单顶栏样式、`opts.onClose` 启用顶栏内置关闭按钮 `#mvu-ws-close-btn`、`opts.title` 自定义标题，100% 向后兼容） |

### 2.6 `05-assembly-wire.js`（L3 A/B 区总装接线层）
内含 1 个 `/* ===== MODULE: 01-l3-assembly-wire.js ===== */` 分段：
- **导出符号**：`MVU_THEATER_ASSEMBLY`（挂载于 `globalThis.MVU_THEATER_ASSEMBLY`），提供 `ASSEMBLY_VER`、`PREFS_KEY`、`KIND_ROUTES`、`CLEANUP_KEY`、`OWNER_KEY`、`init(preferredWin?, opts?)`、`destroy()`、`getStatus()`、`getPrefs()`、`setPref(key, val)`、`openStudio(opts?)`、`closeStudio()`、`resolveModuleForKind(kind)`。
- **A 区 `kind` → B 区剧场模块路由表（`KIND_ROUTES`）**：
  | A 区 `kind` | 路由 B 区模块 | 舞台默认高度 |
  | --- | --- | --- |
  | `combat` | `COMBAT_MODULE`（`01`） | 响应式阶梯：`152px`（容器宽 `< 430px`）/ `180px`（`≥ 430px`） |
  | `character` | `NONCOMBAT_THEATER_PACK.CHARACTER_MODULE`（`03`） | `112px` |
  | `check` | `NONCOMBAT_THEATER_PACK.CHECK_MODULE`（`03`） | `96px` |
  | `loot` / `lvup` / `settlement` | `NONCOMBAT_THEATER_PACK.LOOT_MODULE`（`03`） | `96px` |
  | `vignette` / `arrival` / `rest` / `quest` / `crisis` | `NONCOMBAT_THEATER_PACK.VIGNETTE_MODULE`（`03`） | `96px` |
- **工坊浮层单顶栏整合契约（`openStudio`）**：默认以 `{ embedded: true, onClose: closeStudio }` 挂载 `04` 工坊至浮层滚动容器，由 `04` 统一承载唯一顶部栏与关闭按钮以消除移动端双顶栏重叠；若检测到外部/旧版前端未渲染内置 `#mvu-ws-close-btn`，自动补挂轻量悬浮关闭兜底按钮，并保留 `Escape` 键与宽屏外侧遮罩点击关闭。
- **接管与降级契约**：仅在 `MONO_KERNEL.createStageController` 与至少一个 B 区剧场模块可用且 `prefs.enabled !== false` 时调用 `__MVU_RENDER__.setPixelTheater(mountFn)`；任一端缺失或异常时自动降级，A 区保持内置 12×12 像素剧场；`destroy()` 时自动调用 `setPixelTheater(null)`、解绑所有事件并清空缓存。

---

## 3. 共享事件总线契约

### 3.1 `hostWin` DOM CustomEvent（跨脚本广播）

| 事件名 | 发布方 | 订阅方 | Payload (`event.detail`) 与用途 |
| --- | --- | --- | --- |
| `mvu:core-ready` | `core` | `render`, `atlas`, `subapi`, `00-shared-atomic-kernel`, `05-assembly-wire` | `{ version }` — 通知附属脚本核心引擎已就绪，触发终端按钮注册与备份键挂接；`00` 在 `hydrate()` 时 `__MVU_CORE__` 尚未就绪的情况下，收到本事件后补登记备份键（`MVU_ASSET_WORLD_PACKS_V2` / `MVU_ASSET_SPRITE_BANK_V2` / `MVU_CUSTOM_PROC_PARTS_V2`，幂等）；`05` 收到后触发水合与工坊终端按钮注册 |
| `mvu:render-ready` | `render` | 外部皮肤/剧场扩展, `05-assembly-wire` | `{ version }` — 通知像素渲染引擎就绪，可挂载自定义皮肤或剧场层；`05` 收到后经 `setPixelTheater` 完成 A/B 区接线 |
| `mvu:suite-config-imported` | `core` | `core`, `render`, `atlas`, `subapi`, `00-shared-atomic-kernel`, `02-paint-engine-bundle`, `05-assembly-wire` | 套件配置 JSON 导入完成后通知各模块热重载偏好、规则、世界包与木牌库；`02`（`MVU_PART_LIB`）收到后重读 `MVU_CUSTOM_PROC_PARTS_V2` / `MVU_CUSTOM_PROC_DISABLE_BUILTIN_V2`，自定义部件库立即刷新；`05` 收到后重读 `MVU_MONO_THEATER_V4_PREFS` 并同步至 `MONO_KERNEL.prefs` |
| `mvu:world-pack-changed` | `MVU_ASSET_BRIDGE` (`00`) | 工坊前端 / `05-assembly-wire` / 外部监听者（经 `onPackChanged`） | 世界观资产包新增/修改/启停/删除后触发，同步刷新 `WORLD_ADAPTERS` 活跃资产并由 `05` 节流触发剧场重绘与 `Render.refresh()` |
| `mvu:sprite-bank-changed` | `MVU_ASSET_BRIDGE` (`00`) | 工坊前端 / `05-assembly-wire` / 外部监听者（经 `onSpriteChanged`） | 角色木牌（`__MVU_SPRITE_BANK__`）新增/覆写/删除后触发，通知舞台重绘并由 `05` 节流调用 `Render.refresh()` |

### 3.2 `__MVU_CORE__.on()` 内部事件总线

| 事件名 | 触发时机 |
| --- | --- |
| `floor_stat_recorded` | 单楼层变量编译落盘并写入楼层 `stat_data` 时 |
| `floor_settled` | 单轮或批处理（`finalizeBatchSync`）最终收敛完成时（驱动 `atlas.onFloorSettled` 等） |
| `floor_pruned` | 删楼/重编触发幽灵数据清理时（驱动 `atlas.pruneGhost`） |
| `floor_shifted` | 楼层索引偏移时（驱动 `atlas.shiftFloors`） |
| `stat_updated` | 全局最新状态快照更新时 |
| `lore_emitted` | 执行 `_.lore('角色', '经历')` 时（驱动 `atlas.appendLore`） |
| `roster_changed` | 角色志经 `saveChar` 更新后触发 |
| `char_cards_extracted` | **异步事件**（`emitCoreEventAsync`，监听器按注册顺序依次 `await`，返回值汇总为数组）。`core` 从 `<character>` 标签抽取角色卡后触发，驱动 `atlas` 自动建档/覆写。Payload：`{ cards: string[], floorId, skipWbSync: boolean, ts }`；`atlas` 监听器返回 `{ changed: boolean }`，`core` 以 `r === true` 或 `r.changed` 判定是否有变更。无监听器时 `core` 回退直调 `__MVU_MAP_ATLAS__.saveChar(rawCard, { skipWbSync, floorId })` |
| `wb_sync_requested` | **异步事件**（`emitCoreEventAsync`）。`core` 请求同步专属世界书（每轮定稿自动同步或终端“立即强制同步世界书”）时触发，驱动 `atlas.syncWorldbook`。Payload：`{ forceAll: boolean, silent: boolean, ts }`；`atlas` 监听器返回同步结果。无监听器时 `core` 回退直调 `__MVU_MAP_ATLAS__.syncWorldbook(forceAll, silent)`；两者皆缺失时终端提示“未启用地图与角色志扩展脚本” |
| `rule_pack_changed` | 切换激活题材规则包（`setActiveRulePack` 成功）或卸载当前激活规则包自动回退 `d20_fantasy` 时触发。Payload：`{ prevId: string, packId: string, pack: RulePackSnapshot }` |

---

## 4. 存储键与数据 Schema 契约

### 4.1 跨模块共享核心 `localStorage` 键（高危契约）

| 存储键 | 写入方 | 读取方 | 用途与结构摘要 |
| --- | --- | --- | --- |
| `MVU_SUBAPI_V1_CONFIG` | `subapi` | `subapi`, `core`（套件备份）, `02-paint-engine-bundle`（`MVU_SUBAPI_PAINTER.readSharedSubApiConfig`） | 副 API 连接配置（通道模式、协议类型 `apiSource`（枚举见 §4.5）、URL、模型、温度、提示词/开关配置；导出备份时脱敏 `apiKey`） |
| `MVU_ASSET_WORLD_PACKS_V2` | `MVU_ASSET_BRIDGE` (`00`) | `00-shared-atomic-kernel`（支持跨标签 `storage` 同步） | 自定义世界观资产包持久化数组（Schema：`MVU_WORLD_PACK_V2`） |
| `MVU_ASSET_SPRITE_BANK_V2` | `MVU_ASSET_BRIDGE` (`00`) | `00-shared-atomic-kernel`（支持跨标签 `storage` 同步） | 角色木牌与 Rig 持久化记录（加载后编译注入 `__MVU_SPRITE_BANK__`，Schema：`MVU_CHAR_TOKEN_V2`） |

### 4.2 酒馆脚本专属 `localStorage` 与 ST 变量键

| 存储键 | 归属模块 | 说明 |
| --- | --- | --- |
| `SIMPLE_MVU_V5_PREFS` / `SIMPLE_MVU_V5_FAB_POS` | `core` | 核心状态引擎偏好与浮球位置；复用本键持久化全局 `activeRulePackId`（缺失或指向未注册 ID 时静默回退 `d20_fantasy`）及显式规则覆写 `userRuleOverrides`（生效优先级：`DEFAULT_CONFIG < 生效规则包.config < explicitUserRuleOverrides < 单聊 [InitVar] 锁定`；单聊 `[InitVar].__mvu_config.rulePackId` 仅驻留内存态，绝不写入本键）；经 `importSuiteConfig` 恢复本键时会自动重载 `userRuleOverrides`、解析/回退全局规则包、重算生效配置与经验曲线（完整保留单聊 `[InitVar]` 规则包与配置项锁定），并在有效规则包 ID 变更时派发 `rule_pack_changed` |
| `MVU_RENDER_V1_PREFS` / `MVU_RENDER_V1_CUSTOM_RULES` / `MVU_RENDER_V1_FAB_POS` | `render`（`core` 套件备份读取） | 渲染开关/深度/主题偏好、自定义正则规则、控制台浮球位置 |
| `MVU_ATLAS_V1_UI_PREFS` / `MVU_ATLAS_V1_FAB_POS` | `atlas`（`core` 套件备份读取） | 地图与角色志 UI 偏好与浮球位置 |
| `MVU_SUBAPI_V1_FAB_POS` | `subapi` | 副 API 浮球位置 |
| `MVU_MONO_THEATER_V4_PREFS` | `05-assembly-wire`（`MVU_THEATER_ASSEMBLY` 写/读，`core` 套件备份读取） | 像素剧场与总装层偏好（`enabled` / `paletteId` 默认 `'octopath_hd2d'`，未知或缺失 `paletteId` 直接回退 `octopath_hd2d` / `perfTier` / `playbackSpeed` / `enableCardSkin` 等），已纳入 `core` `SUITE_BACKUP_KEYS` |
| `stat_data` / `__mvu_turn_delta` | ST 楼层消息变量（`core` 写，`render`/`atlas`/`00` 读） | 当前楼层完整状态档案快照与当轮变更增量 |
| `mvu_stat_json` | ST 聊天宏变量（`core` 写，世界书 `UID 7` 经 `{{getvar::mvu_stat_json}}` 注入） | 注入给主/副 API 的实时状态 JSON 唯一事实源 |
| `__mvu_atlas_v7` / `__mvu_roster_v7` | ST 聊天变量（`atlas` 读写） | 地图地标与角色志随聊天持久化备份 |

### 4.3 绘画工坊专属 `localStorage` 键

| 存储键 | 归属模块 | 说明 |
| --- | --- | --- |
| `MVU_CUSTOM_PROC_PARTS_V2` / `MVU_CUSTOM_PROC_DISABLE_BUILTIN_V2` | `02-paint-engine-bundle`（`MVU_PART_LIB` 写/读） | 自定义程序化部件库与内置部件禁用标志。`MVU_CUSTOM_PROC_PARTS_V2` 由 `00`（`MVU_ASSET_BRIDGE.hydrate`）经 `__MVU_CORE__.registerBackupKey` 登记为套件备份键，`core` 在导出/导入套件配置时读写；导入后经 `mvu:suite-config-imported` 通知 `02` 热刷新部件库 |
| `MVU_CHAR_SUBAPI_PAINTER_V1` | `02-paint-engine-bundle`（`MVU_SUBAPI_PAINTER`） | 绘图专用副 API 独立覆写配置与辅助提示词（含 `apiSource`，枚举见 §4.5） |
| `MVU_STUDIO_PREFS_V7` | `04-paint-frontend-bundle` | 工坊界面偏好 |
| `MVU_CQ_MASTER_BIBLE_V95` / `MVU_CQ_MASTER_SYNTAX_V95` / `MVU_CQ_MASTER_AESTH_V95` | `04-paint-frontend-bundle` | 1D 绘图主词典、语法槽与美学规范槽缓存 |
| `MVU_STUDIO_REF_LIBRARY_V1` / `MVU_STUDIO_REF_SEEDED_V1` / `MVU_STUDIO_REF_ACTIVE_V1` | `04-paint-frontend-bundle` | 工坊参考图/范例库与激活项 |

### 4.4 交换协议 Schema 标识符
- `MVU_SUITE_CONFIG_V1`：套件配置导入/导出包（`core`）
- `MVU_DIAGNOSTIC_V1`：全链路诊断报告（`core`；含顶级只读字段 `rulePack: { activeId, activeLabel, activeVersion, builtin, globalId, chatLocked, chatRequestedId, registeredIds, activeHooks, userOverrideKeys, chatOverrideKeys }`，纯 JSON 可序列化、不泄露函数引用）
- `MVU_WORLD_PACK_V2` / `MVU_CHAR_TOKEN_V2`：世界观资产包与角色木牌（`00` / `01` / `03`）
- `MVU_RIG_PART_V2` / `MVU_SEMANTIC_RULE_V1` / `MVU_ISOLATED_REF_V1` / `MVU_CHAR_BLUEPRINT_V6_HYBRID` / `MVU_CHAR_BLUEPRINT_V7_PURE` / `MVU_UNIVERSAL_1D_V3`：绘画引擎部件、语义规则与蓝图交换格式（`02`）

### 4.5 副 API 协议类型 `apiSource` 枚举（跨 A/B 区共享字段）

`apiSource` 是 `MVU_SUBAPI_V1_CONFIG`（`subapi` 写）与 `MVU_CHAR_SUBAPI_PAINTER_V1`（`02` `MVU_SUBAPI_PAINTER` 写）共有的配置字段，最终透传为酒馆 `custom_api.source`。**以 A 区 `subapi` 源码枚举为唯一事实来源，其他模块（含 `04` 面板下拉）只可对齐、不得自行扩展。**

| 取值 | 界面标签 | 说明 |
| --- | --- | --- |
| `openai`（默认） | OpenAI 兼容 | 缺省或非法值一律回退此项 |
| `claude` | Claude | Anthropic 协议 |
| `makersuite` | Google AI Studio / Gemini | Gemini 对应的值是 `makersuite`，**不存在 `gemini` 取值** |
| `custom` | Custom | 自定义协议 |

---

## 5. MVU v8.1.0 三轴正交词表与文本标签协议

### 5.1 三轴封闭正交词表（世界书 UID 1 & `ATOMIC_UTILS.ORTHO_AXES`）

用于武器括号、奇物/技能词条及 `<fight>` 动作行（如 `[火/斩击]`、`[异变/精神]`、`[控制/AOE]`）；**严禁写入容器键名**。

| 轴向 | 代码字段 (`ORTHO_AXES`) | 合法封闭枚举值 | 缺省省略规则 |
| --- | --- | --- | --- |
| **形态轴** | `form` | `斩击`、`穿刺`、`钝击`、`射击`、`弹幕`、`护盾`、`治疗`、`召唤`、`控制`、`异变` | 必选 1 项（动作核心语义） |
| **属性轴** | `elem` | `火`、`冰`、`雷`、`毒`、`光`、`暗`、`精神`（代码缺省态 `'无'`） | 纯物理可省略 |
| **机制轴** | `mech` | `AOE`、`连击`、`DOT`、`穿盾真伤`（代码缺省态 `'单体'`） | 单体直伤可省略 |

> 注：伤害与恢复骰面严格限定 `{d4, d6, d8, d10, d12}` 组合；检定统一单掷 `d20` 对静态门槛（`AC` / `异常DC` / 场景 `DC`），优劣势恒定 `±3` 且不叠加。

### 5.2 三态 `<fight>` 标签协议

纯键值行，严禁框线、代码块、加粗、列表符、空行或行内半角 `<` / `>`；闭合后与正文空一行。

1. **战斗态（`类型: 战斗`）**：
   - 首行：`类型: 战斗 | 回合: R01 | 先攻: 我方先攻(...)` 或 `继承我方先攻`
   - 动作行：`我方动作:` / `友方动作:` / `敌方反击:`，格式 `招式[正交词] | 检定: ... vs AC/DC | 结果: ... | 伤害: ...`
   - 状态行：`我方状态:`（主角必排首位）/ `敌方状态:`
   - 首轮必含 `基线:`（多单位用中文分号 `；` 分隔，记主普攻基线）
   - 收口行：`结算:`（战中精力/充能消耗或战后经验/金钱/掉落）
2. **检定态（`类型: 检定`）**：
   - `类型: 检定 | 项目: <名称>(进度X/Y|风险A/B)`
   - `公式: d20(N)+... vs DCxx | 结果: 成功/失败`
   - `效果: <规则后果与顺带收获>`
3. **结算态（`类型: 结算`）**：
   - 无掷骰的重大收支、奇遇、交易、特色奇物首登或改装定型：
   - `类型: 结算 | 项目: <名称>`
   - `变动: <金钱/道具/状态变化>`
   - `规则: <品质 | 充能/耐久 | [动作|代价][三轴标签] 确切效果>`

### 5.3 `<character>` 角色微雕卡协议

仅重要具名人物首登，或发生阵营反转/身份蜕变/背景揭晓等重大变化时输出（重大变化须沿用原纯姓名覆写重出）；`core` / `atlas` 自动建档与覆写，不写入掉血与好感。

- 固定字段：`目标: 纯姓名 [友方/敌方/中立]`、`职业`、`面板`（平民或 `MaxHP:数 | AC:数 | DC:数`）、`触发词`（2~3 个专有名词）、`外观气质`、`性格底色`（可含 MBTI 混合比）、`语言风格`、`典型台词`、`人物背景`、`专长人脉`。

### 5.4 `<UpdateVariable>` 编译指令与容器协议

- **语法外壳**：回复绝对末尾唯一 `<UpdateVariable>...</UpdateVariable>`（无变动输出空标签）；纯指令、禁注释/代码围栏/中文引号、统一半角单引号 `'`、值内禁含 `'` / `<` / `>`、同路径每轮限 1 条。
- **核心白名单指令（`ALLOWED_METHODS`）**：
  - `set`、`add`、`sub`、`unset`、`del`、`delete`、`remove`、`clear`、`dmg`、`heal`、`rest`、`lore`
  - 常用路由：主角受击 `_.dmg(N)` / 穿盾真伤 `_.dmg(N, true)` / 治疗 `_.heal(N)` / 休整 `_.rest('short', d6)` 或 `_.rest('long')` / 经历归档 `_.lore('纯姓名', '≤25字')`。
- **三类容器**：
  - **定态**（`环境` / `主角` / `属性`）：仅改已有键，禁增删清；主角永久独居 `主角`，严禁写入 `角色` 或 `战斗.友方`。
  - **扁态**（`道具` / `状态Buff` / `任务` / `角色` / `技能` 及已启用开放分类如 `器物志` / `势力`）：严格单层 `分类.键名`，键名禁含 `.` `[` `]` `'` `"` `\`。
  - **战态**（`战斗`）：二层临时容器，含 `回合`、`友方.<名>`（至多 2 席，禁含主角）、`敌方.<名>`。
- **硬尾标契约**：
  - `状态Buff` 值末（每条至多 1 硬尾标）：通用 `(负面)` / `(永久)`；战斗扩展 `(护盾)`（仅 `剩余N点(护盾)`）/ `(载具)`（仅 `剩余N点(载具)`）/ `(战时)`。
  - 生存底线：`主角.<指标名>(底线)`（仅标于键名，严禁写入 `状态Buff`）。
- **引擎托管禁区（严禁在 `<UpdateVariable>` 手写）**：
  - `护甲等级AC`、`异常DC`、体调联动 `最大生命值`、受击后 `(护盾)`/`(载具)` 扣减、升级全套（等级/PB/血蓝上限/升级道具）、敌 `0HP` 剔除与全灭清盘、敌集群 `围攻⇄崩溃`、脱战清 `(护盾)`/`(战时)` 与友方 HP 回写、主角 `0HP` 重伤虚弱、`道具` ≤ 0 清理、穿戴耗尽回填默认空手/无甲、标准 `<time>` 同步 `环境.时间`/`地点`、`<character>` 自动建档、`(底线)` 归 0 崩溃状态。

### 5.5 Dramatron v6.6.4 与正则 v8.0.3 协同标签及双模开关

- **协同叙事标签**：`<director_notes>`（导演手记折叠 + D2+ 去噪）、`<time>`（单行场记板，同步 `环境.时间`/`地点`）、`<world>`（平行世界折叠）。
- **双模式规则开关矩阵（世界书 UID 0 说明）**：
  - **模式一 · 单 API 全包**：世界书开启 UID `1/4/7/9` + 按需开启双生对（战斗 `2+5+8` / 器物经济 `3+6`）；正则开启「历史变量剥离 D2+」，关闭「双模剥离 D0+」。
  - **模式二 · 双 API 卸载**：主 API 仅开 UID `1/7` + 按需开 GM 拓展与伤害骰池（`2+8` / `3`），**关闭**全部 `[MVU_DSL_*]`（UID `4/5/6`）及 `[MVU_TAIL_SINGLE]`（UID `9`）；正则关闭 D2+，开启「双模历史变量剥离 D0+」；副 API 自动寻址读取 `[MVU_DSL_CORE]` 及对应开启态 `[MVU_GM_EXT_<领域>]` 的同名 `[MVU_DSL_EXT_<领域>]`。
