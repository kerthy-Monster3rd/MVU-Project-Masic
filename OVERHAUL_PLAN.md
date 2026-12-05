# OVERHAUL_PLAN.md — 体检漏洞系统大修 & A/B 区打通计划

> 分支：`overhaul-audit-fixes`（基于 `main@0befda3`）
> 依据：`GEMINI.md`（工程铁律）与 `CONTRACTS.md`（唯一契约字典）。
> 状态：第 1~8 步已全部落地并验收通过（均已提交至 `overhaul-audit-fixes` 分支，待用户确认后统一合入 `main`）。

---

## 0. 总则

- **顺序**：自底向上、契约先行。先 `CONTRACTS.md`，再 `core`，然后 00 → 02 → 01 → 03 → 04，最后第 8 步 A/B 总装。
- **提交粒度**：每一步单独一个 commit（中文/双语说明），验收通过后 push 到 `overhaul-audit-fixes`，再进入下一步。
- **红线**：
  - 不动 `/* ===== MODULE: ... ===== */` 标记；
  - 不改脚本 `id`；
  - 不整份重写大 JSON；
  - 00~03 零 DOM/UI；
  - 严禁手改 `dist/script-*.json`。
- **公共验收**：每步提交前 `git diff --stat` 只能出现本步点名的文件。
- **统一宿主窗口读取规范（`resolveHostWin`）**：
  - 用 `try/catch` 包裹，跨域访问 `window.top` 时捕获 `SecurityError`；
  - 先取 `top`，要求 `top.localStorage` 可访问才采用，否则回退 `window` / `globalThis`；
  - 语义沿用 02 现有的 `getHostWin()`；
  - 函数放在 00 的 `ATOMIC_UTILS`，01~04 优先调用它，00 缺失时各文件保留本地极简兜底（不新增硬依赖）。

### 已确认的决策

| # | 决策 |
| --- | --- |
| 1 | 统一读取函数放 00 共用，函数名 `resolveHostWin`；01~04 保留 00 缺失时的本地极简兜底 |
| 2 | "接口协议类型"下拉严格对齐 A 区 subapi 源码已支持的协议值：`openai`（默认）、`claude`、`makersuite`（Google AI Studio / Gemini）、`custom`。源码里没有 `gemini` 这个值，Gemini 对应 `makersuite`（subapi:2693） |
| 3 | 第 8 步新建 `theater-workshop/05-assembly-wire.js`；落地时同步更新 `GEMINI.md` 依赖图与 `CONTRACTS.md`（已获授权） |
| 4 | 每步一个 commit，推送到 `overhaul-audit-fixes` |

---

## 第 1 步 · `CONTRACTS.md`

**目标**：先把契约补齐，后续各步照着实现。

| 条目 | 改动 | 依据 |
| --- | --- | --- |
| §3.2 补 `char_cards_extracted` | 发布方 `core`（`emitCoreEventAsync`），订阅方 `atlas`。载荷 `{cards, floorId, skipWbSync, ts}`；异步事件，监听器返回值会被汇总 | core:439-440，atlas:2521 |
| §3.2 补 `wb_sync_requested` | 发布方 `core`，订阅方 `atlas`。载荷 `{forceAll, silent, ts}`；无监听器时 core 走自带兜底 | core:461-462、4476，atlas:2534 |
| §3.1 `mvu:core-ready` | 订阅方追加 `00-shared-atomic-kernel`，用途追加"补登记备份键" | 第 3 步 |
| §3.1 `mvu:suite-config-imported` | 订阅方追加 `02-paint-engine-bundle`（部件库热刷新） | 第 4 步 |
| §4.1 / §4.3 `MVU_CUSTOM_PROC_PARTS_V2` | 写入方 02，备份登记方 00，读取方追加 `core` 套件备份 | 00:2329 |
| §1.5 `__MVU_SPRITE_BANK__` | 注明 `resolve` 缺省时消费方回退 `Map.get()`（先作用域键 `${scopeId}::${name}`，再全局键 `${name}`） | 第 6 步 |
| §2.1 `ATOMIC_UTILS` | 新增 `resolveHostWin`（统一 window.top 安全读取），注明 01~04 的本地兜底约定 | 第 3 步 |
| §4.1 副 API 配置 | `MVU_SUBAPI_V1_CONFIG` 与 `MVU_CHAR_SUBAPI_PAINTER_V1` 的 `apiSource` 字段，取值集合 `openai` / `claude` / `makersuite` / `custom`，默认 `openai` | subapi:182、2693，02:8343 |
| §2.5 / §3 / §1.6 | 为第 8 步预留占位；第 8 步落地时正式写入新增文件、锁键和路由表 | 第 8 步 |

