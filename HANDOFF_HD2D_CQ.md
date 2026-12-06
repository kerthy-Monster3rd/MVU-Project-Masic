# HANDOFF_HD2D_CQ.md — HD-2D × CQ 战斗像素剧场续工交接文档

> **用途**：供新对话无缝接棒推进 **Phase 2（战斗剧场全招式/全状态深度精修与合入前验收）**。  
> **临时文件提醒**：本文件仅存于 `feat/hd2d-cq-combat` 分支，**最终合入 `main` 前请删除本文件**，保持 `main` 根目录整洁。

---

## 1. Git 分支与当前基线

- **当前工作分支**：`feat/hd2d-cq-combat`（切自 `main` @ `3016fc6`）
- **严禁直接推 `main`**：所有改动只提交并推送至 `origin feat/hd2d-cq-combat`，必须经用户手机审片明确满意后再合入 `main`。
- **已完成提交**：
  - `8cb1b3f` — Phase 1 黄金样板间（`00` 全彩 `octopath_hd2d` 调色盘与四层背景烘焙、`01` 全彩立牌与 7 层合批、`05` 响应式阶梯高度 `<430px=152px / ≥430px=180px`、`CONTRACTS.md` 契约同步）。
  - `a99d423` — Phase 1.5 深度精修（去黑边「全彩晶化破屏 + 斜向裂空斩痕」、基于 `02` 软接入的 CQ 职业角色装配、精致收窄四面雕花立牌、八方微缩沙盘细节与暗璃金边 HUD）。

---

## 2. 必须严守的工程红线（开工前必读）

请先通读根目录 [GEMINI.md](./GEMINI.md)、[CONTRACTS.md](./CONTRACTS.md)、[ART_DIRECTION.md](./ART_DIRECTION.md)：

1. **作用域锁定**：本战斗剧场升级仅允许修改 `theater-workshop/00-shared-atomic-kernel.js`、`theater-workshop/01-combat-bundle.js`、`theater-workshop/05-assembly-wire.js`（以及经用户授权同步更新的 `CONTRACTS.md` / `ART_DIRECTION.md`）。**严禁修改** `02`、`03`、`04` 与 `tavern-suite/`。
2. **零破坏红线**：严禁删改 `/* ===== MODULE: ... ===== */` 拆分标记；`00`/`01` 保持 100% Zero DOM/UI；`classic_mono` / `warm_ink` / `gb_slate` 经典黑白皮肤必须 100% 保持原貌零退化。
3. **强制睁眼审图与手机预览闭环**：每次视觉改动后，必须在本地用真实引擎（`00 + 02 + 01 + 05`）跑 Playwright + `/usr/bin/google-chrome` 导出手机（`360×152`）与桌面（`640×180`）四联帧 PNG（起手/挥砍/顿帧/收尾），亲自调用 `view_file` 审图修正，并更新单文件交互预览 HTML Artifact（供用户手机端审片）。
4. **手机端汇报规范（`GEMINI.md §7`）**：每次汇报方案或结果，回复最末尾必须附一个单独的 `text` 纯文字代码块汇总结论。

---

## 3. 已与用户锁定的核心审美定调（严禁擅自推翻）

经过多轮 `/grill-me` 对齐，以下方向已由用户拍板，后续迭代务必以此为基线：

1. **保留精致收窄的四面雕花木牌框**：用户明确喜欢完整的四面桌游雕花立牌身份，**不要去掉四面边框**；保持当前的挺拔收窄比例（桌面 `26×36`、手机 `24×34`、四季金属包角铆点、深色内凹牌槽）与头饰自然破框。
2. **真正《克鲁赛德战记 (CQ)》清亮高饱和角色风格**：告别素衣村民感，保持清亮高饱和 4 阶色相偏移色盘、鲜明职业头饰（骑士翼盔、宽檐法师尖帽、暗黑双角面甲、魔王三尖冠等）与铠甲披风层次；Tier 1 `__MVU_SPRITE_BANK__` 工坊手绘木牌始终最高优先级。
3. **斩杀/破盾绝不使用上下电影黑边**：保持当前广受好评的**「全彩晶化破屏 + 斜向裂空斩痕」**（`drawHd2dShatterSlash`）+ 中心通透的柔和径向暗角聚光（`drawHd2dImpactSpotlight`）。
4. **CQ 爽脆华丽 × 八方精致光效**：起手有蓄力法阵/踏步尘烟，招式分层炸裂但受击闪白收紧为利落 1 帧白闪 + 第 2 帧立牌边脉冲，绝不把人物糊成脏白块。
5. **浓郁八方旅人微缩沙盘背景 + 暗璃金边 HUD**：保持五大地貌（林/镇/遗迹/堡/荒原）与室内的微缩工艺细节、暖灯落地溢光、斜向丁达尔光束与柔雾，同时压低背景对比度衬托前景。

