/* ==================== L2a+ · 角色卡/绘图多格式自动解析与重绘适配器 ==================== */
/* 纯函数模块 (Zero DOM)：支持 SillyTavern V1/V2 JSON、PNG chara 块二进制解码、MVU <character> 文本、CQ 2.1 Rig JSON */

const MVU_CARD_ADAPTER = ((K, Engine) => {
  'use strict';

  const ADAPTER_VER = '2.1.0-card-auto';

  // 从 PNG 二进制 Uint8Array 中无依赖提取 SillyTavern 的 tEXt "chara" 块（Base64 JSON）
  function extractCharaFromPngBytes(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 33) return null;
    // PNG magic: 89 50 4E 47 0D 0A 1A 0A
    if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4E || bytes[3] !== 0x47) return null;
    let off = 8;
    const dec = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    const decodeAscii = (u8, s, e) => {
      let out = '';
      for (let i = s; i < e; i++) out += String.fromCharCode(u8[i]);
      return out;
    };
    const b64ToUtf8 = (b64) => {
      const clean = b64.replace(/\s+/g, '');
      if (typeof Buffer !== 'undefined') return Buffer.from(clean, 'base64').toString('utf8');
      if (typeof atob === 'function') {
        const bin = atob(clean);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return dec ? dec.decode(arr) : decodeURIComponent(escape(bin));
      }
      return '';
    };

    while (off + 12 <= bytes.length) {
      const len = ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
      const type = decodeAscii(bytes, off + 4, off + 8);
      const dataStart = off + 8;
      const dataEnd = dataStart + len;
      if (dataEnd > bytes.length) break;
      if (type === 'tEXt' || type === 'iTXt') {
        let nul = dataStart;
        while (nul < dataEnd && bytes[nul] !== 0) nul++;
        const keyword = decodeAscii(bytes, dataStart, nul).toLowerCase();
        if (keyword === 'chara' || keyword === 'ccv3') {
          let textStart = nul + 1;
          if (type === 'iTXt') {
            // compressionFlag(1), compressionMethod(1), langTag\0, translated\0
            textStart += 2;
            while (textStart < dataEnd && bytes[textStart] !== 0) textStart++;
            textStart++;
            while (textStart < dataEnd && bytes[textStart] !== 0) textStart++;
            textStart++;
          }
          const b64Str = decodeAscii(bytes, textStart, dataEnd);
          const jsonStr = b64ToUtf8(b64Str);
          if (jsonStr) {
            try { return JSON.parse(jsonStr); } catch (_) {}
          }
        }
      }
      off = dataEnd + 4; // skip CRC
      if (type === 'IEND') break;
    }
    return null;
  }

  // 解析 MVU <character> 文本格式
  function parseMvuCharacterText(rawText) {
    const cleaned = String(rawText || '')
      .replace(/<\/?character>/gi, '')
      .trim();
    if (!cleaned) return null;
    const lines = cleaned.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const kv = {};
    const details = [];
    for (const line of lines) {
      for (const seg of line.split(/[|｜]/).map(s => s.trim()).filter(Boolean)) {
        const idx = seg.search(/[:：]/);
        if (idx <= 0) continue;
        const k = seg.slice(0, idx).trim();
        const v = seg.slice(idx + 1).trim();
        if (!k || !v) continue;
        kv[k] = v;
        if (!/^(?:名称|角色|名字|目标|阵营|职阶|职业|身份|面板|关键词|标签|地点|场景)$/.test(k)) {
          details.push({ k, v });
        }
      }
    }
    const target = kv['名称'] || kv['角色'] || kv['名字'] || kv['目标'] || '';
    if (!target && !details.length) return null;
    const kwStr = kv['关键词'] || kv['标签'] || '';
    const keywords = kwStr ? kwStr.split(/[,，、/\s]+/).filter(Boolean).slice(0, 6) : [];
    return {
      importKind: 'character_card',
      sourceFormat: 'mvu_character_text',
      loc: kv['地点'] || kv['场景'] || '旧城区石街',
      parsed: {
        target: target || '导入角色',
        coreName: (target || '导入角色').split(/[·•(（]/)[0].trim(),
        camp: kv['阵营'] || (/敌|反派|魔王|首领/.test(cleaned) ? '敌方' : (/友|同伴|骑士|盟友/.test(cleaned) ? '友方' : '中立')),
        role: kv['职阶'] || kv['职业'] || kv['身份'] || '冒险者',
        panel: kv['面板'] || 'HP:48 | AC:15 | DC:13',
        keywords,
        details: details.length ? details : [{ k: '外观武装', v: cleaned.slice(0, 140) }]
      },
      customRig: null
    };
  }

  // 解析 SillyTavern V1/V2 角色卡 JSON 并自动适配 02_character 视觉语义
  function adaptSillyTavernCard(cardObj) {
    const d = K.isObj(cardObj?.data) ? cardObj.data : cardObj;
    if (!K.isObj(d) || (!d.name && !d.description && !d.personality)) return null;
    const name = String(d.name || '未命名角色').trim();
    const coreName = name.split(/[·•(（\s]/)[0].trim() || name;
    const desc = String(d.description || '').trim();
    const personality = String(d.personality || '').trim();
    const scenario = String(d.scenario || '').trim();
    const firstMes = String(d.first_mes || '').trim();
    const tags = Array.isArray(d.tags) ? d.tags.map(t => String(t).trim()).filter(Boolean) : [];
    const probe = `${name} ${desc} ${personality} ${tags.join(' ')}`;

    // 自动提取阵营、职阶、面板与台词
    let camp = '中立';
    if (/enemy|villain|boss|demon|敌方|反派|魔王|邪恶|首领|敌人/i.test(probe)) camp = '敌方';
    else if (/ally|companion|hero|knight|paladin|friend|友方|同伴|盟友|骑士|勇者|伙伴|守护/i.test(probe)) camp = '友方';

    let role = tags[0] || '';
    if (!role) {
      if (/knight|paladin|骑士|圣骑/i.test(probe)) role = '圣殿骑士';
      else if (/mage|witch|wizard|sorcerer|法师|魔女|术士/i.test(probe)) role = '秘法术士';
      else if (/assassin|rogue|thief|刺客|盗贼|影/i.test(probe)) role = '暗影行者';
      else if (/detective|investigator|侦探|调查员/i.test(probe)) role = '调查员';
      else if (/mech|cyborg|android|机甲|义体|构造/i.test(probe)) role = '机甲构装';
      else if (/demon|lord|boss|魔王|领主/i.test(probe)) role = '深渊领主';
      else if (/archer|ranger|hunter|弓|游侠|猎手/i.test(probe)) role = '荒野游侠';
      else role = '导入角色';
    }

    // 自动提取 HP/AC/DC 或按文本估算面板
    const hpM = probe.match(/(?:HP|生命)\s*[:：=]?\s*(\d+)/i);
    const acM = probe.match(/(?:AC|护甲)\s*[:：=]?\s*(\d+)/i);
    const dcM = probe.match(/(?:DC|难度)\s*[:：=]?\s*(\d+)/i);
    let panel = '';
    if (hpM || acM || dcM) {
      const parts = [];
      if (hpM) parts.push(`HP:${hpM[1]}`);
      if (acM) parts.push(`AC:${acM[1]}`);
      if (dcM) parts.push(`DC:${dcM[1]}`);
      panel = parts.join(' | ');
    } else if (/civilian|student|merchant|平民|学者|店主|日常/i.test(probe) && !/sword|gun|magic|剑|枪|魔|战/i.test(probe)) {
      panel = '平民';
    } else {
      panel = camp === '敌方' ? 'HP:88 | AC:17 | DC:15' : 'HP:56 | AC:16 | DC:14';
    }

    // 从 first_mes 截取一句典型台词
    let quote = '';
    const qM = firstMes.match(/[“"「『]([^”"」』]{4,40})[”"」』]/);
    if (qM) quote = qM[1].trim();
    else if (firstMes) quote = firstMes.replace(/\*[^*]*\*/g, '').trim().slice(0, 34);

    // 补充英文特征词到中文映射，让 L2a decodeSpriteDna 精准命中骨骼部件
    const enHints = [];
    if (/wing|angel|羽翼|翅膀/i.test(probe)) enHints.push('羽翼');
    if (/horn|demon|角/i.test(probe)) enHints.push('双角');
    if (/crown|princess|queen|king|皇冠|王冠/i.test(probe)) enHints.push('皇冠');
    if (/hood|cloak|兜帽|斗篷/i.test(probe)) enHints.push('兜帽 披风');
    if (/hat|fedora|帽/i.test(probe)) enHints.push('宽檐帽');
    if (/helmet|armor|plate|重盔|板甲/i.test(probe)) enHints.push('重盔 重装板甲');
    if (/visor|goggle|cyber|目镜|赛博/i.test(probe)) enHints.push('战术目镜');
    if (/long hair|silver hair|white hair|长发|白发/i.test(probe)) enHints.push('长发');
    if (/ponytail|马尾/i.test(probe)) enHints.push('高马尾');
    if (/sword|blade|katana|剑|刀/i.test(probe)) enHints.push('长剑');
    if (/staff|wand|法杖|魔杖/i.test(probe)) enHints.push('法杖');
    if (/gun|rifle|pistol|枪/i.test(probe)) enHints.push('步枪');
    if (/bow|arrow|弓|箭/i.test(probe)) enHints.push('长弓');
    if (/dagger|knife|匕首/i.test(probe)) enHints.push('双匕首');
    if (/shield|盾/i.test(probe)) enHints.push('大盾');
    if (/robe|法袍|长袍/i.test(probe)) enHints.push('法袍');
    if (/coat|suit|风衣|大衣/i.test(probe)) enHints.push('风衣');

    const details = [
      { k: '外观武装', v: `${desc.slice(0, 160)} ${enHints.join(' ')}`.trim() }
    ];
    if (personality) details.push({ k: '性格底色', v: personality.slice(0, 60) });
    if (quote) details.push({ k: '典型台词', v: quote });

    return {
      importKind: 'character_card',
      sourceFormat: K.isObj(cardObj?.data) ? 'sillytavern_v2_json' : 'sillytavern_v1_json',
      loc: scenario ? scenario.slice(0, 16) : '异界回廊',
      parsed: {
        target: name,
        coreName,
        camp,
        role,
        panel,
        keywords: (tags.length ? tags : enHints).slice(0, 5),
        details
      },
      customRig: null
    };
  }

  // 统一入口：自动识别 2.1 Rig JSON / SillyTavern 角色卡 JSON / MVU <character> 文本
  function parseImportedPayload(input) {
    if (input instanceof Uint8Array) {
      const cardObj = extractCharaFromPngBytes(input);
      if (!cardObj) throw new Error('PNG 文件中未检测到 SillyTavern 角色卡 (chara) 元数据');
      const adapted = adaptSillyTavernCard(cardObj);
      if (!adapted) throw new Error('PNG 角色卡元数据格式不完整');
      adapted.sourceFormat = 'sillytavern_png_card';
      return adapted;
    }

    let obj = null;
    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (!trimmed) throw new Error('导入内容为空');
      if (trimmed.startsWith('{')) {
        try { obj = JSON.parse(trimmed); } catch (e) { throw new Error('JSON 语法错误: ' + e.message); }
      } else {
        const txtRes = parseMvuCharacterText(trimmed);
        if (txtRes) return txtRes;
        throw new Error('未能识别的文本格式，请粘贴角色卡 JSON、2.1 绘图 Rig JSON 或键值对角色描述');
      }
    } else if (K.isObj(input)) {
      obj = input;
    } else {
      throw new Error('不支持的导入类型');
    }

    // 分支 1：CQPixelEngine v2.1 Rig 绘图 JSON
    if (Array.isArray(obj.layers) && obj.stageW && obj.stageH) {
      const chk = Engine.validateRig(obj);
      if (!chk.ok) throw new Error('2.1 Rig 校验失败: ' + chk.errors.join('; '));
      const normRig = Engine.normalizeRig(obj);
      const rigName = String(normRig.name || normRig.id || '导入像素绘图').trim();
      const coreName = rigName.split(/[·•(（\s]/)[0].trim() || rigName;
      return {
        importKind: 'pixel_rig',
        sourceFormat: 'cq21_rig_json',
        loc: '版画工坊舞台',
        parsed: {
          target: rigName,
          coreName,
          camp: '友方',
          role: `2.1自定义绘图 (${normRig.layers.length}层)`,
          panel: `HP:64 | AC:16 | DC:14`,
          keywords: ['自定义Rig', `${normRig.stageW}x${normRig.stageH}`],
          details: [
            { k: '外观武装', v: `来自 CQPixelEngine v2.1 工坊导入，共 ${normRig.layers.length} 个骨骼部件层` },
            { k: '典型台词', v: '已自动适配 02_character 剧场骨骼管线。' }
          ]
        },
        customRig: normRig
      };
    }

    // 分支 2：SillyTavern V1/V2 角色卡 JSON
    const stAdapted = adaptSillyTavernCard(obj);
    if (stAdapted) return stAdapted;

    // 分支 3：直接的 MVU parsed 对象
    if (obj.target || obj.coreName) {
      return {
        importKind: 'character_card',
        sourceFormat: 'mvu_parsed_json',
        loc: obj.loc || '旧城区石街',
        parsed: {
          target: String(obj.target || obj.coreName),
          coreName: String(obj.coreName || obj.target),
          camp: String(obj.camp || '中立'),
          role: String(obj.role || '冒险者'),
          panel: String(obj.panel || 'HP:50 | AC:15'),
          keywords: Array.isArray(obj.keywords) ? obj.keywords : [],
          details: Array.isArray(obj.details) ? obj.details : []
        },
        customRig: null
      };
    }

    throw new Error('JSON 既不是 CQPixelEngine 2.1 绘图 Rig，也不是 SillyTavern/MVU 角色卡');
  }

  return {
    ADAPTER_VER,
    extractCharaFromPngBytes,
    parseMvuCharacterText,
    adaptSillyTavernCard,
    parseImportedPayload
  };
})(MONO_KERNEL, CQPixelEngine);
