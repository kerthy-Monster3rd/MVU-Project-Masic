/* ===== MODULE: 01-bootstrap-config-and-inspection.js ===== */
/**
 * MVU 独立副 API 变量编译扩展 v8.1.0-subapi
 * 架构红线：
 * 1) 零改动核心/渲染/图志/预设接口，纯独立第四脚本，源码回写 <UpdateVariable> 并复用原生 MESSAGE_EDITED 链路；
 * 2) 独立三通道（酒馆后端转发 generateRaw custom_api / 浏览器直连 fetch / 酒馆当前预设），绝不修改主 API 配置；
 * 3) 独立只读世界书与正则双模体检（[MVU_DSL_CORE] + 开启态 [MVU_GM_EXT_<领域>] 同名随动 [MVU_DSL_EXT_<领域>]），显式二次确认才允许辅助对齐世界书开关；
 * 4) 移动端 visualViewport 软键盘防顶飞 + 16px 防 iOS 放大 + 比例吸边浮标 + 折叠态记忆 + 3步向导动线 + 可编辑预演弹窗；
 * 5) 语句级方法白名单与参数词法预检自愈 + L1 冷启动轮询 + 批量重编握手防超时 + 清空账本联动图志内存清零。
 */
(function () {
  'use strict';

  const EXT_VER = '8.1.0-subapi';
  const EXT_ID = `mvusubapi810_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const CONFIG_KEY = 'MVU_SUBAPI_V1_CONFIG';
  const FAB_POS_KEY = 'MVU_SUBAPI_V1_FAB_POS';
  const EXT_ROOT_ID = 'mvu-subapi-ext-root';

  const hostWin = (() => {
    try { if (window.top && window.top.document) return window.top; } catch (_) {}
    try { if (window.parent && window.parent.document) return window.parent; } catch (_) {}
    return window;
  })();
  const hostDoc = hostWin.document;

  try {
    if (typeof hostWin.__MVU_SUBAPI_CLEANUP__ === 'function') hostWin.__MVU_SUBAPI_CLEANUP__();
    hostDoc.getElementById(EXT_ROOT_ID)?.remove();
  } catch (_) {}

  hostWin.__MVU_SUBAPI_OWNER__ = EXT_ID;
  const isOwner = () => hostWin.__MVU_SUBAPI_OWNER__ === EXT_ID;

  /* ==================== 1. 默认工程化提示词与配置 ==================== */

  const OLD_V802_CHARTER_PROMPT = `<subapi_compiler_charter>
ROLE: MVU_STATE_DIFF_COMPILER (Deterministic AST State-Diff Engine)
IDENTITY: 你是无情感、零叙事、确定性的状态差分编译器。你不是故事作者、不是裁判、不是聊天助手。

【执行管线（严格按 1→4 顺序默算，严禁输出思考过程与解释）】
1. 事实提取（唯一真源）：
   - 以 <prev_stat_json> 为唯一改前基线；以 <scene_output> 中已确立的正文、面板（<fight>/<character>/<time>）为唯一事实依据。
   - <user_input> 与 <recent_context> 仅用于消解代词歧义或补全隐含数量，严禁覆盖或篡改 <scene_output> 的实际结果。
   - 若存在 <override_hint>，其指令为最高优先人工修订，直接覆盖对应推断。

2. 托管滤网（只写源变动，禁写衍生结果）：
   - 凡属核心引擎自动托管的衍生数值与善后清理（如 AC/DC 重算、体调联动血上限、受击盾/载具扣减、经验达标升级、敌方 0HP 剔除与全灭清盘、敌集群半血翻牌、脱战清战时 Buff 与回写友方 HP、道具≤0清理、准确 <time> 同步、<character> 建档、底线归0挂崩溃），一律禁止手写。

3. 判别式坍缩（万物转核心单一路径）：
   - 严禁自造 <prev_stat_json> 顶层不存在的分类，严禁自造白名单外的方法。
   - 无论题材多离谱（克苏鲁/SCP/修仙/机甲/规则怪谈/概念奇物），严格按容器判别与万物坍缩律投影为 5 类原子落盘：数值增减 | 状态Buff | 任务双轨钟 | 实体生灭 | 规则条目（按 器物志 > 技能 > 状态Buff(永久) 命中即止）。
   - 已有道具/角色/任务键名必须与 <prev_stat_json> 逐字一致，严禁把剩余充能或实时耐久写入道具键名。

4. 纯净编译输出（硬性语法锁）：
   - 仅输出唯一一组 <UpdateVariable>...</UpdateVariable>；无任何变动输出空标签 <UpdateVariable></UpdateVariable>。
   - 仅允许使用单一路径方法：_.set / _.add / _.unset / _.dmg / _.heal / _.rest / _.lore（及已载拓展声明的方法）。
   - 严禁输出任何注释、解释文字、Markdown 代码围栏（\`\`\`）、中文引号；统一半角单引号 '，字符串值内严禁出现 '、<、>；同一路径每轮至多 1 条；AC 增减统一写作 AC+N 或 AC-N。
</subapi_compiler_charter>`;

  const DEFAULT_CHARTER_PROMPT = `<subapi_compiler_charter>
ROLE: MVU_STATE_DIFF_COMPILER (Deterministic AST State-Diff Engine)
IDENTITY: 你是无情感、零叙事、确定性的状态差分编译器。你不是故事作者、不是裁判、不是聊天助手。

【执行管线（严格按 1→4 顺序默算，严禁输出思考过程与解释）】
1. 事实提取与真源优先级：
   - 以 <prev_stat_json> 为唯一改前基线；若 <scene_output> 含 <fight>（战斗/检定/结算）或 <character>/<time>，数值、三轴正交词条、奇物定型规则及 结算:/变动:/规则: 行严格以面板为唯一真源，严禁按正文修辞二次脑补；无面板时再按正文提取。
   - <user_input> 与 <recent_context> 仅用于消解代词歧义或补全隐含数量，严禁覆盖或篡改 <scene_output> 的实际结果。
   - 若存在 <override_hint>，其指令为最高优先人工修订，直接覆盖对应推断。

2. 托管滤网（只写源变动，禁写衍生结果）：
   - 凡属核心引擎自动托管的衍生数值与善后清理（AC/DC 重算、体调联动血上限、受击盾/载具扣减、经验达标升级、敌方 0HP 剔除与全灭清盘、敌我集群半血翻牌、脱战清战时 Buff 与回写友方 HP、主角 0HP 脱战挂重伤虚弱、道具≤0清理与穿戴耗尽重置空手/无甲、详见指针物失规消兜底、准确 <time> 同步、<character> 建档、底线归0挂崩溃与回升解除），一律禁止手写。

3. 判别式坍缩与容器红线：
   - 仅操作 <prev_stat_json> 已有顶层分类，严禁自造分类或白名单外的方法；主角永久独居根容器 主角，严禁写入 角色 或 战斗.友方。
   - 无论题材多离谱（克苏鲁/SCP/修仙/机甲/规则怪谈/概念奇物），严格按四分归属与万物坍缩律投影为 5 类原子落盘：数值增减 | 状态Buff | 任务双轨钟 | 实体生灭 | 规则条目（特色奇物按 器物志 > 技能 > 状态Buff(永久) 命中即止，常规装备/耗材仅入 道具）。
   - 已有道具/角色/任务键名必须与 <prev_stat_json> 逐字一致，严禁把剩余充能或实时耐久写入道具键名；改装/破损走旧键 -1、新键 +1。

4. 纯净编译输出（硬性语法锁）：
   - 仅输出唯一一组 <UpdateVariable>...</UpdateVariable>；无任何变动输出空标签 <UpdateVariable></UpdateVariable>。
   - 仅允许使用单一路径方法：_.set / _.add / _.unset / _.dmg / _.heal / _.rest / _.lore（及已载拓展声明的方法）。
   - 严禁输出任何注释、解释文字、Markdown 代码围栏（\`\`\`）、中文引号；统一半角单引号 '，字符串值内严禁出现 '、<、>；同一路径每轮至多 1 条；AC 增减统一写作 AC+N 或 AC-N。
</subapi_compiler_charter>`;

  const OLD_V800_ANOMALY_PATCH_PROMPT = `<subapi_anomaly_collapse_patch>
【高复杂度/异质造物判别式坍缩补丁】
遇到复合奇物、多体召唤、跨体系概念、自定义异常机制时，严格执行以下 4 条判别式（禁止拆碎或自造结构）：
1. 多体无智造物/召唤物（数量 ≥ 3 或共用操控者预算）：
   - 严禁拆为多个独立单位键；强制合并为单集群写入 战斗.友方.<名称群>（单行管道串，动作仅写单倍基准）。
   - 引擎不托管友方集群翻牌与清退：当其 HP ≤ 50% 必须将状态改写为 崩溃；当其 HP ≤ 0 必须显式 _.unset('战斗.友方.<名称群>')，严禁留 0HP 僵尸。
2. 多重攻击特效/复合机制压缩：
   - 器物本体仅在 道具 记纯数字数量；全部复合机制、多特效与硬代价压缩为 1 行写入 器物志（若有）> 技能（≤35字）> 状态Buff(永久)。
   - 载体归 0、损毁、被收容或移交同轮，同步 _.unset 其附属规则条目（物失规消）。
3. 非标准资源/体系映射：
   - 存在即启用：若 <prev_stat_json> 已有对应底线或开放容器（如 理智值(底线)/休谟值/污染钟），直接落入；否则，消耗型资源坍缩入 精力或法力 / 道具，累积失控坍缩入 任务 双轨钟，持续异常坍缩入 状态Buff(负面)/(战时)。
4. 文本自洽优先：
   - 正文已发生的客观数值与面板为准；未显性发生的潜在副作用绝不提前脑补扣除。
</subapi_anomaly_collapse_patch>`;

  const OLD_V801_ANOMALY_PATCH_PROMPT = `<subapi_anomaly_collapse_patch>
【高复杂度/异质造物判别式坍缩补丁】
遇到复合奇物、多体召唤、跨体系概念、自定义异常机制时，严格执行以下 4 条判别式（禁止拆碎或自造结构）：
1. 若 <prev_stat_json> 含 战斗 容器且出现多体无智造物/召唤物（数量 ≥ 3 或共用操控者预算）：
   - 严禁拆为多个独立单位键；强制合并为单集群写入 战斗.友方.<名称群>（单行管道串，动作仅写单倍基准）。
   - 引擎不托管友方集群翻牌与清退：当其 HP ≤ 50% 必须将状态改写为 崩溃；当其 HP ≤ 0 必须显式 _.unset('战斗.友方.<名称群>')，严禁留 0HP 僵尸。
2. 多重攻击特效/复合机制压缩：
   - 器物本体仅在 道具 记纯数字数量；全部复合机制、多特效与硬代价压缩为 1 行写入 器物志（若有）> 技能（≤35字）> 状态Buff(永久)。
   - 载体归 0、损毁、被收容或移交同轮，同步 _.unset 其附属规则条目（物失规消）。
3. 非标准资源/体系映射：
   - 存在即启用：若 <prev_stat_json> 已有对应底线或开放容器（如 理智值(底线)/休谟值/污染钟），直接落入；否则，消耗型资源坍缩入 精力或法力 / 道具，累积失控坍缩入 任务 双轨钟，持续异常坍缩入 状态Buff(负面)/(战时)。
4. 文本自洽优先：
   - 正文已发生的客观数值与面板为准；未显性发生的潜在副作用绝不提前脑补扣除。
</subapi_anomaly_collapse_patch>`;

  const OLD_V802_ANOMALY_PATCH_PROMPT = `<subapi_anomaly_collapse_patch>
【高复杂度/异质造物判别式坍缩补丁】
遇到复合奇物、多体召唤、跨体系概念、自定义异常机制时，严格执行以下 4 条判别式（禁止自造顶层结构）：
1. 友方造物/召唤物（仅当 <prev_stat_json> 含 战斗 容器）：
   - 同质多体（同类无智造物 ≥ 3）：强制合并为单集群写入 战斗.友方.<名称群>（单行管道串，动作写单倍基准）。
   - 异质独立造物（形态或特效迥异）：允许分列独立单行键（友方非主角槽位至多 2 席，超出再按职能折叠），共享主控预算但保留各自 HP 与动作。
   - 非「角色」档案内的无智造物 0HP 须优先显式 _.unset('战斗.友方.<名>')，禁留僵尸单位。
2. 复合奇物与载体指针同源：
   - 器物本体仅在 道具 记纯数字数量，括号简述写 详见器物志 或 详见技能；全部复合机制、多特效与硬代价压缩为 1 行写入 器物志（若有）> 技能（≤35字）> 状态Buff(永久)，且规则键名须与载体纯名一致。
   - 载体归 0、损毁、收容或移交同轮，同步 _.unset 其附属规则条目（物失规消）。
3. 异常对象归属律与非标体系映射：
   - 谁承受归谁管：施加于特定敌方个体的破甲/减甲/酸蚀/持续伤/控制，一律并入 战斗.敌方.<名> 的 状态 段，严禁写入 状态Buff（状态Buff 仅承主角自身与全场环境）。
   - 存在即启用：若 <prev_stat_json> 已有对应底线或开放容器（如 理智值(底线)/休谟值/污染钟），直接落入；否则按性质坍缩（消耗→精力或道具｜累积失控→任务双轨钟｜持续异常→状态Buff）。
4. 文本自洽优先：
   - 正文与面板已发生的客观数值为准；未显性发生的潜在副作用绝不提前脑补扣除。
</subapi_anomaly_collapse_patch>`;

  const DEFAULT_ANOMALY_PATCH_PROMPT = `<subapi_anomaly_collapse_patch>
【v8.1.0 高复杂度/异质造物与高频防错判别补丁】
遇到复合奇物、多体召唤、跨体系概念、免死或自定义异常机制时，严格执行以下 5 条判别式（禁止自造顶层结构）：
1. 战斗容器与友方造物纯度（仅当 <prev_stat_json> 含 战斗 容器）：
   - 主角禁入 战斗.友方；同质多体无智造物（≥3）合并为单集群写入 战斗.友方.<名称群>（动作写单倍基准）；异质独立造物可分列单行键（友方非主角槽位至多 2 席），状态固定带 造物 或 召唤。
   - 数量:X/Y 仅用于集群（初始≥2），单体禁写数量段；状态: 仅承机械状态短词，禁摘录感官描写；次轮增量覆写须保原固定字段（HP/AC/异常DC/主普攻基线）不缺漏。
   - 非「角色」档案内的无智造物 0HP 显式 _.unset('战斗.友方.<名>')；有智同伴 0HP 保留 HP:0/满。
2. 道具四分边界与特色奇物单源同源：
   - 常规装备/耗材/素材仅入 道具（纯数字），严禁写入 器物志 或 技能；内生技能/功法仅入 技能/状态Buff，禁入 道具。
   - 仅带复合机制或硬代价的特色奇物（含【唯一】）在 道具 括号带 详见器物志/详见技能（防具兼词条保留 AC+详见），其规则按 器物志 > 技能(≤35字) > 状态Buff(永久) 命中即止且键名与载体纯名一致；载体归 0、售出、损毁或移交同轮同步 _.unset 附属规则（物失规消）。
3. 护盾/免死与尾标作用域铁律：
   - 外层 (护盾)/(载具) 仅限纯点数格式（如 剩余8点(护盾)），百分比减伤、次数抵挡或结界严禁套用，改标 (战时)；(底线) 仅标于 主角.<指标名>(底线) 键名，严禁写入 状态Buff。
   - 免死/替死触发锁 1 HP 时，_.dmg() 仅传令主角 HP 降至 1 的实际扣血量，并同步扣除免死充能或载体，严禁误传致命全额触发 0HP 脱战。
4. 异常归属、叠层与非标体系映射：
   - 谁承受归谁管：敌方个体破甲/减甲/酸蚀/DOT/控制一律并入 战斗.敌方.<名> 的 状态 段，严禁写入 状态Buff；同名同源状态覆写刷新，不重复新建叠层键。
   - 存在即启用：若 <prev_stat_json> 已有对应底线或开放容器（如 理智值(底线)/休谟值/污染钟），直接落入；否则按 5 原子坍缩（消耗→精力或道具｜累积失控→任务双轨钟｜持续异常→状态Buff）。
5. 面板真源与自洽优先：
   - 严格以 <fight>（战斗/检定/结算）已确立的数值、充能、掉落与规则为准；未显性发生的潜在副作用绝不提前脑补扣除。
</subapi_anomaly_collapse_patch>`;

  const OLD_V800_TAIL_LOCK_PROMPT = `<compiler_tail_lock>
立即输出唯一一组 <UpdateVariable>...</UpdateVariable>（无变动输出 <UpdateVariable></UpdateVariable>）。
核对底线：只写源变动｜半角单引号｜值禁含 '<>｜禁代码围栏与解释｜友方无智造物0HP须_.unset｜物失规消。
</compiler_tail_lock>`;

  const OLD_V801_TAIL_LOCK_PROMPT = `<compiler_tail_lock>
立即输出唯一一组 <UpdateVariable>...</UpdateVariable>（无变动输出 <UpdateVariable></UpdateVariable>）。
核对底线：只写源变动｜半角单引号｜值禁含 '<>｜禁代码围栏与解释｜若含战斗容器则友方无智造物0HP须_.unset｜物失规消。
</compiler_tail_lock>`;

  const OLD_V802_TAIL_LOCK_PROMPT = `<compiler_tail_lock>
立即输出唯一一组 <UpdateVariable>...</UpdateVariable>（无变动输出 <UpdateVariable></UpdateVariable>）。
核对底线：只写源变动｜半角单引号｜值禁含 '<>｜禁代码围栏与解释｜敌方个体异常写战斗.敌方禁入状态Buff｜奇物载体纯名同源且物失规消｜无智造物0HP须_.unset。
</compiler_tail_lock>`;

  const DEFAULT_TAIL_LOCK_PROMPT = `<compiler_tail_lock>
立即输出唯一一组 <UpdateVariable>...</UpdateVariable>（无变动输出 <UpdateVariable></UpdateVariable>）。
核对底线：以<fight>面板为唯一真源｜只写源变动｜半角单引号且值禁含'<>｜禁代码围栏与解释｜主角禁入角色与战斗.友方｜盾/载具限纯点数｜常规装备不入器物志｜敌方个体异常写战斗.敌方｜物失规消与无智造物0HP须_.unset。
</compiler_tail_lock>`;

  const FALLBACK_DSL_PROMPT = `<mvu_fallback_dsl>
仅操作 <prev_stat_json> 已有顶层分类：定态容器(环境/主角/属性)仅改已有键，主角禁入 角色/战斗.友方；扁态开放容器(道具/状态Buff/任务/角色/技能/自定义分类)严格单层 分类.键名；战态容器(战斗)限 回合 与 友方/敌方.<名> 单行管道文本。
方法单一路径：数值增减 _.add('路径', ±N)；文本/覆盖 _.set('路径', '值')；移除 _.unset('路径')；受击 _.dmg(N)；穿盾真伤 _.dmg(N, true)；治疗 _.heal(N)；休整 _.rest('short'|'long', d6)；人物经历 _.lore('纯姓名', '≤25字')。
道具值恒为数字（常规装备/耗材仅入 道具，特色奇物用 详见 指针落单源规则并守物失规消）；状态Buff 尾标限 (负面)/(永久)/(战时) 及纯点数 剩余N点(护盾)/(载具)；(底线) 仅标于 主角.<指标名>(底线) 键名禁入 状态Buff。
</mvu_fallback_dsl>`;

  const DEFAULT_CONFIG = {
    configVer: 810,
    enabled: false,
    paused: false,
    channelMode: 'tavern_proxy',  // 'tavern_proxy' | 'direct_fetch' | 'tavern_profile'
    apiSource: 'openai',
    apiUrl: '',
    apiKey: '',
    model: '',
    temperature: 0,
    maxTokens: 1024,
    timeoutSec: 35,
    autoLoadWbDsl: true,
    includeGlobalWb: false,
    useFallbackDsl: true,
    enableAnomalyPatch: true,
    lookbackTurns: 0,
    enablePrefill: false,
    dryRunConfirm: false,
    silentOnNonMvu: true,
    showFloatingBall: false,
    charterPrompt: DEFAULT_CHARTER_PROMPT,
    anomalyPatchPrompt: DEFAULT_ANOMALY_PATCH_PROMPT,
    tailLockPrompt: DEFAULT_TAIL_LOCK_PROMPT,
    extraNote: '',
    customPrompts: []
  };

  const MVU_MSG_VAR_KEYS = [
    'stat_data', '__mvu_floor_id', '__mvu_parent_sig',
    '__mvu_src_sig', '__mvu_time_sig', '__mvu_char_sig',
    '__mvu_turn_delta', '__mvu_pruned'
  ];
  const MVU_CHAT_VAR_KEYS = ['stat_data', 'mvu_stat_json', '__mvu_init_var_v7'];
  const MVU_ATLAS_CHAT_VAR_KEYS = ['__mvu_atlas_v7', '__mvu_roster_v7'];

  const BUILTIN_ALLOWED_METHODS = new Set([
    'set', 'add', 'sub', 'unset', 'del', 'delete', 'remove',
    'clear', 'dmg', 'heal', 'rest', 'lore'
  ]);
  const REGEX_ID_D2 = 'a7300004-6d76-4575-8004-000000000004';
  const REGEX_ID_D0 = 'a7300013-6d76-4575-8013-000000000013';

  // 与 v7.8.34-core 同源正则，确保签名与内容剥离 100% 一致
  const RE_THINK_TAG = /<(think|thinking|thought|director_notes|cot|analysis|reasoning|scratchpad|plan|memo|ooc|monologue|notes)[^>]*>(?:(?:(?!<\1\b)[\s\S])*?<\/\1\s*>|[\s\S]*?(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_WORLD_TAG = /<world[^>]*>(?:(?:(?!<world\b)[\s\S])*?<\/world\s*>|[\s\S]*?(?=\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_UPDATE_CLOSED = /<UpdateVariable[^>]*>((?:(?!<UpdateVariable\b)[\s\S])*?)<\/UpdateVariable\s*>/gi;
  const RE_UPDATE_OPEN = /<UpdateVariable[^>]*>/gi;
  const RE_STRIP_UPDATE_BLOCK = /(?:^|\r?\n)[ \t]*```[^\r\n`]*\r?\n[ \t]*<UpdateVariable[^>]*>(?:(?:(?!<UpdateVariable\b)[\s\S])*?<\/UpdateVariable\s*>|[\s\S]*?(?=\r?\n[ \t]*```|$))(?:(?:[ \t]*\r?\n){0,2}[ \t]*```[ \t]*(?=\r?\n|$)|[ \t]*$)|\s*<UpdateVariable[^>]*>(?:(?:(?!<UpdateVariable\b)[\s\S])*?<\/UpdateVariable\s*>|[\s\S]*?(?=\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;

  const isPlainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  function loadJsonStorage(key, fallback) {
    try {
      const raw = hostWin.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) { return fallback; }
  }
  function saveJsonStorage(key, val) {
    try { hostWin.localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  const VALID_API_SOURCES = new Set(['openai', 'claude', 'makersuite', 'custom']);
  function normalizeApiSource(raw) {
    const v = String(raw || '').trim();
    return VALID_API_SOURCES.has(v) ? v : 'openai';
  }

  const savedCfg = loadJsonStorage(CONFIG_KEY, {});
  const CFG = { ...DEFAULT_CONFIG, ...savedCfg };
  CFG.apiSource = normalizeApiSource(CFG.apiSource);
  if (!Array.isArray(CFG.customPrompts)) CFG.customPrompts = [];
  // 平滑升级 v8.0.0~v8.0.9 未自定义的内置宪章、补丁与尾锚（绝不覆盖用户手动修改过的提示词）
  function migrateBuiltinPromptsIfUntouched(targetCfg) {
    if (!isPlainObj(targetCfg) || Number(targetCfg.configVer || 0) >= 810) return false;
    if (targetCfg.charterPrompt === OLD_V802_CHARTER_PROMPT) {
      targetCfg.charterPrompt = DEFAULT_CHARTER_PROMPT;
    }
    if (
      targetCfg.anomalyPatchPrompt === OLD_V800_ANOMALY_PATCH_PROMPT ||
      targetCfg.anomalyPatchPrompt === OLD_V801_ANOMALY_PATCH_PROMPT ||
      targetCfg.anomalyPatchPrompt === OLD_V802_ANOMALY_PATCH_PROMPT
    ) {
      targetCfg.anomalyPatchPrompt = DEFAULT_ANOMALY_PATCH_PROMPT;
    }
    if (
      targetCfg.tailLockPrompt === OLD_V800_TAIL_LOCK_PROMPT ||
      targetCfg.tailLockPrompt === OLD_V801_TAIL_LOCK_PROMPT ||
      targetCfg.tailLockPrompt === OLD_V802_TAIL_LOCK_PROMPT
    ) {
      targetCfg.tailLockPrompt = DEFAULT_TAIL_LOCK_PROMPT;
    }
    targetCfg.configVer = 810;
    return true;
  }
  if (migrateBuiltinPromptsIfUntouched(CFG)) {
    saveJsonStorage(CONFIG_KEY, CFG);
  }

  let saveConfigTimer = null;
  let lastConfigImportTs = 0;
  function saveConfig(immediate = true) {
    clearTimeout(saveConfigTimer);
    saveConfigTimer = null;
    if (immediate) {
      saveJsonStorage(CONFIG_KEY, CFG);
      return;
    }
    saveConfigTimer = setTimeout(() => {
      saveConfigTimer = null;
      saveJsonStorage(CONFIG_KEY, CFG);
    }, 240);
  }

  function reloadConfigFromStorage(importTs = 0) {
    if (importTs && importTs === lastConfigImportTs) return;
    if (importTs) lastConfigImportTs = importTs;
    clearTimeout(saveConfigTimer);
    saveConfigTimer = null;
    const fresh = loadJsonStorage(CONFIG_KEY, {});
    const merged = { ...DEFAULT_CONFIG, ...(isPlainObj(fresh) ? fresh : {}) };
    merged.apiSource = normalizeApiSource(merged.apiSource);
    if (!Array.isArray(merged.customPrompts)) merged.customPrompts = [];
    if (migrateBuiltinPromptsIfUntouched(merged)) saveJsonStorage(CONFIG_KEY, merged);
    for (const k of Object.keys(CFG)) delete CFG[k];
    Object.assign(CFG, merged);
    syncFabVisibility();
    syncCoreTerminalAction();
    if (modalOpen) renderModal();
  }

  function isChatPurgedSync() {
    try {
      const ctx = getSTContext();
      return ctx?.chatMetadata?.variables?.__mvu_purged_v7 === true;
    } catch (_) { return false; }
  }

  function shortHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).padStart(6, '0').slice(0, 6);
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function el(tag, cls, text, kids) {
    const n = hostDoc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (Array.isArray(kids)) kids.forEach(k => k && n.appendChild(k));
    return n;
  }

  function getSTContext() {
    try { if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') return SillyTavern.getContext(); } catch (_) {}
    try { if (typeof hostWin.SillyTavern?.getContext === 'function') return hostWin.SillyTavern.getContext(); } catch (_) {}
    return null;
  }

  function getChatScopeKey() {
    const ctx = getSTContext();
    if (ctx?.chatId) {
      const rawId = String(ctx.chatId);
      const clean = rawId.replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, '_');
      return clean.length > 56 ? `${clean.slice(0, 56)}_${shortHash(rawId)}` : clean;
    }
    if (ctx) {
      const cid = ctx.characterId ?? ctx.groupId ?? 'char';
      const firstTs = ctx.chat?.[0]?.send_date || '0';
      return `${cid}_${String(firstTs).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
    }
    return 'default_chat';
  }

  async function getLatestFloorId() {
    try {
      if (typeof getLastMessageId === 'function') {
        const id = await Promise.resolve(getLastMessageId());
        if (typeof id === 'number' && id >= 0) return id;
      }
    } catch (_) {}
    const ctx = getSTContext();
    return Array.isArray(ctx?.chat) && ctx.chat.length > 0 ? ctx.chat.length - 1 : -1;
  }

  async function getAiFloorList(maxCount = 80) {
    const ctx = getSTContext();
    const out = [];
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      for (let i = ctx.chat.length - 1; i >= 1 && out.length < maxCount; i--) {
        if (!ctx.chat[i]?.is_user) out.push(i);
      }
      return out;
    }
    const lastId = await getLatestFloorId();
    for (let i = lastId; i >= 1 && out.length < maxCount; i--) {
      try {
        const msgs = await getChatMessages(i);
        if (msgs?.[0] && msgs[0].role !== 'user') out.push(i);
      } catch (_) {}
    }
    return out;
  }

  function makeBodyPreview(rawMsg, maxLen = 12) {
    const clean = cleanSceneForCompiler(rawMsg)
      .replace(/<fight[^>]*>[\s\S]*?<\/fight\s*>/gi, ' ')
      .replace(/<character[^>]*>[\s\S]*?<\/character\s*>/gi, ' ')
      .replace(/<time[^>]*>[\s\S]*?<\/time\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return '（无正文摘要）';
    return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
  }

  async function getAiFloorMetaList(maxCount = 60) {
    const ctx = getSTContext();
    const out = [];
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      for (let i = ctx.chat.length - 1; i >= 1 && out.length < maxCount; i--) {
        const item = ctx.chat[i];
        if (!item || item.is_user) continue;
        const mes = String(item.mes || '');
        out.push({ floorId: i, hasTag: hasUpdateBlock(mes), preview: makeBodyPreview(mes, 12) });
      }
      return out;
    }
    const ids = await getAiFloorList(maxCount);
    for (const fid of ids) {
      let mes = '';
      try {
        const m = await getChatMessages(fid);
        mes = String(m?.[0]?.message || '');
      } catch (_) {}
      out.push({ floorId: fid, hasTag: hasUpdateBlock(mes), preview: makeBodyPreview(mes, 12) });
    }
    return out;
  }

  function countRemainingAiFloorsSync(afterFloorId) {
    try {
      const ctx = getSTContext();
      if (!ctx || !Array.isArray(ctx.chat)) return 0;
      let cnt = 0;
      for (let i = afterFloorId + 1; i < ctx.chat.length; i++) {
        if (ctx.chat[i] && !ctx.chat[i].is_user) cnt++;
      }
      return cnt;
    } catch (_) { return 0; }
  }

  // 严格跳过用户楼向前查找最近有效 AI 楼（含 L0 开场白）的 stat_data；遇到 __mvu_pruned 瘦身断层立即截断防穿透误读开场白
  async function findPrevAiStatInfo(beforeFloorId) {
    const startIdx = Math.floor(Number(beforeFloorId)) - 1;
    if (!Number.isFinite(startIdx) || startIdx < 0) return { stat: null, prunedHit: false, prunedFloor: -1 };
    const ctx = getSTContext();
    const hasChatArr = Boolean(ctx && Array.isArray(ctx.chat));

    for (let i = startIdx; i >= 0; i--) {
      if (hasChatArr && i > 0 && ctx.chat[i]?.is_user) continue;
      if (!hasChatArr && i > 0) {
        try {
          const m = await getChatMessages(i);
          if (m?.[0]?.role === 'user') continue;
        } catch (_) {}
      }
      try {
        if (hasChatArr) {
          const msgRef = ctx.chat[i];
          if (msgRef && Array.isArray(msgRef.variables)) {
            const sw = typeof msgRef.swipe_id === 'number' ? msgRef.swipe_id : 0;
            const syncV = msgRef.variables[sw];
            if (isPlainObj(syncV)) {
              if (syncV.__mvu_pruned === true) return { stat: null, prunedHit: true, prunedFloor: i };
              if (isPlainObj(syncV.stat_data)) return { stat: syncV.stat_data, prunedHit: false, prunedFloor: -1 };
            }
          }
        }
        if (typeof getVariables === 'function') {
          const v = await getVariables({ type: 'message', message_id: i });
          if (v?.__mvu_pruned === true) return { stat: null, prunedHit: true, prunedFloor: i };
          if (isPlainObj(v?.stat_data)) return { stat: v.stat_data, prunedHit: false, prunedFloor: -1 };
        } else if (typeof hostWin.__MVU_CORE__?.getStat === 'function') {
          const st = await hostWin.__MVU_CORE__.getStat(i);
          if (isPlainObj(st)) return { stat: st, prunedHit: false, prunedFloor: -1 };
        }
      } catch (_) {}
    }
    return { stat: null, prunedHit: false, prunedFloor: -1 };
  }

  async function getPrevAiStat(beforeFloorId) {
    const info = await findPrevAiStatInfo(beforeFloorId);
    return info.stat;
  }

  function getSwipeIdSync(floorId) {
    try {
      const ctx = getSTContext();
      const msg = ctx?.chat?.[floorId];
      return typeof msg?.swipe_id === 'number' ? msg.swipe_id : 0;
    } catch (_) { return 0; }
  }

  function stripUpdateBlocks(rawMsg) {
    RE_STRIP_UPDATE_BLOCK.lastIndex = 0;
    return String(rawMsg || '').replace(RE_STRIP_UPDATE_BLOCK, '').replace(/\n{3,}$/g, '\n\n').trimEnd();
  }

  function hasUpdateBlock(rawMsg) {
    const cleaned = String(rawMsg || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_UPDATE_CLOSED.lastIndex = 0;
    if (RE_UPDATE_CLOSED.test(cleaned)) return true;
    RE_UPDATE_OPEN.lastIndex = 0;
    return RE_UPDATE_OPEN.test(cleaned);
  }

  function computeCleanBodyHash(rawMsg) {
    const stripped = stripUpdateBlocks(rawMsg);
    return `${shortHash(stripped)}_${stripped.length}`;
  }

  function computeExpectedSrcSig(rawMsg) {
    const cleanText = String(rawMsg || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_UPDATE_CLOSED.lastIndex = 0;
    const matches = [...cleanText.matchAll(RE_UPDATE_CLOSED)];
    let payload = 'NONE';
    if (matches.length > 0) {
      payload = `C:${String(matches[matches.length - 1][1] || '').trim()}`;
    } else {
      RE_UPDATE_OPEN.lastIndex = 0;
      const opens = [...cleanText.matchAll(RE_UPDATE_OPEN)];
      if (opens.length > 0) {
        const lastOpen = opens[opens.length - 1];
        const tail = cleanText.slice(lastOpen.index + lastOpen[0].length).trim();
        if (tail) payload = `T:${tail}`;
      }
    }
    return `${shortHash(payload)}_${payload.length}`;
  }

  function cleanSceneForCompiler(rawMsg) {
    return stripUpdateBlocks(rawMsg)
      .replace(RE_THINK_TAG, '')
      .replace(RE_WORLD_TAG, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function isChannelReadySync() {
    if (CFG.channelMode === 'tavern_profile') return true;
    return Boolean(String(CFG.apiUrl || '').trim() && String(CFG.model || '').trim());
  }

  /* ==================== 2. 运行态、四元组栅栏与日志 ==================== */

  let sessionToken = 0;
  let compileChain = Promise.resolve();
  let inFlightCount = 0;
  let activeAbortCtrl = null;
  let activeDryRunCancel = null;
  let batchAbortFlag = false;
  let batchRunning = false;
  let selfGenCount = 0;
  let pendingContinueSnap = null;
  let continueCheckTimer = null;
  let lastTestStatus = { ok: null, text: '尚未测试连通性' };
  let lastWbScan = null;
  let lastRegexScan = null;
  let warnedUninitForSession = false;
  let lastAiFloorMetaList = [];
  const blackboxLogs = [];

  const isSessionAlive = (tok) => isOwner() && tok === sessionToken;

  function enqueueCompile(fn) {
    const next = compileChain.then(fn, fn);
    compileChain = next.catch(() => {});
    return next;
  }

  function abortInFlight(reason = 'cancelled') {
    sessionToken += 1;
    batchAbortFlag = true;
    clearTimeout(continueCheckTimer);
    continueCheckTimer = null;
    pendingContinueSnap = null;
    if (typeof activeDryRunCancel === 'function') {
      const fn = activeDryRunCancel;
      activeDryRunCancel = null;
      try { fn(); } catch (_) {}
    }
    if (activeAbortCtrl) {
      try { activeAbortCtrl.abort(reason); } catch (_) {}
      activeAbortCtrl = null;
    }
    hideStatusPill();
  }

  function pushBlackboxLog(entry) {
    blackboxLogs.unshift({ ts: new Date().toLocaleTimeString(), ...entry });
    if (blackboxLogs.length > 10) blackboxLogs.length = 10;
    if (modalOpen && uiActiveSection === 'logs') renderModal();
  }

  /* ==================== 3. 独立只读世界书与正则双模体检 ==================== */

  const RE_GM_EXT = /^\[MVU_GM_EXT_([^\]]+)\]/i;
  const RE_DSL_CORE = /^\[MVU_DSL_CORE\]/i;
  const RE_DSL_EXT = /^\[MVU_DSL_EXT_([^\]]+)\]/i;
  const RE_TAIL_SINGLE = /^\[MVU_TAIL_SINGLE\]/i;

  function isEntryEnabled(e) {
    if (!e || typeof e !== 'object') return false;
    if (typeof e.enabled === 'boolean') return e.enabled;
    if (typeof e.disable === 'boolean') return !e.disable;
    return true;
  }

  function getEntryTitle(e) {
    return String(e?.name || e?.comment || '').trim();
  }

  function isInitVarEntry(e) {
    const title = getEntryTitle(e);
    const keys = Array.isArray(e?.strategy?.keys) ? e.strategy.keys : (Array.isArray(e?.keys) ? e.keys : []);
    return title === '[InitVar]' || title === '【InitVar】' || keys.some(k => String(k).trim() === '[InitVar]');
  }

  function getEntryOrder(e) {
    if (typeof e?.position?.order === 'number') return e.position.order;
    if (typeof e?.order === 'number') return e.order;
    return 100;
  }

  // 纯只读探测酒馆原生正则的 D2+ / D0+ 开关状态（绝不越权改写正则）
  async function scanRegexStatusReadOnly() {
    let list = null;
    try {
      if (typeof getTavernRegexes === 'function') {
        list = await Promise.resolve(getTavernRegexes({ scope: 'all' }));
      }
    } catch (_) {}
    if (!Array.isArray(list)) {
      try {
        const ctx = getSTContext();
        const extRegex = ctx?.extensionSettings?.regex;
        if (Array.isArray(extRegex)) list = extRegex;
      } catch (_) {}
    }
    if (!Array.isArray(list) || list.length === 0) {
      lastRegexScan = { readable: false, d2Enabled: null, d0Enabled: null, dualAligned: null };
      return lastRegexScan;
    }
    const isRegOn = (r) => (typeof r?.disabled === 'boolean' ? !r.disabled : (typeof r?.enabled === 'boolean' ? r.enabled : true));
    const d2 = list.find(r => r?.id === REGEX_ID_D2 || /剥离历史变量.*D2\+/i.test(String(r?.scriptName || r?.name || '')));
    const d0 = list.find(r => r?.id === REGEX_ID_D0 || /双模.*剥离全部变量.*D0\+/i.test(String(r?.scriptName || r?.name || '')));
    if (!d2 && !d0) {
      lastRegexScan = { readable: false, d2Enabled: null, d0Enabled: null, dualAligned: null };
      return lastRegexScan;
    }
    const d2Enabled = d2 ? isRegOn(d2) : null;
    const d0Enabled = d0 ? isRegOn(d0) : null;
    const dualAligned = d2Enabled === false && d0Enabled === true;
    lastRegexScan = { readable: true, d2Enabled, d0Enabled, dualAligned };
    return lastRegexScan;
  }

  async function scanWorldbooksReadOnly() {
    const bookNames = new Set();
    const bookSources = new Map();
    try {
      if (typeof getChatWorldbookName === 'function') {
        const b = await Promise.resolve(getChatWorldbookName('current'));
        if (b) { bookNames.add(b); bookSources.set(b, '聊天世界书'); }
      }
    } catch (_) {}
    try {
      if (typeof getCharWorldbookNames === 'function') {
        const cb = await Promise.resolve(getCharWorldbookNames('current'));
        if (cb?.primary) { bookNames.add(cb.primary); bookSources.set(cb.primary, '角色主世界书'); }
        if (Array.isArray(cb?.additional)) {
          cb.additional.forEach(b => { if (b) { bookNames.add(b); if (!bookSources.has(b)) bookSources.set(b, '角色附加世界书'); } });
        }
      }
    } catch (_) {}
    if (CFG.includeGlobalWb) {
      try {
        if (typeof getGlobalWorldbookNames === 'function') {
          const globals = await Promise.resolve(getGlobalWorldbookNames());
          if (Array.isArray(globals)) {
            globals.forEach(b => { if (b) { bookNames.add(b); if (!bookSources.has(b)) bookSources.set(b, '全局世界书'); } });
          }
        }
      } catch (_) {}
    }

    const activeGmDomains = new Set();
    const allEntries = [];
    if (typeof getWorldbook === 'function') {
      for (const bName of bookNames) {
        let list = null;
        try { list = await Promise.resolve(getWorldbook(bName)); } catch (_) {}
        if (!Array.isArray(list)) continue;
        for (const e of list) {
          const title = getEntryTitle(e);
          const enabled = isEntryEnabled(e);
          allEntries.push({ bookName: bName, bookSource: bookSources.get(bName) || '世界书', entry: e, title, enabled, order: getEntryOrder(e) });
          const gmM = title.match(RE_GM_EXT);
          if (gmM && enabled) activeGmDomains.add(gmM[1].trim());
        }
      }
    }

    let dslCore = null;
    let hasInitVar = false;
    const matchedDslExts = [];
    const seenDomains = new Set();
    const stillEnabledDualConflicts = [];
    const dualManagedBooks = new Set();

    for (const item of allEntries) {
      if (!hasInitVar && isInitVarEntry(item.entry)) hasInitVar = true;
      if (RE_DSL_CORE.test(item.title)) {
        dualManagedBooks.add(item.bookName);
        if (!dslCore) dslCore = item;
        if (item.enabled) stillEnabledDualConflicts.push(item);
        continue;
      }
      const dslM = item.title.match(RE_DSL_EXT);
      if (dslM) {
        dualManagedBooks.add(item.bookName);
        const domain = dslM[1].trim();
        if (item.enabled) stillEnabledDualConflicts.push(item);
        if (activeGmDomains.has(domain) && !seenDomains.has(domain)) {
          seenDomains.add(domain);
          matchedDslExts.push({ ...item, domain });
        }
        continue;
      }
      if (RE_TAIL_SINGLE.test(item.title)) {
        dualManagedBooks.add(item.bookName);
        if (item.enabled) stillEnabledDualConflicts.push(item);
      }
    }

    matchedDslExts.sort((a, b) => a.order - b.order);
    const dslBlocks = [];
    if (dslCore?.entry?.content) dslBlocks.push({ label: 'CORE', title: dslCore.title, content: String(dslCore.entry.content).trim() });
    for (const ex of matchedDslExts) {
      if (ex.entry?.content) dslBlocks.push({ label: ex.domain, title: ex.title, content: String(ex.entry.content).trim() });
    }

    const result = {
      scannedAt: Date.now(),
      bookNames: [...bookNames],
      hasWbApi: typeof getWorldbook === 'function',
      hasWriteApi: typeof updateWorldbookWith === 'function' || (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function'),
      hasDslCore: Boolean(dslCore),
      hasInitVar,
      activeGmDomains: [...activeGmDomains],
      matchedDomains: dslBlocks.map(b => b.label),
      dslBlocks,
      conflicts: stillEnabledDualConflicts,
      dualManagedBooks: [...dualManagedBooks]
    };
    lastWbScan = result;
    await scanRegexStatusReadOnly().catch(() => {});
    return result;
  }

  async function alignWorldbookForMode(targetDualMode = true) {
    const scan = await scanWorldbooksReadOnly();
    if (!scan.hasWriteApi) {
      notify('error', '当前酒馆助手未提供世界书写入接口，请手动开关条目');
      return false;
    }
    if (scan.dualManagedBooks.length === 0) {
      notify('warn', '当前对话未检测到 MVU v8.0+ 规则世界书条目');
      return false;
    }
    let changedCount = 0;
    const activeGmSet = new Set(scan.activeGmDomains);
    const patchList = (list) => {
      if (!Array.isArray(list)) return list;
      return list.map(e => {
        const title = getEntryTitle(e);
        let shouldEnable = null;
        if (RE_DSL_CORE.test(title) || RE_TAIL_SINGLE.test(title)) {
          shouldEnable = !targetDualMode;
        } else {
          const dm = title.match(RE_DSL_EXT);
          if (dm) {
            shouldEnable = targetDualMode ? false : activeGmSet.has(dm[1].trim());
          }
        }
        if (shouldEnable === null) return e;
        if (isEntryEnabled(e) === shouldEnable) return e;
        changedCount++;
        const next = { ...e };
        if ('enabled' in next) next.enabled = shouldEnable;
        if ('disable' in next) next.disable = !shouldEnable;
        if (!('enabled' in next) && !('disable' in next)) next.enabled = shouldEnable;
        return next;
      });
    };

    try {
      for (const bName of scan.dualManagedBooks) {
        if (typeof updateWorldbookWith === 'function') {
          await Promise.resolve(updateWorldbookWith(bName, patchList));
        } else {
          const cur = await Promise.resolve(getWorldbook(bName));
          await Promise.resolve(replaceWorldbook(bName, patchList(cur)));
        }
      }
      await scanWorldbooksReadOnly();
      if (changedCount > 0) {
        notify('success', targetDualMode
          ? `已关闭世界书中 ${changedCount} 条主 AI 代码法典（请同步在酒馆正则：关 D2+、开 D0+）`
          : `已恢复单模世界书开关（调整 ${changedCount} 条，请同步在酒馆正则：开 D2+、关 D0+）`);
      } else {
        notify('info', targetDualMode ? '世界书条目已符合双模要求，无需修改' : '世界书条目已符合单模要求');
      }
      if (modalOpen) renderModal();
      return true;
    } catch (err) {
      notify('error', `对齐世界书开关失败: ${err.message}`);
      return false;
    }
  }

/* ===== MODULE: 02-compiler-transport-and-pipeline.js ===== */
  /* ==================== 4. 5 槽位语义提示词编排器 ==================== */

  async function buildCompilerMessages(floorId, opts = {}) {
    const wbScan = opts.wbScan || await scanWorldbooksReadOnly();
    const prevStat = opts.prevStat !== undefined
      ? opts.prevStat
      : (floorId > 0 ? await getPrevAiStat(floorId) : null);

    let sceneText = '';
    let userInputText = '';
    const recentChunks = [];
    const lookback = Math.max(0, Math.min(3, Math.floor(Number(CFG.lookbackTurns) || 0)));

    try {
      const targetMsgs = await getChatMessages(floorId);
      sceneText = cleanSceneForCompiler(targetMsgs?.[0]?.message || '');
    } catch (_) {}

    if (floorId > 0) {
      try {
        const prevMsgs = await getChatMessages(floorId - 1);
        if (prevMsgs?.[0]?.role === 'user') {
          userInputText = String(prevMsgs[0].message || '').trim().slice(0, 1200);
        }
      } catch (_) {}

      if (lookback > 0) {
        const ctx = getSTContext();
        let collectedAi = 0;
        for (let i = floorId - 1; i >= 1 && collectedAi < lookback; i--) {
          if (i === floorId - 1 && ctx?.chat?.[i]?.is_user) continue;
          try {
            const m = await getChatMessages(i);
            const obj = m?.[0];
            if (!obj) continue;
            if (obj.role === 'user') {
              const txt = String(obj.message || '').trim().slice(0, 400);
              if (txt) recentChunks.unshift(`[L${i} 用户] ${txt}`);
            } else {
              const txt = cleanSceneForCompiler(obj.message || '').slice(0, 900);
              if (txt) {
                recentChunks.unshift(`[L${i} 演出] ${txt}`);
                collectedAi++;
              }
            }
          } catch (_) {}
        }
      }
    }

    const customBySlot = (slotKey) => (CFG.customPrompts || [])
      .filter(p => p && p.enabled && p.slot === slotKey && String(p.content || '').trim());

    const messages = [];
    const pushRoleMsg = (role, content) => {
      const text = String(content || '').trim();
      if (!text) return;
      if (messages.length > 0 && messages[messages.length - 1].role === role) {
        messages[messages.length - 1].content += `\n\n${text}`;
      } else {
        messages.push({ role, content: text });
      }
    };

    // 槽位 1：前置工程化宪章（System 头部·静态缓存）
    for (const cp of customBySlot('slot1_head')) pushRoleMsg(cp.role || 'system', cp.content);
    pushRoleMsg('system', CFG.charterPrompt || DEFAULT_CHARTER_PROMPT);

    // 自动世界书 DSL 法典占位（System 中段·静态缓存）
    let dslSourceTag = 'NONE';
    if (CFG.autoLoadWbDsl && wbScan.dslBlocks.length > 0) {
      dslSourceTag = wbScan.matchedDomains.join('+');
      for (const blk of wbScan.dslBlocks) pushRoleMsg('system', blk.content);
    } else if (CFG.useFallbackDsl) {
      dslSourceTag = 'FALLBACK';
      pushRoleMsg('system', FALLBACK_DSL_PROMPT);
    }

    // 槽位 2：规则补丁 + 小白额外叮嘱（System 尾部·静态缓存）
    if (CFG.enableAnomalyPatch && String(CFG.anomalyPatchPrompt || '').trim()) {
      pushRoleMsg('system', CFG.anomalyPatchPrompt);
    }
    if (String(CFG.extraNote || '').trim()) {
      pushRoleMsg('system', `<user_custom_compiler_note>\n${String(CFG.extraNote).trim()}\n</user_custom_compiler_note>`);
    }
    for (const cp of customBySlot('slot2_after_dsl')) pushRoleMsg(cp.role || 'system', cp.content);

    // 槽位 3：动态差分帧（User 上半区）
    for (const cp of customBySlot('slot3_before_scene')) pushRoleMsg(cp.role || 'user', cp.content);

    const userParts = [];
    userParts.push(`<prev_stat_json>\n${prevStat ? JSON.stringify(prevStat) : '{}'}\n</prev_stat_json>`);
    if (recentChunks.length > 0) {
      userParts.push(`<recent_context turns="${lookback}">\n${recentChunks.join('\n')}\n</recent_context>`);
    }
    if (userInputText) {
      userParts.push(`<user_input>\n${userInputText}\n</user_input>`);
    }
    userParts.push(`<scene_output floor="${floorId}">\n${sceneText || '（本楼正文为空）'}\n</scene_output>`);

    const hintText = String(opts.overrideHint || '').trim();
    if (hintText) {
      userParts.push(`<override_hint priority="HIGHEST">\n用户已明确指定本轮人工纠偏指令，必须优先执行并覆盖正文模糊处：\n${hintText}\n</override_hint>`);
    }
    pushRoleMsg('user', userParts.join('\n\n'));

    // 槽位 4：贴脸尾锚（User 绝对末尾·等价主 API 深度 0）
    if (String(CFG.tailLockPrompt || '').trim()) {
      pushRoleMsg('user', CFG.tailLockPrompt);
    }
    for (const cp of customBySlot('slot4_tail')) pushRoleMsg(cp.role || 'user', cp.content);

    if (opts.repairFeedback) {
      pushRoleMsg('user', `<syntax_repair_feedback>\n你上一次的输出被词法检查器拦截，失败原因：${opts.repairFeedback}。\n请勿解释，不要道歉，严格修正语法后仅重新输出干净的 <UpdateVariable>...</UpdateVariable>。\n</syntax_repair_feedback>`);
    }

    if (CFG.enablePrefill) {
      messages.push({ role: 'assistant', content: '<UpdateVariable>\n' });
    }

    return { messages, wbScan, dslSourceTag, prevStat, sceneText };
  }

  /* ==================== 5. 独立三通道请求层 (SubApiTransport) ==================== */

  function normalizeOpenAiEndpoint(rawUrl) {
    let u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v1$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function diagnoseNetworkError(err, mode) {
    const msg = String(err?.message || err || '');
    if (err?.name === 'AbortError' || /abort|cancel/i.test(msg)) return '请求已中止或超时';
    if (/failed to fetch|networkerror|load failed|cors/i.test(msg)) {
      return mode === 'direct_fetch'
        ? '疑似手机浏览器跨域(CORS)拦截或地址不可达，建议切至「酒馆后端转发」模式'
        : '网络连接失败，请检查接口地址与网络状态';
    }
    if (/401|403/.test(msg)) return 'API Key 无效、无权限或余额不足 (401/403)';
    if (/404/.test(msg)) return '接口路径或模型名不存在 (404)，请核对地址末尾是否含 /v1 及模型拼写';
    if (/429/.test(msg)) return '触发接口频率限制或额度耗尽 (429)';
    if (/50\d|52\d/.test(msg)) return '上游 API 服务端暂时异常 (5xx)';
    return msg || '未知请求异常';
  }

  async function callSubApiRaw(messages, signal = null) {
    saveConfig(true);
    const mode = CFG.channelMode || 'tavern_proxy';
    const temp = Math.max(0, Math.min(1, Number(CFG.temperature) || 0));
    const maxTok = Math.max(128, Math.min(8192, Math.floor(Number(CFG.maxTokens) || 1024)));
    const timeoutMs = Math.max(8, Math.min(180, Number(CFG.timeoutSec) || 35)) * 1000;

    if (mode === 'direct_fetch') {
      const endpoint = normalizeOpenAiEndpoint(CFG.apiUrl);
      if (!endpoint) throw new Error('请先填写副 API 接口地址');
      if (!String(CFG.model || '').trim()) throw new Error('请先填写副 API 模型名称');
      const localCtrl = new AbortController();
      const onOuterAbort = () => localCtrl.abort('cancelled');
      if (signal) {
        if (signal.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
        signal.addEventListener('abort', onOuterAbort, { once: true });
      }
      const timer = setTimeout(() => localCtrl.abort('timeout'), timeoutMs);
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (String(CFG.apiKey || '').trim()) headers.Authorization = `Bearer ${String(CFG.apiKey).trim()}`;
        const resp = await hostWin.fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: String(CFG.model).trim(),
            messages,
            temperature: temp,
            max_tokens: maxTok,
            stream: false
          }),
          signal: localCtrl.signal
        });
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          throw new Error(`HTTP ${resp.status} ${errTxt.slice(0, 140)}`);
        }
        const data = await resp.json();
        const content = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '';
        return { text: String(content || ''), modelLabel: String(CFG.model).trim() };
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onOuterAbort);
      }
    }

    if (typeof generateRaw !== 'function') {
      throw new Error('未检测到酒馆助手 generateRaw 接口，请升级酒馆助手或切换至「浏览器直连」模式');
    }

    const genOpts = {
      ordered_prompts: messages.map(m => ({ role: m.role, content: m.content })),
      should_stream: false,
      max_chat_history: 0
    };
    if (mode === 'tavern_proxy') {
      const cleanBase = String(CFG.apiUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      if (!cleanBase) throw new Error('请先填写副 API 接口地址');
      if (!String(CFG.model || '').trim()) throw new Error('请先填写副 API 模型名称');
      genOpts.custom_api = {
        apiurl: cleanBase,
        key: String(CFG.apiKey || '').trim(),
        model: String(CFG.model).trim(),
        source: normalizeApiSource(CFG.apiSource),
        max_tokens: maxTok,
        temperature: temp
      };
    }

    selfGenCount += 1;
    let timeoutTimer = null;
    try {
      const raceTasks = [Promise.resolve(generateRaw(genOpts))];
      raceTasks.push(new Promise((_, rej) => {
        timeoutTimer = setTimeout(() => rej(Object.assign(new Error('请求超时'), { name: 'AbortError' })), timeoutMs);
      }));
      if (signal) {
        raceTasks.push(new Promise((_, rej) => {
          if (signal.aborted) rej(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          else signal.addEventListener('abort', () => rej(Object.assign(new Error('Aborted'), { name: 'AbortError' })), { once: true });
        }));
      }
      const rawOut = await Promise.race(raceTasks);
      const outText = typeof rawOut === 'string' ? rawOut : String(rawOut?.text ?? rawOut?.content ?? '');
      return {
        text: outText,
        modelLabel: mode === 'tavern_proxy' ? String(CFG.model).trim() : '酒馆当前预设'
      };
    } finally {
      clearTimeout(timeoutTimer);
      setTimeout(() => { selfGenCount = Math.max(0, selfGenCount - 1); }, 350);
    }
  }

  /* ==================== 6. 语句级确定性词法预检器 (Pre-Write Guard) ==================== */

  function resolveAllowedMethods() {
    const merged = new Set(BUILTIN_ALLOWED_METHODS);
    try {
      const dynamicList = hostWin.__MVU_CORE__?.getAllowedMethods?.();
      if (Array.isArray(dynamicList)) {
        for (const m of dynamicList) {
          if (typeof m === 'string' && m.trim()) merged.add(m.trim());
        }
      }
    } catch (_) {}
    return merged;
  }

  function isQuotedStringArg(raw) {
    const s = String(raw || '').trim();
    if (s.length < 2) return false;
    const first = s[0], last = s[s.length - 1];
    return (first === "'" && last === "'") ||
      (first === '"' && last === '"') ||
      (first === '`' && last === '`') ||
      (first === '“' && last === '”') ||
      (first === '‘' && last === '’');
  }

  function isNumericExprArg(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    // 允许整数/小数及合法四则算式（与 Core 递归下降解析器完全同构）
    if (!/^[+\-*/().\d\s]+$/.test(s)) return false;
    return /\d/.test(s);
  }

  function isValidSetValueArg(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    if (isQuotedStringArg(s) || isNumericExprArg(s)) return true;
    if (/^(?:true|false|null|undefined)$/.test(s)) return true;
    return (s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'));
  }

  function splitTopLevelArgs(argStr) {
    const src = String(argStr || '');
    const len = src.length;
    const args = [];
    let cur = '';
    let pDepth = 0, bDepth = 0, kDepth = 0;
    let inQuote = '';

    for (let i = 0; i < len; i++) {
      const ch = src[i];
      if (inQuote) {
        cur += ch;
        if (ch === '\\' && i + 1 < len) { cur += src[++i]; continue; }
        const closeQ = inQuote === '“' ? '”' : (inQuote === '‘' ? '’' : inQuote);
        if (ch === closeQ) {
          if (inQuote === "'") {
            let look = i + 1;
            while (look < len && (src[look] === ' ' || src[look] === '\t' || src[look] === '\n' || src[look] === '\r')) look++;
            const nxt = look < len ? src[look] : '';
            if (!(look >= len || ',，)]）}:：;；/'.includes(nxt))) continue;
          }
          inQuote = '';
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`' || ch === '“' || ch === '‘') {
        inQuote = ch; cur += ch; continue;
      }
      if (ch === '(' || ch === '（') pDepth++;
      else if (ch === ')' || ch === '）') { pDepth--; if (pDepth < 0) return { ok: false, reason: '参数圆括号不匹配' }; }
      else if (ch === '{') bDepth++;
      else if (ch === '}') { bDepth--; if (bDepth < 0) return { ok: false, reason: '参数花括号不匹配' }; }
      else if (ch === '[') kDepth++;
      else if (ch === ']') { kDepth--; if (kDepth < 0) return { ok: false, reason: '参数方括号不匹配' }; }
      else if ((ch === ',' || ch === '，') && pDepth === 0 && bDepth === 0 && kDepth === 0) {
        const trimmed = cur.trim();
        if (!trimmed) return { ok: false, reason: '存在空参数或多余逗号' };
        args.push(trimmed);
        cur = '';
        continue;
      }
      cur += ch;
    }
    if (inQuote) return { ok: false, reason: '参数存在未闭合字符串引号' };
    if (pDepth !== 0 || bDepth !== 0 || kDepth !== 0) return { ok: false, reason: '参数对象/数组/括号未闭合' };
    const tail = cur.trim();
    if (tail) args.push(tail);
    return { ok: true, args };
  }

  function validateMethodArgs(method, args) {
    if (!Array.isArray(args) || args.length === 0) {
      return `方法 _.${method}() 缺少必要参数`;
    }
    if (method === 'set') {
      if (args.length !== 2) return `方法 _.set 须为 2 个参数 (路径, 值)，当前为 ${args.length} 个`;
      if (!isQuotedStringArg(args[0])) return `_.set 第 1 参数路径须用单引号包裹: ${args[0].slice(0, 24)}`;
      if (!isValidSetValueArg(args[1])) return `_.set 第 2 参数值须为单引号文本、数字、布尔/null 或对象/数组字面量: ${args[1].slice(0, 24)}`;
      return null;
    }
    if (method === 'add' || method === 'sub') {
      if (args.length !== 2) return `方法 _.${method} 须为 2 个参数 (路径, 数值)，当前为 ${args.length} 个`;
      if (!isQuotedStringArg(args[0])) return `_.${method} 第 1 参数路径须用单引号包裹`;
      if (!isNumericExprArg(args[1])) return `_.${method} 第 2 参数须为纯数字或算式（禁止携带单位文字）: ${args[1].slice(0, 24)}`;
      return null;
    }
    if (method === 'unset' || method === 'del' || method === 'delete' || method === 'remove' || method === 'clear') {
      if (args.length !== 1) return `方法 _.${method} 须为 1 个路径参数`;
      if (!isQuotedStringArg(args[0])) return `_.${method} 路径须用单引号包裹`;
      return null;
    }
    if (method === 'dmg') {
      if (args.length < 1 || args.length > 2) return `方法 _.dmg 须为 1~2 个参数`;
      if (!isNumericExprArg(args[0])) return `_.dmg 伤害值须为纯数字: ${args[0].slice(0, 20)}`;
      if (args.length === 2 && !/^(?:true|false|['"`](?:true|false|真伤)['"`])$/i.test(args[1])) {
        return `_.dmg 第 2 参数仅允许 true/false 或 '真伤'`;
      }
      return null;
    }
    if (method === 'heal') {
      if (args.length !== 1 || !isNumericExprArg(args[0])) return `_.heal 须为 1 个纯数字参数`;
      return null;
    }
    if (method === 'rest') {
      if (args.length < 1 || args.length > 2) return `_.rest 须为 1~2 个参数`;
      if (!isQuotedStringArg(args[0])) return `_.rest 第 1 参数须为 'short' 或 'long'`;
      if (args.length === 2 && !isNumericExprArg(args[1])) return `_.rest 第 2 参数 d6 点数须为纯数字`;
      return null;
    }
    if (method === 'lore') {
      if (args.length !== 2 || !isQuotedStringArg(args[0]) || !isQuotedStringArg(args[1])) {
        return `_.lore 须为 2 个单引号文本参数 ('纯姓名', '经历')`;
      }
      return null;
    }
    return null;
  }

  // 完整支持单行多语句、多行美化对象 _.set('战斗', { ... })、转义字符串、括号配平与方法白名单校验
  function scanCallStatements(src) {
    const len = src.length;
    let pos = 0;
    const statements = [];
    const allowedMethods = resolveAllowedMethods();

    const skipWsAndComments = () => {
      while (pos < len) {
        const ch = src[pos];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ';' || ch === '；') { pos++; continue; }
        if (ch === '/' && src[pos + 1] === '/') {
          pos += 2;
          while (pos < len && src[pos] !== '\n') pos++;
          continue;
        }
        if (ch === '/' && src[pos + 1] === '*') {
          pos += 2;
          while (pos + 1 < len && !(src[pos] === '*' && src[pos + 1] === '/')) pos++;
          pos = Math.min(len, pos + 2);
          continue;
        }
        break;
      }
    };

    while (pos < len) {
      skipWsAndComments();
      if (pos >= len) break;
      const start = pos;
      if (src[pos] !== '_') {
        return { ok: false, reason: `包含非法非指令文本: ${src.slice(start, start + 36)}` };
      }
      pos++;
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
      if (src[pos] !== '.') {
        return { ok: false, reason: `语句格式错误，缺少点号: ${src.slice(start, start + 36)}` };
      }
      pos++;
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
      const mStart = pos;
      while (pos < len && (pos === mStart ? /[a-zA-Z]/.test(src[pos]) : /[a-zA-Z0-9_]/.test(src[pos]))) pos++;
      const method = src.slice(mStart, pos);
      if (!method) return { ok: false, reason: `缺少方法名: ${src.slice(start, start + 36)}` };
      if (!allowedMethods.has(method)) {
        return { ok: false, reason: `使用了不在白名单内的非法方法 _.${method}()（仅允许 set/add/unset/dmg/heal/rest/lore 等标准指令）` };
      }
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t' || src[pos] === '\n' || src[pos] === '\r')) pos++;
      if (src[pos] !== '(' && src[pos] !== '（') {
        return { ok: false, reason: `方法 _.${method} 缺少左括号` };
      }
      pos++;
      const argStart = pos;
      let depth = 1;
      let inQuote = '';
      while (pos < len && depth > 0) {
        const ch = src[pos];
        if (inQuote) {
          if (ch === '\\') { pos += 2; continue; }
          const closeQ = inQuote === '“' ? '”' : (inQuote === '‘' ? '’' : inQuote);
          if (ch === closeQ) {
            if (inQuote === "'") {
              let look = pos + 1;
              while (look < len && (src[look] === ' ' || src[look] === '\t' || src[look] === '\n' || src[look] === '\r')) look++;
              const nxt = look < len ? src[look] : '';
              if (!(look >= len || ',，)]）}:：;；/'.includes(nxt))) { pos++; continue; }
            }
            inQuote = '';
          }
          pos++;
          continue;
        }
        if (ch === "'" || ch === '"' || ch === '`' || ch === '“' || ch === '‘') { inQuote = ch; pos++; continue; }
        if (ch === '(' || ch === '（') depth++;
        else if (ch === ')' || ch === '）') depth--;
        pos++;
      }
      if (inQuote) return { ok: false, reason: `方法 _.${method} 内存在未闭合字符串引号` };
      if (depth !== 0) return { ok: false, reason: `方法 _.${method} 括号未闭合` };

      const rawArgsStr = src.slice(argStart, pos - 1);
      const parsedArgs = splitTopLevelArgs(rawArgsStr);
      if (!parsedArgs.ok) return { ok: false, reason: `方法 _.${method} ${parsedArgs.reason}` };
      const argErr = validateMethodArgs(method, parsedArgs.args);
      if (argErr) return { ok: false, reason: argErr };

      const stmt = src.slice(start, pos).trim();
      if (/[<>]/.test(stmt)) {
        return { ok: false, reason: `指令内含非法尖括号 (< 或 >): ${stmt.slice(0, 48)}` };
      }
      statements.push(stmt.replace(/\r?\n\s*/g, ' '));
    }
    return { ok: true, statements };
  }

  function sanitizeAndValidateOutput(rawResponse, usedPrefill = false) {
    let txt = String(rawResponse || '').trim();
    if (usedPrefill && !/<UpdateVariable/i.test(txt)) {
      txt = `<UpdateVariable>\n${txt}`;
      if (!/<\/UpdateVariable\s*>/i.test(txt)) txt += '\n</UpdateVariable>';
    }
    txt = txt.replace(RE_THINK_TAG, '').trim();
    txt = txt.replace(/^```(?:[a-z][a-z0-9+-]*)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let inner = null;
    RE_UPDATE_CLOSED.lastIndex = 0;
    const closedMatches = [...txt.matchAll(RE_UPDATE_CLOSED)];
    if (closedMatches.length > 0) {
      inner = String(closedMatches[closedMatches.length - 1][1] || '').trim();
    } else {
      RE_UPDATE_OPEN.lastIndex = 0;
      const openM = txt.match(RE_UPDATE_OPEN);
      if (openM) {
        inner = txt.slice(txt.indexOf(openM[0]) + openM[0].length).replace(/<\/UpdateVariable\s*>/gi, '').trim();
      } else if (/_\s*\.\s*[a-zA-Z][a-zA-Z0-9_]*\s*[（(]/.test(txt)) {
        inner = txt;
      }
    }

    if (inner === null) {
      return { ok: false, reason: '未检测到 <UpdateVariable> 标签或任何合法 _.xxx() 指令' };
    }

    inner = inner
      .replace(/^```(?:[a-z][a-z0-9+-]*)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    if (!inner) {
      return { ok: true, inner: '', block: '<UpdateVariable></UpdateVariable>', callCount: 0 };
    }

    const scanned = scanCallStatements(inner);
    if (!scanned.ok) return { ok: false, reason: scanned.reason };
    if (scanned.statements.length === 0) {
      return { ok: true, inner: '', block: '<UpdateVariable></UpdateVariable>', callCount: 0 };
    }

    const finalInner = scanned.statements.join('\n');
    if (typeof hostWin.__MVU_CORE__?.validateUpdateScript === 'function') {
      try {
        const coreCheck = hostWin.__MVU_CORE__.validateUpdateScript(finalInner);
        if (coreCheck && coreCheck.ok === false) {
          return { ok: false, reason: `核心词法预检未通过：${coreCheck.reason || '语法格式异常'}` };
        }
      } catch (_) {}
    }
    return {
      ok: true,
      inner: finalInner,
      block: `<UpdateVariable>\n${finalInner}\n</UpdateVariable>`,
      callCount: scanned.statements.length
    };
  }

  /* ==================== 7. 源码回写 + 核心落盘可靠握手 ==================== */

  async function writeBackAndSettle(floorId, blockText, fence, expectedToken, opts = {}) {
    if (!isSessionAlive(expectedToken) || getChatScopeKey() !== fence.scopeKey) {
      return { ok: false, reason: '对话已切换，已丢弃过期编译结果' };
    }
    if (getSwipeIdSync(floorId) !== fence.swipeId) {
      return { ok: false, reason: `第 ${floorId} 楼已切换重抽分支，已丢弃过期编译结果` };
    }
    const latestMsgs = await getChatMessages(floorId);
    const curMsgObj = latestMsgs?.[0];
    if (!curMsgObj || curMsgObj.role === 'user') {
      return { ok: false, reason: `第 ${floorId} 楼已不存在或已变更为用户楼` };
    }
    if (computeCleanBodyHash(curMsgObj.message) !== fence.cleanBodyHash) {
      return { ok: false, reason: `第 ${floorId} 楼正文在编译期间已被修改，已中止覆盖` };
    }

    const cleanBase = stripUpdateBlocks(curMsgObj.message);
    const nextMessage = cleanBase ? `${cleanBase}\n\n${blockText}` : blockText;
    const expectedSig = computeExpectedSrcSig(nextMessage);

    if (typeof setChatMessages !== 'function') {
      return { ok: false, reason: '缺少酒馆助手 setChatMessages 写入接口' };
    }

    // 若批量模式且核心引擎暴露了单楼原子批处理入口，直接走 O(N) 无级联路径
    const useCoreBatchApi = Boolean(opts.batchMode && typeof hostWin.__MVU_CORE__?.processBatchFloor === 'function');

    let wakeResolve = null;
    let coreUnsub = null;
    if (!useCoreBatchApi && typeof hostWin.__MVU_CORE__?.on === 'function') {
      coreUnsub = hostWin.__MVU_CORE__.on('stat_updated', () => {
        if (typeof wakeResolve === 'function') {
          const fn = wakeResolve;
          wakeResolve = null;
          fn();
        }
      });
    }

    try {
      await Promise.resolve(setChatMessages(
        [{ message_id: floorId, message: nextMessage }],
        { refresh: useCoreBatchApi ? 'none' : 'affected' }
      ));

      if (!isSessionAlive(expectedToken)) return { ok: false, reason: '会话已切换' };

      if (useCoreBatchApi) {
        const okBatch = await Promise.resolve(hostWin.__MVU_CORE__.processBatchFloor(floorId));
        return { ok: true, settled: Boolean(okBatch), expectedSig, usedBatchApi: true };
      }

      await sleep(140);
      if (!isSessionAlive(expectedToken)) return { ok: false, reason: '会话已切换' };

      const checkSettled = async () => {
        try {
          const v = await getVariables({ type: 'message', message_id: floorId });
          return v && v.__mvu_src_sig === expectedSig;
        } catch (_) { return false; }
      };

      let settled = await checkSettled();
      if (!settled && typeof eventEmit === 'function' && typeof tavern_events !== 'undefined' && tavern_events.MESSAGE_EDITED) {
        try { await Promise.resolve(eventEmit(tavern_events.MESSAGE_EDITED, floorId)); } catch (_) {}
      }

      // 动态放宽历史楼层/批量重编握手上限，兼容 Core 向后级联重算耗时
      const remainAi = countRemainingAiFloorsSync(floorId);
      const timeoutMs = 3000 + Math.min(25000, remainAi * 260);
      const deadline = Date.now() + timeoutMs;

      while (!settled && Date.now() < deadline) {
        if (!isSessionAlive(expectedToken)) return { ok: false, reason: '会话已切换' };
        await Promise.race([
          sleep(140),
          new Promise(res => { wakeResolve = res; })
        ]);
        wakeResolve = null;
        settled = await checkSettled();
      }

      return { ok: true, settled, expectedSig };
    } finally {
      if (typeof coreUnsub === 'function') { try { coreUnsub(); } catch (_) {} }
    }
  }

  /* ==================== 8. 单楼编译、补漏、区间重编与清理 ==================== */

  function showDryRunConfirmDialog(floorId, blockText, dslSourceTag) {
    return new Promise((resolve) => {
      if (!ensureMounted()) { resolve({ accepted: true, block: blockText }); return; }
      const mask = el('div', 'sub-dry-mask');
      const card = el('div', 'sub-dry-card');
      const head = el('div', 'sub-dry-head', `🧪 预演确认（可原地微调）· 第 ${floorId} 楼 · 法典: ${dslSourceTag}`);
      const tip = el('div', 'sub-note', '核对下方指令无误后点击写入；若发现数值小偏差可直接修改，点击确认时会自动二次词法校验。');
      const ta = el('textarea', 'ta sub-dry-ta');
      ta.value = blockText;
      const errBox = el('div', 'sub-note err-txt', '');
      errBox.style.display = 'none';

      const row = el('div', 'row');
      const bOk = el('button', 'btn gold', '✓ 确认写入并结算');
      const bNo = el('button', 'btn red', '✕ 丢弃本次结果');
      bOk.type = 'button'; bNo.type = 'button';

      let settled = false;
      const done = (ans) => {
        if (settled) return;
        settled = true;
        if (activeDryRunCancel === cancelFn) activeDryRunCancel = null;
        mask.remove();
        resolve(ans);
      };
      const cancelFn = () => done({ accepted: false, block: '' });
      activeDryRunCancel = cancelFn;

      bOk.addEventListener('click', () => {
        const checked = sanitizeAndValidateOutput(ta.value, false);
        if (!checked.ok) {
          errBox.textContent = `⚠ 语法校验未通过：${checked.reason}`;
          errBox.style.display = 'block';
          return;
        }
        errBox.style.display = 'none';
        done({ accepted: true, block: checked.block, callCount: checked.callCount });
      });
      bNo.addEventListener('click', () => done({ accepted: false, block: '' }));

      row.append(bOk, bNo);
      card.append(head, tip, ta, errBox, row);
      mask.appendChild(card);
      extShadow.appendChild(mask);
      applyViewportRect(mask);
    });
  }

  async function waitPrevAiStatWithColdStartPoll(floorId, myToken) {
    let info = await findPrevAiStatInfo(floorId);
    if (info.prunedHit || info.stat || floorId > 2) return info;
    const maxPolls = hostWin.__MVU_CORE__ ? 6 : 1;
    for (let i = 0; i < maxPolls; i++) {
      await sleep(250);
      if (!isSessionAlive(myToken)) return { stat: null, prunedHit: false, prunedFloor: -1 };
      info = await findPrevAiStatInfo(floorId);
      if (info.prunedHit || info.stat) return info;
    }
    return { stat: null, prunedHit: false, prunedFloor: -1 };
  }

  async function isChatPurgedAsync(myToken = sessionToken) {
    if (isChatPurgedSync()) return true;
    if (typeof getVariables === 'function') {
      try {
        const cv = await getVariables({ type: 'chat' });
        if (!isSessionAlive(myToken)) return false;
        if (cv && cv.__mvu_purged_v7 === true) return true;
      } catch (_) {}
    }
    return false;
  }

  async function compileFloorCore(floorId, opts = {}) {
    const myToken = opts.token ?? sessionToken;
    const manual = Boolean(opts.manual);
    const forceOverwrite = Boolean(opts.forceOverwrite);
    const overrideHint = String(opts.overrideHint || '').trim();
    const skipDryRun = Boolean(opts.skipDryRun);
    const batchMode = Boolean(opts.batchMode);

    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
    if (typeof floorId !== 'number' || floorId <= 0) {
      if (manual) notify('warn', '开场白（第 0 楼）不支持副 API 编译，请选中第 1 楼及之后的 AI 楼层');
      return { ok: false, skipped: true };
    }

    const msgs = await getChatMessages(floorId);
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
    const msgObj = msgs?.[0];
    if (!msgObj || msgObj.role === 'user') {
      if (manual) notify('warn', `第 ${floorId} 楼不是 AI 消息，已跳过`);
      return { ok: false, skipped: true };
    }

    if (!forceOverwrite && hasUpdateBlock(msgObj.message)) {
      return { ok: true, skipped: true, reason: 'already_has_tag' };
    }

    if (await isChatPurgedAsync(myToken)) {
      if (manual && !batchMode) {
        notify('warn', '本局账本已清空停机，请先到「⚙️ 总控」选择模式重新启用后再编译');
      }
      return { ok: false, skipped: true, reason: 'chat_purged' };
    }
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };

    const wbScan = opts.wbScan || await scanWorldbooksReadOnly();
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };

    const prevInfo = await waitPrevAiStatWithColdStartPoll(floorId, myToken);
    if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
    if (prevInfo.prunedHit) {
      const prunedMsg = `前驱第 ${prevInfo.prunedFloor} 楼旧存档已被瘦身清理，已拦截编译第 ${floorId} 楼（防穿透误读开场白）`;
      if (manual && !batchMode) notify('warn', prunedMsg);
      if (!opts.silentPill) showStatusPill(`⚠ 第 ${floorId} 楼前驱已瘦身清理，无法重编`, 'err', 3200);
      return { ok: false, skipped: !manual, reason: 'pruned_hit', error: prunedMsg };
    }
    const prevStat = prevInfo.stat;

    if (!manual && CFG.silentOnNonMvu && !prevStat && !wbScan.hasDslCore) {
      return { ok: false, skipped: true, reason: 'non_mvu' };
    }

    if (!prevStat && wbScan.hasWbApi && !wbScan.hasInitVar && Boolean(hostWin.__MVU_CORE__)) {
      const uninitMsg = '本对话尚未启用状态账本，已拦截副 API 编译以防白烧费用；请先点「◈ 菜单」选择冒险/剧情模式';
      if (manual && !batchMode) notify('warn', uninitMsg);
      if (!opts.silentPill && (manual || !warnedUninitForSession)) {
        warnedUninitForSession = true;
        showStatusPill('⚠ 未启用状态账本，点此去「⚙️ 总控」开局', 'err', 4200, () => {
          if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') hostWin.__MVU_CORE__.openTerminal('console');
          else openModal('main');
        });
      }
      return { ok: false, skipped: !manual, reason: 'uninitialized_core', error: uninitMsg };
    }
    if (prevStat) warnedUninitForSession = false;

    const fence = {
      scopeKey: getChatScopeKey(),
      msgId: floorId,
      swipeId: getSwipeIdSync(floorId),
      cleanBodyHash: computeCleanBodyHash(msgObj.message)
    };

    const tStart = Date.now();
    inFlightCount += 1;
    syncPausedChip();
    showStatusPill(`⚡ 副AI正在结算第 ${floorId} 楼账本…`, 'working', 0, () => openModal('main'));

    const ctrl = new AbortController();
    activeAbortCtrl = ctrl;

    try {
      let validation = null;
      let modelLabel = CFG.model || '副API';
      let dslSourceTag = 'NONE';
      let lastErrMsg = '';

      for (let attempt = 0; attempt < 2; attempt++) {
        if (!isSessionAlive(myToken)) return { ok: false, skipped: true };
        const built = await buildCompilerMessages(floorId, {
          wbScan,
          prevStat,
          overrideHint,
          repairFeedback: attempt === 1 ? lastErrMsg : ''
        });
        dslSourceTag = built.dslSourceTag;
        let res;
        try {
          res = await callSubApiRaw(built.messages, ctrl.signal);
        } catch (netErr) {
          lastErrMsg = diagnoseNetworkError(netErr, CFG.channelMode);
          const rawErrMsg = String(netErr?.message || netErr || '');
          const isNonRetryable = netErr?.name === 'AbortError'
            || /请先填写副 API|未检测到酒馆助手 generateRaw|HTTP\s*(?:400|401|403|404)\b|(?:^|[^\d])(?:401|403|404)(?:[^\d]|$)|unauthorized|forbidden|invalid api key|incorrect api key/i.test(rawErrMsg);
          if (isNonRetryable || attempt === 1) throw new Error(lastErrMsg);
          showStatusPill(`⚡ 第 ${floorId} 楼网络波动，正在自动重试…`, 'working', 0, () => openModal('main'));
          await sleep(600);
          continue;
        }
        modelLabel = res.modelLabel || modelLabel;
        const checked = sanitizeAndValidateOutput(res.text, CFG.enablePrefill);
        if (checked.ok) {
          validation = checked;
          break;
        }
        lastErrMsg = checked.reason;
        if (attempt === 0) {
          showStatusPill(`⚡ 第 ${floorId} 楼格式异常，正在自愈重编…`, 'working', 0, () => openModal('main'));
        }
      }

      if (!validation || !validation.ok) {
        throw new Error(`词法校验未通过：${lastErrMsg}`);
      }

      if (!isSessionAlive(myToken)) return { ok: false, skipped: true };

      let finalBlock = validation.block;
      let finalCallCount = validation.callCount;
      if (CFG.dryRunConfirm && !skipDryRun) {
        hideStatusPill();
        const dryRes = await showDryRunConfirmDialog(floorId, validation.block, dslSourceTag);
        if (!dryRes?.accepted) {
          notify('info', `已丢弃第 ${floorId} 楼预演结果`);
          return { ok: false, skipped: true, reason: 'dry_run_discarded' };
        }
        finalBlock = dryRes.block;
        if (typeof dryRes.callCount === 'number') finalCallCount = dryRes.callCount;
      }

      const writeRes = await writeBackAndSettle(floorId, finalBlock, fence, myToken, { batchMode });
      if (!writeRes.ok) {
        throw new Error(writeRes.reason);
      }

      const settled = writeRes.settled !== false;
      if (settled && overrideHint && manual && opts.clearHintOnSuccess) {
        uiOverrideHint = '';
      }

      const elapsedMs = Date.now() - tStart;
      pushBlackboxLog({
        floorId,
        ok: settled,
        elapsedMs,
        model: modelLabel,
        dsl: dslSourceTag,
        calls: finalCallCount,
        script: settled
          ? finalBlock
          : `${finalBlock}\n\n/* ⚠ 标签已写回正文，但核心引擎未确认落盘（请检查核心是否启用、超时或本局未初始化） */`
      });

      if (!opts.silentPill) {
        if (settled) {
          showStatusPill(`✓ 第 ${floorId} 楼账本已更新 (${(elapsedMs / 1000).toFixed(1)}s)`, 'ok', 2000);
        } else {
          showStatusPill(`⚠ 第 ${floorId} 楼标签已写入，但核心未完成落盘`, 'err', 3800, () => openModal('logs'));
        }
      }
      if (!settled && manual && !batchMode) {
        notify('warn', `第 ${floorId} 楼 <UpdateVariable> 已写回，但核心引擎未确认落盘（请检查核心状态或总控初始化）`);
      }
      if (modalOpen && uiActiveSection === 'ops') {
        getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => {});
      }
      return {
        ok: settled,
        settled,
        floorId,
        elapsedMs,
        calls: finalCallCount,
        usedBatchApi: Boolean(writeRes.usedBatchApi),
        reason: settled ? undefined : 'unsettled'
      };
    } catch (err) {
      const msg = String(err?.message || err || '未知错误');
      const isCancelled = /已中止|已切换|已丢弃|Aborted/i.test(msg);
      if (!isCancelled) {
        pushBlackboxLog({
          floorId,
          ok: false,
          elapsedMs: Date.now() - tStart,
          model: CFG.model || '副API',
          dsl: wbScan.matchedDomains.join('+') || 'NONE',
          calls: 0,
          script: `错误: ${msg}`
        });
        showStatusPill(`⚠ 第 ${floorId} 楼记账失败（点此重试）`, 'err', 0, () => {
          enqueueCompile(() => compileFloorCore(floorId, { manual: true, forceOverwrite: true, token: sessionToken }));
        });
        if (manual) notify('error', `第 ${floorId} 楼编译失败: ${msg}`);
      } else {
        hideStatusPill();
      }
      return { ok: false, error: msg };
    } finally {
      if (activeAbortCtrl === ctrl) activeAbortCtrl = null;
      inFlightCount = Math.max(0, inFlightCount - 1);
      syncPausedChip();
    }
  }

  async function runBatchCompile(floorIds, modeLabel, forceOverwrite = false) {
    if (batchRunning) { notify('warn', '已有批量编译任务正在进行'); return; }
    if (!Array.isArray(floorIds) || floorIds.length === 0) {
      notify('info', '没有需要处理的 AI 楼层');
      return;
    }
    const myToken = sessionToken;
    batchRunning = true;
    batchAbortFlag = false;
    if (modalOpen) renderModal();
    if (await isChatPurgedAsync(myToken)) {
      batchRunning = false;
      batchAbortFlag = false;
      notify('warn', '本局账本已清空停机，请先到「⚙️ 总控」选择模式重新启用后再执行批量任务');
      if (modalOpen) renderModal();
      return;
    }
    let doneCount = 0;
    let failCount = 0;
    let usedCoreBatch = false;
    let lastSettledBatchFloor = -1;
    let abortedByPurge = false;
    let abortedByUninit = false;
    const wbScan = await scanWorldbooksReadOnly();
    const ctxRef = getSTContext();
    const hasCoreBatchFn = typeof hostWin.__MVU_CORE__?.processBatchFloor === 'function';
    try {
      for (let i = 0; i < floorIds.length; i++) {
        if (batchAbortFlag || !isSessionAlive(myToken)) break;
        const fid = floorIds[i];
        // 非连续补漏存在间隔 AI 楼层时，先以 O(N) processBatchFloor 推平间隔楼基线，杜绝跨洞读取过期旧 stat_data
        if (usedCoreBatch && hasCoreBatchFn && lastSettledBatchFloor >= 0 && fid > lastSettledBatchFloor + 1) {
          for (let gapFid = lastSettledBatchFloor + 1; gapFid < fid; gapFid++) {
            if (batchAbortFlag || !isSessionAlive(myToken)) break;
            if (ctxRef && Array.isArray(ctxRef.chat)) {
              if (!ctxRef.chat[gapFid] || ctxRef.chat[gapFid].is_user) continue;
            } else {
              try {
                const gm = await getChatMessages(gapFid);
                if (!gm?.[0] || gm[0].role === 'user') continue;
              } catch (_) { continue; }
            }
            const gapOk = await Promise.resolve(hostWin.__MVU_CORE__.processBatchFloor(gapFid));
            if (gapOk) lastSettledBatchFloor = gapFid;
            else break;
          }
          if (batchAbortFlag || !isSessionAlive(myToken)) break;
        }
        showStatusPill(`⚡ ${modeLabel} (${i + 1}/${floorIds.length}) · 第 ${fid} 楼…`, 'working', 0, () => openModal('ops'));
        const res = await compileFloorCore(fid, {
          token: myToken,
          manual: true,
          forceOverwrite,
          skipDryRun: true,
          silentPill: true,
          batchMode: true,
          wbScan
        });
        if (res.reason === 'chat_purged') {
          abortedByPurge = true;
          break;
        }
        if (res.reason === 'uninitialized_core') {
          abortedByUninit = true;
          break;
        }
        if (res.usedBatchApi) {
          usedCoreBatch = true;
          if (res.ok && res.settled !== false) lastSettledBatchFloor = fid;
        }
        if (res.ok && !res.skipped && res.settled !== false) doneCount++;
        else if (!res.ok && !res.skipped) failCount++;
      }
      if (usedCoreBatch && isSessionAlive(myToken) && typeof hostWin.__MVU_CORE__?.finalizeBatchSync === 'function') {
        try { await Promise.resolve(hostWin.__MVU_CORE__.finalizeBatchSync()); } catch (_) {}
      }
      if (doneCount > 0 && isSessionAlive(myToken)) {
        try { hostWin.__MVU_RENDER__?.refresh?.(); } catch (_) {}
      }
      if (abortedByPurge) {
        hideStatusPill();
        notify('warn', '本局账本已清空停机，请先到「⚙️ 总控」选择模式重新启用后再执行批量任务');
      } else if (abortedByUninit) {
        hideStatusPill();
        notify('warn', '本对话尚未启用状态账本，已中止批量任务防白烧副 API 费用；请先到「⚙️ 总控」选择冒险/剧情模式');
      } else if (batchAbortFlag) {
        showStatusPill(`⏹ ${modeLabel}已中止（已完成 ${doneCount} 楼）`, 'ok', 2400);
      } else {
        showStatusPill(`${failCount ? '⚠' : '✓'} ${modeLabel}完成：成功 ${doneCount} 楼${failCount ? `，失败/未落盘 ${failCount} 楼` : ''}`, failCount ? 'err' : 'ok', 3200);
        notify(failCount ? 'warn' : 'success', `${modeLabel}完成：成功 ${doneCount} 楼${failCount ? `，失败/未落盘 ${failCount} 楼` : ''}`);
      }
    } finally {
      batchRunning = false;
      batchAbortFlag = false;
      if (modalOpen) {
        getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => renderModal());
      }
    }
  }

  async function backfillMissingFloors(recentLimit = 20) {
    const aiFloors = await getAiFloorList(recentLimit);
    const missing = [];
    for (const fid of aiFloors.slice().reverse()) {
      try {
        const m = await getChatMessages(fid);
        if (m?.[0] && m[0].role !== 'user' && !hasUpdateBlock(m[0].message)) {
          missing.push(fid);
        }
      } catch (_) {}
    }
    if (missing.length === 0) {
      notify('info', `最近 ${recentLimit} 个 AI 楼层均已有变量标签，无需补漏`);
      return;
    }
    return enqueueCompile(() => runBatchCompile(missing, '一键补漏', false));
  }

  async function recompileRangeFrom(startFloor) {
    const aiFloors = await getAiFloorList(120);
    const targets = aiFloors.filter(f => f >= startFloor).sort((a, b) => a - b);
    if (targets.length === 0) { notify('warn', '选定区间内无 AI 楼层'); return; }
    return enqueueCompile(() => runBatchCompile(targets, '区间重编', true));
  }

  async function withdrawFloorVariables(floorId) {
    if (typeof floorId !== 'number' || floorId <= 0) return notify('warn', '请选择有效 AI 楼层');
    if (typeof setChatMessages !== 'function') return notify('error', '缺少 setChatMessages 接口');
    const msgs = await getChatMessages(floorId);
    const raw = msgs?.[0]?.message || '';
    if (!hasUpdateBlock(raw)) {
      notify('info', `第 ${floorId} 楼正文已不含 <UpdateVariable> 标签`);
      return;
    }
    const cleaned = stripUpdateBlocks(raw);
    await Promise.resolve(setChatMessages([{ message_id: floorId, message: cleaned }], { refresh: 'affected' }));
    if (typeof eventEmit === 'function' && typeof tavern_events !== 'undefined' && tavern_events.MESSAGE_EDITED) {
      try { await Promise.resolve(eventEmit(tavern_events.MESSAGE_EDITED, floorId)); } catch (_) {}
    }
    notify('success', `已撤回第 ${floorId} 楼变量标签，核心引擎已同步回退状态`);
    if (modalOpen && uiActiveSection === 'ops') {
      getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => {});
    }
  }

  async function stripBodyTagsAll(fromFloor = 0, opts = {}) {
    if (typeof setChatMessages !== 'function') { notify('error', '缺少 setChatMessages 接口'); return 0; }
    const silentPill = Boolean(opts?.silentPill);
    const latest = await getLatestFloorId();
    const updates = [];
    const ctx = getSTContext();
    const startFloor = Math.max(0, fromFloor);
    let lastPillTs = 0;
    if (!silentPill && latest >= startFloor) {
      showStatusPill(`🧹 正在扫描正文变量标签 (0/${latest - startFloor + 1})…`, 'working', 0);
    }
    try {
      for (let i = startFloor; i <= latest; i++) {
        if (i > 0 && ctx?.chat?.[i]?.is_user) continue;
        if (!silentPill && (Date.now() - lastPillTs > 180)) {
          lastPillTs = Date.now();
          showStatusPill(`🧹 正在扫描正文变量标签 (${i - startFloor + 1}/${latest - startFloor + 1})…`, 'working', 0);
        }
        // 优先内存预筛跳过无 <UpdateVariable 标签的楼层，加速百层长局清理
        const syncMes = ctx?.chat?.[i]?.mes;
        if (typeof syncMes === 'string' && syncMes.length > 0 && !/<UpdateVariable/i.test(syncMes)) continue;
        try {
          const m = await getChatMessages(i);
          const obj = m?.[0];
          if (!obj || (i > 0 && obj.role === 'user')) continue;
          if (hasUpdateBlock(obj.message)) {
            updates.push({ message_id: i, message: stripUpdateBlocks(obj.message) });
          }
        } catch (_) {}
      }
      if (updates.length === 0) {
        if (!silentPill) hideStatusPill();
        notify('info', '未检测到可清理的 <UpdateVariable> 标签');
        return 0;
      }
      if (!silentPill) showStatusPill(`🧹 正在写回 ${updates.length} 个楼层正文…`, 'working', 0);
      await Promise.resolve(setChatMessages(updates, { refresh: 'all' }));
      if (!silentPill) showStatusPill(`✓ 已剥离 ${updates.length} 处正文标签`, 'ok', 2200);
      notify('success', `已清理 ${updates.length} 个楼层正文中的 <UpdateVariable> 标签（剧情文字零损）`);
      if (modalOpen && uiActiveSection === 'ops') {
        getAiFloorMetaList(60).then(list => { if (modalOpen) renderModal(list); }).catch(() => {});
      }
      return updates.length;
    } catch (err) {
      if (!silentPill) hideStatusPill();
      notify('error', `剥离正文标签失败: ${err.message}`);
      return 0;
    }
  }

  async function purgeChatMvuState({ alsoAtlas = false, alsoStripTags = false } = {}) {
    abortInFlight('purge');
    const myToken = sessionToken;
    let cleanedFloors = 0;
    const latest = await getLatestFloorId();
    const ctx = getSTContext();
    let lastPillTs = 0;
    showStatusPill(`🗑 正在清空本局账本 (0/${Math.max(1, latest + 1)})…`, 'working', 0);

    try {
      for (let i = 0; i <= latest; i++) {
        if (!isSessionAlive(myToken)) { hideStatusPill(); return; }
        if (i > 0 && ctx?.chat?.[i]?.is_user) continue;
        if (Date.now() - lastPillTs > 180) {
          lastPillTs = Date.now();
          showStatusPill(`🗑 正在清空本局账本 (${i + 1}/${latest + 1})…`, 'working', 0);
        }
        // 同步预筛内存楼层变量，跳过未写入任何 MVU 键的楼层，免除百层无效异步 I/O
        const msgRef = ctx?.chat?.[i];
        if (msgRef && Array.isArray(msgRef.variables)) {
          const sw = typeof msgRef.swipe_id === 'number' ? msgRef.swipe_id : 0;
          const syncV = msgRef.variables[sw];
          if (syncV === undefined || syncV === null || (isPlainObj(syncV) && !MVU_MSG_VAR_KEYS.some(k => k in syncV))) {
            continue;
          }
        }
        try {
          const v = await getVariables({ type: 'message', message_id: i });
          if (!isPlainObj(v)) continue;
          const hasAny = MVU_MSG_VAR_KEYS.some(k => k in v);
          if (!hasAny) continue;
          const next = { ...v };
          for (const k of MVU_MSG_VAR_KEYS) delete next[k];
          await Promise.resolve(replaceVariables(next, { type: 'message', message_id: i }));
          cleanedFloors++;
        } catch (_) {}
      }

      try { await hostWin.__MVU_CORE__?.patchChatVars?.({}); } catch (_) {}
      const chatDelKeys = alsoAtlas ? [...MVU_CHAT_VAR_KEYS, ...MVU_ATLAS_CHAT_VAR_KEYS] : MVU_CHAT_VAR_KEYS;
      try {
        if (typeof updateVariablesWith === 'function') {
          await Promise.resolve(updateVariablesWith((vars) => {
            const next = isPlainObj(vars) ? { ...vars } : {};
            for (const k of chatDelKeys) delete next[k];
            return next;
          }, { type: 'chat' }));
        } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
          const cv = (await getVariables({ type: 'chat' })) || {};
          const next = { ...cv };
          for (const k of chatDelKeys) delete next[k];
          await Promise.resolve(replaceVariables(next, { type: 'chat' }));
        }
        if (isPlainObj(ctx?.chatMetadata?.variables)) {
          for (const k of chatDelKeys) delete ctx.chatMetadata.variables[k];
        }
      } catch (_) {}

      if (alsoAtlas) {
        showStatusPill('🗑 正在同步清空本局地图与角色志…', 'working', 0);
        if (typeof hostWin.__MVU_MAP_ATLAS__?.clearCurrentScope === 'function') {
          try { await Promise.resolve(hostWin.__MVU_MAP_ATLAS__.clearCurrentScope({ syncWb: true })); } catch (_) {}
        } else {
          try { hostWin.__MVU_MAP_ATLAS__?.pruneGhost?.(0, true, 'all', true); } catch (_) {}
          try { await Promise.resolve(hostWin.__MVU_MAP_ATLAS__?.syncWorldbook?.(false, true)); } catch (_) {}
          try {
            const scope = getChatScopeKey();
            hostWin.localStorage.removeItem(`SIMPLE_MVU_V5_ATLAS_${scope}`);
            hostWin.localStorage.removeItem(`SIMPLE_MVU_V5_ROSTER_${scope}`);
          } catch (_) {}
        }
      }

      let strippedTags = 0;
      if (alsoStripTags) {
        showStatusPill('🧹 正在剥离全对话正文变量标签…', 'working', 0);
        strippedTags = await stripBodyTagsAll(0, { silentPill: true });
      }

      // 联动核心重置内存缓存并落盘本局停机墓碑 __mvu_purged_v7，彻底杜绝下轮自动复活
      if (typeof hostWin.__MVU_CORE__?.resetChatSession === 'function') {
        try { await Promise.resolve(hostWin.__MVU_CORE__.resetChatSession({ removeChatInitVar: true, markPurged: true })); } catch (_) {}
      } else {
        try {
          if (typeof updateVariablesWith === 'function') {
            await Promise.resolve(updateVariablesWith((vars) => ({ ...(isPlainObj(vars) ? vars : {}), __mvu_purged_v7: true }), { type: 'chat' }));
          } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
            const cv = (await getVariables({ type: 'chat' })) || {};
            await Promise.resolve(replaceVariables({ ...cv, __mvu_purged_v7: true }, { type: 'chat' }));
          }
          if (isPlainObj(ctx?.chatMetadata?.variables)) ctx.chatMetadata.variables.__mvu_purged_v7 = true;
        } catch (_) {}
        try { hostWin.__MVU_CORE__?.emit?.('stat_updated', { floorId: null, ts: Date.now() }); } catch (_) {}
      }

      try { hostWin.__MVU_RENDER__?.refresh?.(); } catch (_) {}
      showStatusPill(`✓ 已清空本局账本（${cleanedFloors}楼）`, 'ok', 2600);
      notify('success', `已清空本局账本（清理 ${cleanedFloors} 楼状态${alsoAtlas ? '、已同步清空图志' : ''}${alsoStripTags ? `、剥离 ${strippedTags} 处正文标签` : ''}；如需重启请至总控选模式启用）`);
    } catch (err) {
      hideStatusPill();
      notify('error', `清空账本失败: ${err.message}`);
    }
  }

/* ===== MODULE: 03-shadow-dom-ui.js ===== */
  /* ==================== 9. 移动端防越界 Shadow DOM UI ==================== */

  let extRoot = null, extShadow = null, extBackdrop = null, extFab = null, statusPill = null, pauseChip = null;
  let modalOpen = false, modalOpenedAt = 0;
  let activeDragCleanup = null;
  let pillHideTimer = null;
  let pillClickHandler = null;
  let standaloneFabFallback = false;
  let coreProbeTimer = null;
  let uiSelectedFloor = -1;
  let uiOverrideHint = '';
  let uiRangeStart = -1;
  let uiPurgeAtlas = false;
  let uiPurgeTags = false;
  let uiActiveSection = 'main';
  let uiShowApiKey = false;
  const uiFoldState = {
    channel: null,      // null 表示自动判定（未测通展开，测通后收起）
    mainAdv: false,
    promptAdv: false,
    promptBuiltin: false
  };

  function showToast(level, msg) {
    if (!extShadow) return false;
    let stack = extShadow.querySelector('.sub-toast-stack');
    if (!stack) {
      stack = el('div', 'sub-toast-stack');
      extShadow.appendChild(stack);
    }
    const safe = ['success', 'warn', 'error', 'info'].includes(level) ? level : 'info';
    const ico = safe === 'success' ? '✓' : (safe === 'error' ? '✕' : (safe === 'warn' ? '⚠' : '⚡'));
    const item = el('div', `sub-toast sub-toast-${safe}`, `${ico} ${msg}`);
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('out');
      setTimeout(() => item.remove(), 180);
    }, safe === 'error' ? 3800 : 2500);
    return true;
  }

  function notify(level, msg) {
    console.log(`[MVU-SubAPI ${level}]`, msg);
    if (modalOpen && showToast(level, msg)) return;
    const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
    if (t && typeof t[level] === 'function') { t[level](`副API编译: ${msg}`); return; }
    showToast(level, msg);
  }

  async function copyTextWithFallback(text, fallbackHostEl = null) {
    const val = String(text ?? '');
    try {
      if (hostWin.navigator?.clipboard?.writeText) {
        await hostWin.navigator.clipboard.writeText(val);
        return { ok: true, method: 'clipboard' };
      }
    } catch (_) {}
    try {
      const ta = hostDoc.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', 'readonly');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;font-size:16px;opacity:0;';
      hostDoc.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, val.length);
      const copied = Boolean(hostDoc.execCommand && hostDoc.execCommand('copy'));
      ta.remove();
      if (copied) return { ok: true, method: 'execCommand' };
    } catch (_) {}
    if (fallbackHostEl && fallbackHostEl.isConnected) {
      let box = fallbackHostEl.querySelector('.sub-copy-fallback');
      if (!box) {
        box = el('textarea', 'ta sub-copy-fallback');
        box.readOnly = true;
        box.style.minHeight = '54px';
        fallbackHostEl.appendChild(box);
      }
      box.value = val;
      box.style.display = 'block';
      box.focus();
      box.select();
    }
    return { ok: false, method: 'manual' };
  }

  function showStatusPill(text, tone = 'working', autoHideMs = 0, onClick = null) {
    if (!ensureMounted() || !statusPill) return;
    clearTimeout(pillHideTimer);
    pillHideTimer = null;
    pillClickHandler = typeof onClick === 'function' ? onClick : null;
    statusPill.className = `sub-pill-bar ${tone}${pillClickHandler ? ' clickable' : ''}`;
    statusPill.textContent = text;
    statusPill.style.display = 'inline-flex';
    if (autoHideMs > 0) {
      pillHideTimer = setTimeout(hideStatusPill, autoHideMs);
    }
  }

  function hideStatusPill() {
    clearTimeout(pillHideTimer);
    pillHideTimer = null;
    pillClickHandler = null;
    if (statusPill) statusPill.style.display = 'none';
  }

  function syncPausedChip() {
    if (!pauseChip) return;
    const show = Boolean(CFG.enabled && CFG.paused && inFlightCount === 0);
    pauseChip.style.display = show ? 'inline-flex' : 'none';
  }

  function applyViewportRect(elNode) {
    if (!elNode) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      elNode.style.top = `${Math.round(vv.offsetTop)}px`;
      elNode.style.left = `${Math.round(vv.offsetLeft)}px`;
      elNode.style.width = `${Math.round(vv.width)}px`;
      elNode.style.height = `${Math.round(vv.height)}px`;
    } else {
      elNode.style.top = '0px';
      elNode.style.left = '0px';
      elNode.style.width = '100vw';
      elNode.style.height = '100dvh';
    }
  }

  function syncBackdropViewport() {
    if (modalOpen && extBackdrop) applyViewportRect(extBackdrop);
    const dryMask = extShadow?.querySelector('.sub-dry-mask');
    if (dryMask) applyViewportRect(dryMask);
  }

  function applyFabPosition() {
    if (!extFab || !extFab.isConnected || extFab.style.display === 'none') return;
    const saved = loadJsonStorage(FAB_POS_KEY, { side: 'right', yRatio: 0.72 });
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    const fw = extFab.offsetWidth || 72;
    const fh = extFab.offsetHeight || 30;
    const side = saved?.side === 'left' ? 'left' : 'right';
    const yRatio = typeof saved?.yRatio === 'number' && Number.isFinite(saved.yRatio)
      ? Math.max(0.06, Math.min(0.92, saved.yRatio))
      : 0.72;
    const left = side === 'left' ? 8 : Math.max(8, Math.round(vw - fw - 8));
    const top = Math.max(12, Math.min(Math.round(vh - fh - 16), Math.round(vh * yRatio)));
    extFab.style.left = `${left}px`;
    extFab.style.top = `${top}px`;
    extFab.style.right = 'auto';
  }

  function syncFabVisibility() {
    if (!extFab) return;
    const show = Boolean(CFG.showFloatingBall || (standaloneFabFallback && !hostWin.__MVU_CORE__));
    extFab.style.display = show ? 'inline-flex' : 'none';
    if (show) {
      extFab.textContent = CFG.enabled ? (CFG.paused ? '⏸ 副API' : '⚡ 副API·开') : '⚡ 副API';
      applyFabPosition();
    }
    syncPausedChip();
  }

  function bindFabDrag(fab) {
    let dragging = false, moved = false, isTouchDrag = false, lastTouchTs = 0, sx = 0, sy = 0, ol = 0, ot = 0;
    const detach = () => {
      hostWin.removeEventListener('mousemove', onMM);
      hostWin.removeEventListener('mouseup', onEnd);
      hostWin.removeEventListener('touchmove', onTM);
      hostWin.removeEventListener('touchend', onEnd);
      hostWin.removeEventListener('touchcancel', onEnd);
      activeDragCleanup = null;
    };
    const start = (x, y, isTouch) => {
      if (!isTouch && Date.now() - lastTouchTs < 500) return;
      const r = fab.getBoundingClientRect();
      dragging = true; moved = false; isTouchDrag = Boolean(isTouch); sx = x; sy = y; ol = r.left; ot = r.top;
      if (isTouch) {
        hostWin.addEventListener('touchmove', onTM, { passive: false });
        hostWin.addEventListener('touchend', onEnd);
        hostWin.addEventListener('touchcancel', onEnd);
      } else {
        hostWin.addEventListener('mousemove', onMM);
        hostWin.addEventListener('mouseup', onEnd);
      }
      activeDragCleanup = detach;
    };
    const move = (x, y, ev) => {
      if (!dragging) return;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (ev?.cancelable) ev.preventDefault();
      const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      fab.style.left = `${Math.min(Math.max(8, ol + dx), Math.max(8, vw - fab.offsetWidth - 8))}px`;
      fab.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, vh - fab.offsetHeight - 16))}px`;
      fab.style.right = 'auto';
    };
    const onMM = (e) => move(e.clientX, e.clientY, e);
    const onTM = (e) => e.touches[0] && move(e.touches[0].clientX, e.touches[0].clientY, e);
    const onEnd = (ev) => {
      if (!dragging) return;
      dragging = false;
      detach();
      if (isTouchDrag) {
        lastTouchTs = Date.now();
        if (!moved && ev?.cancelable) ev.preventDefault();
      }
      if (moved) {
        const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
        const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
        const r = fab.getBoundingClientRect();
        const side = (r.left + r.width / 2 < vw / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, vh)));
        saveJsonStorage(FAB_POS_KEY, { side, yRatio });
        applyFabPosition();
      } else {
        openModal();
      }
    };
    fab.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    fab.addEventListener('mousedown', e => start(e.clientX, e.clientY, false));
  }

  function buildCSS() {
    return `
      :host {
        all: initial;
        --bg: var(--mvu-bg, #050d08);
        --panel: var(--mvu-panel-alpha, #08150d);
        --card: var(--mvu-card, #0c1d13);
        --inset: var(--mvu-inset, #030805);
        --gold: var(--mvu-gold, #ffcc00);
        --gold-hi: var(--mvu-gold-hi, var(--mvu-gold, #ffe97d));
        --green: var(--mvu-accent, #00ff66);
        --cyan: var(--mvu-cyan, #38f2ff);
        --crimson: var(--mvu-crimson, #ff2e55);
        --txt: var(--mvu-txt, #f4fce8);
        --mid: var(--mvu-mid, #9ec4ac);
        --border: var(--mvu-border, rgba(0,255,102,0.35));
        --toast-bg: var(--mvu-toast-bg, rgba(5,14,9,0.96));
        font-family: "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace;
        color: var(--txt);
        font-size: 12px;
      }
      *, *::before, *::after { box-sizing: border-box; }
      .sub-fab {
        appearance: none; -webkit-appearance: none; margin: 0;
        position: fixed; z-index: 2147483002;
        display: none; align-items: center; gap: 4px;
        padding: 6px 9px; background: var(--bg); color: var(--cyan);
        border: 1.5px solid var(--cyan); border-radius: 3px;
        font-family: inherit; font-size: 11px; font-weight: 800; line-height: 1;
        white-space: nowrap; cursor: pointer; opacity: 0.78;
        pointer-events: auto; touch-action: none; user-select: none;
        box-shadow: 0 2px 10px rgba(0,0,0,0.45);
      }
      .sub-fab:active { opacity: 1; transform: scale(0.95); }
      .sub-pill-bar {
        position: fixed;
        top: calc(50px + env(safe-area-inset-top, 0px));
        left: 50vw; transform: translateX(-50%);
        z-index: 2147483028;
        display: none; align-items: center; gap: 6px;
        max-width: calc(100vw - 24px);
        padding: 6px 12px; border-radius: 999px;
        background: var(--toast-bg); border: 1.5px solid var(--cyan);
        color: var(--txt); font-size: 11.5px; font-weight: 800;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        box-shadow: 0 4px 16px rgba(0,0,0,0.55);
        pointer-events: auto;
      }
      .sub-pill-bar.ok { border-color: var(--green); color: var(--green); }
      .sub-pill-bar.err { border-color: var(--crimson); color: #ffb3c1; }
      .sub-pill-bar.clickable { cursor: pointer; }
      .sub-pause-chip {
        position: fixed;
        top: calc(50px + env(safe-area-inset-top, 0px));
        right: 10px;
        z-index: 2147483004;
        display: none; align-items: center; gap: 4px;
        padding: 5px 10px; border-radius: 999px;
        background: var(--toast-bg); border: 1.5px solid var(--gold);
        color: var(--gold-hi); font-family: inherit; font-size: 11px; font-weight: 800;
        cursor: pointer; opacity: 0.88; pointer-events: auto; touch-action: manipulation;
        box-shadow: 0 2px 10px rgba(0,0,0,0.5);
      }
      .sub-pause-chip:active { opacity: 1; transform: scale(0.96); }
      .sub-backdrop {
        position: fixed; top: 0; left: 0; width: 100vw; height: 100dvh;
        z-index: 2147483018;
        background: rgba(2,7,4,0.86);
        display: none; align-items: center; justify-content: center;
        padding: calc(8px + env(safe-area-inset-top, 0px)) 8px calc(8px + env(safe-area-inset-bottom, 0px));
        pointer-events: auto; overscroll-behavior: contain;
      }
      .sub-backdrop.open { display: flex; }
      .sub-dlg {
        width: min(calc(100% - 4px), 560px); max-width: 100%;
        height: min(calc(100% - 4px), 680px); max-height: calc(100% - 4px);
        background: var(--bg); border: 1.5px solid var(--cyan);
        display: flex; flex-direction: column; overflow: hidden;
      }
      .sub-hdr {
        flex-shrink: 0; display: flex; justify-content: space-between; align-items: center;
        gap: 6px; padding: 8px 10px; background: var(--panel);
        border-bottom: 1px solid rgba(56,242,255,0.3); font-weight: 800; color: var(--cyan);
        min-width: 0;
      }
      .sub-hdr-left { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }
      .sub-hdr-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .sub-rail {
        flex-shrink: 0; display: flex; background: var(--inset);
        border-bottom: 1px solid rgba(56,242,255,0.2);
      }
      .sub-rbtn {
        flex: 1 1 0; min-width: 0; border: none; background: transparent;
        color: var(--mid); padding: 9px 4px; font-family: inherit; font-size: 11.5px;
        font-weight: 700; white-space: nowrap; cursor: pointer; touch-action: manipulation;
      }
      .sub-rbtn.active { background: var(--cyan); color: #041016; font-weight: 800; }
      .sub-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
        overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
        padding: 10px; display: flex; flex-direction: column; gap: 9px;
      }
      .card {
        background: var(--card); border-left: 3px solid var(--cyan);
        padding: 8px 9px; display: flex; flex-direction: column; gap: 6px;
        min-width: 0; overflow-wrap: anywhere;
      }
      .card.gold { border-left-color: var(--gold); }
      .card.ok { border-left-color: var(--green); }
      .card.warn { border-left-color: var(--gold); background: rgba(255,204,0,0.06); }
      .card.danger { border-left-color: var(--crimson); }
      .card-title { font-weight: 800; color: var(--gold-hi); font-size: 12px; display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
      .step-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 2px; font-size: 10px; font-weight: 800; background: var(--inset); border: 1px solid rgba(255,255,255,0.16); color: var(--mid); }
      .step-pill.ok { border-color: rgba(0,255,102,0.5); color: var(--green); }
      .step-pill.warn { border-color: rgba(255,204,0,0.55); color: var(--gold-hi); }
      .step-pill.err { border-color: rgba(255,46,85,0.55); color: #ff9eb0; }
      .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; min-width: 0; }
      .row-nowrap { display: flex; gap: 6px; align-items: center; min-width: 0; }
      .opt-row {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        padding: 4px 0; border-bottom: 1px dashed rgba(255,255,255,0.07); min-width: 0;
      }
      .opt-row:last-child { border-bottom: none; }
      .opt-info { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-width: 0; }
      .opt-lbl { font-weight: 700; color: var(--txt); font-size: 11.5px; }
      .opt-sub, .sub-note { font-size: 10.5px; color: var(--mid); line-height: 1.48; overflow-wrap: anywhere; }
      .btn {
        appearance: none; min-height: 32px; display: inline-flex; align-items: center; justify-content: center;
        background: var(--panel); color: var(--txt);
        border: 1px solid var(--border); padding: 6px 9px;
        font-family: inherit; font-size: 11.5px; font-weight: 700; line-height: 1.25;
        cursor: pointer; touch-action: manipulation;
        white-space: normal; text-align: center; max-width: 100%; flex-shrink: 0;
      }
      .btn:active:not(:disabled) { transform: scale(0.96); filter: brightness(1.18); }
      .btn:disabled { opacity: 0.5; cursor: default; }
      .btn.on { background: var(--green); color: #050d08; border-color: var(--green); font-weight: 800; }
      .btn.gold { background: var(--gold); color: #050d08; border-color: var(--gold); font-weight: 800; }
      .btn.cyan { background: rgba(56,242,255,0.14); color: var(--cyan); border-color: var(--cyan); }
      .btn.red { background: rgba(255,46,85,0.2); color: #ff9eb0; border-color: var(--crimson); }
      .inp, .sel, .ta {
        width: 100%; max-width: 100%; min-width: 0;
        background: var(--inset); color: var(--txt);
        border: 1px solid var(--border); padding: 6px 8px;
        font-family: inherit; font-size: 16px; line-height: 1.35;
        touch-action: manipulation;
      }
      .sel.compact { width: auto; max-width: 100%; }
      .ta { min-height: 92px; resize: vertical; }
      .sub-dry-ta { min-height: 160px; font-size: 16px; line-height: 1.45; }
      .diag-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 6px; }
      .diag-box { background: var(--inset); border: 1px solid rgba(255,255,255,0.12); padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .diag-box.ok { border-color: rgba(0,255,102,0.42); }
      .diag-box.warn { border-color: rgba(255,204,0,0.52); }
      .diag-top { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-weight: 800; font-size: 11px; }
      .rx-guide-box { background: var(--inset); border: 1px dashed rgba(255,204,0,0.52); border-left: 3px solid var(--gold); padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; }
      .rx-guide-box.subtle { border-color: rgba(56,242,255,0.32); border-left-color: var(--cyan); }
      .ok-txt { color: var(--green); }
      .warn-txt { color: var(--gold-hi); }
      .err-txt { color: #ff9eb0; }
      .fold { background: var(--panel); border: 1px solid rgba(255,255,255,0.08); border-left: 2px solid var(--cyan); padding: 7px 8px; min-width: 0; }
      .fold summary { cursor: pointer; font-weight: 800; color: var(--cyan); font-size: 11.5px; user-select: none; }
      .fold-body { margin-top: 8px; display: flex; flex-direction: column; gap: 7px; min-width: 0; }
      .sub-pre {
        margin: 0; padding: 7px 8px; background: var(--inset);
        border: 1px solid rgba(255,255,255,0.1); color: var(--txt);
        font-family: inherit; font-size: 11px; line-height: 1.45;
        white-space: pre-wrap; word-break: break-word; max-height: 220px; overflow: auto;
      }
      .chk-lbl { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--txt); cursor: pointer; }
      .chk-lbl input { width: 16px; height: 16px; margin: 0; flex-shrink: 0; }
      .sub-dry-mask {
        position: fixed; top: 0; left: 0; width: 100vw; height: 100dvh; z-index: 2147483032;
        background: rgba(2,7,4,0.88); display: flex; align-items: center; justify-content: center;
        padding: calc(10px + env(safe-area-inset-top, 0px)) calc(10px + env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px)) calc(10px + env(safe-area-inset-left, 0px));
        pointer-events: auto; overscroll-behavior: contain;
      }
      .sub-dry-card {
        width: min(calc(100% - 4px), 520px); max-width: 100%; max-height: calc(100% - 4px);
        overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
        background: var(--bg); border: 1.5px solid var(--gold); padding: 10px;
        display: flex; flex-direction: column; gap: 8px;
      }
      .sub-dry-head { font-weight: 800; color: var(--gold-hi); font-size: 12px; }
      .sub-toast-stack {
        position: fixed; top: calc(88px + env(safe-area-inset-top, 0px));
        left: 50vw; transform: translateX(-50%); z-index: 2147483036;
        display: flex; flex-direction: column; gap: 6px;
        width: min(calc(100vw - 24px), 380px); pointer-events: none;
      }
      .sub-toast {
        pointer-events: auto; background: var(--toast-bg);
        border: 1.5px solid var(--gold); border-left-width: 4px;
        padding: 8px 11px; font-size: 11.5px; font-weight: 700;
        box-shadow: 0 4px 16px rgba(0,0,0,0.65); overflow-wrap: anywhere;
      }
      .sub-toast-success { border-color: var(--green); }
      .sub-toast-warn { border-color: var(--gold); color: var(--gold-hi); }
      .sub-toast-error { border-color: var(--crimson); color: #ffb3c1; }
      .sub-toast-info { border-color: var(--cyan); }
      .sub-toast.out { opacity: 0; transition: opacity 0.16s ease; }
    `;
  }

  function ensureMounted() {
    if (!hostDoc.body) return false;
    if (extRoot && extRoot.isConnected) { syncFabVisibility(); return true; }
    if (activeDragCleanup) activeDragCleanup();
    hostDoc.getElementById(EXT_ROOT_ID)?.remove();
    extRoot = hostDoc.createElement('div');
    extRoot.id = EXT_ROOT_ID;
    extRoot.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    extShadow = extRoot.attachShadow({ mode: 'open' });

    const st = el('style', null, buildCSS());
    extFab = el('button', 'sub-fab', '⚡ 副API');
    extFab.type = 'button';
    bindFabDrag(extFab);

    statusPill = el('div', 'sub-pill-bar', '');
    statusPill.addEventListener('click', () => {
      if (typeof pillClickHandler === 'function') {
        const fn = pillClickHandler;
        fn();
      }
    });

    pauseChip = el('button', 'sub-pause-chip', '⏸ 副AI已暂停 · 点此恢复');
    pauseChip.type = 'button';
    pauseChip.addEventListener('click', () => {
      CFG.paused = false;
      saveConfig(true);
      syncFabVisibility();
      syncCoreTerminalAction();
      if (modalOpen) renderModal();
      notify('success', '已恢复副 AI 自动记账');
    });

    extBackdrop = el('div', 'sub-backdrop');
    extBackdrop.addEventListener('click', (e) => {
      if (Date.now() - modalOpenedAt < 350) return;
      if (e.target === extBackdrop) closeModal();
    });

    extShadow.append(st, extFab, statusPill, pauseChip, extBackdrop);
    hostDoc.body.appendChild(extRoot);
    syncFabVisibility();
    syncBackdropViewport();
    return true;
  }

  function bindTwoStepBtn(btn, normalTxt, confirmTxtOrFn, actionFn, timeoutMs = 3200) {
    let armed = false, timer = null;
    const reset = () => {
      armed = false; clearTimeout(timer); timer = null;
      if (btn.isConnected && !btn.disabled) { btn.textContent = normalTxt; btn.classList.remove('red'); }
    };
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      if (!armed) {
        armed = true;
        btn.textContent = typeof confirmTxtOrFn === 'function' ? confirmTxtOrFn() : confirmTxtOrFn;
        btn.classList.add('red');
        clearTimeout(timer);
        timer = setTimeout(reset, timeoutMs);
        return;
      }
      reset();
      await actionFn();
    });
  }

  function createPersistentFold(stateKey, summaryText, defaultOpen = false) {
    const det = el('details', 'fold');
    const isOpen = uiFoldState[stateKey] === null || uiFoldState[stateKey] === undefined
      ? Boolean(defaultOpen)
      : Boolean(uiFoldState[stateKey]);
    if (isOpen) det.open = true;
    det.addEventListener('toggle', () => { uiFoldState[stateKey] = det.open; });
    det.appendChild(el('summary', null, summaryText));
    return det;
  }

  function closeModal() {
    saveConfig(true);
    modalOpen = false;
    if (extBackdrop) extBackdrop.classList.remove('open');
  }

  async function openModal(section = null) {
    if (!ensureMounted()) return;
    if (section) uiActiveSection = section;
    modalOpen = true;
    modalOpenedAt = Date.now();
    syncBackdropViewport();
    extBackdrop.classList.add('open');
    await scanWorldbooksReadOnly();
    const metaList = await getAiFloorMetaList(60);
    lastAiFloorMetaList = metaList;
    const ids = metaList.map(x => x.floorId);
    if (ids.length > 0 && (uiSelectedFloor < 1 || !ids.includes(uiSelectedFloor))) {
      uiSelectedFloor = ids[0];
    }
    if (ids.length > 0 && (uiRangeStart < 1 || !ids.includes(uiRangeStart))) {
      uiRangeStart = ids[Math.min(ids.length - 1, 4)];
    }
    renderModal(metaList);
  }

  function renderModal(cachedMetaList = null) {
    if (!modalOpen || !extBackdrop) return;
    if (Array.isArray(cachedMetaList)) lastAiFloorMetaList = cachedMetaList;
    const prevBody = extBackdrop.querySelector('.sub-body');
    const prevScroll = prevBody ? prevBody.scrollTop : 0;

    const dlg = el('div', 'sub-dlg');
    const hdr = el('div', 'sub-hdr');
    const hdrLeft = el('div', 'sub-hdr-left');
    if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') {
      const bBack = el('button', 'btn gold', '← 返回中枢');
      bBack.type = 'button';
      bBack.addEventListener('click', () => { closeModal(); hostWin.__MVU_CORE__?.openTerminal?.('back'); });
      hdrLeft.appendChild(bBack);
    }
    hdrLeft.appendChild(el('span', 'sub-hdr-title', `⚡ 副API编译 v${EXT_VER}`));
    const bClose = el('button', 'btn red', '✕ 关闭');
    bClose.type = 'button';
    bClose.addEventListener('click', closeModal);
    hdr.append(hdrLeft, bClose);
    dlg.appendChild(hdr);

    const rail = el('div', 'sub-rail');
    [
      ['main', '⚡ 配置总览'],
      ['ops', '🔁 重编清理'],
      ['prompts', '📝 提示词'],
      ['logs', `📜 记录(${blackboxLogs.length})`]
    ].forEach(([id, lbl]) => {
      const b = el('button', `sub-rbtn${uiActiveSection === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', async () => {
        saveConfig(true);
        uiActiveSection = id;
        if (id === 'ops') {
          const list = await getAiFloorMetaList(60);
          renderModal(list);
        } else {
          renderModal();
        }
      });
      rail.appendChild(b);
    });
    dlg.appendChild(rail);

    const body = el('div', 'sub-body');

    if (uiActiveSection === 'main') {
      renderMainTab(body);
    } else if (uiActiveSection === 'ops') {
      renderOpsTab(body, lastAiFloorMetaList);
    } else if (uiActiveSection === 'prompts') {
      renderPromptsTab(body);
    } else {
      renderLogsTab(body);
    }

    dlg.appendChild(body);
    extBackdrop.replaceChildren(dlg);
    if (prevScroll > 0) body.scrollTop = prevScroll;
  }

  function renderMainTab(body) {
    const scan = lastWbScan || { hasDslCore: false, matchedDomains: [], conflicts: [], dualManagedBooks: [] };
    const rxScan = lastRegexScan || { readable: false, d2Enabled: null, d0Enabled: null, dualAligned: null };
    const hasCore = Boolean(hostWin.__MVU_CORE__);
    const chanReady = isChannelReadySync();
    const chanTestedOk = lastTestStatus.ok === true;
    const wbClean = scan.conflicts.length === 0;

    const addToggle = (box, key, lbl, sub, onChg = null) => {
      const row = el('div', 'opt-row');
      const info = el('div', 'opt-info', null, [el('span', 'opt-lbl', lbl), el('span', 'opt-sub', sub)]);
      const b = el('button', `btn${CFG[key] ? ' on' : ''}`, CFG[key] ? '● 开启' : '○ 关闭');
      b.type = 'button';
      b.addEventListener('click', () => {
        const nextVal = !CFG[key];
        CFG[key] = nextVal;
        saveConfig(true);
        if (typeof onChg === 'function') onChg(nextVal);
        renderModal();
        notify('info', `${lbl}：已${nextVal ? '开启' : '关闭'}`);
      });
      row.append(info, b);
      box.appendChild(row);
    };

    /* ---- Step 1：独立副 API 渠道（测通后可折叠为绿灯摘要） ---- */
    const step1Card = el('div', `card ${chanTestedOk ? 'ok' : (chanReady ? '' : 'warn')}`);
    const step1Title = el('div', 'card-title');
    const step1BadgeTxt = chanTestedOk
      ? `● 畅通 (${lastTestStatus.text})`
      : (lastTestStatus.ok === false
        ? '✕ 连接异常'
        : (CFG.channelMode === 'tavern_profile' ? '● 复用酒馆连接' : (chanReady ? '○ 待测通' : '⚠ 未填配置')));
    const step1BadgeCls = chanTestedOk ? 'ok' : (lastTestStatus.ok === false ? 'err' : (CFG.channelMode === 'tavern_profile' ? 'ok' : 'warn'));
    step1Title.append(
      el('span', null, '① 独立副 API 渠道（零改动主 API）'),
      el('span', `step-pill ${step1BadgeCls}`, step1BadgeTxt)
    );
    step1Card.appendChild(step1Title);

    const defaultChanOpen = !chanTestedOk && CFG.channelMode !== 'tavern_profile';
    const chanSummaryTxt = CFG.channelMode === 'tavern_profile'
      ? '渠道摘要：复用酒馆当前预设（点击展开切换）'
      : `渠道摘要：${CFG.model || '未填模型'} · ${CFG.channelMode === 'direct_fetch' ? '浏览器直连' : '酒馆后端转发'}（点击展开修改）`;
    const chanFold = createPersistentFold('channel', chanSummaryTxt, defaultChanOpen);
    const chanBody = el('div', 'fold-body');

    const modeSel = el('select', 'sel');
    [
      ['tavern_proxy', '酒馆后端转发（手机推荐 · 零跨域 CORS）'],
      ['direct_fetch', '浏览器直连 OpenAI 兼容（极速 · 需接口允许跨域）'],
      ['tavern_profile', '复用酒馆当前 API 连接（免填 Key · 走 quiet 请求）']
    ].forEach(([v, lbl]) => {
      const o = el('option', null, lbl); o.value = v;
      if (CFG.channelMode === v) o.selected = true;
      modeSel.appendChild(o);
    });
    modeSel.addEventListener('change', () => {
      CFG.channelMode = modeSel.value;
      saveConfig(true);
      uiFoldState.channel = true;
      renderModal();
    });
    chanBody.appendChild(modeSel);

    if (CFG.channelMode !== 'tavern_profile') {
      if (CFG.channelMode === 'tavern_proxy') {
        const srcRow = el('div', 'opt-row');
        srcRow.appendChild(el('div', 'opt-info', null, [el('span', 'opt-lbl', '接口协议类型'), el('span', 'opt-sub', '绝大多数中转站/DeepSeek/硅基流动选 openai')]));
        const srcSel = el('select', 'sel compact');
        [['openai', 'OpenAI 兼容'], ['claude', 'Claude'], ['makersuite', 'Google AI Studio'], ['custom', 'Custom']].forEach(([v, l]) => {
          const o = el('option', null, l); o.value = v;
          if (CFG.apiSource === v) o.selected = true;
          srcSel.appendChild(o);
        });
        srcSel.addEventListener('change', () => { CFG.apiSource = srcSel.value; saveConfig(true); });
        srcRow.appendChild(srcSel);
        chanBody.appendChild(srcRow);
      }

      const urlInp = el('input', 'inp');
      urlInp.placeholder = '接口地址，例如 https://api.openai.com/v1';
      urlInp.value = CFG.apiUrl || '';
      urlInp.addEventListener('input', () => { CFG.apiUrl = urlInp.value.trim(); saveConfig(false); });
      urlInp.addEventListener('change', () => { CFG.apiUrl = urlInp.value.trim(); saveConfig(true); });

      const keyWrap = el('div', 'row-nowrap');
      const keyInp = el('input', 'inp');
      keyInp.type = uiShowApiKey ? 'text' : 'password';
      keyInp.style.flex = '1';
      keyInp.placeholder = 'API Key（仅存于本机浏览器 localStorage）';
      keyInp.value = CFG.apiKey || '';
      keyInp.addEventListener('input', () => { CFG.apiKey = keyInp.value.trim(); saveConfig(false); });
      keyInp.addEventListener('change', () => { CFG.apiKey = keyInp.value.trim(); saveConfig(true); });
      const keyVisBtn = el('button', 'btn', uiShowApiKey ? '🙈 隐藏' : '👁 显示');
      keyVisBtn.type = 'button';
      keyVisBtn.addEventListener('click', () => {
        uiShowApiKey = !uiShowApiKey;
        keyInp.type = uiShowApiKey ? 'text' : 'password';
        keyVisBtn.textContent = uiShowApiKey ? '🙈 隐藏' : '👁 显示';
      });
      keyWrap.append(keyInp, keyVisBtn);

      const modInp = el('input', 'inp');
      modInp.placeholder = '副模型名，例如 gemini-2.5-flash / deepseek-chat';
      modInp.value = CFG.model || '';
      modInp.addEventListener('input', () => { CFG.model = modInp.value.trim(); saveConfig(false); });
      modInp.addEventListener('change', () => { CFG.model = modInp.value.trim(); saveConfig(true); });

      chanBody.append(
        el('div', 'sub-note', '接口地址 (Base URL)'), urlInp,
        el('div', 'sub-note', 'API Key'), keyWrap,
        el('div', 'sub-note', '副模型名称 (Model)'), modInp
      );
    }

    const testRow = el('div', 'row');
    const bTest = el('button', 'btn cyan', '⚡ 测试渠道连通性');
    bTest.type = 'button';
    bTest.addEventListener('click', async () => {
      saveConfig(true);
      bTest.disabled = true; bTest.textContent = '探测中…';
      const t0 = Date.now();
      try {
        const res = await callSubApiRaw([
          { role: 'system', content: 'You are a connection probe. Reply strictly with <UpdateVariable></UpdateVariable>.' },
          { role: 'user', content: 'ping' }
        ]);
        const ms = ((Date.now() - t0) / 1000).toFixed(2);
        const okTag = /UpdateVariable/i.test(res.text);
        lastTestStatus = { ok: true, text: `${ms}s${okTag ? ' · 标签合规' : ''}` };
        uiFoldState.channel = false;
        notify('success', `副 API 连通成功，耗时 ${ms}s`);
      } catch (err) {
        const reason = diagnoseNetworkError(err, CFG.channelMode);
        lastTestStatus = { ok: false, text: reason };
        uiFoldState.channel = true;
        notify('error', reason);
      } finally {
        if (bTest.isConnected) { bTest.disabled = false; bTest.textContent = '⚡ 测试渠道连通性'; }
        if (modalOpen) renderModal();
      }
    });
    testRow.appendChild(bTest);
    chanBody.appendChild(testRow);
    chanFold.appendChild(chanBody);
    step1Card.appendChild(chanFold);
    body.appendChild(step1Card);

    /* ---- Step 2：双模世界书与正则核对 ---- */
    const step2AllOk = hasCore && wbClean && (rxScan.readable ? rxScan.dualAligned : true);
    const step2Card = el('div', `card ${step2AllOk ? 'ok' : 'warn'}`);
    const step2Title = el('div', 'card-title');
    step2Title.append(
      el('span', null, '② 双模防冲突体检（世界书 + 原生正则）'),
      el('span', `step-pill ${wbClean ? 'ok' : 'warn'}`, wbClean ? '● 世界书干净' : `⚠ ${scan.conflicts.length}条法典仍开着`)
    );
    step2Card.appendChild(step2Title);

    const grid = el('div', 'diag-grid');
    const addDiag = (title, ok, badge, sub) => {
      const d = el('div', `diag-box ${ok ? 'ok' : 'warn'}`);
      d.append(
        el('div', 'diag-top', null, [el('span', null, title), el('span', ok ? 'ok-txt' : 'warn-txt', badge)]),
        el('div', 'sub-note', sub)
      );
      grid.appendChild(d);
    };
    addDiag('核心引擎', hasCore, hasCore ? '● 已连接' : '○ 未连接', hasCore ? `v${hostWin.__MVU_CORE__.version}` : '请确认已启用 MVU 核心引擎');
    addDiag('世界书法典', scan.hasDslCore, scan.hasDslCore ? '● 已随动' : '○ 兜底',
      scan.hasDslCore ? `已命中：${scan.matchedDomains.join(' + ')}` : (CFG.useFallbackDsl ? '自动使用内置微型兜底法典' : '未检测到 [MVU_DSL_CORE]'));
    addDiag('主AI隔离', wbClean, wbClean ? '● 干净' : `⚠ ${scan.conflicts.length}条开着`,
      wbClean ? '主 AI 不再看到旧代码法典' : '主 AI 仍在看旧代码法典，易重复记账');
    if (rxScan.readable) {
      addDiag('原生正则', Boolean(rxScan.dualAligned), rxScan.dualAligned ? '● 已对齐' : '⚠ 待切换',
        `D2+:${rxScan.d2Enabled ? '开' : '关'} ｜ D0+:${rxScan.d0Enabled ? '开' : '关'}（双模需 关D2+/开D0+）`);
    } else {
      addDiag('原生正则', true, 'ℹ 手动核对', '双模请在酒馆正则：关 D2+、开 D0+');
    }
    step2Card.appendChild(grid);

    if (!rxScan.readable || !rxScan.dualAligned) {
      const rxNeedAction = Boolean(rxScan.readable && !rxScan.dualAligned);
      const rxBox = el('div', `rx-guide-box${rxNeedAction ? '' : ' subtle'}`);
      const d2StatusTxt = rxScan.readable ? (rxScan.d2Enabled ? '（当前:开 → 请关闭）' : '（当前:关 ✓）') : '（请关闭）';
      const d0StatusTxt = rxScan.readable ? (rxScan.d0Enabled ? '（当前:开 ✓）' : '（当前:关 → 请开启）') : '（请开启）';
      rxBox.append(
        el('div', 'opt-lbl', rxNeedAction ? '⚠ 双模原生正则尚未对齐（请去酒馆「正则」面板切换以下 2 条）' : 'ℹ 双模原生正则快速核对（酒馆「正则」面板）'),
        el('div', 'sub-note', `1) 关：剥离历史变量 (D2+·单模开/双模关) ${d2StatusTxt}`),
        el('div', 'sub-note', `2) 开：双模提示词去噪 · 剥离全部变量 (D0+·双模开) ${d0StatusTxt}`)
      );
      const copySearchKey = async (kw, lbl) => {
        const res = await copyTextWithFallback(kw, rxBox);
        if (res.ok) {
          notify('success', `已复制「${kw}」，请粘贴到酒馆正则搜索框即可定位 ${lbl}`);
        } else {
          notify('warn', `当前非 HTTPS 环境不支持自动复制，已在下方展开并全选「${kw}」请长按复制`);
        }
      };
      const rxRow = el('div', 'row');
      const bCopyD2 = el('button', 'btn', '📋 复制 D2+ 搜索词');
      bCopyD2.type = 'button';
      bCopyD2.addEventListener('click', () => copySearchKey('剥离历史变量', 'D2+ 规则'));
      const bCopyD0 = el('button', 'btn cyan', '📋 复制 D0+ 搜索词');
      bCopyD0.type = 'button';
      bCopyD0.addEventListener('click', () => copySearchKey('剥离全部变量', 'D0+ 规则'));
      rxRow.append(bCopyD2, bCopyD0);
      rxBox.appendChild(rxRow);
      step2Card.appendChild(rxBox);
    }

    if (scan.dualManagedBooks.length > 0) {
      const bookTxt = scan.dualManagedBooks.join('、');
      step2Card.appendChild(el('div', 'sub-note',
        scan.conflicts.length > 0
          ? `⚠ 《${bookTxt}》仍有 ${scan.conflicts.length} 条主 AI 代码法典开启；点击下方辅助一键关灯（注意：同步影响绑定该世界书的其他对话）。`
          : `✓ 《${bookTxt}》世界书已对齐双模。请确认酒馆正则面板已「关」[剥离历史变量 D2+]、「开」[双模剥离全部变量 D0+]。`
      ));
      const wbRow = el('div', 'row');
      const bToDual = el('button', 'btn gold', '⚡ 一键关灯切双模');
      bToDual.type = 'button';
      bindTwoStepBtn(bToDual, '⚡ 一键关灯切双模', `⚠ 确认修改《${bookTxt.slice(0, 12)}》?`, () => alignWorldbookForMode(true));
      const bToSingle = el('button', 'btn', '↩ 恢复单模开关');
      bToSingle.type = 'button';
      bindTwoStepBtn(bToSingle, '↩ 恢复单模开关', '⚠ 确认恢复单模开关?', () => alignWorldbookForMode(false));
      const bRescan = el('button', 'btn cyan', '↻ 重新体检');
      bRescan.type = 'button';
      bRescan.addEventListener('click', async () => { await scanWorldbooksReadOnly(); renderModal(); notify('info', '世界书与正则体检已刷新'); });
      wbRow.append(bToDual, bToSingle, bRescan);
      step2Card.appendChild(wbRow);
    } else {
      const wbRow = el('div', 'row');
      const bRescan = el('button', 'btn cyan', '↻ 重新体检');
      bRescan.type = 'button';
      bRescan.addEventListener('click', async () => { await scanWorldbooksReadOnly(); renderModal(); notify('info', '世界书与正则体检已刷新'); });
      wbRow.appendChild(bRescan);
      step2Card.appendChild(wbRow);
    }
    body.appendChild(step2Card);

    /* ---- Step 3：启用双模记账与高频操作 ---- */
    const step3Card = el('div', 'card gold');
    const step3Title = el('div', 'card-title');
    step3Title.append(
      el('span', null, '③ 开启副 AI 自动记账与快捷控制'),
      el('span', `step-pill ${CFG.enabled ? (CFG.paused ? 'warn' : 'ok') : ''}`, CFG.enabled ? (CFG.paused ? '⏸ 已暂停' : '● 运行中') : '○ 未开启')
    );
    step3Card.appendChild(step3Title);

    addToggle(step3Card, 'enabled', '副 AI 自动记账（双模总开关）', '开启后主 AI 专心写故事，副 AI 后台默默编译变量并回写落盘', (nextVal) => {
      syncFabVisibility();
      syncCoreTerminalAction();
      if (nextVal) {
        if (!isChannelReadySync()) {
          notify('warn', '已开启总开关，但尚未填全副 API 地址/模型，请先在步骤 ① 补全并测通');
        } else if (scan.conflicts.length > 0) {
          notify('warn', `已开启总开关，但世界书仍有 ${scan.conflicts.length} 条主 AI 代码法典未关，建议在步骤 ② 点「一键关灯切双模」`);
        }
      }
    });
    addToggle(step3Card, 'paused', '⏸ 临时暂停自动记账（连抽 Swipe 省钱）', '挑文风时开启不扣副 API 费用（屏幕右上角会挂恢复胶囊），挑中后点下方「重编最新楼」一次结算', () => {
      syncFabVisibility();
      syncCoreTerminalAction();
    });

    const fastRow = el('div', 'row');
    const bNow = el('button', 'btn gold', '⚡ 重编最新楼');
    bNow.type = 'button';
    bNow.disabled = batchRunning;
    bNow.addEventListener('click', async () => {
      const list = await getAiFloorList(5);
      if (!list.length) return notify('warn', '当前对话暂无 AI 楼层');
      enqueueCompile(() => compileFloorCore(list[0], { manual: true, forceOverwrite: true, token: sessionToken }));
    });
    const bBackfill = el('button', 'btn cyan', '🔍 一键补漏(近20楼)');
    bBackfill.type = 'button';
    bBackfill.disabled = batchRunning;
    bBackfill.addEventListener('click', () => backfillMissingFloors(20));
    fastRow.append(bNow, bBackfill);
    if (batchRunning) {
      const bStop = el('button', 'btn red', '⏹ 中止批量');
      bStop.type = 'button';
      bStop.addEventListener('click', () => { batchAbortFlag = true; activeAbortCtrl?.abort('user_stop'); });
      fastRow.appendChild(bStop);
    }
    step3Card.appendChild(fastRow);

    const adv = createPersistentFold('mainAdv', '⚙️ 编译参数、回看窗口与浮标选项', false);
    const advBody = el('div', 'fold-body');

    const addNumRow = (key, lbl, sub, min, max, step = 1) => {
      const row = el('div', 'opt-row');
      row.appendChild(el('div', 'opt-info', null, [el('span', 'opt-lbl', lbl), el('span', 'opt-sub', sub)]));
      const inp = el('input', 'inp');
      inp.type = 'number'; inp.min = String(min); inp.max = String(max); inp.step = String(step);
      inp.style.width = '86px'; inp.style.flexShrink = '0';
      inp.value = String(CFG[key]);
      inp.addEventListener('change', () => {
        const n = Number(inp.value);
        if (Number.isFinite(n)) {
          CFG[key] = Math.max(min, Math.min(max, n));
          inp.value = String(CFG[key]);
          saveConfig(true);
        }
      });
      row.appendChild(inp);
      advBody.appendChild(row);
    };

    addNumRow('lookbackTurns', '回看前文轮数 (0~3)', '默认 0 最省钱吃缓存；意识流卡常跨轮结算可调 1~2', 0, 3, 1);
    addNumRow('temperature', '编译温度 (0~1)', '推荐 0 保证确定性输出', 0, 1, 0.1);
    addNumRow('maxTokens', '最大输出 Token', '常规 1024；带内置思考链的小模型建议 2048', 256, 8192, 128);
    addNumRow('timeoutSec', '超时上限 (秒)', '网络较慢或思考模型可调至 45~60 秒', 10, 180, 5);
    addToggle(advBody, 'dryRunConfirm', '🧪 预演确认模式（支持原地微调）', '编译完先弹窗核对与编辑代码，点确认才写入楼层');
    addToggle(advBody, 'silentOnNonMvu', '非 MVU 纯叙事卡自动静默跳过', '未启用账本且未绑 MVU 世界书时绝不消耗副 API 费用');
    addToggle(advBody, 'includeGlobalWb', '扫描全局世界书（默认关防串题材）', '仅当你的 MVU 规则书放在全局世界书时开启', () => { scanWorldbooksReadOnly().catch(() => {}); });
    addToggle(advBody, 'showFloatingBall', '屏幕显示「⚡ 副API」独立浮标', '平时已集成在「⚙️ 总控」顶部，按需开启独立浮标', () => syncFabVisibility());

    adv.appendChild(advBody);
    step3Card.appendChild(adv);
    body.appendChild(step3Card);
  }

  function renderOpsTab(body, metaListArg) {
    const metaList = Array.isArray(metaListArg) ? metaListArg : [];
    const fmtFloorOpt = (item, idx) => {
      const latestTag = idx === 0 ? '(最新)' : '';
      const statusTag = item.hasTag ? '✓已编' : '⚠缺变量';
      return `第${item.floorId}楼${latestTag} [${statusTag}] · ${item.preview}`;
    };

    const c1 = el('div', 'card gold');
    c1.appendChild(el('div', 'card-title', '🔁 单楼重编与自然语言纠偏'));
    c1.appendChild(el('div', 'sub-note', '手改了某楼正文，或副 AI 漏算某件物品时使用。重编历史中间楼后，核心引擎会自动顺延重算后续全部楼层。'));

    const fSel = el('select', 'sel');
    if (metaList.length === 0) {
      fSel.appendChild(el('option', null, '（当前对话暂无可编译 AI 楼层）'));
    } else {
      metaList.forEach((item, idx) => {
        const o = el('option', null, fmtFloorOpt(item, idx));
        o.value = String(item.floorId);
        if (item.floorId === uiSelectedFloor) o.selected = true;
        fSel.appendChild(o);
      });
    }
    fSel.addEventListener('change', () => { uiSelectedFloor = Number(fSel.value); });

    const hintRow = el('div', 'row-nowrap');
    const hintInp = el('input', 'inp');
    hintInp.style.flex = '1';
    hintInp.placeholder = '可选纠偏口令（例：少扣1瓶红药，且林默已离场）';
    hintInp.value = uiOverrideHint;
    hintInp.addEventListener('input', () => { uiOverrideHint = hintInp.value; });
    const bClearHint = el('button', 'btn', '✕');
    bClearHint.type = 'button';
    bClearHint.title = '清空纠偏口令';
    bClearHint.addEventListener('click', () => { uiOverrideHint = ''; hintInp.value = ''; });
    hintRow.append(hintInp, bClearHint);

    const r1 = el('div', 'row');
    const bRecompile = el('button', 'btn gold', '⚡ 重编此楼');
    bRecompile.type = 'button';
    bRecompile.disabled = batchRunning || metaList.length === 0;
    bRecompile.addEventListener('click', () => {
      const target = uiSelectedFloor > 0 ? uiSelectedFloor : metaList[0].floorId;
      const hint = uiOverrideHint.trim();
      enqueueCompile(() => compileFloorCore(target, {
        manual: true,
        forceOverwrite: true,
        overrideHint: hint,
        clearHintOnSuccess: true,
        token: sessionToken
      }));
    });

    const bWithdraw = el('button', 'btn red', '↩ 撤回此楼变量');
    bWithdraw.type = 'button';
    bWithdraw.disabled = batchRunning || metaList.length === 0;
    bindTwoStepBtn(bWithdraw, '↩ 撤回此楼变量', () => `⚠ 确认移除第 ${uiSelectedFloor > 0 ? uiSelectedFloor : metaList[0].floorId} 楼变量?`, () => {
      const target = uiSelectedFloor > 0 ? uiSelectedFloor : metaList[0].floorId;
      return withdrawFloorVariables(target);
    });
    r1.append(bRecompile, bWithdraw);
    c1.append(fSel, hintRow, r1);
    body.appendChild(c1);

    const c2 = el('div', 'card');
    c2.appendChild(el('div', 'card-title', '📦 串行补漏与区间重编'));
    c2.appendChild(el('div', 'sub-note', '严格从早到晚逐楼等待核心落盘后再编下一楼，确保数值链条严丝合缝。'));
    const r2 = el('div', 'row');
    const bMiss20 = el('button', 'btn cyan', '🔍 补漏近 20 楼');
    bMiss20.type = 'button'; bMiss20.disabled = batchRunning;
    bMiss20.addEventListener('click', () => backfillMissingFloors(20));

    const bMiss50 = el('button', 'btn', '🔍 补漏近 50 楼');
    bMiss50.type = 'button'; bMiss50.disabled = batchRunning;
    bMiss50.addEventListener('click', () => backfillMissingFloors(50));
    r2.append(bMiss20, bMiss50);

    const rangeSel = el('select', 'sel');
    if (metaList.length === 0) {
      rangeSel.appendChild(el('option', null, '（无可重编楼层）'));
    } else {
      const ascList = metaList.slice().reverse();
      ascList.forEach((item) => {
        const idxDesc = metaList.indexOf(item);
        const o = el('option', null, `从 ${fmtFloorOpt(item, idxDesc)} 起`);
        o.value = String(item.floorId);
        if (item.floorId === uiRangeStart) o.selected = true;
        rangeSel.appendChild(o);
      });
    }
    rangeSel.addEventListener('change', () => { uiRangeStart = Number(rangeSel.value); });

    const rRange = el('div', 'row');
    const bRange = el('button', 'btn gold', '🔁 从选定楼起全量重编');
    bRange.type = 'button'; bRange.disabled = batchRunning || metaList.length === 0;
    bindTwoStepBtn(bRange, '🔁 从选定楼起全量重编', () => {
      const startFid = uiRangeStart > 0 ? uiRangeStart : metaList[metaList.length - 1].floorId;
      return `⚠ 确认重编 L${startFid}~最新?`;
    }, () => {
      const startFid = uiRangeStart > 0 ? uiRangeStart : metaList[metaList.length - 1].floorId;
      return recompileRangeFrom(startFid);
    });
    rRange.appendChild(bRange);
    if (batchRunning) {
      const bAbort = el('button', 'btn red', '⏹ 立即中止批量');
      bAbort.type = 'button';
      bAbort.addEventListener('click', () => { batchAbortFlag = true; activeAbortCtrl?.abort('user_stop'); });
      rRange.appendChild(bAbort);
    }
    c2.append(r2, el('div', 'sub-note', '区间重编起始楼层（仅列有效 AI 楼层）：'), rangeSel, rRange);
    body.appendChild(c2);

    const c3 = el('div', 'card danger');
    c3.appendChild(el('div', 'card-title', '🧹 清理正文标签与清空本局账本'));
    c3.appendChild(el('div', 'sub-note', '精准键级清理，绝不删除剧情文字，也不误伤第三方变量。注意：单独剥离正文标签后，后续若编辑历史楼层将无法依据旧标签级联重算，建议仅在弃用变量或全量重编前使用。'));

    const rStrip = el('div', 'row');
    const bStripAll = el('button', 'btn', '🧹 仅剥离全对话变量标签');
    bStripAll.type = 'button';
    bindTwoStepBtn(bStripAll, '🧹 仅剥离全对话变量标签', '⚠ 剥离后历史楼失重算力，确认?', () => stripBodyTagsAll(0));
    rStrip.appendChild(bStripAll);
    c3.appendChild(rStrip);

    const chk1 = el('label', 'chk-lbl');
    const c1Box = el('input'); c1Box.type = 'checkbox'; c1Box.checked = uiPurgeAtlas;
    c1Box.addEventListener('change', () => { uiPurgeAtlas = c1Box.checked; });
    chk1.append(c1Box, el('span', null, '同步清空本局地图、角色志内存与世界书托管条目（默认不选）'));

    const chk2 = el('label', 'chk-lbl');
    const c2Box = el('input'); c2Box.type = 'checkbox'; c2Box.checked = uiPurgeTags;
    c2Box.addEventListener('change', () => { uiPurgeTags = c2Box.checked; });
    chk2.append(c2Box, el('span', null, '同步剥离全对话正文 <UpdateVariable> 标签（默认不选）'));

    const bPurge = el('button', 'btn red', '🗑 彻底清空本局 MVU 账本');
    bPurge.type = 'button';
    bindTwoStepBtn(bPurge, '🗑 彻底清空本局 MVU 账本', '⚠ 再点一次彻底清零本局数值!', () => purgeChatMvuState({ alsoAtlas: uiPurgeAtlas, alsoStripTags: uiPurgeTags }));

    c3.append(chk1, chk2, el('div', 'row', null, [bPurge]));
    body.appendChild(c3);
  }

  function renderPromptsTab(body) {
    const c1 = el('div', 'card gold');
    c1.appendChild(el('div', 'card-title', '📝 给副 AI 的额外叮嘱（最简入口 · 吃满缓存）'));
    c1.appendChild(el('div', 'sub-note', '日常留空即可。若有特殊题材约定（例：“本局灵石直接折算入金钱”、“不要记录消耗品箭头”），直接写在这里即可长期生效。'));
    const extraTa = el('textarea', 'ta');
    extraTa.placeholder = '例：本局中所有银币按 1:10 折算为主角.金钱；未消耗完毕的卷轴不移除。';
    extraTa.value = CFG.extraNote || '';
    extraTa.addEventListener('input', () => { CFG.extraNote = extraTa.value; saveConfig(false); });
    extraTa.addEventListener('change', () => { CFG.extraNote = extraTa.value; saveConfig(true); notify('success', '已保存额外叮嘱'); });
    c1.appendChild(extraTa);

    const previewBtn = el('button', 'btn cyan', '👁 预览完整副提示词');
    previewBtn.type = 'button';
    const previewBox = el('pre', 'sub-pre');
    previewBox.style.display = 'none';
    previewBtn.addEventListener('click', async () => {
      saveConfig(true);
      if (previewBox.style.display !== 'none') { previewBox.style.display = 'none'; previewBtn.textContent = '👁 预览完整副提示词'; return; }
      const list = await getAiFloorList(5);
      const sampleFloor = list[0] || 0;
      const built = await buildCompilerMessages(sampleFloor);
      const totalChars = built.messages.reduce((s, m) => s + m.content.length, 0);
      previewBox.textContent = `【命中法典】${built.dslSourceTag} | 【消息段数】${built.messages.length} | 【总字数】约 ${totalChars} 字\n\n` +
        built.messages.map((m, i) => `===== [${i + 1}] ROLE: ${m.role.toUpperCase()} =====\n${m.content}`).join('\n\n');
      previewBox.style.display = 'block';
      previewBtn.textContent = '▾ 收起完整提示词预览';
    });
    c1.appendChild(el('div', 'row', null, [previewBtn]), previewBox);
    body.appendChild(c1);

    const adv = createPersistentFold('promptAdv', `🔧 进阶：副提示词语义槽位编排（${CFG.customPrompts.length} 条自定义块）`, false);
    const advBody = el('div', 'fold-body');

    const mkMiniToggle = (key, lbl, sub) => {
      const r = el('div', 'opt-row');
      r.appendChild(el('div', 'opt-info', null, [el('span', 'opt-lbl', lbl), el('span', 'opt-sub', sub)]));
      const b = el('button', `btn${CFG[key] ? ' on' : ''}`, CFG[key] ? '● 开' : '○ 关');
      b.type = 'button';
      b.addEventListener('click', () => { CFG[key] = !CFG[key]; saveConfig(true); renderModal(); });
      r.appendChild(b);
      advBody.appendChild(r);
    };
    mkMiniToggle('autoLoadWbDsl', '自动载入世界书 DSL 法典', '扫描 [MVU_DSL_CORE] 与开启态 GM 对应的同名 [MVU_DSL_EXT_*]');
    mkMiniToggle('useFallbackDsl', '无 MVU 世界书时启用微型兜底法典', '脱离 MVU 规则集跑野卡时仍能稳定编译');
    mkMiniToggle('enableAnomalyPatch', '启用离谱/异质造物判别坍缩补丁', '强制压平多体召唤、复合特效与跨体系机制至核心单一路径');
    mkMiniToggle('enablePrefill', '启用 Assistant 预填 (<UpdateVariable>)', '默认关；部分非思考模型开启可进一步杜绝废话');

    const SLOT_OPTS = [
      ['slot1_head', '槽位1 · 前置宪章(法典前·静态)'],
      ['slot2_after_dsl', '槽位2 · 规则补丁(法典后·静态)'],
      ['slot3_before_scene', '槽位3 · 本轮前文(剧情前·动态)'],
      ['slot4_tail', '槽位4 · 贴脸尾锚(绝对末尾·最强)']
    ];

    const addBtn = el('button', 'btn gold', '+ 新增独立提示词挂载块');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      CFG.customPrompts.push({
        id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: `自定义规则 #${CFG.customPrompts.length + 1}`,
        enabled: true,
        role: 'system',
        slot: 'slot2_after_dsl',
        content: ''
      });
      saveConfig(true);
      renderModal();
    });
    advBody.appendChild(el('div', 'row', null, [addBtn]));

    CFG.customPrompts.forEach((cp, idx) => {
      const box = el('div', 'card');
      const nameInp = el('input', 'inp');
      nameInp.placeholder = '模块名称'; nameInp.value = cp.name || '';
      nameInp.addEventListener('input', () => { cp.name = nameInp.value.trim(); saveConfig(false); });
      nameInp.addEventListener('change', () => { cp.name = nameInp.value.trim(); saveConfig(true); });

      const roleSel = el('select', 'sel compact');
      [['system', 'System'], ['user', 'User'], ['assistant', 'Assistant']].forEach(([v, l]) => {
        const o = el('option', null, l); o.value = v; if (cp.role === v) o.selected = true; roleSel.appendChild(o);
      });
      roleSel.addEventListener('change', () => { cp.role = roleSel.value; saveConfig(true); });

      const slotSel = el('select', 'sel');
      SLOT_OPTS.forEach(([v, l]) => {
        const o = el('option', null, l); o.value = v; if (cp.slot === v) o.selected = true; slotSel.appendChild(o);
      });
      slotSel.addEventListener('change', () => { cp.slot = slotSel.value; saveConfig(true); });

      const contentTa = el('textarea', 'ta');
      contentTa.placeholder = '输入注入副 API 的规则或指令内容…';
      contentTa.value = cp.content || '';
      contentTa.addEventListener('input', () => { cp.content = contentTa.value; saveConfig(false); });
      contentTa.addEventListener('change', () => { cp.content = contentTa.value; saveConfig(true); });

      const actRow = el('div', 'row');
      const bEn = el('button', `btn${cp.enabled ? ' on' : ''}`, cp.enabled ? '● 启用' : '○ 关闭');
      bEn.type = 'button';
      bEn.addEventListener('click', () => { cp.enabled = !cp.enabled; saveConfig(true); renderModal(); });
      const bUp = el('button', 'btn', '↑'); bUp.type = 'button'; bUp.disabled = idx === 0;
      bUp.addEventListener('click', () => { [CFG.customPrompts[idx - 1], CFG.customPrompts[idx]] = [CFG.customPrompts[idx], CFG.customPrompts[idx - 1]]; saveConfig(true); renderModal(); });
      const bDn = el('button', 'btn', '↓'); bDn.type = 'button'; bDn.disabled = idx === CFG.customPrompts.length - 1;
      bDn.addEventListener('click', () => { [CFG.customPrompts[idx + 1], CFG.customPrompts[idx]] = [CFG.customPrompts[idx], CFG.customPrompts[idx + 1]]; saveConfig(true); renderModal(); });
      const bDel = el('button', 'btn red', '✕ 删除'); bDel.type = 'button';
      bindTwoStepBtn(bDel, '✕ 删除', '确认删除?', () => { CFG.customPrompts.splice(idx, 1); saveConfig(true); renderModal(); });
      actRow.append(roleSel, bEn, bUp, bDn, bDel);

      box.append(nameInp, slotSel, contentTa, actRow);
      advBody.appendChild(box);
    });

    const builtFold = createPersistentFold('promptBuiltin', '🛡️ 编辑内置工程化人设与尾锚（建议保持默认）', false);
    const bfBody = el('div', 'fold-body');
    const mkBuiltinEdit = (key, title) => {
      bfBody.appendChild(el('div', 'sub-note', title));
      const ta = el('textarea', 'ta');
      ta.value = CFG[key] || '';
      ta.addEventListener('input', () => { CFG[key] = ta.value; saveConfig(false); });
      ta.addEventListener('change', () => { CFG[key] = ta.value; saveConfig(true); notify('success', `已更新 ${title}`); });
      bfBody.appendChild(ta);
    };
    mkBuiltinEdit('charterPrompt', '槽位1 · 核心编译器宪章');
    mkBuiltinEdit('anomalyPatchPrompt', '槽位2 · 离谱/异质造物坍缩补丁');
    mkBuiltinEdit('tailLockPrompt', '槽位4 · 贴脸尾锚锁');
    const bReset = el('button', 'btn red', '↺ 恢复全部默认工程提示词');
    bReset.type = 'button';
    bindTwoStepBtn(bReset, '↺ 恢复全部默认工程提示词', '⚠ 确认恢复默认?', () => {
      CFG.charterPrompt = DEFAULT_CHARTER_PROMPT;
      CFG.anomalyPatchPrompt = DEFAULT_ANOMALY_PATCH_PROMPT;
      CFG.tailLockPrompt = DEFAULT_TAIL_LOCK_PROMPT;
      saveConfig(true);
      renderModal();
      notify('success', '已恢复默认工程化副提示词');
    });
    bfBody.appendChild(el('div', 'row', null, [bReset]));
    builtFold.appendChild(bfBody);
    advBody.appendChild(builtFold);

    adv.appendChild(advBody);
    body.appendChild(adv);
  }

  function renderLogsTab(body) {
    const topCard = el('div', 'card');
    topCard.appendChild(el('div', 'card-title', '📜 副 API 编译黑匣子（内存保留近 10 轮）'));
    topCard.appendChild(el('div', 'sub-note', '双模下 <UpdateVariable> 在正文自动隐身，可在此查看每轮编译出的实际指令、命中法典与耗时。'));
    body.appendChild(topCard);

    if (blackboxLogs.length === 0) {
      body.appendChild(el('div', 'card', '（本会话暂无副 API 编译记录）'));
      return;
    }

    for (const log of blackboxLogs) {
      const card = el('div', `card ${log.ok ? 'gold' : 'danger'}`);
      const head = el('div', 'card-title');
      head.append(
        el('span', null, `${log.ok ? '✓' : '✕'} 第 ${log.floorId} 楼 · ${log.ts}`),
        el('span', 'sub-note', `${log.model} | 法典:${log.dsl} | ${(log.elapsedMs / 1000).toFixed(1)}s | ${log.calls}条`)
      );
      const pre = el('pre', 'sub-pre', log.script || '');
      const r = el('div', 'row');
      const bCopy = el('button', 'btn', '📋 复制');
      bCopy.type = 'button';
      bCopy.addEventListener('click', async () => {
        const res = await copyTextWithFallback(log.script || '', card);
        if (res.ok) notify('success', '已复制到剪贴板');
        else notify('warn', '当前非 HTTPS 环境不支持自动复制，已在下方展开并全选请长按复制');
      });
      const bRerun = el('button', 'btn cyan', '↻ 重编此楼');
      bRerun.type = 'button';
      bRerun.addEventListener('click', () => {
        enqueueCompile(() => compileFloorCore(log.floorId, { manual: true, forceOverwrite: true, token: sessionToken }));
      });
      r.append(bCopy, bRerun);
      card.append(head, pre, r);
      body.appendChild(card);
    }
  }

/* ===== MODULE: 04-events-and-lifecycle.js ===== */
  /* ==================== 10. 零冲突事件握手与生命周期 ==================== */

  const unsubs = [];
  const coreUnsubs = [];
  let hookedCoreRef = null;
  let coreActionUnsub = null;

  function clearCoreHooks() {
    if (typeof coreActionUnsub === 'function') { try { coreActionUnsub(); } catch (_) {} coreActionUnsub = null; }
    while (coreUnsubs.length) { try { coreUnsubs.pop()(); } catch (_) {} }
    hookedCoreRef = null;
  }

  function syncCoreTerminalAction() {
    const core = hostWin.__MVU_CORE__;
    if (!core || typeof core.registerTerminalAction !== 'function') return;
    if (typeof coreActionUnsub === 'function') { try { coreActionUnsub(); } catch (_) {} coreActionUnsub = null; }
    const lbl = CFG.enabled ? (CFG.paused ? '⏸ 副API:暂停' : '⚡ 副API:开') : '⚡ 副API';
    const cls = CFG.enabled ? (CFG.paused ? '' : 'cyan') : '';
    coreActionUnsub = core.registerTerminalAction('subapi', {
      label: lbl,
      btnClass: cls,
      slot: 'ops',
      order: 15,
      onClick: () => openModal('main')
    });
  }

  function tryHookCore() {
    const core = hostWin.__MVU_CORE__;
    if (!core || hookedCoreRef === core) return;
    clearCoreHooks();
    hookedCoreRef = core;
    syncCoreTerminalAction();
    if (typeof core.registerBackupKey === 'function') {
      coreUnsubs.push(core.registerBackupKey(CONFIG_KEY, {
        label: '副 API 配置与提示词 (SubAPI)',
        sanitizeExport: (cloned, { stripApiKey }) => {
          if (stripApiKey && isPlainObj(cloned) && typeof cloned.apiKey === 'string' && cloned.apiKey) {
            cloned.apiKey = '';
          }
          return cloned;
        },
        beforeImport: (incoming, cur) => {
          if (isPlainObj(incoming) && !incoming.apiKey && isPlainObj(cur) && typeof cur.apiKey === 'string' && cur.apiKey) {
            incoming.apiKey = cur.apiKey;
          }
          return incoming;
        },
        onImport: (_val, meta) => reloadConfigFromStorage(meta?.ts || 0)
      }));
    }
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    standaloneFabFallback = false;
    syncFabVisibility();
  }

  function onCoreReady() { if (isOwner()) tryHookCore(); }
  function onSuiteConfigImported(ev) {
    if (!isOwner()) return;
    const keys = ev?.detail?.keys;
    if (!Array.isArray(keys) || keys.includes(CONFIG_KEY)) {
      reloadConfigFromStorage(ev?.detail?.ts || 0);
    }
  }
  function onViewportChange() {
    if (!isOwner()) return;
    syncBackdropViewport();
    applyFabPosition();
  }

  function bindTavernEvent(evName, fn) {
    if (!evName || typeof eventOn !== 'function') return;
    const maybeUnsub = eventOn(evName, fn);
    unsubs.push(() => {
      try {
        if (typeof maybeUnsub === 'function') maybeUnsub();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, fn);
      } catch (_) {}
    });
  }

  if (typeof tavern_events !== 'undefined') {
    bindTavernEvent(tavern_events.CHAT_CHANGED, () => {
      if (!isOwner()) return;
      abortInFlight('chat_changed');
      if (modalOpen) closeModal();
      lastWbScan = null;
      lastRegexScan = null;
      warnedUninitForSession = false;
      lastAiFloorMetaList = [];
      uiSelectedFloor = -1;
      uiRangeStart = -1;
      scanWorldbooksReadOnly().catch(() => {});
    });

    bindTavernEvent(tavern_events.MESSAGE_DELETED, () => {
      if (!isOwner()) return;
      abortInFlight('message_deleted');
    });

    bindTavernEvent(tavern_events.GENERATION_STARTED, (type, _opts, dryRun) => {
      if (!isOwner() || dryRun || selfGenCount > 0 || type === 'quiet' || type === 'impersonate') return;
      clearTimeout(continueCheckTimer);
      continueCheckTimer = null;

      if (type === 'swipe' || type === 'regenerate') {
        abortInFlight(type);
        return;
      }

      if (type === 'continue') {
        const ctx = getSTContext();
        const lastIdx = Array.isArray(ctx?.chat) ? ctx.chat.length - 1 : -1;
        if (lastIdx >= 1 && !ctx.chat[lastIdx]?.is_user) {
          pendingContinueSnap = {
            token: sessionToken,
            floorId: lastIdx,
            preHash: computeCleanBodyHash(ctx.chat[lastIdx]?.mes || '')
          };
        }
        return;
      }

      if (CFG.enabled && !CFG.paused && inFlightCount > 0) {
        notify('warn', '上一楼副 API 记账尚未完成，新消息可能仍基于旧账本；稍后可点「🔍 一键补漏」同步');
      }
    });

    const handleContinueEnded = () => {
      if (!isOwner() || selfGenCount > 0 || !pendingContinueSnap) return;
      if (!CFG.enabled || CFG.paused) { pendingContinueSnap = null; return; }
      const snap = pendingContinueSnap;
      clearTimeout(continueCheckTimer);
      continueCheckTimer = setTimeout(() => {
        continueCheckTimer = null;
        if (!isSessionAlive(snap.token) || pendingContinueSnap !== snap) return;
        pendingContinueSnap = null;
        enqueueCompile(async () => {
          if (!isSessionAlive(snap.token)) return;
          try {
            const m = await getChatMessages(snap.floorId);
            const raw = m?.[0]?.message || '';
            if (!raw || computeCleanBodyHash(raw) === snap.preHash) return;
            await compileFloorCore(snap.floorId, {
              token: snap.token,
              manual: false,
              forceOverwrite: true
            });
          } catch (_) {}
        });
      }, 600);
    };

    if (tavern_events.GENERATION_ENDED) bindTavernEvent(tavern_events.GENERATION_ENDED, handleContinueEnded);
    if (tavern_events.GENERATION_STOPPED) bindTavernEvent(tavern_events.GENERATION_STOPPED, handleContinueEnded);

    bindTavernEvent(tavern_events.MESSAGE_RECEIVED, (msgId) => {
      if (!isOwner() || selfGenCount > 0) return;
      if (!CFG.enabled || CFG.paused) return;
      const fid = Number(msgId);
      if (!Number.isInteger(fid) || fid <= 0) return;
      const myToken = sessionToken;
      enqueueCompile(() => compileFloorCore(fid, { token: myToken, manual: false, forceOverwrite: false }));
    });
  }

  hostWin.addEventListener('mvu:core-ready', onCoreReady);
  hostWin.addEventListener('mvu:suite-config-imported', onSuiteConfigImported);
  hostWin.addEventListener('resize', onViewportChange);
  hostWin.addEventListener('orientationchange', onViewportChange);
  if (hostWin.visualViewport) {
    hostWin.visualViewport.addEventListener('resize', onViewportChange);
    hostWin.visualViewport.addEventListener('scroll', onViewportChange);
  }

  hostWin.__MVU_SUBAPI__ = {
    version: EXT_VER,
    openModal,
    closeModal,
    scanWorldbooks: scanWorldbooksReadOnly,
    scanRegexes: scanRegexStatusReadOnly,
    compileFloor: (floorId, opts = {}) => enqueueCompile(() => compileFloorCore(Number(floorId), { manual: true, forceOverwrite: true, ...opts, token: sessionToken })),
    backfillMissing: backfillMissingFloors,
    withdrawFloorVariables,
    stripBodyTagsAll,
    purgeChatMvuState,
    validateScript: (rawText) => sanitizeAndValidateOutput(rawText, false),
    getConfig: () => ({
      ...CFG,
      apiSource: normalizeApiSource(CFG.apiSource),
      apiKey: CFG.apiKey ? '***' : '',
      customPrompts: Array.isArray(CFG.customPrompts) ? JSON.parse(JSON.stringify(CFG.customPrompts)) : []
    })
  };

  let bootUiTimer = null;

  hostWin.__MVU_SUBAPI_CLEANUP__ = () => {
    saveConfig(true);
    if (hostWin.__MVU_SUBAPI_OWNER__ === EXT_ID) hostWin.__MVU_SUBAPI_OWNER__ = null;
    abortInFlight('cleanup');
    clearTimeout(bootUiTimer);
    bootUiTimer = null;
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    if (activeDragCleanup) activeDragCleanup();
    closeModal();
    hideStatusPill();
    clearCoreHooks();
    while (unsubs.length) { try { unsubs.pop()(); } catch (_) {} }
    hostWin.removeEventListener('mvu:core-ready', onCoreReady);
    hostWin.removeEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.removeEventListener('resize', onViewportChange);
    hostWin.removeEventListener('orientationchange', onViewportChange);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onViewportChange);
      hostWin.visualViewport.removeEventListener('scroll', onViewportChange);
    }
    extRoot?.remove();
    extRoot = null; extShadow = null; extBackdrop = null; extFab = null; statusPill = null; pauseChip = null;
  };

  tryHookCore();
  const bootUI = () => {
    bootUiTimer = null;
    if (!isOwner()) return;
    ensureMounted();
    scanWorldbooksReadOnly().catch(() => {});
    if (!hostWin.__MVU_CORE__) {
      clearTimeout(coreProbeTimer);
      coreProbeTimer = setTimeout(() => {
        coreProbeTimer = null;
        if (!isOwner() || hostWin.__MVU_CORE__) return;
        standaloneFabFallback = true;
        syncFabVisibility();
      }, 1500);
    }
  };
  if (hostDoc.readyState === 'loading') hostDoc.addEventListener('DOMContentLoaded', bootUI, { once: true });
  else bootUiTimer = setTimeout(bootUI, 350);
})();
