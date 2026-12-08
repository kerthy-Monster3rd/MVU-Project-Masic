  /* ==================== 1. 零 eval 安全递归下降指令解析器 ==================== */

  function parseUpdateCalls(scriptText, opts = null) {
    const strict = Boolean(opts && opts.strict);
    const src = String(scriptText || '')
      .replace(/^\s*```(?:[a-z][a-z0-9+-]*)?\s*/i, '')
      .replace(/\s*```\s*$/i, '');
    const len = src.length;
    let pos = 0;
    const calls = [];
    let skippedCount = 0;

    function skipWS() {
      while (pos < len) {
        const ch = src[pos];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { pos++; continue; }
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
    }

    function parseString() {
      const quote = src[pos];
      const closeQuote = quote === '“' ? '”' : (quote === '‘' ? '’' : quote);
      if (quote !== "'" && quote !== '"' && quote !== '`' && quote !== '“' && quote !== '‘') throw new Error('Expected string');
      pos++;
      let out = '';
      while (pos < len) {
        const ch = src[pos];
        if (ch === '\\') {
          if (pos + 1 >= len) throw new Error('Truncated escape');
          const nxt = src[pos + 1];
          pos += 2;
          if (nxt === 'n') out += '\n';
          else if (nxt === 'r') out += '\r';
          else if (nxt === 't') out += '\t';
          else if (nxt === 'b') out += '\b';
          else if (nxt === 'f') out += '\f';
          else if (nxt === 'u' && pos + 4 <= len) {
            const hex = src.slice(pos, pos + 4);
            if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += String.fromCharCode(parseInt(hex, 16)); pos += 4; }
            else out += 'u';
          } else out += nxt;
          continue;
        }
        if (ch === closeQuote) {
          if (quote === "'") {
            let look = pos + 1;
            while (look < len && (src[look] === ' ' || src[look] === '\t' || src[look] === '\n' || src[look] === '\r')) look++;
            const nxt = look < len ? src[look] : '';
            if (!(look >= len || ',，)]）}:：;；/'.includes(nxt))) {
              out += ch; pos++; continue;
            }
          }
          pos++;
          return out;
        }
        out += ch;
        pos++;
      }
      throw new Error('Unterminated string');
    }

    function parseNumberToken() {
      let sign = '';
      if (src[pos] === '+' || src[pos] === '-') {
        sign = src[pos++];
        while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
      }
      const numStart = pos;
      let hasDigit = false;
      while (pos < len && src[pos] >= '0' && src[pos] <= '9') { pos++; hasDigit = true; }
      if (pos < len && src[pos] === '.') {
        pos++;
        while (pos < len && src[pos] >= '0' && src[pos] <= '9') { pos++; hasDigit = true; }
      }
      if (!hasDigit) throw new Error('Invalid number');
      if (pos < len && (src[pos] === 'e' || src[pos] === 'E')) {
        pos++;
        if (src[pos] === '+' || src[pos] === '-') pos++;
        while (pos < len && src[pos] >= '0' && src[pos] <= '9') pos++;
      }
      const num = Number(sign + src.slice(numStart, pos));
      if (Number.isNaN(num)) throw new Error('NaN number');
      return num;
    }

    function parsePrimary(depth) {
      if (depth > 20) throw new Error('Max nesting depth exceeded');
      skipWS();
      if (pos >= len) throw new Error('Unexpected EOF');
      const ch = src[pos];
      if (ch === '(') {
        pos++;
        const inner = parseValue(depth + 1);
        skipWS();
        if (src[pos] !== ')') throw new Error('Expected ")" in expression');
        pos++;
        return inner;
      }
      if (ch === "'" || ch === '"' || ch === '`' || ch === '“' || ch === '‘') return parseString();
      if (ch === '{') return parseObject(depth + 1);
      if (ch === '[') return parseArray(depth + 1);
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+' || ch === '.') return parseNumberToken();
      if (src.startsWith('true', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 4] || '')) { pos += 4; return true; }
      if (src.startsWith('false', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 5] || '')) { pos += 5; return false; }
      if (src.startsWith('null', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 4] || '')) { pos += 4; return null; }
      if (src.startsWith('undefined', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 9] || '')) { pos += 9; return undefined; }
      throw new Error(`Unexpected token '${ch}' at ${pos}`);
    }

    function parseUnary(depth) {
      if (depth > 20) throw new Error('Max nesting depth exceeded');
      skipWS();
      if (pos < len && (src[pos] === '+' || src[pos] === '-')) {
        const save = pos;
        const op = src[pos++];
        skipWS();
        if (pos < len && src[pos] === '(') {
          const inner = parsePrimary(depth + 1);
          if (typeof inner !== 'number') throw new Error('Expected number after unary sign');
          return op === '-' ? -inner : inner;
        }
        pos = save;
      }
      return parsePrimary(depth);
    }

    function parseTerm(depth) {
      let val = parseUnary(depth);
      if (typeof val === 'number') {
        while (true) {
          const save = pos;
          skipWS();
          if (pos < len && (src[pos] === '*' || src[pos] === '/')) {
            const op = src[pos++];
            skipWS();
            const rhs = parseUnary(depth);
            if (typeof rhs !== 'number') throw new Error('Expected number in arithmetic');
            if (op === '/') {
              if (rhs === 0) throw new Error('Division by zero');
              val = val / rhs;
            } else {
              val = val * rhs;
            }
            if (!Number.isFinite(val)) throw new Error('Non-finite arithmetic result');
          } else {
            pos = save;
            break;
          }
        }
      }
      return val;
    }

    function parseValue(depth) {
      let val = parseTerm(depth);
      if (typeof val === 'number') {
        while (true) {
          const save = pos;
          skipWS();
          if (pos < len && (src[pos] === '+' || src[pos] === '-')) {
            const op = src[pos++];
            skipWS();
            const rhs = parseTerm(depth);
            if (typeof rhs !== 'number') throw new Error('Expected number in arithmetic');
            val = op === '+' ? (val + rhs) : (val - rhs);
          } else {
            pos = save;
            break;
          }
        }
      }
      return val;
    }

    function parseArray(depth) {
      pos++;
      const arr = [];
      skipWS();
      while (pos < len && src[pos] !== ']') {
        arr.push(parseValue(depth));
        skipWS();
        if (src[pos] === ',' || src[pos] === '，') { pos++; skipWS(); }
        else break;
      }
      if (src[pos] !== ']') throw new Error('Unterminated array');
      pos++;
      return arr;
    }

    function parseObject(depth) {
      pos++;
      const obj = {};
      skipWS();
      while (pos < len && src[pos] !== '}') {
        let key;
        if (src[pos] === '"' || src[pos] === "'" || src[pos] === '`' || src[pos] === '“' || src[pos] === '‘') {
          key = parseString();
        } else {
          const kStart = pos;
          while (pos < len && !/[:：\s,}\]]/.test(src[pos])) pos++;
          key = src.slice(kStart, pos).trim();
          if (!key) throw new Error('Invalid object key');
        }
        skipWS();
        if (src[pos] !== ':' && src[pos] !== '：') throw new Error('Expected ":" in object');
        pos++;
        const val = parseValue(depth);
        if (!FORBIDDEN_KEYS.has(key)) obj[key] = val;
        skipWS();
        if (src[pos] === ',' || src[pos] === '，') { pos++; skipWS(); }
        else break;
      }
      if (src[pos] !== '}') throw new Error('Unterminated object');
      pos++;
      return obj;
    }

    function seekNextCall(fromPos) {
      const m = /_\s*\.\s*([a-zA-Z][a-zA-Z0-9_]*)\s*[\(（]/.exec(src.slice(fromPos));
      return m ? (fromPos + m.index) : len;
    }

    while (pos < len) {
      skipWS();
      while (pos < len && (src[pos] === ';' || src[pos] === '；')) { pos++; skipWS(); }
      if (pos >= len) break;

      const stmtStart = pos;
      try {
        if (src[pos] !== '_') throw new Error('Statement must start with _.');
        pos++; skipWS();
        if (src[pos] !== '.') throw new Error('Expected "." after "_"');
        pos++; skipWS();
        const mStart = pos;
        while (pos < len && (pos === mStart ? /[a-zA-Z]/.test(src[pos]) : /[a-zA-Z0-9_]/.test(src[pos]))) pos++;
        const method = src.slice(mStart, pos);
        if (!ALLOWED_METHODS.has(method) && !customCommands.has(method)) throw new Error(`Disallowed method: ${method}`);
        skipWS();
        if (src[pos] !== '(' && src[pos] !== '（') throw new Error('Expected "("');
        pos++; skipWS();

        const args = [];
        while (pos < len && src[pos] !== ')' && src[pos] !== '）') {
          args.push(parseValue(0));
          skipWS();
          if (src[pos] === ',' || src[pos] === '，') { pos++; skipWS(); }
          else break;
        }
        if (src[pos] !== ')' && src[pos] !== '）') throw new Error('Expected ")"');
        pos++;
        calls.push({ method, args });
      } catch (err) {
        const snippet = src.slice(stmtStart, Math.min(len, stmtStart + 60));
        if (strict) {
          return { calls, skippedCount: skippedCount + 1, error: `${err.message} (片段: ${snippet})` };
        }
        skippedCount++;
        console.warn('[SimpleMVU7.8.44-Core] 跳过异常/非指令片段:', snippet, err.message);
        pos = seekNextCall(stmtStart + 1);
      }
    }
    return { calls, skippedCount, error: null };
  }

