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