**验收**：
- 文档里 `char_cards_extracted`、`wb_sync_requested` 可检索，载荷与源码一致；
- 与代码交叉核对，没有新增"文档有、代码没有"的事件或符号（`resolveHostWin` 在第 3 步落地后即一致）；
- 只改动 `CONTRACTS.md`。

---

## 第 2 步 · `tavern-suite/scripts/src/script-MVU核心状态引擎-v7.8.44-core.js`

**问题**：`computeArmorAC`（约 1613-1656 行）中，`dexCap` 仅对中甲/中护默认设为 2，其余默认 `Infinity`。重甲/重护只要写了 `+敏调`，就会吃满敏捷调整值，属于误加。

**修法**：
- 新增 `isHeavyArmor = /重甲|重护/.test(armor)`；
- 重甲/重护在无显式上限时 `dexCap = 0`，有显式 `上限` 时仍以显式值为准；
- 轻甲、无甲、中甲行为保持不变；
- 同文件其他 AC 计算入口只排查、不顺手改，有问题仅在回复中提示。

**验收**：
1. `node -e` 对 `computeArmorAC` 做断言（DEX 18，调整值 +4）：
   - `重甲 AC16 +敏调` → 16；
   - `中甲 AC14 +敏调` → 16；
   - `轻甲 AC11 +敏调` → 15；
   - `重甲 AC16 +敏调(上限1)` → 17。
2. `node tools/sync-scripts.mjs pack && node tools/sync-scripts.mjs verify` 通过；
3. 4 个脚本 `id` 与 `CONTRACTS.md` §0 的 ID 表逐一一致（未被 `pack` 拦截）。

---

## 第 3 步 · `theater-workshop/00-shared-atomic-kernel.js`

**目标**：
1. 在 `ATOMIC_UTILS` 新增 `resolveHostWin`（规范见"总则"）。
2. 补监听 `mvu:core-ready`：`hydrate()` 时 `__MVU_CORE__` 可能尚未就绪（约 2324-2331 行），导致 `registerBackupKey` 落空。
   - 事件到达后补登记 `STORAGE_KEY_PACKS`、`STORAGE_KEY_SPRITES`、`MVU_CUSTOM_PROC_PARTS_V2`；
   - 登记幂等；`destroy()` 时解绑；切换宿主窗口时随 `_storageBoundWin` 重新绑定；
   - `__MVU_CORE__` 已存在时立即登记，不等事件。

**验收**：
- `node --check theater-workshop/00-shared-atomic-kernel.js` 通过；
- vm 沙箱模拟"先 hydrate、后派发 `mvu:core-ready`"，断言 3 个键都登记且仅登记一次；
- `resolveHostWin` 在正常 / 无 top / 跨域 top 抛异常三种环境下均不抛错；
- 无新增 DOM 访问，无逆向依赖。

---

## 第 4 步 · `theater-workshop/02-paint-engine-bundle.js`

**目标**：在 `MVU_PART_LIB`（`STORAGE_KEY` 约 6095 行）补监听 `mvu:suite-config-imported`，收到后重读 `MVU_CUSTOM_PROC_PARTS_V2` 与 `MVU_CUSTOM_PROC_DISABLE_BUILTIN_V2`，让自定义部件库立刻刷新。
- 宿主窗口走 02 现有 `getHostWin()`（可优先使用 00 的 `resolveHostWin`，缺失时保留现有逻辑）；
- 提供解绑路径，防止热重载重复绑定。

**验收**：
- `node --check` 通过；
- 沙箱先写入新的部件 JSON，再派发事件，`listParts()` 立即可见新部件；
- 重复加载不产生重复监听。

---

## 第 5 步 · `theater-workshop/01-combat-bundle.js`

**目标**：将约 3134、3256 行对 `window` / `globalThis` 的直接访问（`CQPixelEngine`、`__MVU_SPRITE_BANK__`）统一改为经 `resolveHostWin` 读取；00 缺失时保留本地极简兜底，维持软接入。

**验收**：
- `node --check` 通过；
- 无 top / 跨域 top 抛异常 / 正常三种沙箱环境下，均能取到值或优雅返回 `null`；
- 3 个 MODULE 标记不变。

