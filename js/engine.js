/*
 * PseudoIDE engine
 * ----------------
 * Tokenizer, parser, compiler (pseudocode -> JavaScript) and runtime for
 * Cambridge O Level (2210) and IGCSE (0478) Computer Science pseudocode.
 *
 * Everything lives inside one self-contained function so the whole engine can
 * be serialised with Function.prototype.toString() and started inside a Web
 * Worker (which lets the IDE stop runaway programs instantly).
 */
function PseudoEngine() {
  "use strict";

  const KEYWORD_LIST = [
    "DECLARE", "CONSTANT", "INPUT", "OUTPUT", "PRINT",
    "IF", "THEN", "ELSE", "ELSEIF", "ENDIF",
    "CASE", "OF", "OTHERWISE", "ENDCASE",
    "FOR", "TO", "STEP", "NEXT", "ENDFOR",
    "REPEAT", "UNTIL", "WHILE", "DO", "ENDWHILE",
    "PROCEDURE", "ENDPROCEDURE", "FUNCTION", "ENDFUNCTION", "RETURNS", "RETURN", "CALL", "BYREF", "BYVAL",
    "ARRAY", "INTEGER", "REAL", "CHAR", "STRING", "BOOLEAN", "DATE",
    "TRUE", "FALSE", "AND", "OR", "NOT", "DIV", "MOD",
    "OPENFILE", "READFILE", "WRITEFILE", "CLOSEFILE", "READ", "WRITE", "APPEND",
  ];
  const KEYWORDS = new Set(KEYWORD_LIST);
  const TYPES = new Set(["INTEGER", "REAL", "CHAR", "STRING", "BOOLEAN", "DATE"]);
  const CLOSERS = {
    ENDIF: "IF", ELSE: "IF", ELSEIF: "IF", THEN: "IF", ENDWHILE: "WHILE", NEXT: "FOR", ENDFOR: "FOR",
    UNTIL: "REPEAT", ENDCASE: "CASE", OTHERWISE: "CASE", ENDPROCEDURE: "PROCEDURE", ENDFUNCTION: "FUNCTION",
  };

  class PseudoError extends Error {
    constructor(message, line, col, len, kind) {
      super(message);
      this.name = "PseudoError";
      this.line = line || 0;
      this.col = col || 0;
      this.len = len || 1;
      this.kind = kind || "syntax";
      this.trace = null;
    }
  }

  // Built-in functions: signature + documentation (shared with the IDE for
  // autocomplete, hover help and the reference panel).
  const BUILTINS = {
    LENGTH: { params: ["ThisString"], ret: "INTEGER", doc: "Returns the number of characters in a string.", ex: 'LENGTH("Happy Days") → 10' },
    LCASE: { params: ["ThisString"], ret: "STRING", doc: "Returns the string (or character) converted to lower case.", ex: 'LCASE("Hello") → "hello"' },
    UCASE: { params: ["ThisString"], ret: "STRING", doc: "Returns the string (or character) converted to upper case.", ex: 'UCASE("Hello") → "HELLO"' },
    SUBSTRING: { params: ["ThisString", "Start", "Length"], ret: "STRING", doc: "Returns Length characters of ThisString, starting at position Start (the first character is position 1).", ex: 'SUBSTRING("Happy Days", 1, 5) → "Happy"' },
    ROUND: { params: ["Value", "Places"], ret: "REAL", doc: "Rounds Value to the given number of decimal places.", ex: "ROUND(6.97354, 2) → 6.97" },
    RANDOM: { params: [], ret: "REAL", doc: "Returns a random number from 0 up to (but not including) 1.", ex: "INT(RANDOM() * 6) + 1 → dice roll 1..6" },
    DIV: { params: ["Value1", "Value2"], ret: "INTEGER", doc: "Integer division: the whole number part of Value1 ÷ Value2. Can also be written Value1 DIV Value2.", ex: "DIV(10, 3) → 3" },
    MOD: { params: ["Value1", "Value2"], ret: "INTEGER", doc: "The remainder when Value1 is divided by Value2. Can also be written Value1 MOD Value2.", ex: "MOD(10, 3) → 1" },
    INT: { params: ["Value"], ret: "INTEGER", doc: "Returns the integer part of a number (the decimal part is removed).", ex: "INT(27.5415) → 27" },
    LEFT: { params: ["ThisString", "Count"], ret: "STRING", doc: "Returns the leftmost Count characters of the string.", ex: 'LEFT("ABCDEFGH", 3) → "ABC"' },
    RIGHT: { params: ["ThisString", "Count"], ret: "STRING", doc: "Returns the rightmost Count characters of the string.", ex: 'RIGHT("ABCDEFGH", 3) → "FGH"' },
    MID: { params: ["ThisString", "Start", "Length"], ret: "STRING", doc: "Same as SUBSTRING: Length characters starting at position Start.", ex: 'MID("ABCDEFGH", 2, 3) → "BCD"' },
    TO_UPPER: { params: ["ThisString"], ret: "STRING", doc: "Returns the string converted to upper case (same as UCASE).", ex: 'TO_UPPER("abc") → "ABC"' },
    TO_LOWER: { params: ["ThisString"], ret: "STRING", doc: "Returns the string converted to lower case (same as LCASE).", ex: 'TO_LOWER("ABC") → "abc"' },
    NUM_TO_STR: { params: ["Value"], ret: "STRING", doc: "Converts a number to a string.", ex: 'NUM_TO_STR(87.5) → "87.5"' },
    STR_TO_NUM: { params: ["ThisString"], ret: "REAL", doc: "Converts a string of digits to a number.", ex: 'STR_TO_NUM("23.45") → 23.45' },
    IS_NUM: { params: ["ThisString"], ret: "BOOLEAN", doc: "Returns TRUE if the string is a valid number.", ex: 'IS_NUM("12.5") → TRUE' },
    ASC: { params: ["ThisChar"], ret: "INTEGER", doc: "Returns the ASCII / character code of a character.", ex: "ASC('A') → 65" },
    CHR: { params: ["Code"], ret: "CHAR", doc: "Returns the character with the given ASCII / character code.", ex: "CHR(65) → 'A'" },
    RAND: { params: ["Max"], ret: "REAL", doc: "Returns a random REAL number from 0 up to (but not including) Max.", ex: "RAND(10) → e.g. 7.31" },
    SQRT: { params: ["Value"], ret: "REAL", doc: "Square root of a number (extension, not in the syllabus).", ex: "SQRT(16) → 4" },
    ABS: { params: ["Value"], ret: "REAL", doc: "Absolute value of a number (extension, not in the syllabus).", ex: "ABS(-7) → 7" },
    EOF: { params: ["FileName"], ret: "BOOLEAN", doc: "Returns TRUE when there are no more lines to read in a file opened FOR READ.", ex: 'EOF("Data.txt")' },
  };

  const q = (s) => JSON.stringify(s);
  const lc = (s) => s.toLowerCase();

  // ---------------------------------------------------------------------------
  // Tokenizer
  // ---------------------------------------------------------------------------
  // Arrow look-alikes that appear when code is copied from PDFs or Word
  // (Symbol/Wingdings fonts map their arrow into the Private Use Area).
  const ARROWS = "←⇐⟵⬅￩⇦⭠�";
  const isArrow = (c) => ARROWS.includes(c) || (c >= "" && c <= "");

  function tokenize(src, warnings) {
    const toks = [];
    let i = 0, line = 1, lineStart = 0, bol = true;
    const n = src.length;
    const isDigit = (c) => c >= "0" && c <= "9";
    const isIdStart = (c) => (c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_";
    const isIdChar = (c) => isIdStart(c) || isDigit(c);
    const DQ = '"“”', SQ = "'‘’";

    while (i < n) {
      const c = src[i];
      if (c === "\n") { i++; line++; lineStart = i; bol = true; continue; }
      if (c === " " || c === "\t" || c === "\r" || c === " " || c === "﻿") { i++; continue; }
      if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
      const start = i, col = i - lineStart + 1, startLine = line;
      const add = (type, value, extra) => {
        const t = { type, value, raw: src.slice(start, i), line: startLine, col, len: line === startLine ? i - start : 1, bol };
        if (extra) Object.assign(t, extra);
        toks.push(t);
        bol = false;
      };

      if (isDigit(c) || (c === "." && isDigit(src[i + 1] || ""))) {
        while (i < n && isDigit(src[i])) i++;
        let isInt = true;
        if (src[i] === "." && isDigit(src[i + 1] || "")) {
          isInt = false; i++;
          while (i < n && isDigit(src[i])) i++;
        }
        if (i < n && isIdStart(src[i])) {
          throw new PseudoError(`Invalid number '${src.slice(start, i + 1)}': names cannot start with a digit`, line, col, i - start + 1);
        }
        add("num", Number(src.slice(start, i)), { isInt });
        continue;
      }
      if (DQ.includes(c)) {
        i++;
        let s = "";
        for (;;) {
          while (i < n && !DQ.includes(src[i]) && src[i] !== "\n") s += src[i++];
          if (i < n && src[i] === "\n") {
            // A string wrapped onto the next line (common when copying from a PDF):
            // join the lines if the next line holds the closing quote.
            const end = src.indexOf("\n", i + 1);
            const nextLine = src.slice(i + 1, end < 0 ? n : end);
            if ((nextLine.match(/["“”]/g) || []).length % 2 === 1) {
              if (warnings) warnings.push({ line: startLine, col, len: 1, msg: "This string carries on to the next line. Keep each string on one line" });
              s = s.replace(/\s+$/, "") + " ";
              i++; line++; lineStart = i;
              while (i < n && (src[i] === " " || src[i] === "\t")) i++;
              continue;
            }
          }
          break;
        }
        if (i >= n || src[i] === "\n") throw new PseudoError('Unterminated string: missing closing "', startLine, col, 1);
        i++;
        add("str", s);
        continue;
      }
      if (SQ.includes(c)) {
        i++;
        let s = "";
        while (i < n && !SQ.includes(src[i]) && src[i] !== "\n") s += src[i++];
        if (i >= n || src[i] === "\n") throw new PseudoError("Unterminated character: missing closing '", line, col, i - start);
        i++;
        add(s.length === 1 ? "char" : "str", s);
        continue;
      }
      if (isIdStart(c)) {
        while (i < n && isIdChar(src[i])) i++;
        const word = src.slice(start, i);
        add(KEYWORDS.has(word) ? "kw" : "id", word);
        continue;
      }
      const two = src.substr(i, 2);
      let op = null, len = 1;
      if (two === "<-" || two === ":=" || two === "<–" || two === "<—" || two === "<−") { op = "ASSIGN"; len = 2; }
      else if (two === "<=" || two === ">=" || two === "<>") { op = two; len = 2; }
      else if (two === "!=") { op = "<>"; len = 2; }
      else if (two === "==") { op = "="; len = 2; }
      else if (isArrow(c)) op = "ASSIGN";
      else if (c === "−" || c === "–") op = "-";
      else if (c === "≤") op = "<=";
      else if (c === "≥") op = ">=";
      else if (c === "≠") op = "<>";
      else if (c === "×") op = "*";
      else if (c === "÷") op = "/";
      else if ("=<>+-*/^&()[],:.;".includes(c)) op = c;
      if (!op) throw new PseudoError(`Unexpected character '${c}'`, line, col, 1);
      i += len;
      add("op", op);
    }
    toks.push({ type: "eof", value: null, raw: "", line, col: i - lineStart + 1, len: 1, bol: true });

    // Accept "END IF", "END WHILE" ... as ENDIF, ENDWHILE ...
    const out = [];
    for (let j = 0; j < toks.length; j++) {
      const t = toks[j], u = toks[j + 1];
      if (t.type === "id" && t.value === "END" && u && u.type === "kw" && u.line === t.line &&
          ["IF", "WHILE", "CASE", "PROCEDURE", "FUNCTION", "FOR"].includes(u.value)) {
        out.push({ ...t, type: "kw", value: "END" + u.value, raw: t.raw + " " + u.raw, len: u.col + u.len - t.col });
        j++;
      } else out.push(t);
    }
    return out;
  }

  function desc(t) {
    if (t.type === "eof") return "the end of the program";
    if (t.type === "str") return `"${t.value}"`;
    if (t.type === "char") return `'${t.value}'`;
    if (t.type === "op" && t.value === "ASSIGN") return "'←'";
    return `'${t.raw}'`;
  }

  // ---------------------------------------------------------------------------
  // Parser
  // ---------------------------------------------------------------------------
  function parse(src) {
    const warnings = [];
    const toks = tokenize(src, warnings);
    let p = 0, depth = 0;
    let curSub = null;

    const peek = (o = 0) => toks[Math.min(p + o, toks.length - 1)];
    const next = () => { const t = toks[p]; if (p < toks.length - 1) p++; return t; };
    const isKw = (v, t = peek()) => t.type === "kw" && t.value === v;
    const isOp = (v, t = peek()) => t.type === "op" && t.value === v;
    const fail = (msg, t = peek()) => { throw new PseudoError(msg, t.line, t.col, t.len || 1, "syntax"); };
    const warn = (msg, t) => warnings.push({ line: t.line, col: t.col, len: t.len || 1, msg });
    const capsHint = (t) => (t.type === "id" && KEYWORDS.has(t.value.toUpperCase()))
      ? `. Keywords must be written in capitals: ${t.value.toUpperCase()}` : "";
    const expectKw = (v, ctx) => {
      if (!isKw(v)) fail(`Expected ${v}${ctx ? " " + ctx : ""} but found ${desc(peek())}${capsHint(peek())}`);
      return next();
    };
    const expectOp = (v, ctx) => {
      if (!isOp(v)) fail(`Expected '${v === "ASSIGN" ? "←" : v}'${ctx ? " " + ctx : ""} but found ${desc(peek())}${capsHint(peek())}`);
      return next();
    };
    const expectId = (what) => {
      const t = peek();
      if (t.type !== "id") {
        fail(`Expected ${what} but found ${desc(t)}${t.type === "kw" ? ` ('${t.value}' is a reserved keyword and cannot be used as a name)` : ""}`);
      }
      return next();
    };

    function block(ends, open, openName, stop) {
      const out = [];
      if (ends.length) depth++;
      try {
        for (;;) {
          const t = peek();
          if (t.type === "eof") {
            if (!ends.length) return out;
            const extra = ends.includes("ENDIF") ? ". Remember: ELSE IF starts a new IF that needs its own ENDIF" : "";
            throw new PseudoError(`${openName} on line ${open.line} is never closed: expected ${ends.join(" or ")}${extra}`, open.line, open.col, open.len, "syntax");
          }
          if (t.type === "kw" && ends.includes(t.value)) return out;
          if (stop && stop()) return out;
          if (t.type === "kw" && CLOSERS[t.value]) {
            if (ends.length) fail(`Expected ${ends.join(" or ")} to close the ${openName} on line ${open.line} before ${t.value}`);
            fail(`${t.value} without a matching ${CLOSERS[t.value]}`);
          }
          out.push(statement());
        }
      } finally {
        if (ends.length) depth--;
      }
    }

    function statement() {
      const t = peek();
      if (t.type === "kw") {
        switch (t.value) {
          case "DECLARE": return declareStmt();
          case "CONSTANT": return constStmt();
          case "INPUT": return inputStmt();
          case "OUTPUT": case "PRINT": return outputStmt();
          case "IF": next(); return ifStmt(t);
          case "CASE": next(); return caseStmt(t);
          case "FOR": return forStmt();
          case "REPEAT": return repeatStmt();
          case "WHILE": return whileStmt();
          case "PROCEDURE": case "FUNCTION": return subStmt();
          case "CALL": return callStmt();
          case "RETURN": return returnStmt();
          case "OPENFILE": return openStmt();
          case "READFILE": return readStmt();
          case "WRITEFILE": return writeStmt();
          case "CLOSEFILE": return closeStmt();
        }
        fail(`Unexpected keyword ${t.value} at the start of a statement`);
      }
      if (t.type === "id") return idStmt();
      fail(`Unexpected ${desc(t)}: a statement cannot start here`);
    }

    function parseType(allowOpenArray) {
      const t = peek();
      if (isKw("ARRAY")) {
        next();
        let bounds = null;
        if (isOp("[")) {
          next();
          bounds = [];
          for (;;) {
            const lo = expr();
            expectOp(":", "between the array bounds, e.g. ARRAY[1:10]");
            const hi = expr();
            bounds.push([lo, hi]);
            if (isOp(",")) { next(); continue; }
            expectOp("]", "to close the array bounds");
            if (isOp("[")) { next(); continue; }
            break;
          }
        } else if (!allowOpenArray) {
          fail("Expected '[' after ARRAY, e.g. ARRAY[1:10] OF INTEGER");
        }
        expectKw("OF", "after the array bounds, e.g. ARRAY[1:10] OF INTEGER");
        const el = parseType(false);
        if (el.array) fail("For a 2D array write ARRAY[1:3, 1:4] OF INTEGER", t);
        return { array: true, bounds, base: el.base };
      }
      if (t.type === "kw" && TYPES.has(t.value)) { next(); return { base: t.value }; }
      if (t.type === "id" && TYPES.has(t.value.toUpperCase())) fail(`Data types must be written in capitals: ${t.value.toUpperCase()}`);
      fail(`Expected a data type (INTEGER, REAL, CHAR, STRING or BOOLEAN) but found ${desc(t)}`);
    }

    function declareStmt() {
      const t = next();
      const names = [expectId("a variable name after DECLARE")];
      while (isOp(",")) { next(); names.push(expectId("a variable name")); }
      expectOp(":", `after the variable name, e.g. DECLARE ${names[0].value} : INTEGER`);
      const type = parseType(false);
      return { k: "declare", line: t.line, names, type };
    }

    function constStmt() {
      const t = next();
      const nameTok = expectId("a constant name after CONSTANT");
      if (isOp("ASSIGN") || isOp("=")) next();
      else fail(`Expected ← or = after CONSTANT ${nameTok.value}`);
      return { k: "const", line: t.line, nameTok, value: expr() };
    }

    function target() {
      const t = expectId("a variable name");
      let idx = null;
      if (isOp("[")) {
        next();
        idx = [];
        for (;;) {
          idx.push(expr());
          if (isOp(",")) { next(); continue; }
          expectOp("]", "to close the array index");
          if (isOp("[")) { next(); continue; }
          break;
        }
      }
      return { name: t.value, tok: t, idx };
    }

    function inputStmt() {
      const t = next();
      let prompt = null;
      if ((peek().type === "str" || peek().type === "char") && isOp(",", peek(1))) { prompt = next().value; next(); }
      const targets = [target()];
      while (isOp(",")) { next(); targets.push(target()); }
      return { k: "input", line: t.line, prompt, targets };
    }

    function outputStmt() {
      const t = next();
      if (peek().line !== t.line || peek().type === "eof") fail(`${t.value} needs something to display, e.g. OUTPUT "Hello"`, t);
      const items = [expr()];
      while (isOp(",")) { next(); items.push(expr()); }
      return { k: "output", line: t.line, items };
    }

    function ifStmt(open) {
      const cond = expr();
      if (isOp("ASSIGN")) fail("Use = to compare values in a condition (← is for assignment)");
      expectKw("THEN", "after the IF condition");
      const thenB = block(["ELSE", "ELSEIF", "ENDIF"], open, "IF");
      if (isKw("ELSEIF")) {
        const t2 = next();
        return { k: "if", line: open.line, cond, then: thenB, else: [ifStmt(t2)] };
      }
      let elseB = null;
      if (isKw("ELSE")) { next(); elseB = block(["ENDIF"], open, "IF"); }
      expectKw("ENDIF", `to close the IF on line ${open.line}`);
      return { k: "if", line: open.line, cond, then: thenB, else: elseB };
    }

    function isLabelStart() {
      const t = peek();
      if (!t.bol) return false;
      if (t.type === "num" || t.type === "str" || t.type === "char") return true;
      if (t.type === "kw" && (t.value === "TRUE" || t.value === "FALSE")) return true;
      if (t.type === "op" && t.value === "-" && peek(1).type === "num") return true;
      if (t.type === "id") {
        for (let j = p + 1; j < toks.length && toks[j].line === t.line; j++) {
          const u = toks[j];
          if (u.type === "op" && u.value === ":") return true;
          if (u.type === "op" && (u.value === "ASSIGN" || u.value === "(")) return false;
        }
      }
      return false;
    }

    function caseStmt(open) {
      let subject;
      if (isKw("OF")) { next(); subject = expr(); }
      else { subject = expr(); expectKw("OF", "after CASE (write CASE OF Variable)"); }
      const clauses = [];
      let otherwise = null;
      depth++;
      try {
        for (;;) {
          const t = peek();
          if (isKw("ENDCASE")) { next(); break; }
          if (t.type === "eof") throw new PseudoError(`CASE on line ${open.line} is never closed: expected ENDCASE`, open.line, open.col, open.len, "syntax");
          if (isKw("OTHERWISE")) {
            next();
            if (isOp(":")) next();
            otherwise = block(["ENDCASE"], open, "CASE");
            continue;
          }
          const labels = [];
          for (;;) {
            const lo = expr();
            let hi = null;
            if (isKw("TO")) { next(); hi = expr(); }
            labels.push({ lo, hi });
            if (isOp(",")) { next(); continue; }
            break;
          }
          expectOp(":", "after the CASE value, e.g.  'A' : OUTPUT \"Excellent\"");
          const body = block(["ENDCASE", "OTHERWISE"], open, "CASE", isLabelStart);
          clauses.push({ labels, body, line: t.line });
        }
      } finally { depth--; }
      return { k: "case", line: open.line, subject, clauses, otherwise };
    }

    function forStmt() {
      const t = next();
      const v = expectId("a loop counter after FOR");
      if (isOp("=")) { warn("Use ← (or <-) in a FOR loop: FOR " + v.value + " ← 1 TO 10", peek()); next(); }
      else expectOp("ASSIGN", `after FOR ${v.value}, e.g. FOR ${v.value} ← 1 TO 10`);
      const start = expr();
      expectKw("TO", "in the FOR loop");
      const end = expr();
      let step = null;
      if (isKw("STEP")) { next(); step = expr(); }
      const body = block(["NEXT", "ENDFOR"], t, "FOR");
      const closeTok = next();
      if (closeTok.value === "NEXT" && peek().type === "id" && peek().line === closeTok.line) {
        const nv = next();
        if (lc(nv.value) !== lc(v.value)) fail(`NEXT ${nv.value} does not match FOR ${v.value} on line ${t.line}`, nv);
      }
      return { k: "for", line: t.line, varTok: v, start, end, step, body };
    }

    function repeatStmt() {
      const t = next();
      const body = block(["UNTIL"], t, "REPEAT");
      const u = next();
      const cond = expr();
      return { k: "repeat", line: t.line, body, cond, untilLine: u.line };
    }

    function whileStmt() {
      const t = next();
      const cond = expr();
      if (isOp("ASSIGN")) fail("Use = to compare values in a condition (← is for assignment)");
      if (isKw("DO")) next();
      const body = block(["ENDWHILE"], t, "WHILE");
      next();
      return { k: "while", line: t.line, cond, body };
    }

    function subStmt() {
      const t = next();
      if (depth > 0) fail(`A ${t.value} must be defined at the top level of the program, not inside another block`, t);
      const nameTok = expectId(`a name after ${t.value}`);
      const params = [];
      if (isOp("(")) {
        next();
        if (!isOp(")")) {
          let mode = "BYVAL";
          for (;;) {
            if (isKw("BYREF") || isKw("BYVAL")) mode = next().value;
            const pn = expectId("a parameter name");
            expectOp(":", `after parameter ${pn.value}, e.g. ${pn.value} : INTEGER`);
            const type = parseType(true);
            params.push({ nameTok: pn, name: pn.value, mode, type });
            if (isOp(",")) { next(); continue; }
            break;
          }
        }
        expectOp(")", "to close the parameter list");
      }
      let rtype = null;
      if (t.value === "FUNCTION") {
        expectKw("RETURNS", `after FUNCTION ${nameTok.value}(...), e.g. RETURNS INTEGER`);
        rtype = parseType(true);
      } else if (isKw("RETURNS")) {
        fail("A PROCEDURE does not return a value. Use FUNCTION … RETURNS … instead");
      }
      curSub = { kind: t.value };
      const endKw = t.value === "FUNCTION" ? "ENDFUNCTION" : "ENDPROCEDURE";
      const body = block([endKw], t, t.value);
      const endTok = next();
      curSub = null;
      return { k: "sub", kind: t.value, line: t.line, endLine: endTok.line, name: nameTok.value, nameTok, params, rtype, body };
    }

    function args() {
      expectOp("(");
      const list = [];
      if (!isOp(")")) {
        for (;;) {
          list.push(expr());
          if (isOp(",")) { next(); continue; }
          break;
        }
      }
      expectOp(")", "to close the argument list");
      return list;
    }

    function callStmt() {
      const t = next();
      const nameTok = expectId("a procedure name after CALL");
      const a = isOp("(") ? args() : [];
      return { k: "call", line: t.line, call: { k: "call", name: nameTok.value, tok: nameTok, args: a } };
    }

    function returnStmt() {
      const t = next();
      let value = null;
      const u = peek();
      if (!(u.line !== t.line || u.type === "eof" || (u.type === "kw" && CLOSERS[u.value]))) value = expr();
      return { k: "return", line: t.line, value, tok: t, inSub: curSub && curSub.kind };
    }

    function openStmt() {
      const t = next();
      const file = expr();
      expectKw("FOR", 'after the file name, e.g. OPENFILE "Data.txt" FOR READ');
      if (!(isKw("READ") || isKw("WRITE") || isKw("APPEND"))) fail(`Expected READ, WRITE or APPEND but found ${desc(peek())}`);
      const mode = next().value;
      return { k: "openfile", line: t.line, file, mode };
    }

    function readStmt() {
      const t = next();
      const file = expr();
      expectOp(",", 'after the file name, e.g. READFILE "Data.txt", Line');
      return { k: "readfile", line: t.line, file, target: target() };
    }

    function writeStmt() {
      const t = next();
      const file = expr();
      expectOp(",", 'after the file name, e.g. WRITEFILE "Data.txt", Line');
      return { k: "writefile", line: t.line, file, value: expr() };
    }

    function closeStmt() {
      const t = next();
      return { k: "closefile", line: t.line, file: expr() };
    }

    function idStmt() {
      const t = peek();
      const up = t.value.toUpperCase();
      if (KEYWORDS.has(up) && !(isOp("ASSIGN", peek(1)) || isOp("[", peek(1)))) {
        fail(`Unknown statement '${t.value}'. Keywords must be written in capitals: ${up}`, t);
      }
      const tg = target();
      if (isOp("ASSIGN")) { next(); return { k: "assign", line: t.line, target: tg, value: expr() }; }
      if (isOp("=")) {
        warn(`Use ← (or <-) for assignment: ${t.value} ← … ('=' is for comparing values)`, peek());
        next();
        return { k: "assign", line: t.line, target: tg, value: expr() };
      }
      if (isOp("(") && !tg.idx) {
        warn(`Procedures should be called with CALL: CALL ${t.value}(…)`, t);
        return { k: "call", line: t.line, call: { k: "call", name: t.value, tok: t, args: args() } };
      }
      fail(`Expected ← after '${t.value}' to assign it a value, but found ${desc(peek())}`, peek());
    }

    // ---- expressions --------------------------------------------------------
    function expr() { return orExpr(); }
    function orExpr() {
      let l = andExpr();
      while (isKw("OR")) { const t = next(); l = { k: "bin", op: "OR", l, r: andExpr(), tok: t }; }
      return l;
    }
    function andExpr() {
      let l = notExpr();
      while (isKw("AND")) { const t = next(); l = { k: "bin", op: "AND", l, r: notExpr(), tok: t }; }
      return l;
    }
    function notExpr() {
      if (isKw("NOT")) { const t = next(); return { k: "un", op: "NOT", e: notExpr(), tok: t }; }
      return cmpExpr();
    }
    function cmpExpr() {
      const l = addExpr();
      const t = peek();
      if (t.type === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(t.value)) {
        next();
        return { k: "bin", op: t.value, l, r: addExpr(), tok: t };
      }
      return l;
    }
    function addExpr() {
      let l = mulExpr();
      for (;;) {
        const t = peek();
        if (t.type === "op" && (t.value === "+" || t.value === "-" || t.value === "&")) { next(); l = { k: "bin", op: t.value, l, r: mulExpr(), tok: t }; }
        else return l;
      }
    }
    function mulExpr() {
      let l = unary();
      for (;;) {
        const t = peek();
        if ((t.type === "op" && (t.value === "*" || t.value === "/")) || isKw("DIV") || isKw("MOD")) {
          next();
          l = { k: "bin", op: t.value, l, r: unary(), tok: t };
        } else return l;
      }
    }
    function unary() {
      if (isOp("-")) { const t = next(); return { k: "un", op: "NEG", e: unary(), tok: t }; }
      if (isOp("+")) { next(); return unary(); }
      if (isKw("NOT")) { const t = next(); return { k: "un", op: "NOT", e: unary(), tok: t }; }
      return power();
    }
    function power() {
      const base = primary();
      if (isOp("^")) { const t = next(); return { k: "bin", op: "^", l: base, r: unary(), tok: t }; }
      return base;
    }
    function primary() {
      const t = peek();
      if (t.type === "num") { next(); return { k: "num", v: t.value }; }
      if (t.type === "str" || t.type === "char") { next(); return { k: "str", v: t.value }; }
      if (t.type === "kw") {
        if (t.value === "TRUE" || t.value === "FALSE") { next(); return { k: "bool", v: t.value === "TRUE" }; }
        if ((t.value === "DIV" || t.value === "MOD") && isOp("(", peek(1))) { next(); return { k: "call", name: t.value, tok: t, args: args() }; }
      }
      if (isOp("(")) {
        next();
        const e = expr();
        expectOp(")", "to close the bracket");
        return e;
      }
      if (t.type === "id") {
        next();
        if (isOp("(")) return { k: "call", name: t.value, tok: t, args: args() };
        if (isOp("[")) {
          next();
          const idx = [];
          for (;;) {
            idx.push(expr());
            if (isOp(",")) { next(); continue; }
            expectOp("]", "to close the array index");
            if (isOp("[")) { next(); continue; }
            break;
          }
          return { k: "index", name: t.value, tok: t, idx };
        }
        return { k: "var", name: t.value, tok: t };
      }
      fail(`Expected a value but found ${desc(t)}${capsHint(t)}`);
    }

    const body = block([], null, "");
    return { body, warnings };
  }

  // ---------------------------------------------------------------------------
  // Compiler: AST -> JavaScript
  // ---------------------------------------------------------------------------
  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[m][n];
  }

  function compile(src, opts) {
    opts = opts || {};
    const strict = !!opts.strict;
    const { body, warnings } = parse(src);
    const perr = (msg, tok) => new PseudoError(msg, tok ? tok.line : 0, tok ? tok.col : 0, tok ? tok.len : 1, "compile");

    // Subroutines (procedures & functions) are collected first so they can be
    // called before they appear in the program.
    const subs = new Map();
    for (const s of body) {
      if (s.k !== "sub") continue;
      const ln = lc(s.name);
      if (BUILTINS[s.name.toUpperCase()]) throw perr(`'${s.name}' is the name of a built-in function. Please choose another name`, s.nameTok);
      if (subs.has(ln)) throw perr(`${s.kind} ${s.name} is already defined on line ${subs.get(ln).line}`, s.nameTok);
      const seen = new Set();
      for (const prm of s.params) {
        if (seen.has(lc(prm.name))) throw perr(`Parameter '${prm.name}' appears twice`, prm.nameTok);
        seen.add(lc(prm.name));
      }
      subs.set(ln, s);
    }

    // ---- scope analysis -----------------------------------------------------
    const globals = new Map();
    function addDecl(scope, tok, info) {
      const ln = lc(tok.value);
      if (subs.has(ln)) throw perr(`'${tok.value}' is already used as the name of a ${subs.get(ln).kind}`, tok);
      const ex = scope.get(ln);
      if (ex && !ex.implicit) {
        if (ex.kind === "param") throw perr(`'${tok.value}' is already a parameter of this ${ex.sub}`, tok);
        throw perr(`'${tok.value}' is already declared on line ${ex.line}`, tok);
      }
      scope.set(ln, Object.assign({ name: tok.value, line: tok.line }, info));
    }
    function implicit(scope, outer, tg) {
      const ln = lc(tg.name);
      if (scope.has(ln) || (outer && outer.has(ln))) return;
      if (subs.has(ln)) throw perr(`Cannot assign a value to ${subs.get(ln).kind} ${tg.name}`, tg.tok);
      if (tg.idx) throw perr(`Array '${tg.name}' has not been declared. Declare it first, e.g. DECLARE ${tg.name} : ARRAY[1:10] OF INTEGER`, tg.tok);
      if (strict) throw perr(`Variable '${tg.name}' has not been declared. Add a declaration such as DECLARE ${tg.name} : INTEGER (strict mode is on)`, tg.tok);
      warnings.push({ line: tg.tok.line, col: tg.tok.col, len: tg.tok.len, msg: `'${tg.name}' is used without being declared. Cambridge style: DECLARE ${tg.name} : <type>`, info: true });
      scope.set(ln, { name: tg.name, kind: "var", type: null, implicit: true, line: tg.tok.line });
    }
    function collect(stmts, scope, outer) {
      for (const s of stmts) {
        switch (s.k) {
          case "declare": for (const nt of s.names) addDecl(scope, nt, { kind: "var", type: s.type }); break;
          case "const": addDecl(scope, s.nameTok, { kind: "const", type: null }); break;
          case "assign": implicit(scope, outer, s.target); break;
          case "input": s.targets.forEach((t) => implicit(scope, outer, t)); break;
          case "readfile": implicit(scope, outer, s.target); break;
          case "for": implicit(scope, outer, { name: s.varTok.value, tok: s.varTok, idx: null }); collect(s.body, scope, outer); break;
          case "if": collect(s.then, scope, outer); if (s.else) collect(s.else, scope, outer); break;
          case "case": s.clauses.forEach((c) => collect(c.body, scope, outer)); if (s.otherwise) collect(s.otherwise, scope, outer); break;
          case "while": case "repeat": collect(s.body, scope, outer); break;
        }
      }
    }
    collect(body.filter((s) => s.k !== "sub"), globals, null);
    const subScopes = new Map();
    for (const [ln, s] of subs) {
      const scope = new Map();
      for (const prm of s.params) {
        scope.set(lc(prm.name), { name: prm.name, kind: prm.mode === "BYREF" ? "ref" : "param", type: prm.type, line: prm.nameTok.line, sub: s.kind });
      }
      collect(s.body, scope, globals);
      subScopes.set(ln, scope);
    }

    // ---- code generation ----------------------------------------------------
    const out = [];
    let ind = 0, tmp = 0, scope = null, cur = null;
    const emit = (s) => out.push("  ".repeat(ind) + s);
    const T = () => `$t${++tmp}`;
    const js = (name) => "v_" + lc(name);

    function knownNames() {
      const names = [...globals.values()].map((e) => e.name);
      if (scope) names.push(...[...scope.values()].map((e) => e.name));
      return names;
    }
    function suggest(name, pool) {
      let best = null, bd = 3;
      for (const n of pool) {
        const d = levenshtein(lc(name), lc(n));
        if (d < bd && d <= Math.max(1, Math.floor(name.length / 3))) { bd = d; best = n; }
      }
      return best ? `. Did you mean '${best}'?` : "";
    }
    function resolve(name) {
      const ln = lc(name);
      if (scope && scope.has(ln)) return { e: scope.get(ln), js: js(name) };
      if (globals.has(ln)) return { e: globals.get(ln), js: js(name) };
      return null;
    }
    function unknown(name, tok) {
      const ln = lc(name);
      if (subs.has(ln)) {
        const s = subs.get(ln);
        return perr(s.kind === "FUNCTION" ? `FUNCTION ${s.name} must be called with brackets: ${s.name}(…)` : `${s.name} is a PROCEDURE: use CALL ${s.name}(…)`, tok);
      }
      if (BUILTINS[name.toUpperCase()]) return perr(`${name.toUpperCase()} is a built-in function and needs brackets: ${name.toUpperCase()}(…)`, tok);
      if (KEYWORDS.has(name.toUpperCase())) return perr(`'${name}' looks like a keyword. Keywords must be written in capitals: ${name.toUpperCase()}`, tok);
      return perr(`Variable '${name}' has not been declared${suggest(name, knownNames())}`, tok);
    }

    function getVar(name, tok) {
      const r = resolve(name);
      if (!r) throw unknown(name, tok);
      if (r.e.kind === "ref") return `${r.js}.g()`;
      return `R.u(${r.js}, ${q(r.e.name)})`;
    }
    function arrRef(name, tok) {
      const r = resolve(name);
      if (!r) {
        if (subs.has(lc(name)) || BUILTINS[name.toUpperCase()]) throw perr(`'${name}' is not an array. Use round brackets ( ) to call a function`, tok);
        throw perr(`Array '${name}' has not been declared${suggest(name, knownNames())}`, tok);
      }
      if (r.e.type && !r.e.type.array) throw perr(`'${r.e.name}' is not an array (it was declared as ${r.e.type.base})`, tok);
      if (r.e.kind === "const") throw perr(`'${r.e.name}' is a CONSTANT, not an array`, tok);
      return r.e.kind === "ref" ? `${r.js}.g()` : r.js;
    }
    function elemType(tg) {
      const r = resolve(tg.name);
      if (!r || !r.e.type) return null;
      if (tg.idx) return r.e.type.array ? r.e.type.base : null;
      return r.e.type.array ? null : r.e.type.base;
    }
    function setTarget(tg, val) {
      if (tg.idx) return `R.as(${arrRef(tg.name, tg.tok)}, [${tg.idx.map(expr).join(", ")}], ${val}, ${q(tg.name)});`;
      const r = resolve(tg.name);
      if (!r) throw unknown(tg.name, tg.tok);
      const e = r.e;
      if (e.kind === "const") throw perr(`'${e.name}' is a CONSTANT and its value cannot be changed`, tg.tok);
      let v;
      if (e.type && e.type.array) v = `R.acopy(${val}, ${q(e.name)})`;
      else if (e.type) v = `R.chk(${val}, ${q(e.type.base)}, ${q(e.name)})`;
      else v = `R.val(${val})`;
      if (e.kind === "ref") return `${r.js}.s(${v});`;
      return `${r.js} = ${v};`;
    }

    const BINOPS = {
      "+": "add", "-": "sub", "*": "mul", "/": "dv", "^": "pw", "&": "cat", DIV: "idiv", MOD: "imod",
      "=": "eq", "<>": "ne", "<": "lt", ">": "gt", "<=": "le", ">=": "ge",
    };

    function expr(e) {
      switch (e.k) {
        case "num": return String(e.v);
        case "str": return q(e.v);
        case "bool": return e.v ? "true" : "false";
        case "var": return getVar(e.name, e.tok);
        case "index": return `R.ag(${arrRef(e.name, e.tok)}, [${e.idx.map(expr).join(", ")}], ${q(e.name)})`;
        case "call": return callExpr(e, true);
        case "un":
          if (e.op === "NOT") return `!R.b(${expr(e.e)}, "NOT")`;
          return `R.neg(${expr(e.e)})`;
        case "bin":
          if (e.op === "AND") return `(R.b(${expr(e.l)}, "AND") && R.b(${expr(e.r)}, "AND"))`;
          if (e.op === "OR") return `(R.b(${expr(e.l)}, "OR") || R.b(${expr(e.r)}, "OR"))`;
          return `R.${BINOPS[e.op]}(${expr(e.l)}, ${expr(e.r)})`;
      }
      throw perr("Internal compiler error: unknown expression " + e.k);
    }

    function refArg(a, prm, sub) {
      if (a.k === "var") {
        const r = resolve(a.name);
        if (!r) throw unknown(a.name, a.tok);
        if (r.e.kind === "ref") return r.js;
        if (r.e.kind === "const") throw perr(`CONSTANT ${r.e.name} cannot be passed BYREF`, a.tok);
        return `{ g: () => ${getVar(a.name, a.tok)}, s: ($v) => { ${setTarget({ name: a.name, tok: a.tok, idx: null }, "$v")} } }`;
      }
      if (a.k === "index") return `R.eref(${arrRef(a.name, a.tok)}, [${a.idx.map(expr).join(", ")}], ${q(a.name)})`;
      throw perr(`Parameter ${prm.name} of ${sub.name} is BYREF, so the argument must be a variable (not a value or expression)`, a.tok || sub.nameTok);
    }

    function callExpr(c, inExpr) {
      const ln = lc(c.name), up = c.name.toUpperCase();
      if (subs.has(ln)) {
        const s = subs.get(ln);
        if (inExpr && s.kind === "PROCEDURE") throw perr(`${s.name} is a PROCEDURE, so it does not return a value. Use CALL ${s.name}(…) on its own line`, c.tok);
        if (!inExpr && s.kind === "FUNCTION") throw perr(`${s.name} is a FUNCTION: use the value it returns, e.g. Result ← ${s.name}(…)`, c.tok);
        if (c.args.length !== s.params.length) {
          throw perr(`${s.kind} ${s.name} expects ${s.params.length} argument${s.params.length === 1 ? "" : "s"} but ${c.args.length} ${c.args.length === 1 ? "was" : "were"} given`, c.tok);
        }
        const a = c.args.map((arg, i) => (s.params[i].mode === "BYREF" ? refArg(arg, s.params[i], s) : expr(arg)));
        return `(await s_${ln}(${a.join(", ")}))`;
      }
      if (BUILTINS[up]) {
        const b = BUILTINS[up];
        if (!inExpr) throw perr(`${up} is a built-in function: use the value it returns, e.g. Result ← ${up}(…)`, c.tok);
        if (c.args.length !== b.params.length) {
          throw perr(`${up} expects ${b.params.length} argument${b.params.length === 1 ? "" : "s"} (${up}(${b.params.join(", ")})) but ${c.args.length} ${c.args.length === 1 ? "was" : "were"} given`, c.tok);
        }
        return `R.f.${up}(${c.args.map(expr).join(", ")})`;
      }
      if (resolve(c.name)) throw perr(`'${c.name}' is a variable, not a function. Use square brackets [ ] for array elements`, c.tok);
      const pool = [...subs.values()].map((s) => s.name).concat(Object.keys(BUILTINS));
      throw perr(`Unknown ${inExpr ? "function" : "procedure"} '${c.name}'${suggest(c.name, pool)}`, c.tok);
    }

    function block(stmts) { ind++; for (const s of stmts) stmt(s); ind--; }

    // Debug mode: before each statement the runtime gets a chance to pause and to
    // read the variables in scope (through $sg for globals or $sl inside a subroutine).
    const DBG = !!(opts && opts.debug);
    const snapFn = () => (scope ? "$sl" : "$sg");
    const dbgX = (line) => (DBG ? `await R.dbg(${line}, ${snapFn()}), ` : "");
    function snapEntries(sc) {
      return [...sc.values()].filter((e) => e.kind !== "const").map((e) =>
        `${q(e.name)}: ${e.kind === "ref" ? `R.pk(() => ${js(e.name)}.g())` : js(e.name)}`).join(", ");
    }

    function stmt(s) {
      const L0 = `R.L = ${s.line};`;
      const L = (DBG ? `await R.dbg(${s.line}, ${snapFn()}); ` : "") + L0;
      switch (s.k) {
        case "declare":
          if (s.type.array) {
            const bounds = s.type.bounds.map(([lo, hi]) => `[${expr(lo)}, ${expr(hi)}]`).join(", ");
            s.names.forEach((nt, i) => emit(`${i ? L0 : L} ${js(nt.value)} = R.arr([${bounds}], ${q(s.type.base)}, ${q(nt.value)});`));
          }
          return;
        case "const": emit(`${L} ${js(s.nameTok.value)} = ${expr(s.value)};`); return;
        case "assign": emit(`${L} ${setTarget(s.target, expr(s.value))}`); return;
        case "input":
          if (s.prompt !== null) emit(`${L} R.prompt(${q(s.prompt)});`);
          s.targets.forEach((t, i) => emit(`${i || s.prompt !== null ? L0 : L} ${setTarget(t, `R.conv(await R.input(${q(t.name)}, ${q(elemType(t))}), ${q(elemType(t))}, ${q(t.name)})`)}`));
          return;
        case "output": emit(`${L} R.out([${s.items.map(expr).join(", ")}]);`); return;
        case "if":
          emit(`${L} if (R.b(${expr(s.cond)}, "IF")) {`);
          block(s.then);
          if (s.else && s.else.length) { emit("} else {"); block(s.else); }
          emit("}");
          return;
        case "case": {
          const v = T();
          emit(`${L} { const ${v} = ${expr(s.subject)};`);
          ind++;
          let first = true;
          for (const c of s.clauses) {
            const cond = c.labels.map((l) => (l.hi ? `R.inr(${v}, ${expr(l.lo)}, ${expr(l.hi)})` : `R.eq(${v}, ${expr(l.lo)})`)).join(" || ");
            emit(`${first ? "" : "} else "}if (R.L = ${c.line}, ${cond}) {`);
            block(c.body);
            first = false;
          }
          if (s.otherwise) {
            if (first) { emit("{"); } else emit("} else {");
            block(s.otherwise);
            emit("}");
          } else if (!first) emit("}");
          ind--;
          emit("}");
          return;
        }
        case "for": {
          const st = T(), en = T();
          const tg = { name: s.varTok.value, tok: s.varTok, idx: null };
          const g = getVar(tg.name, tg.tok);
          emit(`${DBG ? `await R.dbg(${s.line}, ${snapFn()}, true); ` : ""}${L0} { const ${en} = R.n(${expr(s.end)}, "FOR … TO"), ${st} = R.step(${s.step ? expr(s.step) : "1"});`);
          ind++;
          emit(setTarget(tg, `R.n(${expr(s.start)}, "FOR")`));
          emit(`while (${dbgX(s.line)}R.L = ${s.line}, ${st} > 0 ? ${g} <= ${en} : ${g} >= ${en}) {`);
          block(s.body);
          ind++;
          emit(`${DBG ? `await R.dbg(${s.line}, ${snapFn()}, true); ` : ""}R.L = ${s.line}; ${setTarget(tg, `${g} + ${st}`)}`);
          ind--;
          emit("}");
          ind--;
          emit("}");
          return;
        }
        case "repeat":
          emit(`${L} do {`);
          block(s.body);
          emit(`} while (${dbgX(s.untilLine)}R.L = ${s.untilLine}, !R.b(${expr(s.cond)}, "UNTIL"));`);
          return;
        case "while":
          emit(`while (${dbgX(s.line)}R.L = ${s.line}, R.b(${expr(s.cond)}, "WHILE")) {`);
          block(s.body);
          emit("}");
          return;
        case "call": emit(`${L} ${callExpr(s.call, false)};`); return;
        case "return":
          if (!cur) throw perr("RETURN can only be used inside a FUNCTION", s.tok);
          if (cur.kind === "FUNCTION") {
            if (!s.value) throw perr(`RETURN in FUNCTION ${cur.name} needs a value, e.g. RETURN Result`, s.tok);
            const chk = cur.rtype.array ? expr(s.value) : `R.chk(${expr(s.value)}, ${q(cur.rtype.base)}, ${q("the value returned by " + cur.name)})`;
            emit(`${L} return ${chk};`);
          } else {
            if (s.value) throw perr(`PROCEDURE ${cur.name} cannot return a value. Use a FUNCTION … RETURNS instead`, s.tok);
            emit(`${L} return;`);
          }
          return;
        case "openfile": emit(`${L} R.fopen(${expr(s.file)}, ${q(s.mode)});`); return;
        case "readfile": emit(`${L} ${setTarget(s.target, `R.conv(R.fread(${expr(s.file)}), ${q(elemType(s.target) || "STRING")}, ${q(s.target.name)})`)}`); return;
        case "writefile": emit(`${L} R.fwrite(${expr(s.file)}, ${expr(s.value)});`); return;
        case "closefile": emit(`${L} R.fclose(${expr(s.file)});`); return;
        case "sub": return;
      }
      throw perr("Internal compiler error: unknown statement " + s.k);
    }

    emit("// Compiled by PseudoIDE: Cambridge 2210 / 0478 pseudocode → JavaScript");
    const gnames = [...globals.keys()].map((n) => "v_" + n);
    if (gnames.length) emit(`let ${gnames.join(", ")};`);
    if (DBG) emit(`const $sg = () => ({ ${snapEntries(globals)} });`);
    for (const [ln, s] of subs) {
      scope = subScopes.get(ln);
      cur = s;
      emit("");
      emit(`// ${s.kind} ${s.name}`);
      emit(`async function s_${ln}(${s.params.map((prm) => js(prm.name)).join(", ")}) {`);
      ind++;
      emit(`R.enter(${q(s.name)});`);
      emit("try {");
      ind++;
      const locals = [...scope.entries()].filter(([, e]) => e.kind !== "param" && e.kind !== "ref").map(([n]) => "v_" + n);
      if (locals.length) emit(`let ${locals.join(", ")};`);
      if (DBG) emit(`const $sl = () => Object.assign($sg(), { ${snapEntries(scope)} });`);
      for (const prm of s.params) {
        if (prm.mode === "BYVAL" && !prm.type.array) emit(`${js(prm.name)} = R.chk(${js(prm.name)}, ${q(prm.type.base)}, ${q(prm.name)});`);
      }
      ind--;
      block(s.body);
      ind++;
      if (s.kind === "FUNCTION") emit(`R.L = ${s.endLine}; R.noret(${q(s.name)});`);
      ind--;
      emit("} finally { R.leave(); }");
      ind--;
      emit("}");
    }
    scope = null;
    cur = null;
    emit("");
    emit("// Main program");
    for (const s of body) stmt(s);
    if (DBG) emit("await R.dbg(-1, $sg);");

    return { js: out.join("\n"), warnings, subs: [...subs.values()].map((s) => ({ name: s.name, kind: s.kind, line: s.line })) };
  }

  // ---------------------------------------------------------------------------
  // Runtime
  // ---------------------------------------------------------------------------
  function fmt(v) {
    if (typeof v === "number") {
      if (Number.isInteger(v)) return String(v);
      if (!isFinite(v)) return isNaN(v) ? "NaN" : v > 0 ? "Infinity" : "-Infinity";
      return String(parseFloat(v.toPrecision(12)));
    }
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "string") return v;
    if (v && v.__arr) return "[" + v.data.map((x) => (x === undefined ? "?" : fmt(x))).join(", ") + "]";
    return "";
  }
  function typeName(v) {
    if (typeof v === "number") return Number.isInteger(v) ? "INTEGER" : "REAL";
    if (typeof v === "string") return v.length === 1 ? "CHAR" : "STRING";
    if (typeof v === "boolean") return "BOOLEAN";
    if (v && v.__arr) return "ARRAY";
    return "nothing";
  }
  function show(v) {
    if (typeof v === "string") return v.length === 1 ? `'${v}'` : `"${v}"`;
    return fmt(v);
  }
  const descv = (v) => `${typeName(v)} ${show(v)}`;

  function createRuntime(io) {
    io = io || {};
    const R = { L: 0, stack: [] };
    const files = new Map(Object.entries(io.files || {}));
    const handles = new Map();
    const stdin = io.stdin || [];
    let stdinPos = 0, outLen = 0, lastChar = "\n";
    const maxOut = io.maxOutput || 2000000;

    const fail = (msg) => {
      const e = new PseudoError(msg, R.L, 0, 0, "runtime");
      e.trace = R.stack.map((f) => ({ name: f.name, line: f.line }));
      return e;
    };
    R.fail = fail;
    R.dbg = io.debug || (async () => {});
    R.pk = (f) => { try { return f(); } catch (e) { return undefined; } };

    const write = (s) => {
      if (!s) return;
      outLen += s.length;
      if (outLen > maxOut) throw fail("Output limit exceeded: the program printed too much (is it stuck in a loop?)");
      lastChar = s[s.length - 1];
      if (io.write) io.write(s);
    };

    R.u = (v, name) => {
      if (v === undefined) throw fail(`Variable '${name}' is used before it has been given a value`);
      return v;
    };
    R.val = (v) => (v && v.__arr ? R.acopy(v, "array") : v);
    R.chk = (v, t, name) => {
      switch (t) {
        case "INTEGER":
          if (typeof v === "number") {
            if (Number.isInteger(v)) return v;
            throw fail(`Cannot store the REAL value ${fmt(v)} in INTEGER ${name}. Use INT() or ROUND() to convert it, or declare ${name} as REAL`);
          }
          break;
        case "REAL": if (typeof v === "number") return v; break;
        case "STRING": if (typeof v === "string") return v; break;
        case "CHAR":
          if (typeof v === "string") {
            if (v.length === 1) return v;
            throw fail(`CHAR ${name} can only hold a single character, but was given "${v}"`);
          }
          break;
        case "BOOLEAN": if (typeof v === "boolean") return v; break;
        default: return v;
      }
      throw fail(`Type mismatch: cannot store ${descv(v)} in ${t} ${name}`);
    };
    R.conv = (s, t, name) => {
      const tr = s.trim();
      switch (t) {
        case "INTEGER":
          if (/^[+-]?\d+$/.test(tr)) return parseInt(tr, 10);
          throw fail(`Invalid input "${s}": ${name} is an INTEGER, so a whole number is expected`);
        case "REAL":
          if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(tr)) return Number(tr);
          throw fail(`Invalid input "${s}": ${name} is a REAL, so a number is expected`);
        case "CHAR":
          if (s.length === 1) return s;
          if (tr.length === 1) return tr;
          throw fail(`Invalid input "${s}": ${name} is a CHAR, so exactly one character is expected`);
        case "BOOLEAN": {
          const up = tr.toUpperCase();
          if (up === "TRUE") return true;
          if (up === "FALSE") return false;
          throw fail(`Invalid input "${s}": ${name} is a BOOLEAN, so TRUE or FALSE is expected`);
        }
        case "STRING": case "DATE": return s;
        default:
          if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tr)) return Number(tr);
          return s;
      }
    };
    R.b = (v, ctx) => {
      if (typeof v === "boolean") return v;
      throw fail(`${ctx} needs a condition that is TRUE or FALSE, but got ${descv(v)}`);
    };
    R.n = (v, ctx) => {
      if (typeof v === "number") return v;
      throw fail(`${ctx} needs a number, but got ${descv(v)}`);
    };
    R.step = (v) => {
      R.n(v, "STEP");
      if (v === 0) throw fail("STEP cannot be 0: the loop would never end");
      return v;
    };
    const nums = (a, b, op) => {
      if (typeof a !== "number" || typeof b !== "number") {
        throw fail(`Cannot use ${op} with ${descv(a)} and ${descv(b)}${op === "+" && (typeof a === "string" || typeof b === "string") ? ". Use & to join text and numbers" : ""}`);
      }
    };
    R.add = (a, b) => {
      if (typeof a === "string" && typeof b === "string") return a + b;
      nums(a, b, "+");
      return a + b;
    };
    R.sub = (a, b) => { nums(a, b, "-"); return a - b; };
    R.mul = (a, b) => { nums(a, b, "*"); return a * b; };
    R.dv = (a, b) => { nums(a, b, "/"); if (b === 0) throw fail("Division by zero"); return a / b; };
    R.pw = (a, b) => { nums(a, b, "^"); return Math.pow(a, b); };
    R.idiv = (a, b) => { nums(a, b, "DIV"); if (b === 0) throw fail("Division by zero in DIV"); return Math.trunc(a / b); };
    R.imod = (a, b) => { nums(a, b, "MOD"); if (b === 0) throw fail("Division by zero in MOD"); return a % b; };
    R.neg = (a) => { if (typeof a !== "number") throw fail(`Cannot make ${descv(a)} negative`); return -a; };
    R.cat = (a, b) => {
      if (a && a.__arr || b && b.__arr) throw fail("Cannot join a whole array with &. Use an index, e.g. Names[1]");
      return fmt(a) + fmt(b);
    };
    const same = (a, b, op) => {
      const ta = typeof a;
      if (ta === typeof b && (ta === "number" || ta === "string" || ta === "boolean")) return;
      throw fail(`Cannot compare ${descv(a)} with ${descv(b)} using ${op}`);
    };
    const ord = (a, b, op) => {
      same(a, b, op);
      if (typeof a === "boolean") throw fail(`Cannot use ${op} with BOOLEAN values`);
    };
    R.eq = (a, b) => { same(a, b, "="); return a === b; };
    R.ne = (a, b) => { same(a, b, "<>"); return a !== b; };
    R.lt = (a, b) => { ord(a, b, "<"); return a < b; };
    R.gt = (a, b) => { ord(a, b, ">"); return a > b; };
    R.le = (a, b) => { ord(a, b, "<="); return a <= b; };
    R.ge = (a, b) => { ord(a, b, ">="); return a >= b; };
    R.inr = (v, lo, hi) => { ord(v, lo, "TO"); ord(v, hi, "TO"); return lo <= v && v <= hi; };

    // ---- arrays ------------------------------------------------------------
    const boundsText = (a) => a.lo.map((l, d) => `${l}:${a.hi[d]}`).join(", ");
    R.arr = (bounds, type, name) => {
      const lo = [], hi = [];
      let size = 1;
      for (const [l, h] of bounds) {
        if (!Number.isInteger(l) || !Number.isInteger(h)) throw fail(`The bounds of array ${name} must be whole numbers`);
        if (h < l) throw fail(`Array ${name}: the upper bound ${h} is smaller than the lower bound ${l}`);
        lo.push(l); hi.push(h);
        size *= h - l + 1;
      }
      if (size > 10000000) throw fail(`Array ${name} is too large (${size} elements)`);
      return { __arr: true, name, type, lo, hi, data: new Array(size) };
    };
    const ai = (a, idx, name) => {
      if (a === undefined) throw fail(`Array '${name}' has not been declared yet (its DECLARE has not run)`);
      if (!a || !a.__arr) throw fail(`'${name}' is not an array`);
      if (idx.length !== a.lo.length) {
        throw fail(`Array ${name} has ${a.lo.length} dimension${a.lo.length > 1 ? "s" : ""}, so it needs ${a.lo.length} index${a.lo.length > 1 ? "es" : ""} (e.g. ${name}[${a.lo.map(() => "i").join(", ")}]) but ${idx.length} ${idx.length === 1 ? "was" : "were"} given`);
      }
      let k = 0;
      for (let d = 0; d < idx.length; d++) {
        const i = idx[d];
        if (typeof i !== "number" || !Number.isInteger(i)) throw fail(`An array index must be an INTEGER, but got ${descv(i)}`);
        if (i < a.lo[d] || i > a.hi[d]) throw fail(`Index ${i} is out of range for array ${name}[${boundsText(a)}]`);
        k = k * (a.hi[d] - a.lo[d] + 1) + (i - a.lo[d]);
      }
      return k;
    };
    R.ag = (a, idx, name) => {
      const v = a && a.__arr ? a.data[ai(a, idx, name)] : ai(a, idx, name);
      if (v === undefined) throw fail(`${name}[${idx.join(", ")}] is used before it has been given a value`);
      return v;
    };
    R.as = (a, idx, v, name) => {
      const k = ai(a, idx, name);
      a.data[k] = a.type ? R.chk(v, a.type, `${name}[${idx.join(", ")}]`) : v;
    };
    R.eref = (a, idx, name) => {
      const k = ai(a, idx, name);
      const nm = `${name}[${idx.join(", ")}]`;
      return {
        g: () => { const v = a.data[k]; if (v === undefined) throw fail(`${nm} is used before it has been given a value`); return v; },
        s: (v) => { a.data[k] = a.type ? R.chk(v, a.type, nm) : v; },
      };
    };
    R.acopy = (v, name) => {
      if (!v || !v.__arr) throw fail(`Cannot store ${descv(v)} in array ${name}`);
      return { __arr: true, name: v.name, type: v.type, lo: v.lo.slice(), hi: v.hi.slice(), data: v.data.slice() };
    };

    // ---- input / output ----------------------------------------------------
    R.out = (items) => write(items.map((x) => fmt(x)).join("") + "\n");
    R.prompt = (s) => write(s);
    R.input = async (name, type) => {
      if (stdinPos >= stdin.length && io.nextInput) {
        const v = io.nextInput(name, type, R.L);
        if (v !== null && v !== undefined) stdin.push(String(v));
      }
      if (stdinPos < stdin.length) {
        const s = stdin[stdinPos++];
        if (lastChar !== "\n") write("\n");
        return s;
      }
      if (!io.requestInput) throw fail("The program asked for INPUT, but there are no more lines in the Input box");
      const s = await io.requestInput();
      if (s === null || s === undefined) throw fail("Input was cancelled");
      lastChar = "\n";
      return String(s);
    };

    // ---- subroutine calls --------------------------------------------------
    R.enter = (name) => {
      if (R.stack.length >= 3000) throw fail(`Too many nested calls (over 3000). Does ${name} keep calling itself without stopping?`);
      R.stack.push({ name, line: R.L });
    };
    R.leave = () => { const f = R.stack.pop(); if (f) R.L = f.line; };
    R.noret = (name) => { throw fail(`FUNCTION ${name} reached ENDFUNCTION without a RETURN`); };

    // ---- files -------------------------------------------------------------
    const fname = (f) => {
      if (typeof f !== "string" || !f) throw fail(`A file name must be a STRING, but got ${descv(f)}`);
      return f;
    };
    const handle = (f, modes) => {
      const h = handles.get(f);
      if (!h) throw fail(`File "${f}" is not open. Use OPENFILE "${f}" FOR ${modes[0]} first`);
      if (!modes.includes(h.mode)) throw fail(`File "${f}" was opened FOR ${h.mode}, not for ${modes.join(" or ")}`);
      return h;
    };
    R.fopen = (f, mode) => {
      f = fname(f);
      if (handles.has(f)) throw fail(`File "${f}" is already open. Use CLOSEFILE "${f}" first`);
      if (mode === "READ") {
        if (!files.has(f)) throw fail(`File "${f}" does not exist. Create it in the Files tab first`);
        const lines = files.get(f).replace(/\r\n/g, "\n").split("\n");
        if (lines.length && lines[lines.length - 1] === "") lines.pop();
        handles.set(f, { mode, lines, pos: 0 });
      } else {
        if (mode === "WRITE" || !files.has(f)) files.set(f, "");
        handles.set(f, { mode });
      }
    };
    R.fread = (f) => {
      f = fname(f);
      const h = handle(f, ["READ"]);
      if (h.pos >= h.lines.length) throw fail(`There are no more lines to read in "${f}". Check EOF("${f}") before reading`);
      return h.lines[h.pos++];
    };
    R.fwrite = (f, v) => {
      f = fname(f);
      handle(f, ["WRITE", "APPEND"]);
      if (v && v.__arr) throw fail("Cannot write a whole array to a file. Write each element in a loop");
      const cur = files.get(f) || "";
      files.set(f, cur + fmt(v) + "\n");
    };
    R.fclose = (f) => {
      f = fname(f);
      if (!handles.has(f)) throw fail(`File "${f}" is not open, so it cannot be closed`);
      handles.delete(f);
    };
    R.fileSnapshot = () => Object.fromEntries(files);

    // ---- built-in functions -------------------------------------------------
    const str = (v, fn) => { if (typeof v !== "string") throw fail(`${fn} needs a STRING, but got ${descv(v)}`); return v; };
    const num = (v, fn) => { if (typeof v !== "number") throw fail(`${fn} needs a number, but got ${descv(v)}`); return v; };
    const int = (v, fn) => { if (typeof v !== "number" || !Number.isInteger(v)) throw fail(`${fn} needs an INTEGER, but got ${descv(v)}`); return v; };
    const substr = (s, start, len, fn) => {
      str(s, fn); int(start, fn); int(len, fn);
      if (len < 0) throw fail(`${fn}: the length cannot be negative (${len})`);
      if (start < 1 || start > s.length + (len === 0 ? 1 : 0)) throw fail(`${fn}: start position ${start} is outside the string "${s}" (length ${s.length})`);
      if (start + len - 1 > s.length) throw fail(`${fn}: taking ${len} characters from position ${start} goes past the end of "${s}" (length ${s.length})`);
      return s.substr(start - 1, len);
    };
    R.f = {
      LENGTH: (s) => str(s, "LENGTH").length,
      LCASE: (s) => str(s, "LCASE").toLowerCase(),
      UCASE: (s) => str(s, "UCASE").toUpperCase(),
      TO_LOWER: (s) => str(s, "TO_LOWER").toLowerCase(),
      TO_UPPER: (s) => str(s, "TO_UPPER").toUpperCase(),
      SUBSTRING: (s, a, b) => substr(s, a, b, "SUBSTRING"),
      MID: (s, a, b) => substr(s, a, b, "MID"),
      LEFT: (s, n) => { str(s, "LEFT"); int(n, "LEFT"); if (n < 0 || n > s.length) throw fail(`LEFT: cannot take ${n} characters from "${s}" (length ${s.length})`); return s.slice(0, n); },
      RIGHT: (s, n) => { str(s, "RIGHT"); int(n, "RIGHT"); if (n < 0 || n > s.length) throw fail(`RIGHT: cannot take ${n} characters from "${s}" (length ${s.length})`); return n === 0 ? "" : s.slice(-n); },
      ROUND: (x, p) => {
        num(x, "ROUND"); int(p, "ROUND");
        // Round the decimal value the student sees (2.675 -> 2.68), not its binary
        // approximation, by first trimming floating-point noise.
        const clean = Number(x.toPrecision(15));
        if (/e/i.test(String(clean)) || p < 0) return Math.round(clean * Math.pow(10, p)) / Math.pow(10, p);
        return Number(Math.sign(clean) * Math.round(Math.abs(clean) + "e" + p) + "e-" + p);
      },
      RANDOM: () => Math.random(),
      RAND: (x) => num(x, "RAND") * Math.random(),
      INT: (x) => Math.trunc(num(x, "INT")),
      DIV: (a, b) => R.idiv(a, b),
      MOD: (a, b) => R.imod(a, b),
      NUM_TO_STR: (x) => fmt(num(x, "NUM_TO_STR")),
      STR_TO_NUM: (s) => {
        const tr = str(s, "STR_TO_NUM").trim();
        if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tr)) throw fail(`STR_TO_NUM: "${s}" is not a valid number`);
        return Number(tr);
      },
      IS_NUM: (s) => /^[+-]?(\d+\.?\d*|\.\d+)$/.test(str(s, "IS_NUM").trim()),
      ASC: (c) => { str(c, "ASC"); if (c.length !== 1) throw fail(`ASC needs a single CHAR, but got "${c}"`); return c.charCodeAt(0); },
      CHR: (n) => String.fromCharCode(int(n, "CHR")),
      SQRT: (x) => { num(x, "SQRT"); if (x < 0) throw fail(`SQRT: cannot take the square root of a negative number (${fmt(x)})`); return Math.sqrt(x); },
      ABS: (x) => Math.abs(num(x, "ABS")),
      EOF: (f) => { f = fname(f); const h = handle(f, ["READ"]); return h.pos >= h.lines.length; },
    };
    return R;
  }

  function describe(err, R) {
    if (err instanceof PseudoError) {
      return { message: err.message, line: err.line, col: err.col, len: err.len, kind: err.kind, trace: err.trace };
    }
    if (err instanceof RangeError && /call stack|recursion/i.test(err.message)) {
      return { message: "Stack overflow: too many nested calls (infinite recursion?)", line: R ? R.L : 0, kind: "runtime", trace: null };
    }
    return { message: "Internal error: " + (err && err.message ? err.message : String(err)), line: R ? R.L : 0, kind: "internal", trace: null };
  }

  /** Returns {errors:[...], warnings:[...]} for live editor diagnostics. */
  function check(src, opts) {
    try {
      const c = compile(src, opts);
      return { errors: [], warnings: c.warnings };
    } catch (err) {
      if (err instanceof PseudoError) return { errors: [describe(err)], warnings: [] };
      return { errors: [{ message: "Internal error: " + err.message, line: 1, col: 1, len: 1 }], warnings: [] };
    }
  }

  // ---------------------------------------------------------------------------
  // Formatter: re-indents code using Cambridge layout conventions.
  // ---------------------------------------------------------------------------
  function format(src, unit) {
    unit = unit || "    ";
    const lines = src.replace(/\r\n/g, "\n").split("\n");
    const out = [];
    const stack = [];
    const depth = () => stack.reduce((a, s) => a + s.w, 0);
    const LABEL = /^(OTHERWISE\b|("[^"]*"|'[^']*'|-?\d+(\.\d+)?|TRUE|FALSE|[A-Za-z_]\w*)(\s*(TO|,)\s*("[^"]*"|'[^']*'|-?\d+(\.\d+)?|[A-Za-z_]\w*))*\s*:)/;
    const popTo = (type) => {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].t === type) { stack.length = i; return; }
      }
    };
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { out.push(""); continue; }
      const code = line.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''").replace(/\/\/.*$/, "").trim();
      const first = (code.match(/^[A-Za-z_]+/) || [""])[0];
      const has = (w) => new RegExp("\\b" + w + "\\b").test(code);
      let level;
      const top = stack[stack.length - 1];
      if (top && (top.t === "CASE" || top.t === "CASEBODY") && LABEL.test(line) && first !== "ENDCASE") {
        if (top.t === "CASEBODY") stack.pop();
        level = depth();
        stack.push({ t: "CASEBODY", w: 1 });
        out.push(unit.repeat(level) + line);
        continue;
      }
      switch (first) {
        case "ENDIF": popTo("IF"); level = depth(); break;
        case "ENDWHILE": popTo("WHILE"); level = depth(); break;
        case "NEXT": case "ENDFOR": popTo("FOR"); level = depth(); break;
        case "UNTIL": popTo("REPEAT"); level = depth(); break;
        case "ENDCASE": popTo("CASE"); level = depth(); break;
        case "ENDPROCEDURE": popTo("PROCEDURE"); level = depth(); break;
        case "ENDFUNCTION": popTo("FUNCTION"); level = depth(); break;
        case "THEN":
          if (top && top.t === "IF" && top.split) { level = depth(); top.w = 2; }
          else level = depth();
          break;
        case "ELSE": case "ELSEIF":
          level = top && top.t === "IF" ? depth() - 1 : depth();
          break;
        case "IF":
          level = depth();
          if (!has("ENDIF")) stack.push({ t: "IF", w: 1, split: !has("THEN") });
          break;
        case "WHILE": level = depth(); if (!has("ENDWHILE")) stack.push({ t: "WHILE", w: 1 }); break;
        case "FOR": level = depth(); if (!has("NEXT") && !has("ENDFOR")) stack.push({ t: "FOR", w: 1 }); break;
        case "REPEAT": level = depth(); if (!has("UNTIL")) stack.push({ t: "REPEAT", w: 1 }); break;
        case "CASE": level = depth(); if (!has("ENDCASE")) stack.push({ t: "CASE", w: 1 }); break;
        case "PROCEDURE": level = depth(); stack.length = 0; level = 0; stack.push({ t: "PROCEDURE", w: 1 }); break;
        case "FUNCTION": level = depth(); stack.length = 0; level = 0; stack.push({ t: "FUNCTION", w: 1 }); break;
        default: level = depth();
      }
      out.push(unit.repeat(Math.max(0, level)) + line);
    }
    return out.join("\n");
  }

  // ===========================================================================
  // Test generation
  // ---------------------------------------------------------------------------
  // analyzeInputs reads a program and works out, for every variable it INPUTs:
  // its type, the values the code compares it with (boundaries), whether a
  // REPEAT/WHILE loop validates it or stops on a sentinel value, and whether it
  // sets how many times a FOR loop runs. planTests turns that into a list of
  // test "specs", and makeProvider answers the program's INPUT requests for one
  // spec while it runs, so inputs inside loops of any length come out right.
  // ===========================================================================
  const GEN_UNKNOWN = { unknown: true };
  const GEN_MAX_INPUTS = 5000;
  const GEN_NAMES = ["Ali", "Sara", "Omar", "Zainab", "Hassan", "Aisha", "Bilal", "Maryam", "Yusuf", "Hana"];

  function analyzeInputs(src) {
    const { body } = parse(src);
    const lc = (s) => String(s).toLowerCase();
    const decl = new Map(), consts = new Map(), recs = new Map();
    const inputs = [], countVars = new Set(), loops = [];
    let usesRandom = false;
    const rec = (name) => {
      const k = lc(name);
      if (!recs.has(k)) recs.set(k, { name, nums: new Set(), strs: new Set(), lens: new Set() });
      return recs.get(k);
    };
    const constVal = (e) => {
      if (!e) return undefined;
      if (e.k === "num") return Number(e.v);
      if (e.k === "str") return String(e.v);
      if (e.k === "un" && e.op === "NEG" && e.e.k === "num") return -Number(e.e.v);
      if (e.k === "var" && consts.has(lc(e.name))) return consts.get(lc(e.name));
      return undefined;
    };
    const baseName = (e) => {
      if (!e) return null;
      if (e.k === "var") return consts.has(lc(e.name)) ? null : e.name;
      if (e.k === "index") return e.name;
      return null;
    };
    const addVal = (name, v) => {
      const r = rec(name);
      if (typeof v === "number") r.nums.add(v);
      else if (typeof v === "string") r.strs.add(v);
    };
    const namesIn = (e, out) => {
      out = out || new Set();
      if (!e || typeof e !== "object") return out;
      if (e.k === "var" || e.k === "index") out.add(lc(e.name));
      for (const key of ["l", "r", "e"]) if (e[key]) namesIn(e[key], out);
      for (const key of ["args", "idx"]) if (Array.isArray(e[key])) e[key].forEach((x) => namesIn(x, out));
      return out;
    };
    function scan(e) {
      if (!e || typeof e !== "object") return;
      if (e.k === "call" && /^(RANDOM|RAND)$/i.test(e.name)) usesRandom = true;
      if (e.k === "bin" && ["=", "<>", "<", ">", "<=", ">="].includes(e.op)) {
        for (const [x, y] of [[e.l, e.r], [e.r, e.l]]) {
          const n = baseName(x), v = constVal(y);
          if (n && v !== undefined) addVal(n, v);
          else if (x.k === "call" && /^LENGTH$/i.test(x.name) && x.args[0] && baseName(x.args[0]) && typeof v === "number") rec(baseName(x.args[0])).lens.add(v);
        }
      }
      for (const key of ["l", "r", "e"]) if (e[key]) scan(e[key]);
      for (const key of ["args", "idx"]) if (Array.isArray(e[key])) e[key].forEach(scan);
    }
    const isSimple = (list) => list.every((s) =>
      s.k === "output" || s.k === "input" || s.k === "declare" ||
      (s.k === "if" && isSimple(s.then) && (!s.else || isSimple(s.else))));
    function walk(list, stack) {
      for (const s of list) {
        switch (s.k) {
          case "declare":
            for (const n of s.names) { decl.set(lc(n.value), s.type.base); rec(n.value).name = n.value; }
            break;
          case "const": {
            const v = constVal(s.value);
            if (v !== undefined) consts.set(lc(s.nameTok.value), v);
            scan(s.value);
            break;
          }
          case "assign": scan(s.value); (s.target.idx || []).forEach(scan); break;
          case "input":
            for (const t of s.targets) {
              const k = lc(t.name);
              rec(t.name);
              if (!inputs.includes(k)) inputs.push(k);
              for (const L of stack) L.inputs.add(k);
            }
            break;
          case "output": s.items.forEach(scan); break;
          case "if": scan(s.cond); walk(s.then, stack); if (s.else) walk(s.else, stack); break;
          case "case": {
            scan(s.subject);
            const subj = baseName(s.subject);
            for (const c of s.clauses) {
              if (subj) for (const lab of c.labels) {
                const lo = constVal(lab.lo), hi = lab.hi ? constVal(lab.hi) : undefined;
                if (lo !== undefined) addVal(subj, lo);
                if (hi !== undefined) addVal(subj, hi);
              }
              walk(c.body, stack);
            }
            if (s.otherwise) walk(s.otherwise, stack);
            break;
          }
          case "for":
            for (const e of [s.start, s.end, s.step]) if (e) { scan(e); namesIn(e).forEach((n) => countVars.add(n)); }
            walk(s.body, stack);
            break;
          case "repeat": case "while": {
            const L = { kind: s.k, cond: s.cond, inputs: new Set(), simple: isSimple(s.body) };
            loops.push(L);
            scan(s.cond);
            walk(s.body, stack.concat([L]));
            break;
          }
          case "sub": walk(s.body, stack); break;
          case "call": s.call.args.forEach(scan); break;
          case "return": if (s.value) scan(s.value); break;
          case "writefile": scan(s.value); break;
          default: break;
        }
      }
    }
    walk(body, []);

    const vars = inputs.map((k) => {
      const r = rec(k);
      const type = decl.get(k) || (r.strs.size || r.lens.size ? "STRING" : "INTEGER");
      const L = loops.find((x) => x.inputs.has(k) && namesIn(x.cond).has(k));
      return {
        key: k, name: r.name, type,
        nums: [...r.nums].sort((a, b) => a - b), strs: [...r.strs], lens: [...r.lens].filter((n) => n >= 0 && n <= 60),
        count: countVars.has(k),
        loop: L ? { kind: L.kind, cond: L.cond, role: L.simple ? "validate" : "sentinel" } : null,
      };
    });
    const inputSet = new Set(inputs);
    const globalNums = new Set();
    for (const [k, r] of recs) if (!inputSet.has(k)) r.nums.forEach((n) => { if (Number.isInteger(n) && n >= 2 && n <= 1000) globalNums.add(n); });
    return { vars, consts: [...consts], usesRandom, globalNums: [...globalNums].sort((a, b) => a - b) };
  }

  function genEval(e, env) {
    switch (e.k) {
      case "num": return Number(e.v);
      case "str": return e.v;
      case "bool": return e.v;
      case "var": case "index": {
        const k = e.name.toLowerCase();
        if (env.has(k)) return env.get(k);
        throw GEN_UNKNOWN;
      }
      case "un": { const v = genEval(e.e, env); return e.op === "NOT" ? !v : -v; }
      case "call": {
        const n = e.name.toUpperCase();
        const a = e.args.map((x) => genEval(x, env));
        if (n === "LENGTH") return String(a[0]).length;
        if (n === "UCASE" || n === "TO_UPPER") return String(a[0]).toUpperCase();
        if (n === "LCASE" || n === "TO_LOWER") return String(a[0]).toLowerCase();
        if (n === "INT") return Math.trunc(a[0]);
        if (n === "DIV") return Math.trunc(a[0] / a[1]);
        if (n === "MOD") return a[0] % a[1];
        if (n === "SUBSTRING" || n === "MID") return String(a[0]).substr(a[1] - 1, a[2]);
        if (n === "LEFT") return String(a[0]).slice(0, a[1]);
        if (n === "RIGHT") return String(a[0]).slice(-a[1]);
        throw GEN_UNKNOWN;
      }
      case "bin": {
        const op = e.op;
        if (op === "AND" || op === "OR") {
          const side = (x) => { try { return { v: !!genEval(x, env) }; } catch (err) { if (err === GEN_UNKNOWN) return null; throw err; } };
          const l = side(e.l), r = side(e.r);
          if (op === "AND") { if ((l && !l.v) || (r && !r.v)) return false; if (!l || !r) throw GEN_UNKNOWN; return true; }
          if ((l && l.v) || (r && r.v)) return true;
          if (!l || !r) throw GEN_UNKNOWN;
          return false;
        }
        const l = genEval(e.l, env), r = genEval(e.r, env);
        switch (op) {
          case "+": return l + r;
          case "-": return l - r;
          case "*": return l * r;
          case "/": return l / r;
          case "DIV": return Math.trunc(l / r);
          case "MOD": return l % r;
          case "^": return Math.pow(l, r);
          case "&": return String(l) + String(r);
          case "=": return l === r;
          case "<>": return l !== r;
          case "<": return l < r;
          case ">": return l > r;
          case "<=": return l <= r;
          case ">=": return l >= r;
          default: throw GEN_UNKNOWN;
        }
      }
      default: throw GEN_UNKNOWN;
    }
  }

  // Does value v make the loop around this variable finish? true / false / null (can't tell).
  function genExits(an, v, value) {
    if (!v.loop) return null;
    const env = new Map(an.consts);
    env.set(v.key, value);
    try {
      const c = !!genEval(v.loop.cond, env);
      return v.loop.kind === "repeat" ? c : !c;
    } catch (err) {
      if (err === GEN_UNKNOWN) return null;
      return null;
    }
  }

  const genRound = (x) => Number(Number(x).toFixed(6));
  const isNumType = (t) => t === "INTEGER" || t === "REAL";

  function genCandidates(v) {
    if (v.type === "BOOLEAN") return [true, false];
    if (v.type === "STRING" || v.type === "CHAR") {
      const out = [...v.strs];
      const letters = "abcdefghijklmnopqrstuvwxyz";
      for (const n of v.lens) for (const m of [n - 1, n, n + 1]) if (m >= 0) out.push(letters.repeat(3).slice(0, m));
      if (v.type === "CHAR") out.push("A", "z", "7");
      return [...new Set(out.filter((s) => v.type !== "CHAR" || s.length === 1))];
    }
    const step = v.type === "REAL" ? 0.1 : 1;
    const out = [];
    for (const c of v.nums) for (const x of [c - step, c, c + step]) out.push(genRound(v.type === "INTEGER" ? Math.round(x) : x));
    const allowNeg = (v.loop && v.loop.role === "validate") || v.nums.some((c) => c < 0);
    return [...new Set(out)].filter((x) => allowNeg || x >= 0).sort((a, b) => a - b);
  }

  // Is this value acceptable for the variable in normal (valid) data?
  function genValid(an, v, value) {
    if (!v.loop) return true;
    const ex = genExits(an, v, value);
    if (v.loop.role === "validate") return ex !== false;
    return ex !== true; // sentinel: data values must not stop the loop
  }

  function genRange(an, v) {
    if (!isNumType(v.type)) return null;
    if (v.count) {
      let lo = 1, hi = 6;
      const ok = [1, 2, 3, 4, 5, 6].filter((x) => genValid(an, v, x));
      if (ok.length) { lo = ok[0]; hi = ok[ok.length - 1]; }
      return { lo, hi };
    }
    if (v.loop && v.loop.role === "validate") {
      const ok = genCandidates(v).filter((x) => genExits(an, v, x) === true);
      if (ok.length >= 2) return { lo: ok[0], hi: ok[ok.length - 1] };
      if (ok.length === 1) return { lo: ok[0], hi: ok[0] + 20 };
    }
    const nums = v.nums.filter((x) => genValid(an, v, x));
    if (!nums.length) return { lo: 1, hi: 50 };
    let lo = Math.min(...nums), hi = Math.max(...nums);
    if (hi - lo < 10) hi = lo + 10;
    if (lo < 0 && !v.nums.some((c) => c < 0)) lo = 0;
    return { lo, hi };
  }

  function genRng(seed) {
    let a = 0;
    for (const ch of String(seed)) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 1) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function genTypical(an, v, rnd) {
    if (v.type === "BOOLEAN") return rnd() < 0.5;
    if (v.type === "CHAR") {
      const pool = v.strs.filter((s) => s.length === 1 && genValid(an, v, s));
      return pool.length && rnd() < 0.6 ? pool[Math.floor(rnd() * pool.length)] : "ABCDEFGHJKMNPQRSTUVWXYZ"[Math.floor(rnd() * 23)];
    }
    if (v.type === "STRING") {
      const pool = v.strs.filter((s) => genValid(an, v, s));
      for (let tries = 0; tries < 30; tries++) {
        let s;
        if (pool.length && rnd() < 0.5) s = pool[Math.floor(rnd() * pool.length)];
        else if (v.lens.length) { const n = Math.max(...v.lens) + 1 + Math.floor(rnd() * 4); s = "secret" + "abcdefghijklmnop".slice(0, Math.max(0, n - 6)); s = s.slice(0, Math.max(n, 1)); }
        else s = GEN_NAMES[Math.floor(rnd() * GEN_NAMES.length)];
        if (genValid(an, v, s)) return s;
      }
      return pool[0] || "Ali";
    }
    const { lo, hi } = genRange(an, v);
    for (let tries = 0; tries < 40; tries++) {
      let x = lo + rnd() * (hi - lo);
      x = v.type === "INTEGER" ? Math.round(x) : Math.round(x * 10) / 10;
      if (genValid(an, v, x)) return x;
    }
    return lo;
  }

  const genFmt = (x) => (x === true ? "TRUE" : x === false ? "FALSE" : String(x));

  function genStopValue(an, v) {
    const c = genCandidates(v).concat(v.type === "STRING" ? ["STOP", "stop", "END", "end", "XXX", ""] : [-1, 0, 999, 9999, -999]);
    for (const x of c) if (genExits(an, v, x) === true) return x;
    return null;
  }

  function planTests(an, counts) {
    counts = counts || {};
    const specs = [
      { kind: "typical", seed: 1, name: "Typical values" },
      { kind: "typical", seed: 2, name: "More typical values" },
    ];
    const boundary = [], invalid = [], runs = [], sentinel = [], extremes = [];
    for (const v of an.vars) {
      const n = counts[v.key] || 0;
      if (!n) continue;
      const cands = genCandidates(v);
      const okVals = cands.filter((x) => genValid(an, v, x));
      // boundary values
      if (okVals.length) {
        if (n === 1 || v.count) {
          const exact = okVals.filter((x) => v.nums.includes(x) || v.strs.includes(x));
          const near = okVals.filter((x) => !exact.includes(x));
          const pick = exact.concat(near).slice(0, v.count ? 3 : 6);
          for (const x of pick.sort((a, b) => (typeof a === "number" ? a - b : 0))) {
            let why = "";
            if (typeof x === "number" && v.nums.length) {
              if (v.nums.includes(x)) why = " (boundary)";
              else {
                const c = v.nums.reduce((best, c) => (Math.abs(c - x) < Math.abs(best - x) ? c : best), v.nums[0]);
                why = x < c ? ` (just below ${c})` : ` (just above ${c})`;
              }
            } else if (typeof x === "string" && v.lens.length && !v.strs.includes(x)) why = ` (${x.length} characters)`;
            boundary.push({ kind: "fixed", var: v.key, value: x, name: `${v.name} = ${x === "" ? '""' : genFmt(x)}${why}` });
          }
        } else {
          const vals = okVals.slice(0, n * 6);
          for (let i = 0; i < vals.length; i += n) {
            const chunk = vals.slice(i, i + n);
            boundary.push({ kind: "sweep", var: v.key, values: chunk, name: `Boundary values for ${v.name}: ${chunk.map(genFmt).join(", ")}` });
          }
        }
      }
      // validation: one value too small, one too big
      if (v.loop && v.loop.role === "validate") {
        const bad = cands.filter((x) => genExits(an, v, x) === false);
        const picks = bad.length > 1 && typeof bad[0] === "number" ? [bad[0], bad[bad.length - 1]] : bad.slice(0, 2);
        if (!bad.length && v.type === "STRING") picks.push("");
        for (const x of [...new Set(picks)]) {
          if (genExits(an, v, x) !== false) continue;
          invalid.push({ kind: "invalid", var: v.key, value: x, name: `Invalid ${v.name} first (${x === "" ? "empty" : genFmt(x)}), then a valid one` });
        }
        const r = genRange(an, v);
        if (r && !v.count) {
          extremes.push({ kind: "extreme", which: "max", var: v.key, name: `Largest allowed ${v.name} (${r.hi})` });
          extremes.push({ kind: "extreme", which: "min", var: v.key, name: `Smallest allowed ${v.name} (${r.lo})` });
        }
      }
      // long runs of one value (e.g. "15 dry days in a row")
      if (isNumType(v.type) && n >= 3 && v.nums.length) {
        const a = v.nums.includes(0) ? 0 : v.nums[0];
        for (const c of an.globalNums) {
          if (c > n || runs.length >= 3) continue;
          runs.push({ kind: "runs", var: v.key, a, n: c, where: "first", total: n, name: `First ${c} ${v.name} values are ${a}, the rest are not` });
          runs.push({ kind: "runs", var: v.key, a, n: c - 1, where: "first", total: n, name: `First ${c - 1} ${v.name} values are ${a}, the rest are not` });
          runs.push({ kind: "runs", var: v.key, a, n: c, where: "last", total: n, name: `Last ${c} ${v.name} values are ${a}` });
        }
      }
      // sentinel loops
      if (v.loop && v.loop.role === "sentinel") {
        const stop = genStopValue(an, v);
        if (stop !== null) {
          sentinel.push({ kind: "typical", seed: 3, k: 0, name: `Stop value (${genFmt(stop)}) straight away` });
          sentinel.push({ kind: "typical", seed: 4, k: 1, name: `Just one ${v.name} before the stop value` });
        }
      }
    }
    const numeric = an.vars.some((v) => isNumType(v.type) && counts[v.key]);
    const multi = an.vars.some((v) => (counts[v.key] || 0) > 1);
    const tail = [];
    if (numeric) tail.push({ kind: "zero", name: "All inputs 0" });
    if (multi) tail.push({ kind: "same", name: "Every value the same" });
    return specs.concat(boundary.slice(0, 8), invalid, runs, sentinel, extremes.slice(0, 2), tail).slice(0, 16);
  }

  function makeProvider(an, spec) {
    const byKey = new Map(an.vars.map((v) => [v.key, v]));
    const rnd = genRng("seed" + (spec.seed || 7) + spec.kind + (spec.name || ""));
    const counts = {}, same = {};
    let total = 0;
    const stopCount = spec.k === undefined ? 4 : spec.k;
    function valueFor(v, i) {
      const sentinelVar = v.loop && v.loop.role === "sentinel";
      const limit = spec.kind === "sweep" && spec.var === v.key ? Math.max(spec.values.length, stopCount) : stopCount;
      if (sentinelVar && i >= limit) {
        const stop = genStopValue(an, v);
        if (stop !== null) return stop;
      }
      const mine = spec.var === v.key;
      let x;
      switch (spec.kind) {
        case "fixed": x = mine ? spec.value : genTypical(an, v, rnd); break;
        case "sweep": x = mine ? spec.values[i % spec.values.length] : genTypical(an, v, rnd); break;
        case "invalid": if (mine && i === 0) return spec.value; x = genTypical(an, v, rnd); break;
        case "runs":
          if (!mine) { x = genTypical(an, v, rnd); break; }
          if (spec.where === "first" ? i < spec.n : i >= spec.total - spec.n) return spec.a;
          for (let t = 0; t < 20; t++) { x = genTypical(an, v, rnd); if (x !== spec.a) break; }
          if (x === spec.a) x = typeof x === "number" ? x + 1 : x;
          break;
        case "extreme": {
          if (!mine) { x = genTypical(an, v, rnd); break; }
          const r = genRange(an, v);
          x = r ? (spec.which === "max" ? r.hi : r.lo) : genTypical(an, v, rnd);
          break;
        }
        case "zero": x = isNumType(v.type) ? 0 : genTypical(an, v, rnd); break;
        case "same": if (!(v.key in same)) same[v.key] = genTypical(an, v, rnd); x = same[v.key]; break;
        default: x = genTypical(an, v, rnd);
      }
      if (!genValid(an, v, x)) x = genTypical(an, v, rnd);
      return x;
    }
    return {
      counts,
      next(name, type) {
        if (++total > GEN_MAX_INPUTS) return null;
        const k = String(name).toLowerCase();
        let v = byKey.get(k);
        if (!v) { v = { key: k, name, type: type || "INTEGER", nums: [], strs: [], lens: [], count: false, loop: null }; byKey.set(k, v); }
        const i = counts[k] = (counts[k] || 0) + 1;
        return genFmt(valueFor(v, i - 1));
      },
    };
  }

  return {
    tokenize, parse, compile, createRuntime, describe, check, format, fmt,
    analyzeInputs, planTests, makeProvider,
    BUILTINS, KEYWORDS: KEYWORD_LIST, TYPES: [...TYPES], PseudoError,
  };
}

if (typeof module !== "undefined" && module.exports) module.exports = PseudoEngine;
