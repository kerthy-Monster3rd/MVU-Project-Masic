# GEMINI.md — MVU-Project-Masic 工程铁律与防跑偏红线

> 本文件为所有 AI 助手与协作者在本仓库执行任务时的**强制行为准则**。在修改任何文件前，必须先通读本文件并核对根目录 [CONTRACTS.md](./CONTRACTS.md)；凡涉及 `theater-workshop/` 视觉渲染、配色、光影、角色/道具像素或演出特效改动，须同步遵守根目录 [ART_DIRECTION.md](./ART_DIRECTION.md)。

---

## 1. 【作用域锁定】
- 每次对话**仅允许修改用户明确点名的目录或文件**。
- **严禁**顺手重构、重新格式化、重命名变量、清理注释或改动任何未点名模块。
- **严禁**删改 `theater-workshop/*.js` 中的 `/* ===== MODULE: ... ===== */` 模块拆分标记。
- 如发现未点名模块存在潜在问题，仅在回复中向用户简要提示，未经明确授权不得越界改动。

## 2. 【单向依赖红线】
- `theater-workshop/` 必须严格遵守自底向上的单向依赖方向，禁止任何逆向依赖或跨层回流：
  ```text
  00-shared-atomic-kernel.js (L1 共享原子内核)
        ↓
  02-paint-engine-bundle.js  (L1.5 / L2 通用 1D 绘画引擎)
        ↓
  01-combat-bundle.js / 03-noncombat-theater-bundle.js (L2 战斗/非战剧场；对 02 保持可选软接入)
        ↓
  04-paint-frontend-bundle.js (UI 绘画工坊前端壳)
        ↓
  05-assembly-wire.js (L3 A/B 区总装接线层；对 00~04 与 A 区全局对象保持可选软探测)
  ```
- **`00` / `01` / `02` / `03` 零前端 UI/DOM 耦合红线**：底层引擎严禁塞入前端弹窗、控制台 DOM 结构、页面样式表或工坊交互逻辑；工坊 UI 模板、弹窗与样式严格隔离在 `04-paint-frontend-bundle.js` 中；`05-assembly-wire.js` 仅负责 A/B 区舞台挂接、事件桥接与工坊浮层外壳。
- `tavern-suite/` 与 `theater-workshop/` 保持隔离目录边界，跨领域联动仅允许通过 `CONTRACTS.md` 登记的公开全局挂载、事件总线与存储键进行软桥接。

## 3. 【脚本修改红线】
- **严禁直接手改** `tavern-suite/scripts/dist/script-*.json` 里的转义 JSON 字符串。
- 所有酒馆助手脚本改动必须遵守标准工作流：
  1. 编辑可读源码：现有全部 4 套酒馆脚本（`core` / `render` / `atlas` / `subapi`）均为已拆包受管脚本，唯一合法源码修改入口为对应 `tavern-suite/scripts/src/<core|render|atlas|subapi>/*.js` 与 `_manifest.json`（若未来新增未拆分子模块脚本再编辑 `tavern-suite/scripts/src/script-*.js`；如需调整名称/说明等非 `id` 元数据，编辑对应 `tavern-suite/scripts/meta/script-*.meta.json`）。
  2. **已拆包受管脚本红线**：`tavern-suite/scripts/src/<core|render|atlas|subapi>/*.js` + `_manifest.json` 分别为 4 套受管脚本唯一合法修改入口；**严禁直接手改**其全部 4 份受管拼接产物 `tavern-suite/scripts/src/script-*.js`（`core` / `render` / `atlas` / `subapi`）与 `tavern-suite/scripts/dist/script-*.json`，**严禁**删改其中的 `/* ===== MODULE: ... ===== */` 标记。
  3. 执行回包与语法校验：
     ```bash
     node tools/sync-scripts.mjs pack
     node tools/sync-scripts.mjs verify
     ```
  4. **严禁篡改**任何脚本的原始 `id`（`pack` 工具会强制拦截 `id` 变更）。
- **受管剧场包修改红线**：**严禁直接手改**已拆包受管的 `theater-workshop/01-combat-bundle.js`、`02-paint-engine-bundle.js`、`03-noncombat-theater-bundle.js`、`04-paint-frontend-bundle.js` 成品；必须编辑对应可读子模块 `theater-workshop/src/<01-combat|02-paint-engine|03-noncombat-theater|04-paint-frontend>/*.js` 后执行回包与校验：
  ```bash
  node tools/sync-theater.mjs pack
  node tools/sync-theater.mjs verify
  ```
  未拆包的 `00` / `05` 仍保持原直改方式。