---

## 第 6 步 · `theater-workshop/03-noncombat-theater-bundle.js`

**目标**：
1. **清缓存代码归位**：`12-l2b-check-renderer.js` 内的 `clearCache()`（约 1482-1486 行）实际在清战利品缓存（`_lootScratchCv`、`_lootImgData`、`_lootRigRenderer` 等）。
   - 挪回 `13-l2b-loot-renderer.js`（其 `clearCache() {}` 约 1649 行目前为空）；
   - `_loot*` 变量声明一并归位；
   - CHECK 的 `clearCache` 只清检定自身缓存（没有则为空函数）；
   - 不改模块标记。
2. **统一宿主窗口读取**：约 528、1002、1224 行的 `window` / `globalThis` 访问，改为 `resolveHostWin` + 本地兜底。
3. **木牌银行兜底**：`resolveBankEntry`（约 1000-1012 行）在 `bank.resolve` 不存在时回退 `bank.get()`：先作用域键，再全局键，并兼容 `__aliases`。

**验收**：
- `node --check` 通过，8 个 MODULE 标记数量不变；
- 沙箱：`LOOT_MODULE.clearCache()` 能释放缓存，`CHECK_MODULE.clearCache()` 不再触碰 `_loot*`；
- 用纯 `Map`（无 `resolve`）作木牌银行，`resolveBankEntry` 仍能命中；
- `NONCOMBAT_THEATER_PACK.clearAllCaches()` 不报错。

---

## 第 7 步 · `theater-workshop/04-paint-frontend-bundle.js`

**目标**：
1. 统一宿主窗口读取：约 1139、1461、1756、3516 行，改为 `resolveHostWin` + 本地兜底。
2. 副 API 面板（`subapi-chan` 下方，约 494 行）新增"接口协议类型"下拉 `subapi-source`：
   - 选项严格对齐 A 区 subapi：`openai`（OpenAI 兼容，默认）、`claude`（Claude）、`makersuite`（Google AI Studio / Gemini）、`custom`（Custom）；
   - 读写 `cfg.apiSource`（02 默认 `'openai'`，约 8343 行）；
   - 打开面板时回填，保存时落盘，"同步酒馆配置"后同步刷新；
   - 取值非法时回退 `openai`。
3. 约 1738 行报错文案中的旧文件名 `00 Shared Atomic Kernel.js` 改为 `00-shared-atomic-kernel.js`；同句 `02 Paint Engine Bundle` 一并规范为 `02-paint-engine-bundle.js`。

**验收**：
- `node --check` 通过，3 个 MODULE 标记不变；
- 全文 grep 不再出现带空格的旧文件名；
- `subapi-source` 在模板与事件绑定中各出现一次，选项值与 A 区 subapi 一致；
- UI 代码只出现在 04。

---

## 第 8 步 · A 区 ↔ B 区"总装接线脚本"（大修，最后单独攻克）

### 8.1 现状
- `theater-workshop/*.js` 中对 `__MVU_RENDER__`、`setPixelTheater`、`__MVU_MONO_THEATER__` 零引用，A 区的 `setPixelTheater` 钩子无人调用，A/B 两区处于未接线状态。

### 8.2 两侧已有接口

**A 区（`__MVU_RENDER__`）**：
- `setPixelTheater(mountFn)`：`mountFn(stage, kind, parsed, scene)`，返回清理函数或带 `destroy()` 的对象；
- `registerTheaterLayer`、`registerSpritePack`、`resolveSprite`、`buildTheaterScene`；
- 软探测 `__MVU_MONO_THEATER__`：`getPrefs()`、`enableCardSkin`、`openStudio()`；
- `kind` 目前可见 `combat`、`lvup`、`loot`、`character`，以及检定/过场类；具体取值在第 8 步动工前再核对。

**B 区**：
- `COMBAT_MODULE`；
- `NONCOMBAT_THEATER_PACK`（`CHARACTER_MODULE` / `CHECK_MODULE` / `LOOT_MODULE` / `VIGNETTE_MODULE`）；
- 统一接口 `{ normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache }`；
- `MONO_KERNEL.createStageController`、`MVU_WORKSHOP_FRONTEND.mount`、`__MVU_SPRITE_BANK__`。

### 8.3 接入设计方案