---

## 4. 新对话优先任务清单（按优先级排序）

### P0 · 必优先解决（用户在 Phase 1.5 审片时提出的真实痛点）
> **用户原话反馈**：「整体风格不错，不过武器感觉是不是有点多余了，小人拿着剑结果使用雷电魔法感觉有点怪」

- **问题根因**：目前 `01-combat-bundle.js` 的 `enhanceCqHeroRig` 给每个默认 CQ 角色常驻装配了 `cq_weapon` 图层，且 `classifyCqHeroProfile` 仅凭角色名（如“亚瑟”→ 骑士大剑）静态推断武器，导致：
  1. 角色放雷电/火焰魔法时手里还举着一把大剑，严重出戏；
  2. 战斗剧场 Layer 5 本身在出招时已经会通过 `drawWeaponFx` / 招式特效具现武器与法术，立牌小人手里常驻大武器显得多余且容易和外层特效打架。
- **建议方案（开工前可用 `/plan` 或短问确认二选一）**：
  - **推荐方案 A**：从默认常驻 CQ 小人中**移除常驻手持 `cq_weapon` 图层**（保留高辨识职业头饰、发型、铠甲、披风与双手施法/蓄力小姿态），让武器与法术完全交由 Layer 5 按当拍真实招式动态具现（放雷电就双手聚雷、劈重斩就挥出重剑刀光），彻底消灭“拿剑放雷”的割裂感，立牌也更干净精致。
  - **备选方案 B**：静态待机不挂武器，或严格按当拍 `beat.weaponKey` / 正交形态轴动态切武器（物理技亮出对应剑/枪/锤，魔法技切空手聚能光球/法杖）。

### P1 · Phase 2 核心目标：战斗剧场全招式、全机制与更多 CQ 造型补完
1. **补齐其余属性轴全彩高craft 特效（`01-combat-bundle.js`）**：
   - `毒`（剧毒紫绿蚀雾 + 冒泡毒液飞溅）、`光`（圣光天降光柱 + 金色星辉羽毛）、`暗`（暗影紫黑撕裂爪痕 + 虚空吸聚）、`精神`（粉紫扭曲波纹 + 幻象重影）。
2. **补齐护盾 / 治疗 / 控制 / 闪避 / 格挡 / 连击 / 穿盾真伤 / DOT 演出**：
   - `护盾`：八方/CQ 风格棱面光盾与破盾晶化爆碎；
   - `治疗`：翠绿暖金上升光带 + 柔和治愈光尘；
   - `连击`：前段利落快斩低顿帧 + 末段放大重击、高顿帧与大号暴击尾跳数字（落实 `ART_DIRECTION.md §5.2` 节奏阶梯）；
   - `穿盾真伤`：高反差紫白穿甲裂隙；
   - `控制`：锁链/冰封/眩晕星环；`闪避/格挡`：利落残影滑步与金铁火花弹反。
3. **场地危险区（`drawFieldHazards`）、集群（`xN`）、Boss 大体型与倒地/溃散精修**：
   - 将 `drawFieldHazards`（火海/冰面/雷域/毒沼等）与 `drawGroundScars` 升格为全彩 HD-2D 质感；
   - 丰富默认 CQ 角色外观基因池（更多发型、披风配色、领巾/肩甲/饰品差异，弥补去掉常驻武器后的辨识度，同时把 Tier 3 非人形怪兽做得更精细生动）。