## 4. 【契约先行红线】
- 任何涉及以下跨模块契约的变更，动工前**必须先用 `/plan` 列出完整跨模块影响面**，并在改动落盘时**同步更新 `CONTRACTS.md`**：
  - 全局挂载对象（`__MVU_CORE__`、`__MVU_RENDER__`、`__MVU_MAP_ATLAS__`、`__MVU_SUBAPI__`、`__MVU_SPRITE_BANK__`、`__MVU_MONO_THEATER__` 等）与分层导出符号（`MONO_KERNEL`、`ATOMIC_UTILS`、`WORLD_ADAPTERS`、`MVU_ASSET_BRIDGE`、`CQPixelEngine`、`COMBAT_MODULE`、`NONCOMBAT_THEATER_PACK`、`MVU_WORKSHOP_FRONTEND`、`MVU_THEATER_ASSEMBLY` 等）。
  - 共享事件名（`mvu:*`、`__MVU_CORE__.on()` 事件）与存储键（`MVU_*`、`SIMPLE_MVU_*`、`stat_data`、`__mvu_turn_delta`、`mvu_stat_json` 等）。
  - MVU v8.1.0 三轴正交词表（形态 / 属性 / 机制）、`<fight>` / `<character>` / `<UpdateVariable>` 标签约定及硬尾标。

## 5. 【保护大 JSON】
- 修改 `tavern-suite/worldbook/`、`tavern-suite/regex/`、`tavern-suite/preset/` 中的大型 JSON 文件时：
  - **严禁整份重写**或使用可能截断/丢失条目的粗粒度覆盖方式；必须基于原始 JSON 做定点、精确的增量编辑，确保未提及的条目、UID、顺序与字段 100% 完整保留。
  - 改动完成后**必须运行 JSON 合法性及条目数量校验**（例如 `node -e "JSON.parse(require('fs').readFileSync('<path>','utf8'))"`）。

## 6. 【交付闭环】
- 每次改动完成后，必须先执行对应的验收校验（确认零 JS 语法错误、零 JSON 解析错误、脚本 `verify` 通过）：
  - 脚本改动：`node tools/sync-scripts.mjs pack && node tools/sync-scripts.mjs verify`
  - 受管剧场包（`01` / `02` / `03` / `04`）改动：`node tools/sync-theater.mjs pack && node tools/sync-theater.mjs verify`
  - 剧场/工坊 JS 改动：`node --check theater-workshop/<file>.js`
  - 大 JSON 改动：Node `JSON.parse(...)` 校验且核对条目数无意外丢失
- 验收全部通过且 `git diff` 确认未越界修改其他模块后，**在独立功能分支执行白名单 `git add`、`git commit`（清晰中文/双语提交说明）并仅推送该功能分支供外部盲审；未获明确合并放行单前，严禁切换、修改或推送 `main` 主干**。

---

## 7. 【手机端汇报规范】
- 每次汇报方案或结果时，**必须在回复最末尾附一个单独的 `text` 纯文字代码块汇总结论**，方便手机一键复制。

## 8. 【外部架构助手同步快照（APP_CONTEXT）】
- **定位与权威性**：`APP_CONTEXT` 严格仅为给外部架构助手阅读的**只读现状快照**，权威性低于真实源码、[CONTRACTS.md](./CONTRACTS.md)、[ART_DIRECTION.md](./ART_DIRECTION.md) 与本文件，**不替代、不覆盖**任何既有开发大纲与设计规范，且**不单独落盘为仓库文件**（避免制造过时副本与文档冲突）。
- **触发时机**：
  - **必须输出**：涉及新增/移动/删除文件、改动模块职责与依赖、变更导出签名/事件/CSS 前缀/存储键与 `schema`/`schemaVersion`、变更硬红线，或完成阶段里程碑，或用户主动要求刷新时。
  - **自动跳过**：仅做局部逻辑微调、样式/文案细节调整、未触及结构与契约的修 Bug 时，回复末尾仅用 1 行注明：`APP_CONTEXT: 无结构/契约变更，本次未重新输出`。
- **输出格式**：触发时输出 **1 个独立 `text` 纯文本代码块**（严格控制在 **120 行以内**；与 §7 手机端结论摘要各自独立不冲突），严禁贴函数实现代码、历史流水账或未来待办清单，仅陈述当前已落地事实，固定包含 5 项：
  1. `【版本锚点】` 当前分支、最新 commit 简述、当前所处开发阶段（仅 1 行）。
  2. `【核心目录树】` 仅列源码与关键配置，排除依赖、构建产物（如 `dist/`）与零碎素材。
  3. `【模块职责】` 每个核心文件 1 句话说明职责与依赖方向。
  4. `【显式契约】` 插件与 CSS/DOM 前缀、核心导出接口签名、自定义事件、存储键与 `schema`/`schemaVersion`。
  5. `【硬红线摘要】` 提炼自现有文档的不可触碰规则（每条 1 行）。