1. **落点**：新建 `theater-workshop/05-assembly-wire.js`（L3 总装层）。
   - 舞台挂载需要 canvas/DOM，而 00~03 有零 DOM 红线，因此不放进 00~03；
   - 依赖链扩展为 `00 → 02 → 01/03 → 04 → 05`，只向下依赖；
   - 同步更新 `GEMINI.md` §2 依赖图与 `CONTRACTS.md`（已获授权）。
2. **发现与握手**：
   - 软探测 `hostWin.__MVU_RENDER__`，缺失则监听 `mvu:render-ready`，再加有限次轮询兜底；
   - 同时监听 `mvu:core-ready`、`mvu:suite-config-imported`。
3. **挂载适配器**：`Render.setPixelTheater((stage, kind, parsed, scene) => …)`。
   - 按 `kind` 路由：`combat` → `COMBAT_MODULE`，其余 → `NONCOMBAT_THEATER_PACK` 对应模块；
   - 流程：`normalizeData` → 建 canvas → `createStageController` 驱动帧循环（`getDurationMs` / `getTriggers` / `renderFrame`）→ 返回 `destroy`，内部调用 `clearCache`；
   - 尊重 `theaterAutoPlay` 与点击重播，遵循 A 区的休眠约定。
4. **精灵桥**：
   - 角色立绘先查 `__MVU_SPRITE_BANK__`（作用域优先，缺 `resolve` 时回退 `.get()`），未命中降级 `portrait20`；
   - 监听 `mvu:sprite-bank-changed` 后调用 `Render.refresh()`；
   - A 区 `resolveSprite` 为最终兜底。
5. **偏好与探针**：注册 `hostWin.__MVU_MONO_THEATER__ = { version, getPrefs, openStudio, enableCardSkin }`，`openStudio` 调 `MVU_WORKSHOP_FRONTEND.mount`，使 core 诊断（core:1207-1215）与 render 卡片皮肤探测生效。
6. **生命周期**：沿用防双实例锁，新增 `__MVU_THEATER_ASSEMBLY_CLEANUP__` / `__MVU_THEATER_ASSEMBLY_OWNER__`；`destroy` 时 `setPixelTheater(null)`、解绑事件、释放缓存。
7. **降级**：任一端缺失或抛异常，A 区回落内置 12×12 剧场，不报错、不阻塞聊天渲染。
8. **契约同步**：`CONTRACTS.md` 登记新文件、锁键、`__MVU_MONO_THEATER__` 提供方、`kind` → 模块路由表；`GEMINI.md` 更新依赖图。

### 8.4 验收
- `node --check theater-workshop/05-assembly-wire.js` 通过，且 `00`~`04` 全部 `node --check` 通过；
- Node vm 搭 mock `__MVU_RENDER__`，断言：
  - `setPixelTheater` 仅被调用一次；
  - 各 `kind` 的 `mount` 返回可销毁对象，`destroy` 会清缓存；
  - 缺 B 区模块时优雅降级；
  - 重复加载时旧实例被清理；
- `git diff` 确认无越界修改；`CONTRACTS.md` 与 `GEMINI.md` 已同步。

---

## 执行清单

| 步骤 | 目标文件 | 提交 | 状态 |
| --- | --- | --- | --- |
| 1 | `CONTRACTS.md` | `d08ff83`（单独 commit + push） | ☑ |
| 2 | `tavern-suite/scripts/src/script-MVU核心状态引擎-v7.8.44-core.js`（+ `pack` 产物） | `efdf66c`（单独 commit + push） | ☑ |
| 3 | `theater-workshop/00-shared-atomic-kernel.js` | `9404bb0`（单独 commit + push） | ☑ |
| 4 | `theater-workshop/02-paint-engine-bundle.js` | `07e5cea`（单独 commit + push） | ☑ |
| 5 | `theater-workshop/01-combat-bundle.js` | `ce7a8e2`（单独 commit + push） | ☑ |
| 6 | `theater-workshop/03-noncombat-theater-bundle.js` | `ee4a4d3`（单独 commit + push） | ☑ |
| 7 | `theater-workshop/04-paint-frontend-bundle.js` | `7c7e1c3`（单独 commit + push） | ☑ |
| 8 | `theater-workshop/05-assembly-wire.js` + `GEMINI.md` + `CONTRACTS.md` + `OVERHAUL_PLAN.md` | 第 8 步提交（单独 commit + push） | ☑ |