### P2 · 同步文档与最终合入 `main`
- （若用户同意）微调 `ART_DIRECTION.md §5.2` 中斩杀行的「电影遮幅」字样为「全彩晶化破屏 + 斜向裂空斩痕」，保持规范文档与成品 100% 一致；
- 全场景实机 PNG 审图验收 + 更新单文件手机交互预览台 Artifact；
- 用户确认满意后：**删除本临时文件 `HANDOFF_HD2D_CQ.md`** → 推送最终提交 → 合并 `feat/hd2d-cq-combat` 至 `main`。

---

## 5. 代码核心锚点与避坑速查

### 关键符号落点
- **`theater-workshop/00-shared-atomic-kernel.js`**：
  - `PALETTES.octopath_hd2d`（默认全彩调色盘，含 `hd2d.atmo` 与 `hd2d.standee.heroWood / allySilver / foeObsidian`；`registerPalette` 内置防 `04` 降级保护）
  - `isFullColorPal`、`drawCornerBadge`（全彩八方暗璃金边）、`renderHd2dBg`（5 大群系+室内 4 层烘焙）、`drawHd2dAtmosphere`（柔和光束与微尘 Bokeh）、`drawWeather`、`createStageController`（支持 `opts.resolveHeightPx`）
- **`theater-workshop/01-combat-bundle.js`**：
  - `classifyCqHeroProfile`、`enhanceCqHeroRig`、`drawProcCqRigOverlay`（软接入 `02` 的 `MVU_CHARACTER_RIG_LIB` + `CQPixelEngine`，Tier 1→2→3 路由）
  - `drawHd2dFallbackUnit`（Tier 3 非人形怪兽与无 `02` 兜底）
  - `drawHd2dImpactSpotlight`（无黑边径向暗角）、`drawHd2dShatterSlash`（全彩晶化破屏 + 斜向裂空斩痕）
  - `drawHeavyCarvedToken`（精致四面雕花立牌、1 帧受击闪白、紧凑对称血条）
  - `drawUpperPopoutSkillSlot`（八方暗璃金边招式条，`<430px` 高 `16px` 且命中后提前收起不挡飘字）
  - `renderFrame`（`_fxLayerCv` 独立透明前景层实现严格 7 层合批：背景/立牌 → `02` CQ 角色 → 前景刀光/法术/晶化破屏/像素飘字 → 暗角聚光 → 清晰 HUD）
- **`theater-workshop/05-assembly-wire.js`**：
  - `DEFAULT_PREFS.paletteId = 'octopath_hd2d'`
  - `KIND_ROUTES.combat = { target: 'combat', heightPx: 180, compactHeightPx: 152, breakpointPx: 430 }`

### 已踩过的 3 个关键坑（新对话直接避开）
1. **`02` 引擎 `origin70` 坐标与 `pivot` 约定**：在 `CQPixelEngine` 中，图层的 `(x, y)` 定位的是该图层的 **`pivot` 点**（不是左上角！）。`head_base` 在 `origin70` 的 `(32, 34)` 宽 `12×8`（中心 `x=38`、眉线 `y=35`、眼区 `y=36..38`），`torso` 在 `(31, 42)` 宽 `14×11`（左肩 `33,43`、右手 `43,46`）。给 `cq_headwear` 用 `pivotX:0.5, pivotY:1.0` 时必须把 `(x, y)` 设在 `(38, 35..39)`，否则头饰会悬空！
2. **调色盘立牌材质键名**：是 `pal.hd2d.standee.heroWood` / `allySilver` / `foeObsidian`，**不是** `.hero`。
3. **单文件预览 HTML 全局符号读取**：`00`/`01`/`02`/`05` 的 `MONO_KERNEL`、`COMBAT_MODULE`、`MVU_CHARACTER_RIG_LIB`、`CQPixelEngine` 是顶层 `const` 词法绑定，预览页脚本必须用 `typeof MONO_KERNEL !== 'undefined' ? MONO_KERNEL : window.MONO_KERNEL`，不能只写 `window.MONO_KERNEL`。

### 本地实机导图环境
- 虚拟机已预装 `/usr/bin/google-chrome` 与 Python `playwright`（`chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])`），可直接离屏加载 `00 + 02 + 01 + 05` 导出任意尺寸/招式/关键帧 PNG，无需 `node-canvas`。
