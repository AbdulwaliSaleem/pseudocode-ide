/* ==========================================================================
   PseudoIDE: application controller
   ========================================================================== */
(function () {
  "use strict";

  const E = PseudoEngine();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pide." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pide." + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  };

  // --------------------------------------------------------------- settings
  const DEFAULTS = { theme: "midnight", fontSize: 15, fontSizePhone: 14, wrapPhone: true, autoArrow: true, wordWrap: false, minimap: false, strict: false, interactive: true, clearOnRun: true, buddy: true, buddyChatty: true, suggest: true };
  const settings = Object.assign({}, DEFAULTS, store.get("settings", {}));
  const saveSettings = () => store.set("settings", settings);

  const IO_WORDS = ["INPUT", "OUTPUT", "PRINT", "OPENFILE", "READFILE", "WRITEFILE", "CLOSEFILE", "READ", "WRITE", "APPEND", "CALL", "RETURN"];
  const OP_WORDS = ["AND", "OR", "NOT", "DIV", "MOD"];
  const CONST_WORDS = ["TRUE", "FALSE"];
  const TYPE_WORDS = E.TYPES.concat(["ARRAY"]);
  const CTRL_WORDS = E.KEYWORDS.filter((k) => !IO_WORDS.includes(k) && !OP_WORDS.includes(k) && !CONST_WORDS.includes(k) && !TYPE_WORDS.includes(k));
  const BUILTIN_NAMES = Object.keys(E.BUILTINS);

  let monaco = null;
  let editor = null, inputEditor = null;
  const app = $("#app");

  // JSON headers for /api/buddy, with the Supabase token when signed in (free plan checks, js/plan.js).
  const authJson = () => (window.Plan ? Plan.authHeaders({ "Content-Type": "application/json" }) : Promise.resolve({ "Content-Type": "application/json" }));

  // ---------------------------------------------------------------- toasts
  function toast(msg, kind, action) {
    const el = document.createElement("div");
    el.className = "toast";
    const icon = kind === "err"
      ? '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>'
      : '<svg class="i" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
    el.innerHTML = icon + "<span>" + esc(msg) + "</span>";
    const hide = () => { el.classList.add("out"); setTimeout(() => el.remove(), 260); };
    if (action) {
      const b = document.createElement("button");
      b.className = "toast-act";
      b.textContent = action.label;
      b.addEventListener("click", () => { hide(); action.fn(); });
      el.appendChild(b);
    }
    $("#toasts").appendChild(el);
    setTimeout(hide, action ? 5000 : 2400);
  }

  // -------------------------------------------------------- syntax colouring
  function highlight(code) {
    const re = /(\/\/.*$)|("[^"\n]*"|'[^'\n]*')|(\b\d+(?:\.\d+)?\b)|(←|<-)|([A-Za-z_]\w*)|(<>|<=|>=|[=<>+\-*/^&])/gm;
    let out = "", last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      const t = m[0];
      let cls = null;
      if (m[1]) cls = "tk-com";
      else if (m[2]) cls = "tk-str";
      else if (m[3]) cls = "tk-num";
      else if (m[4]) cls = "tk-as";
      else if (m[5]) {
        if (IO_WORDS.includes(t)) cls = "tk-io";
        else if (TYPE_WORDS.includes(t)) cls = "tk-ty";
        else if (CONST_WORDS.includes(t)) cls = "tk-num";
        else if (OP_WORDS.includes(t)) cls = "tk-op";
        else if (E.KEYWORDS.includes(t)) cls = "tk-kw";
        else if (BUILTIN_NAMES.includes(t)) cls = "tk-fn";
      } else if (m[6]) cls = "tk-op";
      out += cls ? `<span class="${cls}">${esc(t)}</span>` : esc(t);
      last = m.index + t.length;
    }
    return out + esc(code.slice(last));
  }

  // ----------------------------------------------------------- editor setup
  function defineLanguage() {
    monaco.languages.register({ id: "pseudo", extensions: [".pseudo"], aliases: ["Pseudocode"] });
    monaco.languages.setMonarchTokensProvider("pseudo", {
      ctrl: CTRL_WORDS, io: IO_WORDS, ops: OP_WORDS, consts: CONST_WORDS, types: TYPE_WORDS, builtins: BUILTIN_NAMES,
      tokenizer: {
        root: [
          [/\/\/.*$/, "comment"],
          [/"[^"]*"/, "string"],
          [/[“][^”]*[”]/, "string"],
          [/'[^']*'/, "string.char"],
          [/\d+\.\d+|\d+/, "number"],
          [/[A-Za-z_]\w*/, {
            cases: {
              "@io": "keyword.io", "@ops": "keyword.operator", "@consts": "constant", "@types": "type",
              "@ctrl": "keyword", "@builtins": "predefined", "@default": "identifier",
            },
          }],
          [/←|<-|:=/, "operator.assign"],
          [/<>|<=|>=|[=<>+\-*/^&≤≥≠]/, "operator"],
          [/[()[\]]/, "@brackets"],
          [/[,:]/, "delimiter"],
        ],
      },
    });
    monaco.languages.setLanguageConfiguration("pseudo", {
      comments: { lineComment: "//" },
      brackets: [["(", ")"], ["[", "]"]],
      autoClosingPairs: [{ open: "(", close: ")" }, { open: "[", close: "]" }, { open: '"', close: '"', notIn: ["string", "comment"] }, { open: "'", close: "'", notIn: ["string", "comment"] }],
      surroundingPairs: [{ open: "(", close: ")" }, { open: "[", close: "]" }, { open: '"', close: '"' }],
      wordPattern: /[A-Za-z_]\w*|\d+(\.\d+)?/,
      indentationRules: {
        increaseIndentPattern: /^\s*(IF\b.*|THEN\b.*|ELSE\b.*|WHILE\b.*|FOR\b.*|REPEAT\b.*|CASE\b.*|PROCEDURE\b.*|FUNCTION\b.*|OTHERWISE\s*:?\s*)$/,
        decreaseIndentPattern: /^\s*(ENDIF|ELSE|ENDWHILE|NEXT|ENDFOR|UNTIL|ENDCASE|ENDPROCEDURE|ENDFUNCTION)\b/,
      },
    });

    for (const t of THEMES) monaco.editor.defineTheme("pseudo-" + t.id, monacoTheme(t));

    // Autocomplete: snippets, keywords, built-ins and names from the program.
    const SNIPPETS = [
      ["IF … THEN … ENDIF", "IF ${1:Condition} THEN\n\t$0\nENDIF", "Selection"],
      ["IF … THEN … ELSE … ENDIF", "IF ${1:Condition}\n\tTHEN\n\t\t${2}\n\tELSE\n\t\t${3}\nENDIF", "Selection with an alternative"],
      ["CASE OF … ENDCASE", "CASE OF ${1:Variable}\n\t${2:1} : ${3}\n\t${4:2} : ${5}\n\tOTHERWISE : ${0}\nENDCASE", "Multiple selection"],
      ["FOR … NEXT", "FOR ${1:Count} ← ${2:1} TO ${3:10}\n\t$0\nNEXT ${1:Count}", "Count-controlled loop"],
      ["WHILE … ENDWHILE", "WHILE ${1:Condition} DO\n\t$0\nENDWHILE", "Pre-condition loop"],
      ["REPEAT … UNTIL", "REPEAT\n\t$0\nUNTIL ${1:Condition}", "Post-condition loop"],
      ["PROCEDURE … ENDPROCEDURE", "PROCEDURE ${1:Name}(${2:Param} : ${3:INTEGER})\n\t$0\nENDPROCEDURE", "Define a procedure"],
      ["FUNCTION … ENDFUNCTION", "FUNCTION ${1:Name}(${2:Param} : ${3:INTEGER}) RETURNS ${4:INTEGER}\n\t$0\n\tRETURN ${5:Result}\nENDFUNCTION", "Define a function"],
      ["DECLARE variable", "DECLARE ${1:Name} : ${2|INTEGER,REAL,STRING,CHAR,BOOLEAN|}", "Declare a variable"],
      ["DECLARE array", "DECLARE ${1:Name} : ARRAY[${2:1}:${3:10}] OF ${4|INTEGER,REAL,STRING,CHAR,BOOLEAN|}", "Declare a 1D array"],
      ["DECLARE 2D array", "DECLARE ${1:Name} : ARRAY[${2:1}:${3:3}, ${4:1}:${5:3}] OF ${6|INTEGER,REAL,STRING,CHAR,BOOLEAN|}", "Declare a 2D array"],
      ["Read a whole file", 'OPENFILE "${1:Data.txt}" FOR READ\nWHILE NOT EOF("${1:Data.txt}")\n\tREADFILE "${1:Data.txt}", ${2:Line}\n\t$0\nENDWHILE\nCLOSEFILE "${1:Data.txt}"', "File handling"],
    ];
    monaco.languages.registerCompletionItemProvider("pseudo", {
      provideCompletionItems(model, position) {
        if (!suggestOn()) return { suggestions: [] };
        const word = model.getWordUntilPosition(position);
        const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
        const K = monaco.languages.CompletionItemKind;
        const snip = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
        const out = [];
        for (const [label, body, detail] of SNIPPETS) {
          out.push({ label, kind: K.Snippet, insertText: body, insertTextRules: snip, detail, range, sortText: "0" + label, filterText: label.split(" ")[0] + " " + label });
        }
        for (const k of E.KEYWORDS) out.push({ label: k, kind: K.Keyword, insertText: k, range, sortText: "2" + k });
        for (const [name, b] of Object.entries(E.BUILTINS)) {
          out.push({
            label: name, kind: K.Function, range, sortText: "1" + name,
            insertText: b.params.length ? `${name}(${b.params.map((p, i) => "${" + (i + 1) + ":" + p + "}").join(", ")})` : name + "()",
            insertTextRules: snip,
            detail: `${name}(${b.params.join(", ")}) → ${b.ret}`,
            documentation: { value: b.doc + "\n\n`" + b.ex + "`" },
          });
        }
        const text = model.getValue();
        const names = new Map();
        const add = (n, kind, detail) => { if (n && !names.has(n.toLowerCase()) && !E.KEYWORDS.includes(n)) names.set(n.toLowerCase(), { n, kind, detail }); };
        let m;
        const subRe = /^\s*(PROCEDURE|FUNCTION)\s+([A-Za-z_]\w*)\s*(\(([^)]*)\))?/gm;
        while ((m = subRe.exec(text))) {
          add(m[2], m[1] === "FUNCTION" ? K.Function : K.Method, m[1]);
          if (m[4]) m[4].split(",").forEach((p) => { const pm = /([A-Za-z_]\w*)\s*:/.exec(p.replace(/BYREF|BYVAL/, "")); if (pm) add(pm[1], K.Variable, "parameter"); });
        }
        const declRe = /^\s*DECLARE\s+([^:]+):\s*(.+)$/gm;
        while ((m = declRe.exec(text))) m[1].split(",").forEach((n) => add(n.trim(), K.Variable, m[2].trim()));
        const constRe = /^\s*CONSTANT\s+([A-Za-z_]\w*)/gm;
        while ((m = constRe.exec(text))) add(m[1], K.Constant, "CONSTANT");
        const asRe = /^\s*([A-Za-z_]\w*)\s*(←|<-)/gm;
        while ((m = asRe.exec(text))) add(m[1], K.Variable, "variable");
        for (const { n, kind, detail } of names.values()) out.push({ label: n, kind, insertText: n, detail, range, sortText: "0" + n });
        return { suggestions: out };
      },
    });
    monaco.languages.registerHoverProvider("pseudo", {
      provideHover(model, position) {
        if (!suggestOn()) return null;
        const w = model.getWordAtPosition(position);
        if (!w) return null;
        const b = E.BUILTINS[w.word];
        if (!b) return null;
        return {
          range: new monaco.Range(position.lineNumber, w.startColumn, position.lineNumber, w.endColumn),
          contents: [
            { value: "```pseudo\n" + `${w.word}(${b.params.join(", ")}) RETURNS ${b.ret}` + "\n```" },
            { value: b.doc },
            { value: "Example: `" + b.ex + "`" },
          ],
        };
      },
    });
  }

  // Wraps Monaco (or a plain textarea fallback) behind a small interface.
  function createEditor(host, opts) {
    host.innerHTML = "";
    if (monaco) {
      const ed = monaco.editor.create(host, Object.assign({
        value: opts.value || "",
        language: opts.language || "pseudo",
        theme: "pseudo-" + currentTheme().id,
        automaticLayout: true,
        fontFamily: "'JetBrains Mono', Consolas, monospace",
        fontLigatures: false,
        fontSize: settings.fontSize,
        lineHeight: Math.round(settings.fontSize * 1.65),
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        cursorBlinking: "smooth",
        cursorSmoothCaretAnimation: "on",
        renderLineHighlight: "all",
        padding: { top: 14, bottom: 14 },
        tabSize: 4,
        insertSpaces: true,
        bracketPairColorization: { enabled: false },
        guides: { indentation: true },
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        fixedOverflowWidgets: true,
        stickyScroll: { enabled: false },
      }, opts.monaco || {}));
      return {
        kind: "monaco", raw: ed,
        getValue: () => ed.getValue(),
        setValue(v, undoable) {
          const model = ed.getModel();
          if (undoable) {
            ed.pushUndoStop();
            ed.executeEdits("replace", [{ range: model.getFullModelRange(), text: v }]);
            ed.pushUndoStop();
            ed.setPosition({ lineNumber: 1, column: 1 });
            ed.revealLine(1);
          } else ed.setValue(v);
        },
        onChange: (cb) => ed.onDidChangeModelContent(cb),
        focus: () => ed.focus(),
        insert(text) {
          const sel = ed.getSelection();
          ed.executeEdits("insert", [{ range: sel, text, forceMoveMarkers: true }]);
          ed.focus();
        },
        revealLine(line, col) {
          ed.revealLineInCenter(line);
          ed.setPosition({ lineNumber: line, column: col || 1 });
          ed.focus();
        },
      };
    }
    const ta = document.createElement("textarea");
    ta.className = "fallback-editor";
    ta.spellcheck = false;
    ta.value = opts.value || "";
    if (opts.placeholder) ta.placeholder = opts.placeholder;
    ta.style.fontSize = (opts.small ? settings.fontSize - 1 : settings.fontSize) + "px";
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const s = ta.selectionStart;
        ta.setRangeText("    ", s, ta.selectionEnd, "end");
        ta.dispatchEvent(new Event("input"));
      }
    });
    host.appendChild(ta);
    return {
      kind: "textarea", raw: ta,
      getValue: () => ta.value,
      setValue(v) { ta.value = v; ta.dispatchEvent(new Event("input")); },
      onChange: (cb) => ta.addEventListener("input", cb),
      focus: () => ta.focus(),
      insert(text) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); ta.focus(); },
      revealLine(line) {
        const lines = ta.value.split("\n");
        let pos = 0;
        for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
        ta.focus();
        ta.setSelectionRange(pos, pos + (lines[line - 1] || "").length);
      },
    };
  }

  // ------------------------------------------------------------ diagnostics
  let diagTimer = null, errorDecos = null, lastProblems = [];
  function runDiagnostics() {
    if (isMdTab()) {
      lastProblems = [];
      if (monaco) monaco.editor.setModelMarkers(editor.raw.getModel(), "pseudo", []);
      return;
    }
    const code = editor.getValue();
    const res = E.check(code, { strict: settings.strict });
    const problems = [];
    for (const e of res.errors) problems.push({ sev: "error", ...e });
    for (const w of res.warnings) problems.push({ sev: w.info ? "info" : "warning", message: w.msg, line: w.line, col: w.col, len: w.len });
    lastProblems = problems;
    if (monaco) {
      const model = editor.raw.getModel();
      monaco.editor.setModelMarkers(model, "pseudo", problems.map((p) => {
        const lineLen = model.getLineMaxColumn(Math.min(Math.max(p.line, 1), model.getLineCount()));
        const startCol = p.col || 1;
        return {
          severity: p.sev === "error" ? monaco.MarkerSeverity.Error : p.sev === "warning" ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
          message: p.message,
          startLineNumber: p.line || 1, endLineNumber: p.line || 1,
          startColumn: startCol, endColumn: p.col ? Math.min(startCol + (p.len || 1), lineLen) : lineLen,
        };
      }));
    }
    const badge = $("#problems");
    const errs = problems.filter((p) => p.sev === "error").length;
    const warns = problems.filter((p) => p.sev === "warning").length;
    const infos = problems.filter((p) => p.sev === "info").length;
    badge.className = "problems " + (errs ? "err" : warns ? "warn" : "ok");
    badge.querySelector(".p-text").textContent = errs
      ? `${errs} error · line ${problems[0].line}`
      : warns ? `${warns} warning${warns > 1 ? "s" : ""}`
      : infos ? `No errors · ${infos} hint${infos > 1 ? "s" : ""}` : "No problems";
    badge.title = problems.length ? problems.map((p) => `Line ${p.line}: ${p.message}`).join("\n") : "Your code compiles";
  }
  function scheduleDiagnostics() { clearTimeout(diagTimer); diagTimer = setTimeout(runDiagnostics, 280); }

  function markErrorLine(line) {
    if (!monaco || !line) return;
    errorDecos = editor.raw.createDecorationsCollection([{
      range: new monaco.Range(line, 1, line, 1),
      options: { isWholeLine: true, className: "error-line", glyphMarginClassName: "error-glyph", overviewRuler: { color: "#ff6b81", position: monaco.editor.OverviewRulerLane.Full } },
    }]);
  }
  function clearErrorLine() { if (errorDecos) { errorDecos.clear(); errorDecos = null; } }

  // ------------------------------------------------------------- persistence
  let saveTimer = null;
  function markDirty() {
    $("#saveDot").classList.add("dirty");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 500);
  }
  function saveState() {
    if (fileTabs.length) {
      syncActiveTab();
      store.set("tabs", fileTabs.map((t) => ({ id: t.id, name: t.name, code: t.code, preview: !!t.preview })));
      if (activeTab) store.set("activeTab", activeTab.id);
    }
    if (inputEditor) store.set("input", inputEditor.getValue());
    $("#saveDot").classList.remove("dirty");
  }

  // ------------------------------------------------------------ open tabs
  // Each open file is a tab with its own Monaco model, so every tab keeps its
  // own undo history, cursor and scroll position. Tabs persist in localStorage.
  let fileTabs = [], activeTab = null;
  const closedTabs = [];
  const CODE_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="m4 17 6-6-6-6M12 19h8"/></svg>';
  const MD_ICON = '<svg class="i" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 15V9l2.5 3L11 9v6M17 9v6M14.5 12.5 17 15l2.5-2.5"/></svg>';
  const X_ICON = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const isMdName = (n) => /\.(md|markdown)$/i.test(n || "");
  const langFor = (n) => (isMdName(n) ? "markdown" : "pseudo");
  const isMdTab = () => !!activeTab && isMdName(activeTab.name);
  function makeTab(name, code, id) {
    const t = { id: id || tid(), name, code: code || "", preview: false, view: null, model: null };
    if (monaco) t.model = monaco.editor.createModel(t.code, langFor(name));
    return t;
  }
  function uniqueName(name) {
    const taken = new Set(fileTabs.map((t) => t.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    const m = /^(.*?)(\.[^.]*)?$/.exec(name);
    for (let i = 2; ; i++) {
      const n = `${m[1]}-${i}${m[2] || ""}`;
      if (!taken.has(n.toLowerCase())) return n;
    }
  }
  function syncActiveTab() {
    if (!activeTab || !editor) return;
    activeTab.code = editor.getValue();
    if (editor.kind === "monaco") activeTab.view = editor.raw.saveViewState();
  }
  function activateTab(t, focus) {
    if (!t) return;
    if (activeTab && activeTab !== t) syncActiveTab();
    activeTab = t;
    if (editor.kind === "monaco") {
      editor.raw.setModel(t.model);
      Dbg.tabChanged();
      if (t.view) editor.raw.restoreViewState(t.view);
    } else editor.raw.value = t.code;
    $("#fileName").value = t.name;
    clearErrorLine();
    syncName();
    runDiagnostics();
    store.set("activeTab", t.id);
    if (focus !== false && !t.preview) editor.focus();
  }
  function openTab(name, code) {
    const t = makeTab(uniqueName(name), code);
    fileTabs.splice(fileTabs.indexOf(activeTab) + 1, 0, t);
    activateTab(t);
    saveState();
    return t;
  }
  function closeTab(t) {
    const i = fileTabs.indexOf(t);
    if (i < 0) return;
    if (t === activeTab) syncActiveTab();
    closedTabs.push({ name: t.name, code: t.code, index: i });
    if (closedTabs.length > 20) closedTabs.shift();
    fileTabs.splice(i, 1);
    if (!fileTabs.length) fileTabs.push(makeTab("untitled.pseudo", "// New program\n\n"));
    if (t === activeTab) { activeTab = null; activateTab(fileTabs[Math.min(i, fileTabs.length - 1)]); }
    else renderTabs();
    if (t.model) t.model.dispose();
    saveState();
    toast(`Closed ${t.name}`, null, { label: "Undo", fn: reopenTab });
  }
  /** Close (delete) several tabs at once: File → Close several tabs…, a checklist with Select all and a confirm. */
  function openCloseMany() {
    syncActiveTab();
    const modal = $("#manyModal"), list = $("#manyList");
    list.innerHTML = fileTabs.map((t) => `<label class="many-row"><input type="checkbox" value="${t.id}"><span class="many-name">${esc(t.name)}</span>`
      + `<small>${esc((t.code.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("//")) || "Empty").slice(0, 60))}</small></label>`).join("");
    const boxes = () => $$("#manyList input");
    const sync = () => {
      const n = boxes().filter((b) => b.checked).length;
      $("#manyCount").textContent = `${n} selected`;
      $("#manyAll").checked = n === fileTabs.length; $("#manyAll").indeterminate = n > 0 && n < fileTabs.length;
      $("#manyGo").disabled = !n;
      $("#manyGo").textContent = n ? `Close ${n} tab${n === 1 ? "" : "s"}` : "Close selected";
    };
    list.onchange = sync;
    $("#manyAll").onchange = () => { boxes().forEach((b) => { b.checked = $("#manyAll").checked; }); sync(); };
    $("#manyGo").onclick = () => {
      const ids = new Set(boxes().filter((b) => b.checked).map((b) => b.value));
      const n = ids.size;
      if (!n || !confirm(`Close and delete ${n} tab${n === 1 ? "" : "s"}? You can bring them back with Undo straight after.`)) return;
      modal.hidden = true;
      closeTabs(fileTabs.filter((t) => ids.has(t.id)));
    };
    modal.onclick = (e) => { if (e.target === modal || e.target.closest("[data-close]")) modal.hidden = true; };
    sync();
    modal.hidden = false;
  }
  function closeTabs(list) {
    if (!list.length) return;
    const batch = [];
    list.forEach((t) => {
      const i = fileTabs.indexOf(t);
      if (i < 0) return;
      batch.push({ name: t.name, code: t.code, index: i });
      fileTabs.splice(i, 1);
      if (t.model) t.model.dispose();
    });
    closedTabs.push({ batch: batch.reverse() });
    if (closedTabs.length > 20) closedTabs.shift();
    if (!fileTabs.length) fileTabs.push(makeTab("untitled.pseudo", "// New program\n\n"));
    const keep = fileTabs.includes(activeTab);
    if (!keep) activeTab = null;
    activateTab(keep ? activeTab : fileTabs[0], false);
    renderTabs();
    saveState();
    toast(`Closed ${batch.length} tab${batch.length === 1 ? "" : "s"}`, null, { label: "Undo", fn: reopenTab });
  }
  function reopenTab() {
    const c = closedTabs.pop();
    if (!c) return;
    if (c.batch) {
      let t;
      c.batch.slice().reverse().forEach((b) => { t = makeTab(uniqueName(b.name), b.code); fileTabs.splice(Math.min(b.index, fileTabs.length), 0, t); });
      activateTab(t); renderTabs(); saveState();
      return;
    }
    const t = makeTab(uniqueName(c.name), c.code);
    fileTabs.splice(Math.min(c.index, fileTabs.length), 0, t);
    activateTab(t);
    saveState();
  }
  function setTabName(t, name) {
    const wasMd = isMdName(t.name);
    t.name = name;
    if (t.model && wasMd !== isMdName(name)) monaco.editor.setModelLanguage(t.model, langFor(name));
    if (!isMdName(name)) t.preview = false;
    if (t === activeTab) {
      if ($("#fileName").value !== name) $("#fileName").value = name;
      syncName();
      runDiagnostics();
    } else renderTabs();
    saveState();
  }
  function renderTabs() {
    const host = $("#fileTabs");
    if (!host) return;
    Split.refresh();
    host.innerHTML = fileTabs.map((t) => {
      const md = isMdName(t.name);
      return `<div class="tab ftab${t === activeTab ? " active" : ""}${md ? " md" : ""}" role="tab" aria-selected="${t === activeTab}" data-id="${t.id}" title="${esc(t.name)} · double-click to rename">`
        + (md ? MD_ICON : CODE_ICON)
        + `<span class="ftab-name">${esc(t.name)}</span>`
        + `<button class="ftab-close" title="Close (Alt+W)" aria-label="Close ${esc(t.name)}">${X_ICON}</button></div>`;
    }).join("");
    const a = host.querySelector(".ftab.active");
    if (a) {
      if (a.offsetLeft < host.scrollLeft) host.scrollLeft = a.offsetLeft - 4;
      else if (a.offsetLeft + a.offsetWidth > host.scrollLeft + host.clientWidth) host.scrollLeft = a.offsetLeft + a.offsetWidth - host.clientWidth + 4;
    }
  }
  function renameTab(t) {
    const el = $(`#fileTabs [data-id="${t.id}"] .ftab-name`);
    if (!el) return;
    const inp = document.createElement("input");
    inp.className = "ftab-rename";
    inp.value = t.name;
    inp.size = Math.max(6, t.name.length);
    inp.spellcheck = false;
    el.replaceWith(inp);
    inp.focus();
    const dot = t.name.lastIndexOf(".");
    inp.setSelectionRange(0, dot > 0 ? dot : t.name.length);
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (ok && v && v !== t.name) setTabName(t, uniqueName(v));
      else renderTabs();
    };
    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") finish(true);
      else if (e.key === "Escape") finish(false);
    });
    inp.addEventListener("input", () => { inp.size = Math.max(6, inp.value.length); });
    inp.addEventListener("blur", () => finish(true));
    inp.addEventListener("click", (e) => e.stopPropagation());
    inp.addEventListener("dblclick", (e) => e.stopPropagation());
  }
  function initTabs() {
    const host = $("#fileTabs");
    host.addEventListener("click", (e) => {
      const tabEl = e.target.closest(".ftab");
      if (!tabEl) return;
      const t = fileTabs.find((x) => x.id === tabEl.dataset.id);
      if (!t) return;
      if (e.target.closest(".ftab-close")) { e.stopPropagation(); closeTab(t); return; }
      if (t !== activeTab) activateTab(t);
    });
    host.addEventListener("auxclick", (e) => {
      if (e.button !== 1) return;
      const tabEl = e.target.closest(".ftab");
      const t = tabEl && fileTabs.find((x) => x.id === tabEl.dataset.id);
      if (t) { e.preventDefault(); closeTab(t); }
    });
    host.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
    host.addEventListener("dblclick", (e) => {
      const tabEl = e.target.closest(".ftab");
      if (!tabEl || e.target.closest(".ftab-close")) return;
      const t = fileTabs.find((x) => x.id === tabEl.dataset.id);
      if (t) renameTab(t);
    });
    host.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { host.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    $("#btnNewTab").addEventListener("click", newProgram);
    $("#btnMdPreview").addEventListener("click", toggleMdPreview);
  }

  // -------------------------------------------------------- markdown preview
  const MD_LANGS = { pseudo: "pseudo", pseudocode: "pseudo", pseudocodes: "pseudo", psc: "pseudo", js: "javascript", javascript: "javascript", ts: "typescript", py: "python", python: "python", cpp: "cpp", "c++": "cpp", c: "c", java: "java", cs: "csharp", html: "html", css: "css", json: "json", sh: "shell", bash: "shell", sql: "sql" };
  const safeUrl = (u) => !/^\s*(javascript|vbscript|data(?!:image\/(png|gif|jpe?g|webp);))\s*:/i.test(u.replace(/&amp;/g, "&"));
  function mdInline(src) {
    const hold = [];
    const keep = (html) => { hold.push(html); return `\u0000${hold.length - 1}\u0000`; };
    let s = src.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, ticks, c) => keep(`<code>${esc(c.replace(/^ ([\s\S]*) $/, "$1"))}</code>`));
    s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|~<>])/g, (m, c) => keep(esc(c)));
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+&quot;([^"]*?)&quot;)?\s*\)/g, (m, alt, url, title) =>
      safeUrl(url) ? keep(`<img src="${url}" alt="${alt}"${title ? ` title="${title}"` : ""} loading="lazy">`) : m);
    s = s.replace(/\[([^\]]+)\]\(\s*([^)\s]+)(?:\s+&quot;([^"]*?)&quot;)?\s*\)/g, (m, text, url, title) =>
      safeUrl(url) ? keep(`<a href="${url}" target="_blank" rel="noopener noreferrer"${title ? ` title="${title}"` : ""}>`) + text + keep("</a>") : m);
    s = s.replace(/&lt;((?:https?:\/\/|mailto:)[^\s&]+)&gt;/g, (m, u) => keep(`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`));
    s = s.replace(/(^|[\s(])((?:https?:\/\/)[^\s<]+[^\s<.,:;"')\]])/g, (m, pre, u) => pre + keep(`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`));
    s = s.replace(/(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/g, "<strong><em>$2</em></strong>");
    s = s.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "<strong>$2</strong>");
    s = s.replace(/(^|[^\w*])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)/g, "$1<em>$2</em>");
    s = s.replace(/(^|[^\w_])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\w_])/g, "$1<em>$2</em>");
    s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");
    s = s.replace(/ {2,}\n|\\\n/g, "<br>");
    s = s.replace(/==(?=\S)([^=\n]*?\S)==/g, "<mark>$1</mark>");
    let prev;
    do { prev = s; s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => hold[+i]); } while (s !== prev);
    return s;
  }
  const MD_ITEM = /^( *)([-*+]|\d{1,9}[.)])(?=\s|$)(\s*)(.*)$/;
  function mdBlocks(lines) {
    let out = "", i = 0, para = [];
    const flush = () => { if (para.length) { out += `<p>${mdInline(para.join("\n"))}</p>`; para = []; } };
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (!line.trim()) { flush(); i++; continue; }
      // fenced code
      if ((m = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(line))) {
        flush();
        const fence = m[1], lang = (m[2] || "").toLowerCase(), buf = [];
        i++;
        while (i < lines.length && !(lines[i].trim().startsWith(fence[0].repeat(fence.length)) && /^\s*[`~]+\s*$/.test(lines[i]))) buf.push(lines[i++]);
        i++;
        const l = MD_LANGS[lang] || "";
        out += `<pre><code${l ? ` data-lang="${l}"` : ""}>${esc(buf.join("\n"))}</code></pre>`;
        continue;
      }
      // indented code (only when not continuing a paragraph)
      if (!para.length && /^ {4,}\S/.test(line)) {
        const buf = [];
        while (i < lines.length && (/^ {4}/.test(lines[i]) || !lines[i].trim())) buf.push(lines[i++].slice(4));
        while (buf.length && !buf[buf.length - 1].trim()) buf.pop();
        out += `<pre><code>${esc(buf.join("\n"))}</code></pre>`;
        continue;
      }
      // ATX heading
      if ((m = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/.exec(line)) && (m[2] !== undefined || /^ {0,3}#{1,6}\s*$/.test(line))) {
        flush();
        const n = m[1].length;
        out += `<h${n}>${mdInline(m[2] || "")}</h${n}>`;
        i++;
        continue;
      }
      // setext heading (text underlined with === or ---)
      if (para.length && /^ {0,3}(=+|-+)\s*$/.test(line)) {
        const n = line.trim()[0] === "=" ? 1 : 2;
        out += `<h${n}>${mdInline(para.join("\n"))}</h${n}>`;
        para = [];
        i++;
        continue;
      }
      // horizontal rule
      if (/^ {0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out += "<hr>"; i++; continue; }
      // blockquote
      if (/^ {0,3}>/.test(line)) {
        flush();
        const buf = [];
        while (i < lines.length && lines[i].trim() && (/^ {0,3}>/.test(lines[i]) || buf.length)) {
          if (!/^ {0,3}>/.test(lines[i]) && (MD_ITEM.test(lines[i]) || /^ {0,3}(#|```|~~~)/.test(lines[i]))) break;
          buf.push(lines[i].replace(/^ {0,3}> ?/, ""));
          i++;
        }
        out += `<blockquote>${mdBlocks(buf)}</blockquote>`;
        continue;
      }
      // table
      if (line.includes("|") && i + 1 < lines.length && lines[i + 1].includes("-") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        flush();
        const cells = (l) => l.trim().replace(/^\|/, "").replace(/(^|[^\\])\|$/, "$1").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
        const aligns = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : ""));
        const al = (k) => (aligns[k] ? ` style="text-align:${aligns[k]}"` : "");
        const head = cells(line);
        let html = `<div class="md-table"><table><thead><tr>${head.map((c, k) => `<th${al(k)}>${mdInline(c)}</th>`).join("")}</tr></thead><tbody>`;
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
          const r = cells(lines[i++]);
          html += `<tr>${head.map((_, k) => `<td${al(k)}>${mdInline(r[k] || "")}</td>`).join("")}</tr>`;
        }
        out += html + "</tbody></table></div>";
        continue;
      }
      // lists
      if ((m = MD_ITEM.exec(line)) && m[1].length <= 3 && (m[4] || !para.length)) {
        flush();
        const ordered = /\d/.test(m[2]);
        const start = ordered ? parseInt(m[2], 10) : 1;
        const base = m[1].length;
        const items = [];
        let loose = false;
        const sameItem = (l) => { const x = MD_ITEM.exec(l); return x && x[1].length <= base + 1 && /\d/.test(x[2]) === ordered; };
        while (i < lines.length) {
          const l = lines[i];
          const mm = MD_ITEM.exec(l);
          if (mm && mm[1].length <= base + 1 && /\d/.test(mm[2]) === ordered) {
            items.push({ lines: [mm[4]], indent: mm[1].length + mm[2].length + Math.min(Math.max(mm[3].length, 1), 4) });
            i++;
            continue;
          }
          const cur = items[items.length - 1];
          if (!l.trim()) {
            let j = i + 1;
            while (j < lines.length && !lines[j].trim()) j++;
            if (j < lines.length && lines[j].search(/\S/) > base && !sameItem(lines[j])) { cur.lines.push(""); i++; continue; }
            if (j < lines.length && sameItem(lines[j])) { loose = true; i = j; continue; }
            break;
          }
          const ind = l.search(/\S/);
          if (ind > base) { cur.lines.push(l.slice(Math.min(ind, cur.indent))); i++; continue; }
          if (!MD_ITEM.test(l) && !/^ {0,3}(#|>|```|~~~)/.test(l) && cur.lines[cur.lines.length - 1].trim()) { cur.lines.push(l.trim()); i++; continue; }
          break;
        }
        let html = ordered ? `<ol${start !== 1 ? ` start="${start}"` : ""}>` : "<ul>";
        for (const it of items) {
          const body = it.lines.slice();
          const task = /^\[([ xX])\](?:\s+|$)/.exec(body[0]);
          if (task) body[0] = body[0].slice(task[0].length);
          let inner = mdBlocks(body);
          if (!loose) inner = inner.replace(/^<p>([\s\S]*?)<\/p>/, "$1");
          html += task
            ? `<li class="task"><input type="checkbox" disabled${task[1] !== " " ? " checked" : ""}>${inner}</li>`
            : `<li>${inner}</li>`;
        }
        out += html + (ordered ? "</ol>" : "</ul>");
        continue;
      }
      para.push(line.replace(/^ {1,3}/, ""));
      i++;
    }
    flush();
    return out;
  }
  function renderMarkdown(src) {
    return mdBlocks(src.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n"));
  }
  let mdRenderToken = 0;
  async function renderMdPreview() {
    const pv = $("#mdPreview");
    const src = editor.getValue();
    pv.innerHTML = `<article class="md-body">${src.trim() ? renderMarkdown(src) : '<p class="md-empty">This Markdown file is empty. Press Ctrl+Shift+V to go back and write something.</p>'}</article>`;
    if (!monaco) return;
    const token = ++mdRenderToken;
    for (const el of pv.querySelectorAll("pre code[data-lang]")) {
      try {
        const html = await monaco.editor.colorize(el.textContent, el.dataset.lang, { tabSize: 4 });
        if (token !== mdRenderToken) return;
        el.innerHTML = html;
      } catch { /* unknown language: keep plain text */ }
    }
  }
  function updateMdUI() {
    const md = isMdTab();
    const on = md && activeTab.preview;
    const btn = $("#btnMdPreview");
    btn.hidden = !md;
    btn.classList.toggle("on", on);
    btn.querySelector("span").textContent = on ? "Edit" : "Preview";
    btn.title = on ? "Back to editing (Ctrl+Shift+V)" : "Markdown preview (Ctrl+Shift+V)";
    $("#mdPreview").hidden = !on;
    $("#editor").style.visibility = on ? "hidden" : "";
    $("#problems").hidden = md;
    $("#editPill").style.display = on ? "none" : "";
    if (on) renderMdPreview();
  }
  function toggleMdPreview() {
    if (!isMdTab()) {
      toast("Markdown preview is for .md files. Rename the tab to end in .md", "err");
      return;
    }
    syncActiveTab();
    activeTab.preview = !activeTab.preview;
    updateMdUI();
    saveState();
    showOnMobile("code");
    if (activeTab.preview) $("#mdPreview").focus();
    else editor.focus();
  }
  function needsPseudo(what) {
    if (!isMdTab()) return true;
    toast(`${activeTab.name} is a Markdown file, so it can't be ${what}. Switch to a pseudocode tab.`, "err");
    return false;
  }


  // ------------------------------------------------------------------ files
  let files = store.get("files", {});
  let changedFiles = new Set();
  const openFiles = new Set();
  const saveFiles = () => store.set("files", files);
  function renderFiles() {
    const list = $("#filesList");
    const names = Object.keys(files).sort();
    $("#fileCount").textContent = names.length;
    if (!names.length) {
      list.innerHTML = `<div class="files-empty">No files yet.<br>Create one here, upload a text file,<br>or run a program that uses <code>OPENFILE … FOR WRITE</code>.</div>`;
      return;
    }
    list.innerHTML = "";
    for (const name of names) {
      const content = files[name];
      const lines = content === "" ? 0 : content.replace(/\n$/, "").split("\n").length;
      const card = document.createElement("div");
      card.className = "file-card" + (openFiles.has(name) ? " open" : "") + (changedFiles.has(name) ? " changed" : "");
      card.innerHTML = `
        <div class="fc-head">
          <svg class="i" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>
          <input class="fc-name" value="${esc(name)}" spellcheck="false" title="Click to rename">
          ${changedFiles.has(name) ? '<span class="fc-badge">updated</span>' : ""}
          <span class="fc-meta">${lines} line${lines === 1 ? "" : "s"}</span>
          <button class="btn icon sm" data-act="download" title="Download"><svg class="i" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg></button>
          <button class="btn icon sm" data-act="delete" title="Delete"><svg class="i" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg></button>
        </div>
        <div class="fc-body"><textarea spellcheck="false" placeholder="One record per line…"></textarea></div>`;
      const ta = card.querySelector("textarea");
      ta.value = content;
      ta.addEventListener("input", () => { files[name] = ta.value; saveFiles(); });
      const nameInput = card.querySelector(".fc-name");
      nameInput.addEventListener("click", (e) => e.stopPropagation());
      nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") nameInput.blur(); });
      nameInput.addEventListener("change", () => {
        const nn = nameInput.value.trim();
        if (!nn || nn === name) { nameInput.value = name; return; }
        if (files[nn] !== undefined) { toast(`A file called ${nn} already exists`, "err"); nameInput.value = name; return; }
        files[nn] = files[name];
        delete files[name];
        if (openFiles.delete(name)) openFiles.add(nn);
        saveFiles(); renderFiles();
      });
      card.querySelector(".fc-head").addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]");
        if (act && act.dataset.act === "delete") {
          delete files[name]; openFiles.delete(name); saveFiles(); renderFiles();
          toast(`Deleted ${name}`);
          return;
        }
        if (act && act.dataset.act === "download") { download(name, files[name]); return; }
        if (openFiles.has(name)) openFiles.delete(name); else openFiles.add(name);
        card.classList.toggle("open");
      });
      list.appendChild(card);
    }
  }
  function newFile() {
    let i = 1;
    while (files[`Data${i === 1 ? "" : i}.txt`] !== undefined) i++;
    const name = `Data${i === 1 ? "" : i}.txt`;
    files[name] = "";
    openFiles.add(name);
    saveFiles(); renderFiles();
    switchTab("top", "files");
    const card = $$(".file-card").find((c) => c.querySelector(".fc-name").value === name);
    if (card) card.querySelector("textarea").focus();
  }

  // ------------------------------------------------------------------ tests
  // Codeforces-style test cases: each has an input and the exact expected
  // output. "Run all tests" runs the program once per case in a fresh worker.
  let tests = store.get("tests", []);
  const results = new Map();
  const openTests = new Set();
  let testsRunning = false;
  const tid = () => Math.random().toString(36).slice(2, 10);
  const saveTests = () => store.set("tests", tests);
  const VERDICT = { ac: "Accepted", wa: "Wrong answer", re: "Runtime error", ce: "Compilation error", tle: "Time limit exceeded", running: "Running…" };
  const normOut = (t) => t.replace(/\r\n/g, "\n").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");

  function renderTests() {
    const list = $("#testsList");
    $("#testCount").textContent = tests.length;
    if (!tests.length) {
      list.innerHTML = `<div class="files-empty">No tests yet.<br>Press <b>Generate tests</b> to make test cases from your code,<br>or <b>Add test</b> to write your own input and expected output.<br><br>Try the <b>Rainfall statistics</b> example: it comes with 10 tests.</div>`;
      updateSummary();
      return;
    }
    list.innerHTML = "";
    tests.forEach((t, i) => list.appendChild(testCard(t, i)));
    updateSummary();
  }

  function verdictHtml(r, t) {
    if (t && t.review && (!r || r.verdict === "ac")) return `<span class="verdict review">Needs review${r && r.ms !== undefined ? " · " + fmtMs(r.ms) : ""}</span>`;
    if (!r) return `<span class="verdict">Not run</span>`;
    const extra = r.verdict === "re" && r.line ? ` · line ${r.line}` : r.ms !== undefined && r.verdict !== "running" && r.verdict !== "tle" ? ` · ${fmtMs(r.ms)}` : "";
    return `<span class="verdict ${r.verdict}">${VERDICT[r.verdict]}${extra}</span>`;
  }

  function testCard(t, i) {
    const r = results.get(t.id);
    const card = document.createElement("div");
    card.className = "test-card" + (openTests.has(t.id) ? " open" : "");
    card.dataset.id = t.id;
    let detail = "";
    if (r && r.verdict === "wa") {
      detail = `<div class="tc-diff"><b>First difference on output line ${r.diffLine}</b>
        <div>Expected:</div><code class="exp">${r.expLine === null ? "(no more output)" : esc(r.expLine) || "(empty line)"}</code>
        <div>Your program printed:</div><code class="got">${r.gotLine === null ? "(nothing: the output ended)" : esc(r.gotLine) || "(empty line)"}</code></div>`;
    } else if (r && (r.verdict === "re" || r.verdict === "ce")) {
      detail = `<div class="tc-diff"><b>${VERDICT[r.verdict]}${r.line ? " on line " + r.line : ""}</b><div>${esc(r.message)}</div></div>`;
    } else if (r && r.verdict === "tle") {
      detail = `<div class="tc-diff"><b>Stopped after ${fmtMs(r.ms)}</b><div>The program took too long. Is a loop never ending, or is it waiting for more input than the test gives?</div></div>`;
    }
    if (t.review) {
      const ok = !r || r.verdict === "ac";
      detail += `<div class="tc-note">${ok
        ? (r && r.silent ? "<b>Your program printed nothing for this input.</b> Is an OUTPUT missing? " : "")
          + "This test was generated from your code, so the expected output is <b>what your program prints right now</b>. Read it carefully: if it is right, press <b>✓ Looks right</b> to lock it in. If it is wrong, fix the Expected output box (that locks it in too) and then fix your code."
        : "This test was generated from your code and found a problem above, so there is no expected output yet. Fix your code, run the test again, then check the output."}</div>`;
    }
    const outBlock = r && r.out !== undefined && r.verdict !== "running"
      ? `<details class="tc-out"><summary>Your output (${r.out.split("\n").length - (r.out.endsWith("\n") ? 1 : 0)} lines)</summary><pre>${esc(r.out)}</pre></details>` : "";
    card.innerHTML = `
      <div class="tc-head">
        <span class="tc-num">#${i + 1}</span>
        <input class="tc-name" value="${esc(t.name || "Test " + (i + 1))}" spellcheck="false" title="Click to rename">
        ${t.auto ? '<span class="tc-auto" title="Generated from your code">Auto</span>' : ""}
        ${verdictHtml(r, t)}
        ${t.review ? `<button class="btn approve" data-act="approve" title="The expected output is right: lock it in"><svg class="i" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg><span>Looks right</span></button>` : ""}
        <button class="btn icon sm" data-act="use" title="Copy this input into the Input box"><svg class="i" viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg></button>
        <button class="btn icon sm" data-act="run" title="Run this test"><svg class="i" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg></button>
        <button class="btn icon sm" data-act="delete" title="Delete test"><svg class="i" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg></button>
      </div>
      <div class="tc-body">
        ${detail}
        <div class="tc-cols">
          <label>Input<textarea data-f="input" spellcheck="false" placeholder="One value per line"></textarea></label>
          <label>Expected output<textarea data-f="expected" spellcheck="false" placeholder="Exactly what the program should print"></textarea></label>
        </div>
        ${outBlock}
      </div>`;
    $$("textarea", card).forEach((ta) => {
      ta.value = t[ta.dataset.f] || "";
      ta.addEventListener("input", () => {
        t[ta.dataset.f] = ta.value;
        results.delete(t.id);
        if (ta.dataset.f === "expected" && t.review) { t.review = false; t.editedOnce = true; }
        saveTests();
      });
      ta.addEventListener("change", () => { if (t.editedOnce) { delete t.editedOnce; refreshCard(t); updateSummary(); } });
    });
    const name = $(".tc-name", card);
    name.addEventListener("click", (e) => e.stopPropagation());
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") name.blur(); });
    name.addEventListener("change", () => { t.name = name.value.trim(); saveTests(); });
    $(".tc-head", card).addEventListener("click", async (e) => {
      const act = e.target.closest("[data-act]");
      if (act) {
        if (act.dataset.act === "approve") {
          t.review = false;
          saveTests();
          refreshCard(t);
          updateSummary();
          return;
        }
        if (act.dataset.act === "delete") {
          tests = tests.filter((x) => x !== t); results.delete(t.id); saveTests(); renderTests();
        } else if (act.dataset.act === "use") {
          inputEditor.setValue(t.input || "", true);
          switchTab("top", "input");
          toast(`Input of test #${i + 1} copied to the Input box`);
        } else if (act.dataset.act === "run") {
          if (testsRunning || running) return;
          testsRunning = true;
          await runOneTest(t);
          testsRunning = false;
          updateSummary();
        }
        return;
      }
      if (openTests.has(t.id)) openTests.delete(t.id); else openTests.add(t.id);
      card.classList.toggle("open");
    });
    return card;
  }

  function refreshCard(t) {
    const i = tests.indexOf(t);
    const old = $(`.test-card[data-id="${t.id}"]`);
    if (old && i >= 0) old.replaceWith(testCard(t, i));
  }

  function updateSummary() {
    const el = $("#testsSummary");
    $("#btnApproveAll").hidden = !tests.some((t) => t.review);
    const done = tests.map((t) => results.get(t.id)).filter((r) => r && r.verdict !== "running");
    if (testsRunning) { el.className = "tests-summary busy"; el.textContent = `Running ${done.length + 1} / ${tests.length}`; return; }
    if (!done.length) { el.className = "tests-summary"; el.textContent = ""; return; }
    const ac = done.filter((r) => r.verdict === "ac").length;
    const toReview = tests.filter((t) => t.review).length;
    const rv = toReview ? ` · ${toReview} to review` : "";
    el.className = "tests-summary " + (ac === tests.length ? (toReview ? "review" : "all") : "some");
    el.textContent = ac === tests.length ? `All ${ac} passed ✓${rv}` : `${ac} / ${tests.length} passed${rv}`;
  }

  // ------------------------------------------------------- generated tests
  // Runs the program once with inputs chosen on the fly by the engine's test
  // generator (spec), recording every value it typed in.
  function genCase(code, spec, timeoutMs) {
    return new Promise((resolve) => {
      let out = "";
      const inputs = [];
      let w;
      try { w = new Worker(getWorkerURL()); } catch (err) { resolve({ phase: "runtime", error: { message: err.message }, out, inputs }); return; }
      const t0 = performance.now();
      const timer = setTimeout(() => { w.terminate(); resolve({ tle: true, out, inputs, ms: performance.now() - t0 }); }, timeoutMs);
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === "out") out += m.text;
        else if (m.type === "gin") inputs.push(m.v);
        else if (m.type === "done") { clearTimeout(timer); w.terminate(); resolve(Object.assign({}, m, { out, inputs })); }
      };
      w.onerror = (e) => { e.preventDefault(); clearTimeout(timer); w.terminate(); resolve({ phase: "runtime", error: { message: e.message || "The runner crashed" }, out, inputs }); };
      w.postMessage({ type: "run", code, stdin: [], files: Object.assign({}, files), opts: { strict: settings.strict }, interactive: false, spec });
    });
  }

  let generating = false;
  async function generateTests() {
    if (generating || testsRunning) return;
    if (running) { toast("Stop the running program first", "err"); return; }
    if (!needsPseudo("tested")) return;
    const code = editor.getValue();
    let an;
    try {
      E.compile(code, { strict: settings.strict });
      an = E.analyzeInputs(code);
    } catch (err) {
      toast("Fix the errors in your code first: " + err.message, "err");
      if (err.line) { showOnMobile("code"); editor.revealLine(err.line, err.col); }
      return;
    }
    if (an.usesRandom) {
      toast("Your program uses RANDOM, so its output changes every run. Tests can't check that, so none were made.", "err");
      return;
    }
    generating = testsRunning = true;
    const btn = $("#btnGenTests");
    btn.classList.add("busy");
    btn.disabled = true;
    switchTab("top", "tests");
    showOnMobile("input");
    const sum = $("#testsSummary");
    sum.className = "tests-summary busy";
    sum.textContent = "Reading your code…";
    try {
      const first = { kind: "typical", seed: 1, name: an.vars.length ? "Typical values" : "Run with no input" };
      const probe = await genCase(code, first, 5000);
      const specs = an.vars.length ? E.planTests(an, probe.counts || {}) : [first];
      const made = [{ spec: specs[0], m: probe }];
      for (let i = 1; i < specs.length; i++) {
        sum.textContent = `Generating ${i + 1} / ${specs.length}`;
        made.push({ spec: specs[i], m: await genCase(code, specs[i], 5000) });
      }
      // replace earlier generated tests that were never reviewed; keep everything else
      const keep = tests.filter((t) => !(t.auto && t.review));
      const removed = tests.length - keep.length;
      tests.filter((t) => t.auto && t.review).forEach((t) => results.delete(t.id));
      tests = keep;
      const seen = new Set(tests.map((t) => normOut(t.input || "")));
      let added = 0, askedTooMuch = 0;
      for (const { spec, m } of made) {
        if (m.tooMuch) { askedTooMuch++; continue; }
        const input = m.inputs.join("\n");
        const key = normOut(input);
        if (seen.has(key)) continue;
        seen.add(key);
        const t = { id: tid(), name: spec.name, input, expected: "", auto: true, review: true };
        let r;
        if (m.tle) r = { verdict: "tle", ms: m.ms, out: m.out };
        else if (m.error) r = { verdict: m.phase === "compile" ? "ce" : "re", message: m.error.message, line: m.error.line, ms: m.ms, out: m.out };
        else { t.expected = m.out; r = { verdict: "ac", ms: m.ms, out: m.out, silent: !m.out.trim() }; }
        tests.push(t);
        results.set(t.id, r);
        added++;
      }
      saveTests();
      renderTests();
      const problems = tests.filter((t) => t.auto && t.review && results.get(t.id) && results.get(t.id).verdict !== "ac").length;
      let msg = added ? `Made ${added} test${added > 1 ? "s" : ""} from your code` : "No new tests: these inputs are already covered";
      if (removed) msg += ` (replaced ${removed} unreviewed)`;
      if (problems) msg += `. ${problems} found a problem`;
      else if (added) msg += ". Check each expected output, then press Looks right";
      if (askedTooMuch) msg += `. ${askedTooMuch} skipped: the program kept asking for input`;
      toast(msg, problems ? "err" : undefined);
    } finally {
      generating = testsRunning = false;
      btn.classList.remove("busy");
      btn.disabled = false;
      updateSummary();
    }
  }

  function runCase(code, input, timeoutMs) {
    return new Promise((resolve) => {
      let out = "";
      let w;
      try { w = new Worker(getWorkerURL()); } catch (err) { resolve({ phase: "runtime", error: { message: err.message }, out }); return; }
      const t0 = performance.now();
      const timer = setTimeout(() => { w.terminate(); resolve({ tle: true, out, ms: performance.now() - t0 }); }, timeoutMs);
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === "out") out += m.text;
        else if (m.type === "done") { clearTimeout(timer); w.terminate(); resolve(Object.assign({}, m, { out })); }
      };
      w.onerror = (e) => { e.preventDefault(); clearTimeout(timer); w.terminate(); resolve({ phase: "runtime", error: { message: e.message || "The runner crashed" }, out }); };
      const text = (input || "").replace(/\r\n/g, "\n");
      const stdin = text === "" ? [] : text.replace(/\n$/, "").split("\n");
      w.postMessage({ type: "run", code, stdin, files: Object.assign({}, files), opts: { strict: settings.strict }, interactive: false });
    });
  }

  async function runOneTest(t) {
    results.set(t.id, { verdict: "running" });
    refreshCard(t);
    updateSummary();
    const m = await runCase(editor.getValue(), t.input, 6000);
    let r;
    if (m.tle) r = { verdict: "tle", ms: m.ms, out: m.out };
    else if (m.error) r = { verdict: m.phase === "compile" ? "ce" : "re", message: m.error.message, line: m.error.line, ms: m.ms, out: m.out };
    else {
      const got = normOut(m.out), exp = normOut(t.expected || "");
      if (got === exp) r = { verdict: "ac", ms: m.ms, out: m.out };
      else {
        const g = got.split("\n"), e = exp.split("\n");
        let k = 0;
        while (k < g.length && k < e.length && g[k] === e[k]) k++;
        r = { verdict: "wa", ms: m.ms, out: m.out, diffLine: k + 1, expLine: k < e.length ? e[k] : null, gotLine: k < g.length ? g[k] : null };
      }
    }
    results.set(t.id, r);
    refreshCard(t);
    return r;
  }

  async function runAllTests() {
    if (testsRunning) return;
    if (running) { toast("Stop the running program first", "err"); return; }
    if (!tests.length) { toast("There are no tests yet. Add one first", "err"); return; }
    if (!needsPseudo("tested")) return;
    switchTab("top", "tests");
    showOnMobile("input");
    testsRunning = true;
    $("#btnRunTests").disabled = true;
    tests.forEach((t) => results.delete(t.id));
    renderTests();
    let ac = 0, firstBad = null;
    for (const t of tests) {
      const r = await runOneTest(t);
      if (r.verdict === "ac") ac++;
      else if (!firstBad) firstBad = t;
      if (r.verdict === "ce") { // the same compile error would repeat for every test
        for (const u of tests) if (!results.has(u.id) || results.get(u.id).verdict === "running") { results.set(u.id, Object.assign({}, r)); refreshCard(u); }
        break;
      }
    }
    testsRunning = false;
    $("#btnRunTests").disabled = false;
    updateSummary();
    if (firstBad && !openTests.has(firstBad.id)) { openTests.add(firstBad.id); refreshCard(firstBad); }
    toast(ac === tests.length ? `All ${ac} tests passed` : `${ac} of ${tests.length} tests passed`, ac === tests.length ? undefined : "err");
    if (window.Buddy) Buddy.event("tests", { passed: ac, total: tests.length });
    if (ac === tests.length && tests.length >= 3) Badges.bump("allpass");
  }

  function addTest() {
    const t = { id: tid(), name: `Test ${tests.length + 1}`, input: inputEditor.getValue(), expected: "" };
    tests.push(t);
    openTests.add(t.id);
    saveTests();
    renderTests();
    switchTab("top", "tests");
    const card = $(`.test-card[data-id="${t.id}"]`);
    if (card) { card.scrollIntoView({ block: "nearest" }); $('textarea[data-f="expected"]', card).focus(); }
  }

  // ---------------------------------------------------------------- console
  const con = $("#console");
  let outNode = null, shown = 0, truncated = false, scrollPending = false;
  const MAX_SHOWN = 500000;
  function stickToBottom() {
    if (scrollPending) return;
    const near = con.scrollHeight - con.scrollTop - con.clientHeight < 80;
    if (!near) return;
    scrollPending = true;
    requestAnimationFrame(() => { con.scrollTop = con.scrollHeight; scrollPending = false; });
  }
  function hideEmpty() { const e = $("#consoleEmpty"); if (e) e.remove(); }
  function clearConsole() {
    con.innerHTML = "";
    outNode = null; shown = 0; truncated = false;
  }
  function appendOut(text) {
    hideEmpty();
    if (truncated) return;
    if (shown + text.length > MAX_SHOWN) {
      text = text.slice(0, Math.max(0, MAX_SHOWN - shown));
      truncated = true;
    }
    shown += text.length;
    if (!outNode) {
      const span = document.createElement("span");
      span.className = "out";
      span.appendChild(document.createTextNode(""));
      con.appendChild(span);
      outNode = span.firstChild;
    }
    outNode.appendData(text);
    if (truncated) {
      const t = document.createElement("div");
      t.className = "trunc";
      t.textContent = "… output truncated in the display (the program kept running)";
      con.appendChild(t);
    }
    stickToBottom();
  }
  function appendEl(el) { hideEmpty(); con.appendChild(el); outNode = null; stickToBottom(); }
  function sysLine(html, extra) {
    const d = document.createElement("div");
    d.className = "sys" + (extra ? " " + extra : "");
    d.innerHTML = html;
    appendEl(d);
  }
  function codeLine(n) {
    const lines = editor.getValue().split("\n");
    return lines[n - 1] !== undefined ? lines[n - 1].trim() : "";
  }
  function showError(err, phase) {
    const kind = phase === "compile" ? (err.kind === "compile" ? "Compile error" : "Syntax error") : err.kind === "internal" ? "Internal error" : "Runtime error";
    const box = document.createElement("div");
    box.className = "err-box";
    const src = err.line ? codeLine(err.line) : "";
    let trace = "";
    if (err.trace && err.trace.length) {
      const parts = err.trace.slice().reverse().slice(0, 6).map((f) => `in <b>${esc(f.name)}</b>, called from <a data-line="${f.line}">line ${f.line}</a>`);
      trace = `<div class="eb-trace">${parts.join(" · ")}${err.trace.length > 6 ? " · …" : ""}</div>`;
    }
    box.innerHTML = `
      <div class="eb-head">
        <svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>
        ${kind}${err.line ? ` on line ${err.line}` : ""}
        ${err.line ? `<button class="eb-line" data-line="${err.line}">Go to line ${err.line} →</button>` : ""}
      </div>
      <div class="eb-msg">${esc(err.message)}</div>
      ${src ? `<div class="eb-code"><b>${err.line}</b>${esc(src)}</div>` : ""}
      ${trace}`;
    box.addEventListener("click", (e) => {
      const t = e.target.closest("[data-line]");
      if (t) { showOnMobile("code"); editor.revealLine(+t.dataset.line, err.col || 1); }
    });
    appendEl(box);
  }

  // ---------------------------------------------------------------- runner
  function workerMain(E) {
    let pending = null, buf = "", last = 0, waited = 0, dbg = null;
    const flush = () => { if (buf) { postMessage({ type: "out", text: buf }); buf = ""; } last = Date.now(); };
    // Debugger: turns the variables in scope into display text, one flat entry per
    // scalar and per array element, so changes can be listed like a trace table.
    function snapVars(obj) {
      const scal = {}, arrs = {}, flat = {};
      for (const [k, v] of Object.entries(obj)) {
        if (v && v.__arr) {
          const n = Math.min(v.data.length, 400), data = [];
          const cols = v.lo.length > 1 ? v.hi[1] - v.lo[1] + 1 : 1;
          for (let i = 0; i < n; i++) {
            const d = v.data[i] === undefined ? "" : E.fmt(v.data[i]);
            data.push(d);
            const label = v.lo.length > 1 ? `${v.lo[0] + Math.floor(i / cols)}, ${v.lo[1] + (i % cols)}` : `${v.lo[0] + i}`;
            flat[`${k}[${label}]`] = d;
          }
          arrs[k] = { lo: v.lo, hi: v.hi, type: v.type, size: v.data.length, data };
        } else {
          const d = v === undefined ? "" : E.fmt(v);
          scal[k] = d;
          flat[k] = d;
        }
      }
      return { scal, arrs, flat };
    }
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    self.onmessage = async (ev) => {
      const m = ev.data;
      if (m.type === "input") { if (pending) { const r = pending; pending = null; r(m.value); } return; }
      if (m.type === "dbg-cmd") {
        if (!dbg) return;
        dbg.mode = m.cmd;
        dbg.depth = dbg.curDepth;
        dbg.target = m.target || null;
        if (m.bps) dbg.bps = new Set(m.bps);
        const r = dbg.resume;
        dbg.resume = null;
        if (r) r();
        return;
      }
      if (m.type !== "run") return;
      let compiled;
      try { compiled = E.compile(m.code, Object.assign({}, m.opts, { debug: !!m.debug })); }
      catch (err) { postMessage({ type: "done", phase: "compile", error: E.describe(err) }); return; }
      let prov = null, tooMuch = false;
      if (m.spec) {
        try { prov = E.makeProvider(E.analyzeInputs(m.code), m.spec); } catch (err) { prov = null; }
      }
      dbg = m.debug ? { mode: m.debug.mode, bps: new Set(m.debug.bps || []), depth: 0, curDepth: 0, prev: null, prevLine: 0, rows: [], outSince: "", resume: null, steps: 0, target: null, last: null } : null;
      const R = E.createRuntime({
        debug: dbg ? async (line, snap, recordOnly) => {
          const st = snapVars(snap());
          if (dbg.prev) {
            const ch = {};
            let any = false;
            for (const k in st.flat) {
              if (dbg.prev[k] !== st.flat[k] && !(dbg.prev[k] === undefined && st.flat[k] === "")) { ch[k] = st.flat[k]; any = true; }
            }
            if (any || dbg.outSince) {
              if (dbg.rows.length < 5000) dbg.rows.push({ line: dbg.prevLine, ch, out: dbg.outSince.replace(/\n$/, "") });
              dbg.outSince = "";
            }
          }
          dbg.prev = st.flat;
          dbg.prevLine = line;
          dbg.last = st;
          if (line < 0 || recordOnly) return;
          dbg.steps++;
          const depth = R.stack.length;
          const pause = dbg.mode === "step" || (dbg.mode === "over" && depth <= dbg.depth) || (dbg.mode === "out" && depth < dbg.depth) || dbg.bps.has(line) || dbg.target === line;
          if (!pause) {
            if (dbg.steps % 4000 === 0) { flush(); await new Promise((r) => setTimeout(r, 0)); }
            return;
          }
          dbg.target = null;
          dbg.curDepth = depth;
          flush();
          postMessage({ type: "dbg", line, depth, stack: R.stack.map((f) => f.name), scal: st.scal, arrs: st.arrs, rows: dbg.rows.splice(0), files: R.fileSnapshot() });
          await new Promise((res) => { dbg.resume = res; });
        } : null,
        stdin: m.stdin,
        files: m.files,
        nextInput: prov ? (name, type, line) => {
          const v = prov.next(name, type, line);
          if (v === null) { tooMuch = true; return null; }
          postMessage({ type: "gin", v });
          return v;
        } : null,
        write(s) { buf += s; if (dbg) dbg.outSince += s; if (buf.length > 16384 || Date.now() - last > 30) flush(); },
        requestInput: m.interactive ? () => {
          flush();
          postMessage({ type: "input-request" });
          const t = performance.now();
          return new Promise((res) => { pending = (v) => { waited += performance.now() - t; res(v); }; });
        } : null,
      });
      const t0 = performance.now();
      try {
        await new AsyncFunction("R", compiled.js)(R);
        flush();
        postMessage({ type: "done", ok: true, ms: performance.now() - t0 - waited, files: R.fileSnapshot(), counts: prov && prov.counts, dbg: dbg && { rows: dbg.rows, last: dbg.last && { scal: dbg.last.scal, arrs: dbg.last.arrs } } });
      } catch (err) {
        flush();
        if (dbg && (dbg.outSince || dbg.prev)) dbg.rows.push({ line: dbg.prevLine, ch: {}, out: dbg.outSince.replace(/\n$/, ""), err: true });
        postMessage({ type: "done", phase: "runtime", error: E.describe(err, R), ms: performance.now() - t0 - waited, files: R.fileSnapshot(), counts: prov && prov.counts, tooMuch, dbg: dbg && { rows: dbg.rows, last: dbg.last && { scal: dbg.last.scal, arrs: dbg.last.arrs } } });
      }
    };
  }
  let workerURL = null;
  function getWorkerURL() {
    if (!workerURL) {
      const src = `${PseudoEngine.toString()}\n(${workerMain.toString()})(PseudoEngine());`;
      workerURL = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    }
    return workerURL;
  }

  let worker = null, running = false, runStart = 0, tick = null, askEl = null;
  function setStatus(kind, text) {
    const el = $("#runStatus");
    el.className = "run-status " + kind;
    el.querySelector(".rs-text").textContent = text;
  }
  function fmtMs(ms) {
    if (ms < 1) return "<1 ms";
    if (ms < 1000) return Math.round(ms) + " ms";
    return (ms / 1000).toFixed(ms < 10000 ? 2 : 1) + " s";
  }

  let debugNext = false;

  // ------------------------------------------------------------- debugger
  // Step-through debugging: breakpoints in the gutter, a highlighted current line,
  // a live trace table (one row each time something changes, like a Paper 2 trace
  // table), boxes for arrays that light up when they change, and the files on "disk".
  const Dbg = (() => {
    const bpMap = new Map();
    let bpDecos = null, lineDecos = null, active = false, pausedLine = 0, finished = false;
    let rows = [], cols = [], view = { scal: {}, arrs: {}, stack: [] }, prevView = null, startFiles = {}, nowFiles = {}, dview = "vars";
    const MAX_ROWS = 1500;

    const bpSet = () => {
      if (!activeTab) return new Set();
      if (!bpMap.has(activeTab.id)) bpMap.set(activeTab.id, new Set());
      return bpMap.get(activeTab.id);
    };
    const breakpoints = () => [...bpSet()].sort((a, b) => a - b);
    function renderBps() {
      if (!monaco || !editor || editor.kind !== "monaco") return;
      const d = breakpoints().map((l) => ({
        range: new monaco.Range(l, 1, l, 1),
        options: { glyphMarginClassName: "bp-glyph", glyphMarginHoverMessage: { value: "Breakpoint: the debugger pauses here. Click to remove." }, stickiness: 1 },
      }));
      if (bpDecos) bpDecos.set(d); else bpDecos = editor.raw.createDecorationsCollection(d);
    }
    function syncBps() {
      if (!bpDecos || !activeTab) return;
      const s = bpSet();
      s.clear();
      bpDecos.getRanges().forEach((r) => s.add(r.startLineNumber));
    }
    function toggle(line) {
      if (isMdTab() || !line) return;
      const s = bpSet();
      if (s.has(line)) s.delete(line); else s.add(line);
      renderBps();
    }
    function tabChanged() {
      if (bpDecos) { bpDecos.clear(); bpDecos = null; }
      if (lineDecos) { lineDecos.clear(); lineDecos = null; }
      renderBps();
    }
    function showLine(line) {
      if (!monaco || editor.kind !== "monaco") return;
      const d = line > 0 ? [{ range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: "dbg-line", glyphMarginClassName: "dbg-arrow", overviewRuler: { color: "#f6c343", position: monaco.editor.OverviewRulerLane.Full } } }] : [];
      if (lineDecos) lineDecos.set(d); else lineDecos = editor.raw.createDecorationsCollection(d);
      if (line > 0) editor.raw.revealLineInCenterIfOutsideViewport(line);
    }

    function setBar(text, canStep) {
      $("#dbgState").textContent = text;
      $$("#dbgBar .dbg-b:not(.stop)").forEach((b) => { b.disabled = !canStep; });
    }
    function start() {
      active = true; finished = false; pausedLine = 0;
      rows = []; cols = [];
      view = { scal: {}, arrs: {}, stack: [] }; prevView = null;
      startFiles = Object.assign({}, files); nowFiles = startFiles;
      // On phones the bar floats above the bottom navigation so it can be used from any view.
      const bar = $("#dbgBar");
      if (mobileQuery.matches) { if (bar.parentElement !== document.body) document.body.appendChild(bar); }
      else if (bar.parentElement === document.body) $("#leftPane .panel-body").prepend(bar);
      bar.hidden = false;
      app.classList.add("debugging");
      document.body.classList.add("debugging");
      setBar(breakpoints().length ? "Running to the first breakpoint…" : "Starting…", false);
      switchTab("bottom", "debug");
      render();
    }
    function addRows(list) {
      for (const r of list || []) {
        for (const k of Object.keys(r.ch)) if (!cols.includes(k)) cols.push(k);
        rows.push(r);
      }
    }
    function paused(m) {
      pausedLine = m.line;
      addRows(m.rows);
      prevView = view;
      view = { scal: m.scal, arrs: m.arrs, stack: m.stack };
      nowFiles = m.files || nowFiles;
      showLine(m.line);
      const where = m.stack.length ? ` in ${m.stack[m.stack.length - 1]}` : "";
      setBar(`Paused on line ${m.line}${where}`, true);
      setStatus("waiting", `Paused · line ${m.line}`);
      render();
    }
    function cmd(c, target) {
      if (!active || !worker || !pausedLine) return;
      worker.postMessage({ type: "dbg-cmd", cmd: c, target: target || null, bps: breakpoints() });
      if (c !== "run") Badges.bump("steps");
      pausedLine = 0;
      showLine(0);
      setBar(c === "run" ? (target ? `Running to line ${target}…` : "Running…") : "Stepping…", false);
      setStatus("running", "Running");
    }
    function done(d, f) {
      addRows(d.rows);
      if (d.last) { prevView = view; view = { scal: d.last.scal, arrs: d.last.arrs, stack: [] }; }
      if (f) nowFiles = f;
      finished = true;
      render();
    }
    function end() {
      if (!active) return;
      active = false; pausedLine = 0;
      $("#dbgBar").hidden = true;
      app.classList.remove("debugging");
      document.body.classList.remove("debugging");
      showLine(0);
      render();
    }

    // ---- rendering
    const changed = (k, v) => prevView && prevView.scal[k] !== v && !(prevView.scal[k] === undefined && v === "");
    const cell = (v) => (v === "" ? '<span class="dv-empty">–</span>' : esc(v));
    function renderVars() {
      const el = $("#dbgVars");
      const names = Object.keys(view.scal), arrs = Object.keys(view.arrs);
      if (!names.length && !arrs.length) {
        el.innerHTML = `<div class="dbg-empty"><b>Step through your program line by line.</b><br>Press <b>Debug</b> to start. Click just left of a line number to add a <span class="bp-dot"></span> breakpoint, and the debugger will run to it.<br>Variables, arrays and the trace table appear here.</div>`;
        return;
      }
      let h = "";
      if (view.stack && view.stack.length) h += `<div class="dv-stack">In ${["Main program", ...view.stack].map(esc).join(" › ")}</div>`;
      if (names.length) {
        h += `<div class="dv-scal">${names.map((k) => `<div class="dv-var${changed(k, view.scal[k]) ? " chg" : ""}"><span class="dv-name">${esc(k)}</span><span class="dv-val">${cell(view.scal[k])}</span></div>`).join("")}</div>`;
      }
      for (const k of arrs) {
        const a = view.arrs[k], pa = prevView && prevView.arrs[k];
        const bounds = a.lo.map((l, i) => `${l}:${a.hi[i]}`).join(", ");
        const box = (i, label) => `<div class="dv-box${pa && pa.data[i] !== a.data[i] ? " chg" : ""}${a.data[i] === "" ? " empty" : ""}"><span class="dv-i">${label}</span><span class="dv-v">${a.data[i] === "" ? "" : esc(a.data[i])}</span></div>`;
        let body = "";
        if (a.lo.length === 1) body = `<div class="dv-row">${a.data.map((_, i) => box(i, a.lo[0] + i)).join("")}</div>`;
        else {
          const nc = a.hi[1] - a.lo[1] + 1, nr = Math.ceil(a.data.length / nc);
          body = `<div class="dv-grid" style="grid-template-columns: auto repeat(${nc}, minmax(44px, auto))"><span></span>${Array.from({ length: nc }, (_, c) => `<span class="dv-h">${a.lo[1] + c}</span>`).join("")}`;
          for (let r = 0; r < nr; r++) body += `<span class="dv-h">${a.lo[0] + r}</span>` + Array.from({ length: nc }, (_, c) => box(r * nc + c, "")).join("");
          body += "</div>";
        }
        h += `<div class="dv-arr"><div class="dv-arr-title"><b>${esc(k)}</b> ARRAY[${bounds}] OF ${esc(a.type)}${a.size > a.data.length ? ` <small>(first ${a.data.length} of ${a.size} shown)</small>` : ""}</div>${body}</div>`;
      }
      el.innerHTML = h;
    }
    function renderTrace() {
      const el = $("#dbgTrace");
      if (!rows.length) {
        el.innerHTML = `<div class="dbg-empty">The trace table fills in as your program runs: a new row each time a variable changes or something is output, just like a Paper 2 trace table.</div>`;
        return;
      }
      const shown = rows.length > MAX_ROWS ? rows.slice(-MAX_ROWS) : rows;
      const hasOut = rows.some((r) => r.out);
      let h = `<table class="trace"><thead><tr><th class="tl">Line</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}${hasOut ? "<th>OUTPUT</th>" : ""}</tr></thead><tbody>`;
      for (const r of shown) {
        h += `<tr${r.err ? ' class="err"' : ""}><td class="tl"><a data-line="${r.line}">${r.line > 0 ? r.line : ""}</a></td>${cols.map((c) => `<td>${c in r.ch ? cell(r.ch[c]) : ""}</td>`).join("")}${hasOut ? `<td class="to">${esc(r.out || "").replace(/\n/g, "<br>")}</td>` : ""}</tr>`;
      }
      h += "</tbody></table>";
      if (rows.length > MAX_ROWS) h = `<div class="dbg-note">Showing the last ${MAX_ROWS} of ${rows.length} rows</div>` + h;
      el.innerHTML = h;
      el.scrollTop = el.scrollHeight;
    }
    function renderDisk() {
      const el = $("#dbgDisk");
      const names = Object.keys(nowFiles);
      if (!names.length) {
        el.innerHTML = `<div class="dbg-empty">No files on the disk yet. A program can make one with <code>OPENFILE "Data.txt" FOR WRITE</code>, and you can add files in the <b>Files</b> tab.</div>`;
        return;
      }
      el.innerHTML = `<div class="disk">${names.map((n) => {
        const now = String(nowFiles[n]).replace(/\n$/, "").split("\n"), was = startFiles[n] === undefined ? null : String(startFiles[n]).replace(/\n$/, "").split("\n");
        const lines = now.slice(0, 300).map((l, i) => `<div class="dk-line${was && was[i] === l ? "" : " chg"}"><span>${i + 1}</span>${esc(l) || "&nbsp;"}</div>`).join("");
        return `<div class="dk-file"><div class="dk-name"><svg class="i" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>${esc(n)}${was === null ? '<span class="dk-tag">new</span>' : now.join("\n") !== was.join("\n") ? '<span class="dk-tag">changed</span>' : ""}<small>${now.length} line${now.length === 1 ? "" : "s"}</small></div>${lines}</div>`;
      }).join("")}</div>`;
    }
    function render() {
      renderVars();
      renderTrace();
      renderDisk();
      $("#dbgNote").textContent = active ? (pausedLine ? `Line ${pausedLine}` : "") : finished ? "Finished" : "";
    }
    function setView(v) {
      dview = v;
      $$(".dbg-seg [data-dview]").forEach((b) => b.classList.toggle("active", b.dataset.dview === v));
      $$(".dbg-pane").forEach((p) => p.classList.toggle("active", p.dataset.dpane === v));
    }

    function init() {
      $("#btnDebug").addEventListener("click", () => { if (running) { if (active) stop(); return; } debugNext = true; run(); });
      $("#dbgContinue").addEventListener("click", () => cmd("run"));
      $("#dbgStep").addEventListener("click", () => cmd("step"));
      $("#dbgOver").addEventListener("click", () => cmd("over"));
      $("#dbgOut").addEventListener("click", () => cmd("out"));
      $("#dbgCursor").addEventListener("click", () => cmd("run", editor.kind === "monaco" ? editor.raw.getPosition().lineNumber : 0));
      $("#dbgStop").addEventListener("click", () => stop());
      $$(".dbg-seg [data-dview]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.dview)));
      $("#dbgTrace").addEventListener("click", (e) => {
        const a = e.target.closest("[data-line]");
        if (a && +a.dataset.line > 0) { showOnMobile("code"); editor.revealLine(+a.dataset.line, 1); }
      });
      if (editor.kind === "monaco") {
        const MT = monaco.editor.MouseTargetType;
        editor.raw.onMouseDown((e) => {
          if (e.target.type === MT.GUTTER_GLYPH_MARGIN || e.target.type === MT.GUTTER_LINE_DECORATIONS) toggle(e.target.position.lineNumber);
        });
        editor.raw.onDidChangeModelContent(syncBps);
        const K = monaco.KeyMod, C = monaco.KeyCode;
        editor.raw.addCommand(C.F9, () => toggle(editor.raw.getPosition().lineNumber));
        editor.raw.addCommand(C.F5, () => { if (active) cmd("run"); else if (!running) { debugNext = true; run(); } });
      }
      document.addEventListener("keydown", (e) => {
        if (!active) return;
        const k = { F8: "run", F10: "over", F11: e.shiftKey ? "out" : "step" }[e.key];
        if (e.key === "F5" && e.shiftKey) { e.preventDefault(); stop(); }
        else if (k) { e.preventDefault(); cmd(k); }
      });
      renderBps();
      render();
    }
    return { init, start, paused, done, end, breakpoints, tabChanged, toggle, isActive: () => active, isPaused: () => active && pausedLine > 0 };
  })();

  function run() {
    if (running) { stop(); return; }
    const debugging = debugNext;
    debugNext = false;
    if (!needsPseudo(debugging ? "debugged" : "run")) return;
    const code = editor.getValue();
    saveState();
    clearErrorLine();
    switchTab("bottom", "output");
    showOnMobile("output");
    if (settings.clearOnRun) clearConsole();
    const stdinText = inputEditor.getValue().replace(/\r\n/g, "\n");
    const stdin = stdinText === "" ? [] : stdinText.replace(/\n$/, "").split("\n");
    if (debugging) Dbg.start();
    sysLine(`<span>${debugging ? "🐞 Debugging" : "▶ Running"} <b>${esc($("#fileName").value || "program")}</b>${stdin.length ? ` with ${stdin.length} input line${stdin.length > 1 ? "s" : ""}` : ""}</span>`);

    running = true;
    app.classList.add("running");
    $("#btnRun .run-label").textContent = "Stop";
    setStatus("running", "Running");
    runStart = performance.now();
    tick = setInterval(() => {
      if (askEl || Dbg.isPaused()) return;
      const s = (performance.now() - runStart) / 1000;
      if (s > 0.5) setStatus("running", `Running · ${s.toFixed(1)} s`);
    }, 100);

    try { worker = new Worker(getWorkerURL()); }
    catch (err) {
      finish();
      showError({ message: "Could not start the program runner: " + err.message, kind: "internal" }, "runtime");
      return;
    }
    worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === "out") { appendOut(m.text); markOutputUnseen(); }
      else if (m.type === "input-request") { showOnMobile("output"); ask(); }
      else if (m.type === "dbg") Dbg.paused(m);
      else if (m.type === "done") onDone(m);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      onDone({ phase: "runtime", error: { message: "Internal error: " + (e.message || "the runner crashed"), kind: "internal", line: 0 } });
    };
    worker.postMessage({ type: "run", code, stdin, files, opts: { strict: settings.strict }, interactive: settings.interactive,
      debug: debugging ? { mode: Dbg.breakpoints().length ? "run" : "step", bps: Dbg.breakpoints() } : null });
  }

  function ask() {
    setStatus("waiting", "Waiting for input");
    const wrap = document.createElement("span");
    wrap.className = "ask";
    const inp = document.createElement("input");
    inp.spellcheck = false;
    inp.setAttribute("aria-label", "Program input");
    inp.placeholder = "type a value, then press Enter";
    wrap.appendChild(inp);
    appendEl(wrap);
    askEl = wrap;
    inp.focus({ preventScroll: true });
    con.scrollTop = con.scrollHeight;
    inp.addEventListener("input", () => { inp.classList.toggle("typing", inp.value.length > 0); });
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const v = inp.value;
      const done = document.createElement("span");
      done.className = "in";
      done.textContent = v + "\n";
      wrap.replaceWith(done);
      askEl = null;
      outNode = null;
      setStatus("running", "Running");
      if (worker) worker.postMessage({ type: "input", value: v });
    });
  }
  con.addEventListener("click", () => {
    if (askEl && !getSelection().toString()) askEl.querySelector("input").focus({ preventScroll: true });
  });

  function finish() {
    running = false;
    Dbg.end();
    app.classList.remove("running");
    $("#btnRun .run-label").textContent = "Run";
    clearInterval(tick);
    if (worker) { worker.terminate(); worker = null; }
    if (askEl) { askEl.remove(); askEl = null; }
  }

  function onDone(m) {
    if (!running) return;
    if (m.dbg) Dbg.done(m.dbg, m.files);
    finish();
    if (m.files) {
      const before = JSON.stringify(files);
      const changed = new Set();
      for (const [k, v] of Object.entries(m.files)) if (files[k] !== v) changed.add(k);
      files = m.files;
      if (JSON.stringify(files) !== before) {
        changedFiles = changed;
        saveFiles();
        renderFiles();
        if (changed.size) toast(`${changed.size} file${changed.size > 1 ? "s" : ""} updated · see the Files tab`);
      }
    }
    const t = m.ms !== undefined ? fmtMs(m.ms) : "";
    if (m.ok) {
      sysLine(`<span class="pill ok">✓ Finished</span><span>in ${t}</span>`, "done");
      setStatus("ok", `Finished · ${t}`);
      $("#sbTime").textContent = `Last run: ${t}`;
      if (window.Buddy) Buddy.event("run-ok");
      Badges.run(true);
    } else {
      showError(m.error, m.phase);
      markErrorLine(m.error.line);
      if (m.error.line && m.phase === "compile" && !mobileQuery.matches) editor.revealLine(m.error.line, m.error.col || 1);
      setStatus("error", m.phase === "compile" ? "Didn't compile" : `Error · line ${m.error.line}`);
      if (window.Buddy) Buddy.event("run-error", { error: m.error, phase: m.phase });
      Badges.run(false);
    }
  }

  function stop() {
    if (!running) return;
    finish();
    sysLine('<span class="pill stop">■ Stopped</span><span>by you after ' + fmtMs(performance.now() - runStart) + "</span>", "done");
    setStatus("stopped", "Stopped");
  }

  // ------------------------------------------------------------- mobile view
  const mobileQuery = window.matchMedia("(max-width: 860px)");
  mobileQuery.addEventListener("change", () => applySettings());
  function setMView(v) {
    app.dataset.mview = v;
    $$("#mobileNav [data-mview]").forEach((b) => {
      b.classList.toggle("active", b.dataset.mview === v);
      if (b.dataset.mview === v) b.classList.remove("unseen");
    });
  }
  function showOnMobile(v) { if (mobileQuery.matches) setMView(v); }
  function markOutputUnseen() {
    if (mobileQuery.matches && app.dataset.mview !== "output") $('#mobileNav [data-mview="output"]').classList.add("unseen");
  }

  // ----------------------------------------------------------------- tabs
  function switchTab(group, name) {
    const tabs = $(`[data-tabs="${group}"]`);
    $$(".tab", tabs).forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    const panel = tabs.closest(".panel");
    $$(".view", panel).forEach((v) => v.classList.toggle("active", v.dataset.view === name));
    if (group === "top") {
      $("#inputHint").style.display = name === "input" ? "" : "none";
      $("#btnClearInput").style.display = name === "input" ? "" : "none";
    }
    if (group === "bottom") {
      ["#btnCopyOut", "#btnClearOut"].forEach((s) => { $(s).style.display = name === "output" ? "" : "none"; });
    }
  }

  // ------------------------------------------------------------- reference
  function renderReference() {
    const ref = $("#reference");
    let html = `<p class="ref-intro">Quick guide to the Cambridge O Level (2210) and IGCSE (0478) Computer Science pseudocode this IDE understands. Hover a card and press <b>Insert</b> to add it at your cursor. Keywords must be in CAPITALS; type <code>&lt;-</code> for <code>←</code>.</p>`;
    window.PSEUDO_REFERENCE.forEach((sec, si) => {
      html += `<div class="ref-section"><h3>${esc(sec.title)}</h3><div class="ref-grid">`;
      sec.items.forEach((it, ii) => {
        html += `<div class="ref-card"><div class="ref-card-head"><span>${esc(it.label)}</span><button class="btn sm" data-ins="${si}:${ii}">Insert</button></div><pre>${highlight(it.code)}</pre>${it.note ? `<div class="note">${esc(it.note)}</div>` : ""}</div>`;
      });
      html += "</div></div>";
    });
    html += `<div class="ref-section"><h3>Built-in functions</h3><div class="ref-fn">`;
    for (const [name, b] of Object.entries(E.BUILTINS)) {
      html += `<div class="sig">${esc(name)}(${esc(b.params.join(", "))})</div><div class="d">${esc(b.doc)}<code>${esc(b.ex)}</code></div>`;
    }
    html += "</div></div>";
    ref.innerHTML = html;
    ref.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ins]");
      if (!b) return;
      const [si, ii] = b.dataset.ins.split(":").map(Number);
      editor.insert(window.PSEUDO_REFERENCE[si].items[ii].code + "\n");
      toast("Inserted into the editor");
    });
  }

  // -------------------------------------------------------------- examples
  function renderExamples() {
    const menu = $("#examplesMenu");
    let html = "", group = null;
    window.PSEUDO_EXAMPLES.forEach((ex, i) => {
      if (ex.group !== group) { group = ex.group; html += `<div class="ex-group">${esc(group)}</div>`; }
      html += `<button class="ex-item" data-ex="${i}"><span class="ex-ico">${String(i + 1).padStart(2, "0")}</span><span class="ex-text"><b>${esc(ex.title)}</b><span class="ex-desc">${esc(ex.desc)}</span></span></button>`;
    });
    menu.innerHTML = html;
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ex]");
      if (!b) return;
      loadExample(window.PSEUDO_EXAMPLES[+b.dataset.ex]);
      closeMenus();
    });
  }
  function loadExample(ex) {
    const name = ex.id === "welcome" ? "main.pseudo" : ex.id + ".pseudo";
    const existing = fileTabs.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) { activateTab(existing); editor.setValue(ex.code, true); }
    else openTab(name, ex.code);
    showOnMobile("code");
    inputEditor.setValue(ex.input || "", true);
    if (ex.tests) {
      tests = ex.tests.map((t) => Object.assign({ id: tid() }, t));
      results.clear();
      openTests.clear();
      saveTests();
      renderTests();
      switchTab("top", "tests");
    }
    saveState();
    clearErrorLine();
    toast(ex.tests ? `Loaded "${ex.title}" with ${ex.tests.length} tests` : `Loaded "${ex.title}" · Ctrl+Z to undo`);
    editor.focus();
  }

  // ----------------------------------------------------------------- menus
  function closeMenus() { $$(".menu.open").forEach((m) => m.classList.remove("open")); }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-menu-btn]");
    if (btn) {
      const m = btn.closest(".menu");
      const was = m.classList.contains("open");
      closeMenus();
      if (!was) m.classList.add("open");
      return;
    }
    if (!e.target.closest(".dropdown")) closeMenus();
  });

  // -------------------------------------------------------- share / files
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  async function pack(str) {
    if (!window.CompressionStream) return "u" + b64url(new TextEncoder().encode(str));
    const stream = new Blob([new TextEncoder().encode(str)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return "z" + b64url(await new Response(stream).arrayBuffer());
  }
  async function unpack(s) {
    const bytes = unb64url(s.slice(1));
    if (s[0] === "u") return new TextDecoder().decode(bytes);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(stream).text();
  }
  async function share() {
    try {
      const data = JSON.stringify({ c: editor.getValue(), i: inputEditor.getValue(), n: $("#fileName").value });
      const url = location.href.split("#")[0] + "#p=" + (await pack(data));
      await navigator.clipboard.writeText(url);
      toast("Share link copied to clipboard");
    } catch (err) {
      toast("Could not copy the link: " + err.message, "err");
    }
  }
  async function loadFromHash() {
    const m = /#p=([\w-]+)/.exec(location.hash);
    if (!m) return false;
    try {
      const d = JSON.parse(await unpack(m[1]));
      openTab(d.n || "shared.pseudo", d.c || "");
      inputEditor.setValue(d.i || "", true);
      history.replaceState(null, "", location.href.split("#")[0]);
      toast("Opened shared program");
      return true;
    } catch {
      toast("That share link is broken", "err");
      return false;
    }
  }
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function syncName() {
    const n = activeTab ? activeTab.name : ($("#fileName").value.trim() || "main.pseudo");
    document.title = `${n} · PseudoIDE`;
    renderTabs();
    updateMdUI();
  }

  function viewJs() {
    if (!needsPseudo("compiled")) return;
    let res;
    try { res = E.compile(editor.getValue(), { strict: settings.strict }); }
    catch (err) {
      toast("Fix the errors first: " + err.message, "err");
      if (err.line) editor.revealLine(err.line, err.col);
      return;
    }
    const modal = $("#jsModal");
    modal.hidden = false;
    const host = $("#jsView");
    host.innerHTML = "";
    if (monaco) {
      const v = monaco.editor.create(host, {
        value: res.js, language: "javascript", readOnly: true, automaticLayout: true,
        theme: "pseudo-" + currentTheme().id,
        fontFamily: "'JetBrains Mono', Consolas, monospace", fontSize: 13, minimap: { enabled: false },
        scrollBeyondLastLine: false, padding: { top: 12 }, renderLineHighlight: "none",
      });
      modal._dispose = () => v.dispose();
    } else {
      const pre = document.createElement("pre");
      pre.textContent = res.js;
      host.appendChild(pre);
    }
  }
  // ------------------------------------------------------------- marking
  // Runs an answer on its tests, then asks the AI to mark it against the mark scheme.
  // Used by exam mode and by "Mark my answer" for practice questions.
  async function gradeAnswer(o) {
    const results = [];
    for (const t of o.tests || []) {
      const m = await runCase(o.code, t.input, 5000);
      const got = m.tle ? "(took too long)" : m.error ? `(error: ${m.error.message})` : m.out;
      results.push({ name: t.name, input: t.input, expected: t.expected, got, pass: !m.tle && !m.error && normOut(m.out) === normOut(t.expected) });
    }
    const passed = results.filter((r) => r.pass).length;
    const testText = results.map((r) => `${r.pass ? "PASS" : "FAIL"} ${r.name} | input: ${r.input.replace(/\n/g, ", ")} | expected: ${r.expected.trim().replace(/\n/g, " / ")} | got: ${String(r.got).trim().replace(/\n/g, " / ")}`).join("\n");
    let res = null, err = "";
    try {
      const r = await fetch("/api/buddy", { method: "POST", headers: await authJson(), body: JSON.stringify({ mode: "mark", question: o.question, markScheme: o.markScheme, code: o.code, tests: testText }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.result) res = j.result; else err = r.status === 429 ? "Too many requests just now." : (j.error || "Marking failed.");
    } catch { err = "Couldn't reach the marker."; }
    if (!res) return { error: err };
    const cellText = (x) => String(x).trim().replace(/\n/g, " / ").replace(/\|/g, "/");
    const rows = res.points.map((p) => `| ${p.awarded >= p.marks ? "✅" : p.awarded > 0 ? "🟡" : "❌"} ${cellText(p.point)} | ${p.awarded}/${p.marks} | ${cellText(p.comment || "")} |`).join("\n");
    const testRows = results.map((r) => `| ${r.pass ? "✅" : "❌"} ${cellText(r.name)} | ${r.input.replace(/\n/g, ", ").replace(/\|/g, "/") || "(none)"} | ${cellText(r.expected)} | ${cellText(r.got)} |`).join("\n");
    const pct = Math.round((res.score / res.outOf) * 100);
    const md = `# ${o.heading}: ${o.title}\n\n**Score: ${res.score} / ${res.outOf}** (${pct}%)${o.meta ? " · " + o.meta : ""}${results.length ? ` · tests passed ${passed} / ${results.length}` : ""}\n\n${res.summary || ""}\n\n## ${o.official ? "Official mark scheme" : "Mark scheme"}\n\n| Marking point | Marks | Examiner's comment |\n|---|---|---|\n${rows}\n` +
      (res.improve && res.improve.length ? `\n## To improve\n\n${res.improve.map((x) => "- " + x).join("\n")}\n` : "") +
      (results.length ? `\n## Tests\n\n| Test | Input | Expected | Your output |\n|---|---|---|---|\n${testRows}\n` : "") +
      (o.solution ? `\n## Model answer\n\nOne possible answer. Yours can be different and still get full marks.\n\n\`\`\`pseudo\n${o.solution.trim()}\n\`\`\`\n` : "") +
      `\n---\n*${o.footer ? o.footer : o.official ? "Marked by AI, point by point, against the official mark scheme you gave. A teacher's marking may differ slightly." : "Marked by AI against an AI-written mark scheme, so treat the score as a guide, not an official grade."}*\n`;
    const tab = openTab(slugName(o.title) + "-marked.md", md);
    if (tab) { tab.preview = true; updateMdUI(); saveState(); }
    return { score: res.score, outOf: res.outOf, passed, total: results.length };
  }

  // "Mark my answer" for a practice question: marks the question's code tab against its mark scheme.
  let marking = false;
  async function markPractice(task) {
    if (marking) return null;
    if (!task || !task.markScheme || !task.markScheme.length) return { error: "This question has no mark scheme. Load a new practice question, or use your own question with its mark scheme." };
    const base = slugName(task.title);
    const own = fileTabs.find((t) => t.id === task.codeTab) || fileTabs.find((t) => t.name === base + ".pseudo") ||
      (!isMdTab() ? activeTab : fileTabs.find((t) => /\.pseudo$/.test(t.name)));
    if (!own) return { error: "I can't find your answer tab." };
    if (own === activeTab) syncActiveTab();
    if (!(own.code || "").trim() || /^\s*(\/\/[^\n]*\s*|DECLARE[^\n]*\s*)*$/i.test(own.code)) return { error: `Write your answer in ${own.name} first.` };
    marking = true;
    const r = await gradeAnswer({ heading: "Marked answer", title: task.title, question: task.question, markScheme: task.markScheme,
      code: own.code, tests: task.tests || [], solution: "", official: !!task.msOfficial, meta: `answer in ${own.name}` });
    marking = false;
    if (!r.error) { showOnMobile("code"); renderTabs(); Badges.bump("marked"); }
    return r;
  }

  // ------------------------------------------------------------- classroom
  function initClassroom() {
    if (!window.Classroom) return;
    const mdFor = () => {
      if (isMdTab()) return activeTab;
      const base = activeTab ? activeTab.name.replace(/(-exam|-answer)?\.(pseudo|md|markdown)$/i, "") : "";
      return fileTabs.find((t) => isMdName(t.name) && base && t.name.startsWith(base)) || fileTabs.find((t) => isMdName(t.name)) || null;
    };
    const place = () => {
      const bar = $("#taskBar");
      if (!mobileQuery.matches) { if (bar.parentElement !== $(".topbar")) $(".topbar").insertBefore(bar, $(".topbar .actions")); }
      else if (bar.parentElement !== document.body) document.body.appendChild(bar);
    };
    place();
    mobileQuery.addEventListener("change", place);
    Classroom.init({
      toast, closeMenus, slug: slugName, setTheme,
      themeIsLight: () => currentTheme().mode === "light",
      aiOn: () => !!(window.Buddy && Buddy.aiOn && Buddy.aiOn()),
      // What the teacher has open now, used to fill in a new task.
      currentTask() {
        syncActiveTab();
        const md = mdFor();
        const src = md ? md.code : "";
        const h = /^#\s+(.+)$/m.exec(src);
        let title = h ? h[1].replace(/\s*\(\d+ marks?\)\s*$/i, "").trim() : "";
        let question = src.replace(/^#\s+.+\n+/, "").replace(/\n---\n\*[^\n]*\*\s*$/, "").trim();
        let markScheme = [];
        try {
          const lt = JSON.parse(localStorage.getItem("pide.lastTask") || "null");
          if (lt && md && md.name.startsWith(slugName(lt.title))) markScheme = lt.markScheme || [];
        } catch { /* ignore */ }
        return { title, question, starter: "", markScheme, tests: tests.map((t) => ({ name: t.name, input: t.input, expected: t.expected })) };
      },
      openTask(task) {
        const base = slugName(task.title);
        const mdTab = openTab(base + ".md", `# ${task.title}\n\n${(task.question || "").trim()}\n`);
        if (mdTab) mdTab.preview = true;
        const codeTab = openTab(base + ".pseudo", task.starter && task.starter.trim() ? task.starter : "// Write your answer here\n");
        const made = (task.tests || []).map((t) => ({ id: tid(), name: t.name, input: t.input, expected: t.expected, auto: true }));
        tests.forEach((t) => results.delete(t.id));
        tests = made;
        saveTests();
        renderTests();
        renderTabs();
        updateMdUI();
        showOnMobile("code");
        if (!mobileQuery.matches && monaco) Split.open(mdTab);
        return codeTab.id;
      },
      tabCode(id) {
        const t = fileTabs.find((x) => x.id === id);
        if (!t) return null;
        if (t === activeTab) syncActiveTab();
        return t.code || "";
      },
      async runTests(code, list) {
        const out = [];
        for (const t of list) {
          const m = await runCase(code, t.input, 5000);
          out.push({ name: t.name, pass: !m.tle && !m.error && normOut(m.out) === normOut(t.expected), got: m.tle ? "(took too long)" : m.error ? `(error: ${m.error.message})` : String(m.out).slice(0, 2000) });
        }
        return out;
      },
      markCode: (task, code) => gradeAnswer({ heading: "Marked answer", title: task.title, question: task.question, markScheme: task.markScheme, code, tests: task.tests, solution: "",
        footer: "Marked by AI against your teacher's mark scheme. Your teacher has the final say." }),
      openCode(name, code) { openTab(name, code); renderTabs(); showOnMobile("code"); },
      // An AI-written task's tests: run the model answer on each input so the expected output is exactly right.
      async expectedFrom(solution, list) {
        let checked = !!solution;
        const out = [];
        for (const t of list) {
          let expected = t.expected || "";
          if (solution) {
            const m = await runCase(solution, t.input, 5000);
            if (!m.tle && !m.error) expected = String(m.out); else checked = false;
          }
          out.push({ name: t.name, input: t.input, expected });
        }
        return { tests: out, checked };
      },
      handedIn() { Badges.bump("handins"); },
      onUser: (uid, api) => Badges.switchUser(uid, api),
    });
  }

  // ------------------------------------------------------------- exam mode
  // A timed, exam-style question written by the AI. On submit the answer is run on
  // hidden tests and marked by the AI against a mark-scheme-style list of points.
  const Exam = (() => {
    const LENGTHS = { short: { mins: 12, label: "Short question · about 6 marks · 12 minutes" }, long: { mins: 30, label: "Long question · 15 marks · 30 minutes" } };
    let state = store.get("exam", null), timer = null, confirmAt = { submit: 0, quit: 0 }, busy = false;
    const save = () => store.set("exam", state);
    const fmtClock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

    function openStart() {
      if (state) { toast("An exam is already running. Submit or quit it first.", "err"); return; }
      const ai = window.Buddy && Buddy.aiOn && Buddy.aiOn();
      $("#examNoAi").hidden = !!ai;
      $("#examStart").disabled = !ai;
      $("#examMsg").textContent = "";
      $("#examModal").hidden = false;
    }
    async function start() {
      if (busy) return;
      const topic = $("#examTopic").value, size = $("input[name=examLen]:checked").value;
      busy = true;
      $("#examStart").disabled = true;
      $("#examMsg").textContent = size === "long" ? "Writing your exam question… this can take up to a minute." : "Writing your exam question…";
      let j = {}, r = null;
      try {
        r = await fetch("/api/buddy", { method: "POST", headers: await authJson(), body: JSON.stringify({ mode: "practice", topic, size, exam: true }) });
        j = await r.json().catch(() => ({}));
      } catch { r = null; }
      busy = false;
      $("#examStart").disabled = false;
      // Free plan: 1 practice exam a day, then one more per watched ad (before the exam starts, never during it).
      if (r && (r.status === 402 || r.status === 401) && window.Plan) {
        $("#examMsg").textContent = j.error || "";
        if (await Plan.handleApi(r, j)) { $("#examMsg").textContent = ""; return start(); }
        return;
      }
      const task = j.task;
      if (!r || !r.ok || !task || !task.markScheme || !task.markScheme.length) {
        $("#examMsg").textContent = r && r.status === 429 ? "Too many requests just now. Wait a few minutes and try again." : (j.error || "Couldn't make the exam question. Please try again.");
        return;
      }
      // Expected outputs for the hidden tests come from running the model answer.
      const tests = [];
      for (const t of task.tests || []) {
        let expected = t.expected || "";
        if (task.solution) { const m = await runCase(task.solution, t.input, 5000); if (!m.tle && !m.error) expected = m.out; }
        tests.push({ name: t.name, input: t.input, expected });
      }
      const base = slugName(task.title);
      const marks = task.markScheme.reduce((a, m) => a + m.marks, 0);
      const mdTab = openTab(base + "-exam.md", `# ${task.title} (${marks} marks)\n\n${task.question.trim()}\n\n---\n*Exam mode: write your answer in **${base}-exam.pseudo**. You can run your code, but the tests are hidden until you submit. Time allowed: ${LENGTHS[size].mins} minutes.*\n`);
      if (mdTab) mdTab.preview = true;
      const ansTab = openTab(base + "-exam.pseudo", task.starter && task.starter.trim() ? task.starter : "// Write your answer here\n");
      state = { title: task.title, question: task.question, markScheme: task.markScheme, marks, solution: task.solution, tests, size,
        startedAt: Date.now(), endsAt: Date.now() + LENGTHS[size].mins * 60000, tabId: ansTab.id };
      save();
      $("#examModal").hidden = true;
      renderTabs();
      showOnMobile("code");
      showBar();
      if (window.Buddy) Buddy.setExam(true);
      toast(`Exam started: ${LENGTHS[size].mins} minutes. Code suggestions are off until you submit. Good luck!`);
    }

    function showBar() {
      setTimeout(applySuggest);
      const bar = $("#examBar");
      if (!state) { bar.hidden = true; clearInterval(timer); document.body.classList.remove("in-exam"); return; }
      bar.hidden = false;
      document.body.classList.add("in-exam");
      $("#examTitle").textContent = state.title;
      clearInterval(timer);
      const tick = () => {
        const left = state.endsAt - Date.now();
        $("#examClock").textContent = fmtClock(left);
        bar.classList.toggle("warn", left < 5 * 60000);
        bar.classList.toggle("late", left < 60000);
        if (left <= 0 && !busy) { clearInterval(timer); toast("Time's up! Submitting your answer…"); submit(true); }
      };
      tick();
      timer = setInterval(tick, 1000);
    }

    function answerCode() {
      const t = fileTabs.find((x) => x.id === state.tabId);
      if (!t) return "";
      if (t === activeTab) syncActiveTab();
      return t.code || "";
    }

    async function submit(force) {
      if (!state || busy) return;
      if (!force && Date.now() - confirmAt.submit > 3500) {
        confirmAt.submit = Date.now();
        $("#examSubmit").textContent = "Sure? Submit";
        setTimeout(() => { $("#examSubmit").textContent = "Submit"; }, 3500);
        return;
      }
      busy = true;
      $("#examSubmit").textContent = "Marking…";
      $("#examSubmit").disabled = true;
      const code = answerCode();
      const used = Math.min(Date.now(), state.endsAt) - state.startedAt;
      const r = await gradeAnswer({ heading: "Exam result", title: state.title, question: state.question, markScheme: state.markScheme,
        code, tests: state.tests, solution: state.solution, meta: `time used ${fmtClock(used)} of ${LENGTHS[state.size].mins}:00` });
      busy = false;
      $("#examSubmit").disabled = false;
      $("#examSubmit").textContent = "Submit";
      if (r.error) {
        toast(`${r.error} Your answer is safe: press Submit again to retry.`, "err");
        return;
      }
      const detail = { title: state.title, score: r.score, outOf: r.outOf, passed: r.passed, total: r.total, size: state.size, ms: used };
      state = null;
      save();
      showBar();
      if (window.Buddy) { Buddy.setExam(false); Buddy.event("exam", detail); }
      window.dispatchEvent(new CustomEvent("pide:exam", { detail }));
    }

    function quit() {
      if (!state) return;
      if (Date.now() - confirmAt.quit > 3500) {
        confirmAt.quit = Date.now();
        toast("Press × again to quit the exam without marking");
        return;
      }
      state = null;
      save();
      showBar();
      if (window.Buddy) Buddy.setExam(false);
      toast("Exam ended without marking");
    }

    function init() {
      // On wide screens the exam bar sits in the top bar, between the menus and the buttons.
      const place = () => {
        const bar = $("#examBar");
        if (!mobileQuery.matches) { if (bar.parentElement !== $(".topbar")) $(".topbar").insertBefore(bar, $(".topbar .actions")); }
        else if (bar.parentElement !== document.body) document.body.appendChild(bar);
      };
      place();
      mobileQuery.addEventListener("change", place);
      $("#btnExam").addEventListener("click", openStart);
      $("#examStart").addEventListener("click", start);
      $("#examSubmit").addEventListener("click", () => submit(false));
      $("#examQuit").addEventListener("click", quit);
      $("#examModal").addEventListener("click", (e) => { if (e.target.closest("[data-close]") || e.target === $("#examModal")) { if (!busy) $("#examModal").hidden = true; } });
      if (state) {
        if (window.Buddy) Buddy.setExam(true);
        showBar();
      }
    }
    return { init, active: () => !!state };
  })();

  // ------------------------------------------------------------- flowchart
  let flowZoom = 1, flowSize = null;
  function openFlowchart() {
    if (!needsPseudo("drawn as a flowchart")) return;
    let ast;
    try { ast = E.parse(editor.getValue()); E.compile(editor.getValue(), { strict: false }); }
    catch (err) {
      toast("Fix the errors first: " + err.message, "err");
      if (err.line) { showOnMobile("code"); editor.revealLine(err.line, err.col); }
      return;
    }
    const fc = Flowchart.build(ast);
    Badges.bump("flows");
    flowSize = fc;
    $("#flowCanvas").innerHTML = fc.svg;
    $("#flowModal").hidden = false;
    fitFlow();
  }
  function setFlowZoom(z) {
    flowZoom = Math.min(3, Math.max(0.2, z));
    const svg = $("#flowCanvas svg");
    if (!svg || !flowSize) return;
    svg.setAttribute("width", Math.round(flowSize.width * flowZoom));
    svg.setAttribute("height", Math.round(flowSize.height * flowZoom));
  }
  function fitFlow() {
    const body = $("#flowBody");
    if (!flowSize) return;
    setFlowZoom(Math.min(1.2, (body.clientWidth - 24) / flowSize.width, Math.max(0.55, (body.clientHeight - 24) / flowSize.height)));
  }
  // The flowchart's colours come from the theme; for downloads they are written in.
  function flowExport() {
    const svg = $("#flowCanvas svg");
    const cs = getComputedStyle(svg);
    const clone = svg.cloneNode(true);
    clone.setAttribute("width", flowSize.width);
    clone.setAttribute("height", flowSize.height);
    const rules = `.fc-shape{fill:${cs.getPropertyValue("--panel-2")};stroke:${cs.getPropertyValue("--text-2")};stroke-width:1.6}.fc-shape-line{stroke:${cs.getPropertyValue("--text-2")};stroke-width:1.6}.fc-term{fill:${cs.getPropertyValue("--accent")};stroke:none}.fc-dec{fill:${cs.getPropertyValue("--panel")}}.fc-line{fill:none;stroke:${cs.getPropertyValue("--muted")};stroke-width:1.6}.fc-arrowhead{fill:${cs.getPropertyValue("--muted")}}.fc-text{font:13px 'JetBrains Mono',Consolas,monospace;fill:${cs.getPropertyValue("--text")}}.fc-term+.fc-text,.fc-node .fc-term~text{fill:${cs.getPropertyValue("--on-accent")}}.fc-label{font:600 11px sans-serif;fill:${cs.getPropertyValue("--muted")}}.fc-title{font:700 14px sans-serif;fill:${cs.getPropertyValue("--text")}}`;
    clone.insertAdjacentHTML("afterbegin", `<style>${rules}</style><rect width="100%" height="100%" fill="${cs.getPropertyValue("--bg")}"/>`);
    return new XMLSerializer().serializeToString(clone);
  }
  function flowName(ext) { return (activeTab ? activeTab.name.replace(/\.[^.]+$/, "") : "program") + "-flowchart." + ext; }
  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function initFlowchart() {
    $("#btnFlow").addEventListener("click", openFlowchart);
    $$("[data-fzoom]").forEach((b) => b.addEventListener("click", () => { const d = +b.dataset.fzoom; if (d === 0) fitFlow(); else setFlowZoom(flowZoom * (d > 0 ? 1.25 : 0.8)); }));
    $("#flowBody").addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); setFlowZoom(flowZoom * (e.deltaY < 0 ? 1.1 : 0.9)); }, { passive: false });
    $("#flowCanvas").addEventListener("click", (e) => {
      const g = e.target.closest("[data-line]");
      if (!g || !+g.dataset.line) return;
      $("#flowModal").hidden = true;
      showOnMobile("code");
      editor.revealLine(+g.dataset.line, 1);
    });
    $("#flowSvg").addEventListener("click", () => downloadBlob(new Blob([flowExport()], { type: "image/svg+xml" }), flowName("svg")));
    $("#flowPng").addEventListener("click", () => {
      const img = new Image();
      const scale = 2;
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = flowSize.width * scale; c.height = flowSize.height * scale;
        const g = c.getContext("2d");
        g.scale(scale, scale);
        g.drawImage(img, 0, 0);
        c.toBlob((b) => downloadBlob(b, flowName("png")));
      };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(flowExport());
    });
    $("#flowModal").addEventListener("click", (e) => { if (e.target.closest("[data-close]") || e.target === $("#flowModal")) $("#flowModal").hidden = true; });
  }

  function closeModal() {
    $("#flowModal").hidden = true;
    $("#examModal").hidden = true;
    Badges.close();
    if (window.Classroom) Classroom.close();
    const modal = $("#jsModal");
    if (modal.hidden) return;
    if (modal._dispose) { modal._dispose(); modal._dispose = null; }
    modal.hidden = true;
  }
  $("#jsModal").addEventListener("click", (e) => { if (e.target === e.currentTarget || e.target.closest("[data-close]")) closeModal(); });

  function formatCode() {
    if (!needsPseudo("formatted as pseudocode")) return;
    const code = editor.getValue();
    const f = E.format(code);
    if (f === code) { toast("Already formatted"); return; }
    if (editor.kind === "monaco") {
      const pos = editor.raw.getPosition();
      editor.setValue(f, true);
      editor.raw.setPosition(pos);
      editor.raw.revealPositionInCenterIfOutsideViewport(pos);
    } else editor.setValue(f);
    toast("Code formatted");
  }

  async function newProgram() {
    // Free plan (js/plan.js): 10 programs. Always yes while monetization is off.
    if (window.Plan && !(await Plan.allowPrograms(fileTabs.filter((t) => !t.preview).length))) return;
    openTab("untitled.pseudo", "// New program\n\n");
    if (editor.kind === "monaco") editor.raw.setPosition({ lineNumber: 3, column: 1 });
    showOnMobile("code");
    editor.focus();
  }

  // ---------------------------------------------------------------- resizing
  function initResizers() {
    const ws = $("#workspace"), right = $("#rightPane");
    const layout = store.get("layout", {});
    if (layout.left) ws.style.setProperty("--left", layout.left + "%");
    if (layout.top) right.style.setProperty("--top", layout.top + "%");
    function drag(gutter, axis) {
      gutter.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        gutter.setPointerCapture(e.pointerId);
        gutter.classList.add("dragging");
        document.body.classList.add("resizing", "resizing-" + axis);
        const move = (ev) => {
          if (axis === "v") {
            const r = ws.getBoundingClientRect();
            const pct = Math.min(80, Math.max(25, ((ev.clientX - r.left) / r.width) * 100));
            ws.style.setProperty("--left", pct + "%");
            layout.left = pct;
          } else {
            const r = right.getBoundingClientRect();
            const pct = Math.min(80, Math.max(12, ((ev.clientY - r.top) / r.height) * 100));
            right.style.setProperty("--top", pct + "%");
            layout.top = pct;
          }
        };
        const up = () => {
          gutter.removeEventListener("pointermove", move);
          gutter.removeEventListener("pointerup", up);
          gutter.classList.remove("dragging");
          document.body.classList.remove("resizing", "resizing-v", "resizing-h");
          store.set("layout", layout);
        };
        gutter.addEventListener("pointermove", move);
        gutter.addEventListener("pointerup", up);
      });
      gutter.addEventListener("dblclick", () => {
        if (axis === "v") { ws.style.removeProperty("--left"); delete layout.left; }
        else { right.style.removeProperty("--top"); delete layout.top; }
        store.set("layout", layout);
      });
    }
    drag($("#gutterV"), "v");
    drag($("#gutterH"), "h");
  }

  // ------------------------------------------------------------------ badges
  // Small achievements stored in this browser. Some unlock rare themes, and each
  // rare theme brings its own buddy character.
  const Badges = (() => {
    const LIST = [
      { id: "liftoff", icon: "🚀", name: "Lift-off", desc: "Run a program with no errors", need: 1, count: "runs" },
      { id: "fixer", icon: "🔧", name: "Bug squasher", desc: "Fix an error and run your code again, 5 times", need: 5, count: "fixes" },
      { id: "allgreen", icon: "✅", name: "All green", desc: "Pass every test in a set of 3 or more", need: 1, count: "allpass" },
      { id: "tracer", icon: "🔍", name: "Tracer", desc: "Take 20 steps through code in the debugger", need: 20, count: "steps" },
      { id: "artist", icon: "🗺️", name: "Flow artist", desc: "Draw a flowchart of your program", need: 1, count: "flows" },
      { id: "practice", icon: "📝", name: "Practice makes perfect", desc: "Load 3 practice questions from the buddy", need: 3, count: "practice" },
      { id: "marked", icon: "🖊️", name: "Under the microscope", desc: "Get an answer marked against its mark scheme", need: 1, count: "marked" },
      { id: "handin", icon: "📮", name: "Handed in", desc: "Hand in a task set by your teacher", need: 1, count: "handins" },
      { id: "examinee", icon: "⏱️", name: "Beat the clock", desc: "Finish an exam in exam mode", need: 1, count: "exams" },
      { id: "distinction", icon: "🏅", name: "Distinction", desc: "Score 80% or more in an exam", need: 1, count: "distinctions" },
      { id: "perfect", icon: "👑", name: "Full marks", desc: "Get full marks on a long exam question", need: 1, count: "perfect" },
      { id: "nightowl", icon: "🌙", name: "Night owl", desc: "Run code between midnight and 5 am", need: 1, count: "night" },
      { id: "regular", icon: "📅", name: "Regular", desc: "Code on 3 different days", need: 3, count: "days" },
      { id: "explorer", icon: "🎨", name: "Explorer", desc: "Try 5 different themes", need: 5, count: "themes" },
    ];
    // Progress belongs to whoever is using the IDE: a guest (stored in this browser) or a
    // signed-in account (stored in Supabase, with a copy in this browser). Every account
    // starts from zero.
    const blank = () => ({ counts: {}, badges: {}, days: [], themes: [] });
    let owner = null, remote = null, syncTimer = 0;
    const key = () => (owner ? "progress:" + owner : "progress");
    let p = Object.assign(blank(), store.get(key(), {}));
    let lastFailed = false;
    const save = () => {
      store.set(key(), p);
      if (remote) { clearTimeout(syncTimer); const who = owner, data = p; syncTimer = setTimeout(() => { if (owner === who) remote.save(data); }, 1200); }
    };
    // Called when someone signs in or out.
    async function switchUser(uid, api) {
      if ((uid || null) === owner) return;
      clearTimeout(syncTimer);
      owner = uid || null;
      remote = owner ? api : null;
      lastFailed = false;
      p = Object.assign(blank(), store.get(key(), {}));
      if (remote) {
        const r = await remote.load().catch(() => undefined);
        if (owner !== uid) return;
        if (r) p = Object.assign(blank(), r);
        else if (r === null && Object.keys(p.badges).length) remote.save(p);
        store.set(key(), p);
      }
      applyTheme();
      if (window.Buddy) Buddy.setTheme(currentTheme());
      themeTried(currentTheme().id);
      if (!$("#badgeModal").hidden) render();
    }
    const value = (b) => b.count === "days" ? p.days.length : b.count === "themes" ? p.themes.length : (p.counts[b.count] || 0);
    const rewardOf = (b) => THEMES.find((t) => t.rare && t.unlock === b.id);
    const byId = (id) => LIST.find((b) => b.id === id);
    const unlocked = (t) => !t || !t.rare || !!p.badges[t.unlock];
    const persona = (t) => (window.Buddy && Buddy.PERSONAS && Buddy.PERSONAS[t.id]) || null;

    function check() {
      const fresh = [];
      for (const b of LIST) if (!p.badges[b.id] && value(b) >= b.need) { p.badges[b.id] = Date.now(); fresh.push(b); }
      save();
      fresh.forEach((b, i) => setTimeout(() => celebrate(b), 400 + i * 1600));
      if (fresh.length && !$("#badgeModal").hidden) render();
    }
    function celebrate(b) {
      const r = rewardOf(b), bud = r && persona(r);
      toast(`${b.icon} Badge earned: ${b.name}${r ? ` · the ${r.name} theme is unlocked` : ""}`, null, { label: r ? "Try it" : "Badges", fn: () => (r ? setTheme(r.id) : open()) });
      if (window.Buddy) Buddy.event("badge", { name: b.name, icon: b.icon, reward: r ? r.name : "", buddy: bud ? bud.name : "" });
    }
    function bump(key, n = 1) { p.counts[key] = (p.counts[key] || 0) + n; check(); }
    function noteDay() {
      const d = new Date(), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      if (!p.days.includes(day)) { p.days.push(day); if (p.days.length > 40) p.days.shift(); }
      if (d.getHours() < 5) p.counts.night = (p.counts.night || 0) + 1;
    }
    function run(ok) {
      noteDay();
      if (ok) { p.counts.runs = (p.counts.runs || 0) + 1; if (lastFailed) p.counts.fixes = (p.counts.fixes || 0) + 1; }
      lastFailed = !ok;
      check();
    }
    function themeTried(id) { if (!p.themes.includes(id)) { p.themes.push(id); check(); } }
    function exam(d) {
      p.counts.exams = (p.counts.exams || 0) + 1;
      if (d.outOf && d.score / d.outOf >= 0.8) p.counts.distinctions = (p.counts.distinctions || 0) + 1;
      if (d.size === "long" && d.outOf && d.score >= d.outOf) p.counts.perfect = (p.counts.perfect || 0) + 1;
      check();
    }
    function lockHint(t) {
      const b = byId(t.unlock);
      return b ? `Earn the “${b.name}” badge to unlock: ${b.desc.charAt(0).toLowerCase() + b.desc.slice(1)}.` : "Locked";
    }

    function card(b) {
      const got = p.badges[b.id], v = Math.min(value(b), b.need), r = rewardOf(b), bud = r && persona(r);
      const when = got ? new Date(got).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
      return `<div class="bg-card${got ? " got" : ""}${r ? " has-reward" : ""}">
        <div class="bg-icon">${b.icon}</div>
        <div class="bg-text"><div class="bg-name">${esc(b.name)}</div><div class="bg-desc">${esc(b.desc)}</div>
          ${got ? `<div class="bg-when">Earned ${esc(when)}</div>` : b.need > 1 ? `<div class="bg-prog"><i style="width:${(v / b.need) * 100}%"></i></div><div class="bg-when">${v} / ${b.need}</div>` : `<div class="bg-when">Not earned yet</div>`}
          ${r ? `<button class="bg-reward" data-theme="${r.id}" ${got ? "" : "disabled"}>${got ? "Use" : "Unlocks"} the ${esc(r.name)} theme${bud ? ` + ${esc(bud.name)}` : ""}</button>` : ""}
        </div></div>`;
    }
    function render() {
      const n = LIST.filter((b) => p.badges[b.id]).length;
      $("#badgeCount").textContent = `${n} of ${LIST.length} earned`;
      $("#badgeBar").style.width = `${(n / LIST.length) * 100}%`;
      $("#badgeGrid").innerHTML = LIST.map(card).join("");
    }
    function open() { closeMenus(); render(); $("#badgeModal").hidden = false; }
    function close() { $("#badgeModal").hidden = true; }
    function init() {
      $("#btnBadgesRow").addEventListener("click", (e) => { e.preventDefault(); open(); });
      $("#badgeModal").addEventListener("click", (e) => {
        if (e.target === e.currentTarget || e.target.closest("[data-close]")) { close(); return; }
        const r = e.target.closest(".bg-reward");
        if (r && !r.disabled) { close(); setTheme(r.dataset.theme); }
      });
      $("#badgeReset").addEventListener("click", () => {
        if (!confirm("Clear all your badges and progress in this browser?")) return;
        p = blank(); save(); render();
        if (!unlocked(currentTheme())) setTheme("midnight");
        toast("Progress cleared");
      });
      window.addEventListener("pide:exam", (e) => exam(e.detail || {}));
      themeTried(currentTheme().id);
    }
    return { init, open, close, bump, run, themeTried, unlocked, lockHint, switchUser, LIST };
  })();

  // ------------------------------------------------------------------ themes
  const THEMES = window.PSEUDO_THEMES || [];
  const LEGACY_THEMES = { dark: "midnight", light: "daylight" };
  function currentTheme() {
    const id = LEGACY_THEMES[settings.theme] || settings.theme;
    const t = THEMES.find((x) => x.id === id);
    return t && Badges.unlocked(t) ? t : THEMES[0];
  }
  function monacoTheme(t) {
    const s = t.syntax, u = t.ui, h = (c) => c.replace("#", "").slice(0, 6);
    const light = t.mode === "light";
    return {
      base: light ? "vs" : "vs-dark", inherit: true,
      rules: [
        { token: "keyword", foreground: h(s.kw), fontStyle: "bold" },
        { token: "keyword.io", foreground: h(s.io), fontStyle: "bold" },
        { token: "keyword.operator", foreground: h(s.op), fontStyle: "bold" },
        { token: "type", foreground: h(s.ty) },
        { token: "predefined", foreground: h(s.fn) },
        { token: "constant", foreground: h(s.num), fontStyle: "bold" },
        { token: "number", foreground: h(s.num) },
        { token: "string", foreground: h(s.str) },
        { token: "string.char", foreground: h(s.str) },
        { token: "comment", foreground: h(s.com), fontStyle: "italic" },
        { token: "operator", foreground: h(s.op) },
        { token: "operator.assign", foreground: h(s.as), fontStyle: "bold" },
        { token: "identifier", foreground: h(s.id) },
        { token: "delimiter", foreground: h(s.delim) },
        // Markdown files
        { token: "keyword.md", foreground: h(s.kw), fontStyle: "bold" },
        { token: "strong", fontStyle: "bold" },
        { token: "emphasis", fontStyle: "italic" },
        { token: "variable", foreground: h(s.fn) },
        { token: "string.link", foreground: h(s.io) },
      ],
      colors: {
        "editor.background": hasPanelTexture(t) ? "#00000000" : u.panel,
        "editor.foreground": u.text,
        "editor.lineHighlightBackground": hasPanelTexture(t) ? "#" + h(u.lineHi) + "b3" : u.lineHi,
        "editor.lineHighlightBorder": "#00000000",
        "editorLineNumber.foreground": "#" + h(u.muted) + "99",
        "editorLineNumber.activeForeground": u.text2,
        "editor.selectionBackground": u.sel,
        "editor.inactiveSelectionBackground": "#" + h(u.sel) + "44",
        "editorCursor.foreground": u.accent,
        "editorIndentGuide.background1": u.line,
        "editorIndentGuide.activeBackground1": u.line2,
        "editorWhitespace.foreground": u.line,
        "editorGutter.background": hasPanelTexture(t) ? "#00000000" : u.panel,
        "editorWidget.background": u.panel2,
        "editorWidget.border": u.line2,
        "editorSuggestWidget.background": u.panel2,
        "editorSuggestWidget.border": u.line2,
        "editorSuggestWidget.selectedBackground": u.lineHi,
        "editorHoverWidget.background": u.panel2,
        "editorHoverWidget.border": u.line2,
        "scrollbarSlider.background": light ? "#0000001a" : "#ffffff14",
        "scrollbarSlider.hoverBackground": light ? "#0000002e" : "#ffffff22",
        "editorBracketMatch.background": "#" + h(u.accent) + "22",
        "editorBracketMatch.border": "#" + h(u.accent) + "66",
        "minimap.background": u.panel,
        "editorStickyScroll.background": u.panel,
      },
    };
  }
  // Builds a CSS background-image list from a theme's texture layers.
  const texCache = new Map();
  // SVG noise filters are slow to paint, and the panel texture sits behind the editor, so every
  // scroll repainted it. Each tile is drawn once into a bitmap and the bitmap is used instead.
  const rasterCache = new Map();
  let texTimer = 0;
  function rasterTile(svg, w, h) {
    if (rasterCache.has(svg)) return rasterCache.get(svg);
    rasterCache.set(svg, null);
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        c.toBlob((b) => {
          if (!b) return;
          rasterCache.set(svg, URL.createObjectURL(b));
          texCache.clear();
          clearTimeout(texTimer);
          texTimer = setTimeout(applyTextures, 30);
        });
      } catch { /* the browser refused: keep the SVG */ }
    };
    img.src = "data:image/svg+xml," + encodeURIComponent(svg);
    return null;
  }
  function textureCss(layers) {
    if (!layers || !layers.length) return "none";
    const key = JSON.stringify(layers);
    if (texCache.has(key)) return texCache.get(key);
    const rgb = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((x) => x.toFixed(3)); };
    const css = layers.map((L) => {
      let w = L.w || 300, h = L.h || 300, body = "";
      if (L.t === "noise") {
        const [r, g, b] = rgb(L.c);
        body = `<filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='${L.type}' baseFrequency='${L.f[0]} ${L.f[1]}' numOctaves='${L.o}' seed='${L.s}' stitchTiles='stitch'/>`
          + `<feColorMatrix type='matrix' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${L.a[0]} 0 0 0 ${L.a[1]}'/></filter>`
          + `<rect width='100%' height='100%' filter='url(#f)'/>`;
      } else if (L.t === "grid") {
        w = h = L.size;
        body = `<path d='M ${L.size} 0 L 0 0 0 ${L.size}' fill='none' stroke='${L.c}' stroke-opacity='${L.op}' stroke-width='1'/>`;
      } else if (L.t === "lines") {
        w = 8; h = L.gap;
        body = `<rect width='8' height='1' fill='${L.c}' fill-opacity='${L.op}'/>`;
      } else if (L.t === "dots") {
        w = h = L.size;
        body = `<circle cx='${L.size / 2}' cy='${L.size / 2}' r='1' fill='${L.c}' fill-opacity='${L.op}'/>`;
      } else if (L.t === "linen") {
        w = h = L.gap * 2;
        body = `<path d='M0 0.5 H${w} M0.5 0 V${h}' stroke='${L.c}' stroke-opacity='${L.op}' stroke-width='1'/><path d='M0 ${L.gap + 0.5} H${w}' stroke='${L.c}' stroke-opacity='${L.op / 2}' stroke-width='1'/>`;
      }
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`;
      const bmp = rasterTile(svg, w, h);
      return bmp ? `url("${bmp}")` : `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }).join(", ");
    texCache.set(key, css);
    return css;
  }
  function applyTextures() {
    const t = currentTheme();
    if (!t) return;
    const root = document.documentElement.style;
    root.setProperty("--tex-page", textureCss(t.texture && t.texture.page));
    root.setProperty("--tex-panel", textureCss(t.texture && t.texture.panel));
  }
  const hasPanelTexture = (t) => !!(t.texture && t.texture.panel && t.texture.panel.length);

  function applyTheme() {
    const t = currentTheme();
    if (!t) return;
    const root = document.documentElement, u = t.ui, s = t.syntax;
    root.dataset.theme = t.mode;
    root.dataset.themeId = t.id;
    const set = (k, v) => root.style.setProperty(k, v);
    const mix = (c, p) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
    set("--bg", u.bg); set("--panel", u.panel); set("--panel-2", u.panel2); set("--head", u.head);
    set("--line", u.line); set("--line-2", u.line2);
    set("--text", u.text); set("--text-2", u.text2); set("--muted", u.muted);
    set("--accent", u.accent); set("--accent-2", u.accent2); set("--on-accent", u.onAccent);
    set("--accent-soft", mix(u.accent, t.mode === "light" ? 11 : 15));
    set("--ok", u.ok); set("--ok-soft", mix(u.ok, 13));
    set("--err", u.err); set("--err-soft", mix(u.err, 11));
    set("--warn", u.warn); set("--warn-soft", mix(u.warn, 13));
    set("--console-in", u.consoleIn);
    set("--bg-grad", `radial-gradient(1200px 600px at 10% -10%, ${mix(u.accent, 11)}, transparent 60%), radial-gradient(900px 500px at 110% 120%, ${mix(u.accent2, 8)}, transparent 60%)`);
    for (const k of ["kw", "io", "op", "ty", "fn", "num", "str", "com", "as"]) set("--tk-" + k, s[k]);
    applyTextures();
    root.classList.toggle("textured", hasPanelTexture(t));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = u.bg;
    if (monaco) monaco.editor.setTheme("pseudo-" + t.id);
    const name = $("#themeNameOut");
    if (name) name.textContent = t.name;
    const dots = $("#themeDots");
    if (dots) dots.innerHTML = [u.panel, u.accent, u.accent2, s.str].map((c) => `<i style="background:${c}"></i>`).join("");
    $$(".theme-tile").forEach((el) => el.classList.toggle("active", el.dataset.theme === t.id));
  }
  function setTheme(id) {
    const t = THEMES.find((x) => x.id === id);
    if (t && !Badges.unlocked(t)) { toast(`🔒 ${t.name} is a rare theme. ${Badges.lockHint(t)}`, "err", { label: "Badges", fn: () => { closeThemes(); Badges.open(); } }); return; }
    // Free plan: Midnight, Daylight and High Contrast are free; others need Pro or a watched ad (24 hours).
    if (t && window.Plan && !Plan.themeAllowed(id)) { unlockTheme(t); return; }
    settings.theme = id;
    saveSettings();
    applyTheme();
    if (mdPreviewVisible()) renderMdPreview();
    if (window.Buddy) Buddy.setTheme(currentTheme(), true);
    Badges.themeTried(currentTheme().id);
  }
  // Free plan, ads and Pro (js/plan.js). Does nothing visible while monetization is off.
  function initPlan() {
    if (!window.Plan) return;
    Plan.init({ toast, examActive: () => Exam.active(), themeIsLight: () => currentTheme().mode === "light" });
    Plan.onChange(() => {
      if (!$("#themeModal").hidden) openThemes();
      // A 24-hour theme unlock ran out (or the free plan was switched on): go back to a free theme.
      const id = settings.theme;
      if (id && id !== "system" && Plan.on() && !Plan.themeAllowed(id)) {
        const name = (THEMES.find((x) => x.id === id) || {}).name || id;
        settings.theme = currentTheme().mode === "light" ? "daylight" : "midnight";
        saveSettings(); applyTheme();
        if (window.Buddy) Buddy.setTheme(currentTheme(), true);
        toast(`${name} is a Pro theme, so you're back on ${currentTheme().name}. Watch an ad or get Pro to use it again.`);
      }
    });
  }
  async function unlockTheme(t) {
    if (Exam.active()) { toast("Themes can be unlocked after the exam.", "err"); return; }
    const res = await Plan.limitSheet("theme", `${t.name} is a Pro theme. Watch a short ad to use it (and its buddy) for 24 hours, or get Pro to keep every theme.`, "theme:" + t.id).catch(() => null);
    if (res === "ad") { setTheme(t.id); if (!$("#themeModal").hidden) openThemes(); }
  }
  const mdPreviewVisible = () => !$("#mdPreview").hidden;
  function themeTile(t) {
    const u = t.ui, s = t.syntax;
    const c = (col, txt, b) => `<span style="color:${col}${b ? ";font-weight:700" : ""}">${txt}</span>`;
    const code = [
      `${c(s.kw, "DECLARE", 1)} ${c(s.id, "Mark")} : ${c(s.ty, "INTEGER")}`,
      `${c(s.io, "INPUT", 1)} ${c(s.id, "Mark")}`,
      `${c(s.kw, "IF", 1)} ${c(s.id, "Mark")} ${c(s.op, "&gt;=")} ${c(s.num, "50")} ${c(s.kw, "THEN", 1)}`,
      `  ${c(s.id, "Pass")} ${c(s.as, "←", 1)} ${c(s.op, "TRUE")}`,
      `  ${c(s.io, "OUTPUT", 1)} ${c(s.str, '"Well done"')}`,
      c(s.kw, "ENDIF", 1),
    ].join("\n");
    const pane = (body, cls) => `<div class="tt-pane" style="background:${u.panel};border-color:${u.line}"><div class="tt-bar" style="background:${u.head};border-bottom:1px solid ${u.line}"><i style="background:${u.accent}"></i><i style="background:${u.line2}"></i></div><div class="${cls}">${body}</div></div>`;
    const locked = !Badges.unlocked(t);
    const paid = !locked && window.Plan && !Plan.themeAllowed(t.id);
    const left = !locked && !paid && window.Plan && Plan.on() && !Plan.isPro() ? Plan.themeUnlockLeft(t.id) : "";
    return `<button class="theme-tile${t.rare ? " rare" : ""}${locked ? " locked" : ""}" data-theme="${t.id}" title="${locked ? esc(Badges.lockHint(t)) : `Use the ${esc(t.name)} theme`}">
      ${paid ? `<span class="tt-pro">PRO</span>` : ""}${locked ? `<span class="tt-lock"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>` : ""}
      <div class="tt-preview" style="background:${u.bg}">
        ${pane(code, "tt-code")}
        <div class="tt-side">
          ${pane(`<span style="color:${u.muted}">72</span>`, "tt-out")}
          ${pane(`<span style="color:${u.text}">Well done</span>\n<span style="color:${u.ok}">✓ Finished</span>`, "tt-out")}
        </div>
        <span class="tt-run" style="background:linear-gradient(135deg, ${u.accent}, ${u.accent2})"></span>
      </div>
      <div class="tt-meta"><div><div class="tt-name">${esc(t.name)}${t.rare ? ' <span class="tt-rare">Rare</span>' : ""}</div><div class="tt-tag">${esc(locked ? Badges.lockHint(t) : paid ? "Pro · or watch an ad for 24 hours" : left ? `Unlocked · ${left}` : t.tag)}</div></div>
        <span class="tt-check"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></span></div>
    </button>`;
  }
  function openThemes() {
    $("#themeGridDark").innerHTML = THEMES.filter((t) => t.mode === "dark" && !t.rare).map(themeTile).join("");
    $("#themeGridLight").innerHTML = THEMES.filter((t) => t.mode === "light" && !t.rare).map(themeTile).join("");
    $("#themeGridRare").innerHTML = THEMES.filter((t) => t.rare).map(themeTile).join("");
    $("#themeModal").hidden = false;
    applyTheme();
    const active = $(".theme-tile.active");
    if (active) active.focus();
  }
  function closeThemes() { $("#themeModal").hidden = true; }

  // -------------------------------------------------------------- split view
  // A second editor beside the main one. It can show any open tab: a question in
  // Markdown next to your code, or two programs side by side. Run, Debug and the
  // tests always use the main (left) tab.
  const Split = (() => {
    let tab = null, ed = null, mdTimer = 0, ratio = store.get("splitRatio", 0.5);
    const pane = () => $("#splitPane");
    const body = () => $("#leftPane .panel-body");
    const isOpen = () => !!tab;
    function pickOther() {
      const base = activeTab ? activeTab.name.replace(/(-exam|-answer)?\.(pseudo|md|markdown)$/i, "") : "";
      return fileTabs.find((t) => t !== activeTab && isMdName(t.name) && base && t.name.startsWith(base))
        || fileTabs.find((t) => t !== activeTab && isMdName(t.name))
        || fileTabs.find((t) => t !== activeTab) || activeTab;
    }
    function applyRatio() { $("#leftPane").style.setProperty("--split", String(ratio)); }
    function renderPreview() {
      if (!tab || !isMdName(tab.name) || !tab.splitPreview) return;
      const src = tab.model ? tab.model.getValue() : tab.code;
      $("#splitPreview").innerHTML = `<article class="md-body">${src.trim() ? renderMarkdown(src) : '<p class="md-empty">This Markdown file is empty.</p>'}</article>`;
    }
    function show() {
      if (!tab) return;
      if (tab === activeTab) syncActiveTab();
      ed.raw.setModel(tab.model);
      const md = isMdName(tab.name);
      if (md && tab.splitPreview === undefined) tab.splitPreview = true;
      const pv = md && tab.splitPreview;
      $("#splitPreview").hidden = !pv;
      $("#splitEditor").style.visibility = pv ? "hidden" : "";
      const b = $("#splitMd");
      b.hidden = !md;
      b.textContent = pv ? "Edit" : "Preview";
      renderPreview();
      refresh();
    }
    function open(t) {
      if (!monaco) { toast("Split view needs the full editor", "err"); return; }
      if (mobileQuery.matches) { toast("Split view needs a wider screen. Try it on a laptop or tablet.", "err"); return; }
      if (fileTabs.length < 2 && !t) { toast("Open a second tab first, then split"); }
      tab = t || pickOther();
      if (!ed) {
        ed = createEditor($("#splitEditor"), {});
        ed.raw.onDidChangeModelContent(() => {
          const st = fileTabs.find((x) => x.model === ed.raw.getModel());
          if (st && st !== activeTab) { st.code = st.model.getValue(); markDirty(); }
          clearTimeout(mdTimer);
          mdTimer = setTimeout(renderPreview, 250);
        });
        options();
      }
      body().classList.add("split");
      $("#leftPane").classList.add("split-on");
      pane().hidden = false;
      $("#splitHead").hidden = false;
      applyRatio();
      $("#btnSplit").classList.add("on");
      store.set("split", tab.id);
      show();
    }
    function close(keep) {
      tab = null;
      body().classList.remove("split");
      $("#leftPane").classList.remove("split-on");
      pane().hidden = true;
      $("#splitHead").hidden = true;
      $("#btnSplit").classList.remove("on");
      if (ed) ed.raw.setModel(null);
      if (!keep) store.set("split", null);
    }
    function toggle() { isOpen() ? close() : open(); }
    // Keeps the tab list current; called whenever the tabs change.
    function refresh() {
      if (!tab) return;
      if (!fileTabs.includes(tab)) {
        const next = pickOther();
        if (!next || next === tab) { close(); return; }
        tab = next;
        store.set("split", tab.id);
        show();
        return;
      }
      $("#splitSelect").innerHTML = fileTabs.map((t) => `<option value="${t.id}"${t === tab ? " selected" : ""}>${esc(t.name)}${t === activeTab ? " (same as left)" : ""}</option>`).join("");
    }
    function swap() {
      if (!tab || tab === activeTab) return;
      const left = activeTab;
      activateTab(tab);
      tab = left;
      store.set("split", tab.id);
      renderTabs();
      updateMdUI();
      show();
    }
    function options() {
      if (!ed) return;
      ed.raw.updateOptions({
        fontSize: settings.fontSize, lineHeight: Math.round(settings.fontSize * 1.65),
        wordWrap: settings.wordWrap ? "on" : "off", minimap: { enabled: false },
        ...suggestOptions(),
      });
      $("#splitPreview").style.fontSize = "";
    }
    function init() {
      $("#btnSplit").addEventListener("click", toggle);
      $("#splitClose").addEventListener("click", () => close());
      $("#splitSwap").addEventListener("click", swap);
      $("#splitSelect").addEventListener("change", (e) => { const t = fileTabs.find((x) => x.id === e.target.value); if (t) { tab = t; store.set("split", t.id); show(); } });
      $("#splitMd").addEventListener("click", () => { if (!tab) return; tab.splitPreview = !tab.splitPreview; show(); if (!tab.splitPreview) ed.focus(); });
      $("#splitPreview").addEventListener("dblclick", () => { if (tab) { tab.splitPreview = false; show(); ed.focus(); } });
      document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === "\\") { e.preventDefault(); toggle(); }
      }, true);
      // drag the divider
      const g = $("#splitGutter");
      g.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        g.setPointerCapture(e.pointerId);
        const r = body().getBoundingClientRect();
        document.body.classList.add("resizing-col");
        const move = (ev) => { ratio = Math.min(0.8, Math.max(0.2, (ev.clientX - r.left) / r.width)); applyRatio(); };
        const up = () => { g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", up); document.body.classList.remove("resizing-col"); store.set("splitRatio", ratio); };
        g.addEventListener("pointermove", move);
        g.addEventListener("pointerup", up);
      });
      g.addEventListener("dblclick", () => { ratio = 0.5; applyRatio(); store.set("splitRatio", ratio); });
      mobileQuery.addEventListener("change", () => { if (mobileQuery.matches && tab) close(true); });
      const saved = store.get("split", null);
      const t = saved && fileTabs.find((x) => x.id === saved);
      if (t && !mobileQuery.matches && monaco) open(t);
    }
    return { init, open, close, toggle, refresh, options, isOpen };
  })();

  // Code suggestions (autocomplete, snippets, hover help) can be switched off, and are
  // always off during an exam so the answer is all the student's own work.
  const suggestOn = () => settings.suggest !== false && !Exam.active();
  function suggestOptions() {
    const on = suggestOn();
    return {
      quickSuggestions: on ? { other: true, comments: false, strings: false } : false,
      suggestOnTriggerCharacters: on, parameterHints: { enabled: on }, hover: { enabled: on },
      snippetSuggestions: on ? "inline" : "none",
      suggest: { showWords: on, showSnippets: on }, inlineSuggest: { enabled: on },
    };
  }
  function applySuggest() {
    if (!monaco || !editor) return;
    editor.raw.updateOptions(suggestOptions());
    if (!suggestOn()) editor.raw.trigger("pide", "hideSuggestWidget");
    Split.options();
  }

  // ---------------------------------------------------------------- settings UI
  // Phones have their own font size and word wrap (on by default), so long lines don't run
  // off a narrow screen and a change on the phone doesn't change the laptop layout.
  const phone = () => mobileQuery.matches;
  const fontKey = () => (phone() ? "fontSizePhone" : "fontSize");
  const fontSize = () => settings[fontKey()];
  const wrapOn = () => !!settings[phone() ? "wrapPhone" : "wordWrap"];
  function applySettings() {
    applyTheme();
    const fs = fontSize();
    $("#fontSizeOut").textContent = fs;
    const wrapBox = $('[data-setting="wordWrap"], [data-setting="wrapPhone"]');
    if (wrapBox) wrapBox.dataset.setting = phone() ? "wrapPhone" : "wordWrap";
    $$("[data-setting]").forEach((el) => { el.checked = !!settings[el.dataset.setting]; });
    $("#sbMode").textContent = settings.strict ? "Strict declarations" : "Lenient declarations";
    if (monaco) {
      editor.raw.updateOptions({
        fontSize: fs, lineHeight: Math.round(fs * 1.6),
        wordWrap: wrapOn() ? "on" : "off", wrappingIndent: "indent", minimap: { enabled: settings.minimap && !phone() },
        // A slimmer gutter on phones leaves more room for the code.
        lineNumbersMinChars: phone() ? 2 : 3, folding: !phone(),
        smoothScrolling: !phone(), cursorSmoothCaretAnimation: phone() ? "off" : "on", cursorBlinking: phone() ? "blink" : "smooth",
        occurrencesHighlight: phone() ? "off" : "singleFile", selectionHighlight: !phone(), 
      });
      applySuggest();
      inputEditor.raw.updateOptions({ fontSize: fs - 1, lineHeight: Math.round((fs - 1) * 1.65), wordWrap: phone() ? "on" : "off" });
    } else if (editor) {
      editor.raw.style.fontSize = fs + "px";
      editor.raw.style.whiteSpace = wrapOn() ? "pre-wrap" : "pre";
    }
    $("#console").style.fontSize = Math.max(11, fs - 1.5) + "px";
    if (buddyReady) Buddy.setOptions({ enabled: settings.buddy, chatty: settings.buddyChatty });
  }
  let buddyReady = false;
  const slugName = (t) => (String(t || "practice").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "practice");
  // Opens a practice question from the buddy: a Markdown tab with the question, a
  // starter code tab, and tests whose expected outputs come from running the model answer.
  async function openPractice(task) {
    const base = slugName(task.title);
    const md = `# ${task.title}${task.marks ? ` (${task.marks} marks)` : ""}\n\n${task.question.trim()}\n`;
    const mdTab = openTab(base + ".md", md);
    if (mdTab) mdTab.preview = true;
    const made = [];
    let checked = !!task.solution;
    for (const t of task.tests || []) {
      let expected = t.expected || "", review = true;
      if (task.solution) {
        const m = await runCase(task.solution, t.input, 5000);
        if (!m.tle && !m.error) { expected = m.out; review = false; } else checked = false;
      }
      made.push({ id: tid(), name: t.name, input: t.input, expected, auto: true, review });
    }
    const codeTab = openTab(base + ".pseudo", task.starter || "// Write your answer here\n");
    task.codeTab = codeTab.id;
    task.tests = made.map((t) => ({ name: t.name, input: t.input, expected: t.expected }));
    if (made.length) {
      const old = tests;
      tests.forEach((t) => results.delete(t.id));
      tests = made;
      saveTests();
      renderTests();
      if (old.length) toast(`Loaded ${made.length} practice tests`, null, { label: "Undo", fn: () => { tests = old; saveTests(); renderTests(); } });
    }
    renderTabs();
    showOnMobile("code");
    Badges.bump("practice");
    return { tests: made.length, checked };
  }
  function initBuddy() {
    if (!window.Buddy) return;
    Buddy.init({
      E,
      getTheme: currentTheme,
      options: () => ({ enabled: settings.buddy, chatty: settings.buddyChatty }),
      getCode: () => (isMdTab() ? "" : editor.getValue()),
      getProblems: () => lastProblems,
      getLine: codeLine,
      revealLine: (n) => { showOnMobile("code"); editor.revealLine(n, 1); },
      insertCode: (code) => { showOnMobile("code"); editor.insert(code + "\n"); },
      hasTests: () => tests.length > 0,
      runTests: runAllTests,
      generateTests: () => { switchTab("top", "tests"); showOnMobile("input"); generateTests(); },
      openPractice,
      openThemes,
      markPractice,
      openSolution: (task) => { openTab(slugName(task.title) + "-answer.pseudo", task.solution); showOnMobile("code"); },
    });
    buddyReady = true;
  }
  function initSettingsUI() {
    $$("[data-setting]").forEach((el) => el.addEventListener("change", () => {
      settings[el.dataset.setting] = el.checked;
      saveSettings();
      applySettings();
      if (el.dataset.setting === "strict") runDiagnostics();
    }));
    $$("[data-font]").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault();
      settings[fontKey()] = Math.min(24, Math.max(11, fontSize() + +b.dataset.font));
      saveSettings();
      applySettings();
    }));
    $("#btnTheme").addEventListener("click", openThemes);
    $("#btnThemeRow").addEventListener("click", (e) => { e.preventDefault(); closeMenus(); openThemes(); });
    $("#themeModal").addEventListener("click", (e) => {
      if (e.target === e.currentTarget || e.target.closest("[data-close]")) { closeThemes(); return; }
      if (e.target.closest("#themeBadges")) { closeThemes(); Badges.open(); return; }
      const tile = e.target.closest(".theme-tile");
      if (tile) setTheme(tile.dataset.theme);
    });
  }

  // ------------------------------------------------------ auto arrow (<- → ←)
  function initAutoArrow() {
    if (editor.kind !== "monaco") return;
    let applying = false;
    // Arrows pasted from PDFs / Word often arrive as look-alike or private-use
    // characters; turn them into a real ← so the code reads correctly.
    const LOOK = /[\u21d0\u27f5\u2b05\uffe9\u21e6\u2b60\ufffd\ue000-\uf8ff]|<[\u2013\u2014\u2212]/;
    editor.raw.onDidChangeModelContent((e) => {
      if (applying || e.isUndoing || e.isRedoing || !e.changes.some((ch) => LOOK.test(ch.text))) return;
      setTimeout(() => {
        const model = editor.raw.getModel();
        const found = model.findMatches(LOOK.source, false, true, true, null, false);
        if (!found.length) return;
        applying = true;
        editor.raw.executeEdits("arrows", found.map((f) => ({ range: f.range, text: "←" })));
        applying = false;
        toast(`Converted ${found.length} pasted arrow${found.length > 1 ? "s" : ""} to ←`);
      }, 0);
    });
    editor.raw.onDidChangeModelContent((e) => {
      if (!settings.autoArrow || applying || e.isUndoing || e.isRedoing || e.isFlush) return;
      for (const ch of e.changes) {
        if (ch.text !== "-") continue;
        const ln = ch.range.startLineNumber, col = ch.range.startColumn;
        const model = editor.raw.getModel();
        const line = model.getLineContent(ln);
        if (line[col - 2] !== "<" || line[col - 1] !== "-") continue;
        const before = line.slice(0, col - 2);
        if ((before.match(/"/g) || []).length % 2 === 1 || before.includes("//")) continue;
        setTimeout(() => {
          applying = true;
          editor.raw.executeEdits("arrow", [{ range: new monaco.Range(ln, col - 1, ln, col + 1), text: "←" }]);
          applying = false;
        }, 0);
      }
    });
  }

  // ----------------------------------------------------------- touch screens
  // On phones a tap in Monaco focuses it and pops up the keyboard, which gets
  // in the way when you only want to scroll and read. Editors stay read-only
  // until a double-tap; the keyboard then opens, and they lock again on blur.
  function initTouchEditing() {
    if (!monaco || !window.matchMedia("(pointer: coarse)").matches) return;
    const pill = $("#editPill");
    pill.hidden = false;
    const setup = (ed, host, isCode) => {
      const raw = ed.raw;
      const textarea = () => host.querySelector("textarea");
      const lock = () => {
        open = false; kbUp = false;
        raw.updateOptions({ readOnly: true, domReadOnly: true, readOnlyMessage: { value: "Double-tap to edit" } });
        const ta = textarea();
        if (ta) { ta.readOnly = true; ta.blur(); }
        if (isCode) { pill.textContent = "Edit"; pill.classList.remove("editing"); }
      };
      const unlock = () => {
        open = true; kbUp = false;
        raw.updateOptions({ readOnly: false, domReadOnly: false });
        const ta = textarea();
        if (ta) { ta.readOnly = false; ta.blur(); }
        raw.focus();
        if (ta) ta.focus();
        if (isCode) { pill.textContent = "Done"; pill.classList.add("editing"); }
      };
      let open = false, kbUp = false;
      lock();
      // Closing the keyboard with the phone's back button or arrow doesn't blur the editor,
      // so a later single tap would open the keyboard again. Watch the visible screen height
      // instead: once the keyboard has come up and gone down again, lock the editor.
      const vv = window.visualViewport;
      if (vv) {
        let fullH = vv.height;
        vv.addEventListener("resize", () => {
          fullH = Math.max(fullH, vv.height);
          if (!open) return;
          if (vv.height < fullH * 0.8) kbUp = true;
          else if (kbUp && vv.height > fullH * 0.9) lock();
        });
      }
      let lastTap = 0, moved = false, startX = 0, startY = 0;
      host.addEventListener("touchstart", (e) => {
        moved = false;
        startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      }, { passive: true, capture: true });
      host.addEventListener("touchmove", (e) => {
        const t = e.touches[0];
        if (Math.abs(t.clientX - startX) > 8 || Math.abs(t.clientY - startY) > 8) moved = true;
      }, { passive: true, capture: true });
      host.addEventListener("touchend", () => {
        if (moved) { lastTap = 0; return; }
        const now = Date.now();
        if (now - lastTap < 350 && raw.getOption(monaco.editor.EditorOption.readOnly)) { unlock(); lastTap = 0; }
        else lastTap = now;
      }, { passive: true, capture: true });
      raw.onDidBlurEditorWidget(() => setTimeout(() => { if (!raw.hasWidgetFocus()) lock(); }, 150));
      return { lock, unlock };
    };
    const code = setup(editor, $("#editor"), true);
    setup(inputEditor, $("#inputEditor"), false);
    pill.addEventListener("click", () => {
      if (pill.classList.contains("editing")) code.lock(); else code.unlock();
    });
  }

  async function loadStarCount() {
    try {
      const r = await fetch("https://api.github.com/repos/AbdulwaliSaleem/pseudocode-ide", { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) return;
      const d = await r.json();
      if (typeof d.stargazers_count !== "number") return;
      const el = $("#starCount");
      el.querySelector("b").textContent = d.stargazers_count;
      el.hidden = false;
    } catch { /* offline or rate-limited: keep the plain button */ }
  }

  // --------------------------------------------------------------- shortcuts
  function initShortcuts() {
    document.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "Enter") { e.preventDefault(); run(); }
      else if (mod && (e.key === "s" || e.key === "S")) { e.preventDefault(); saveState(); toast("Saved in this browser"); }
      else if (mod && (e.key === "o" || e.key === "O")) { e.preventDefault(); $("#openFile").click(); }
      // Ctrl+N / Ctrl+W work where the browser lets a page have them (for example in an installed app window);
      // most browsers keep them, so Alt+N / Alt+W always work too.
      else if (mod && !e.shiftKey && !e.altKey && (e.key === "n" || e.key === "N")) { e.preventDefault(); newProgram(); }
      else if (mod && !e.shiftKey && !e.altKey && (e.key === "w" || e.key === "W")) { e.preventDefault(); closeTab(activeTab); }
      else if (e.altKey && (e.key === "n" || e.key === "N")) { e.preventDefault(); newProgram(); }
      else if (e.altKey && !mod && (e.key === "w" || e.key === "W")) { e.preventDefault(); closeTab(activeTab); }
      else if (mod && e.shiftKey && (e.key === "v" || e.key === "V") && isMdTab() && !e.target.closest("#inputEditor, #topRight, #bottomRight, .topbar")) {
        e.preventDefault();
        toggleMdPreview();
      }
      else if (e.key === "Escape") { closeMenus(); closeModal(); closeThemes(); }
    });
    if (editor.kind === "monaco") {
      const K = monaco.KeyMod, C = monaco.KeyCode;
      editor.raw.addCommand(K.CtrlCmd | C.Enter, run);
      editor.raw.addCommand(K.CtrlCmd | C.KeyS, () => { saveState(); toast("Saved in this browser"); });
      editor.raw.addCommand(K.Shift | K.Alt | C.KeyF, formatCode);
      editor.raw.addCommand(K.CtrlCmd | K.Shift | C.KeyV, toggleMdPreview);
      editor.raw.addCommand(K.Alt | C.KeyW, () => closeTab(activeTab));
      inputEditor.raw.addCommand(K.CtrlCmd | C.Enter, run);
    }
  }

  // -------------------------------------------------------------- what's new
  // Shown once to returning visitors after an update that adds features (new visitors get the phone tour or
  // simply start). File → What's new opens it again. Small "NEW" labels (data-new) go away once a feature is used.
  // The phone app has the same idea in mobile/src/lib/whatsNew.ts. To announce the next batch, change ID and ITEMS.
  function isNew(k) { const s = store.get("seenNew", []); return !(Array.isArray(s) && s.includes(k)); }
  function seenNew(k) {
    const s = store.get("seenNew", []);
    if (Array.isArray(s) && !s.includes(k)) store.set("seenNew", [...s, k]);
    $$(`[data-new="${k}"]`).forEach((el) => el.remove());
  }
  window.PseudoNew = { isNew, seen: seenNew };
  const WhatsNew = (() => {
    const ID = "2026-12c";
    const ITEMS = [
      { icon: "👤", title: "Edit profile", body: "Add a profile picture and a short bio, and change your name or username. Open the person button, then Edit profile at the bottom.", go: () => Classroom.open("profile") },
      { icon: "🗂️", title: "Close several tabs at once", body: "File → Close several tabs… lets you tick programs and delete them together. Undo brings them back.", go: () => { seenNew("closeMany"); openCloseMany(); } },
      { icon: "👥", title: "See your classmates", body: "In My classes, open Classmates under a class, or tap your teacher's name, to see their profile. Teachers can tap a student's name in any list.", go: () => Classroom.open() },
      { icon: "⚙️", title: "Class settings (teachers)", body: "Open a class and press Class settings to rename it, add a description, make a new join code or archive it. Tasks can now be edited after you set them, or copied to another class.", go: () => Classroom.open() },
      { icon: "✨", title: "Tasks written by AI (teachers)", body: "When you set a class a new task, tap Write it with AI. Pick a topic and size, add your own idea if you like, and the buddy writes the question, starter code, checked tests and a mark scheme.", go: () => Classroom.open() },
      { icon: "📝", title: "Mark an exam (teachers)", body: "Add a school exam's questions and a student's answers, typed or as photos or PDFs. The buddy marks every part, with your mark scheme or its own.", go: () => Classroom.open("exam") },
      { icon: "📱", title: "In the phone app too", body: "The PseudoIDE app now asks whether + makes a pseudocode program or a Markdown note, and shows the same new features.", go: null },
    ];
    const returning = Object.keys(localStorage).some((k) => k.startsWith("pide.") && k !== "pide.whatsNew");
    function open() {
      store.set("whatsNew", ID);
      let m = $("#whatsNewModal");
      if (!m) {
        m = document.createElement("div");
        m.className = "modal"; m.id = "whatsNewModal";
        m.innerHTML = `<div class="modal-card wn-card" role="dialog" aria-modal="true" aria-labelledby="wnTitle">
          <div class="modal-head"><div><div class="modal-title" id="wnTitle">✨ What's new</div><div class="modal-sub">New in PseudoIDE for Cambridge O Level 2210 and IGCSE 0478.</div></div>
          <button class="btn icon" data-close title="Close (Esc)"><svg class="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
          <div class="wn-list">${ITEMS.map((it, i) => `<div class="wn-row"><span class="wn-ico">${it.icon}</span><div><b>${esc(it.title)}</b><p>${esc(it.body)}</p>
            ${it.go ? `<button class="cl-link" data-wn="${i}">Show me →</button>` : ""}</div></div>`).join("")}</div>
          <div class="many-foot"><button class="btn accent" data-close>Got it</button></div></div>`;
        m.addEventListener("click", (e) => {
          const b = e.target.closest("[data-wn]");
          if (b) { m.hidden = true; ITEMS[+b.dataset.wn].go(); return; }
          if (e.target === m || e.target.closest("[data-close]")) m.hidden = true;
        });
        document.body.appendChild(m);
      }
      m.hidden = false;
      const ok = m.querySelector(".btn.accent"); if (ok) ok.focus();
    }
    function maybeShow() {
      if (store.get("whatsNew", "") === ID) return;
      if (!returning) { store.set("whatsNew", ID); return; }
      let tries = 0;
      const wait = () => {
        // Not over the login page, the phone tour or another open window.
        const busy = document.body.classList.contains("gated") || document.querySelector(".tour") || $$(".modal").some((x) => !x.hidden);
        if (!busy) { if (store.get("whatsNew", "") !== ID) open(); return; }
        if (++tries < 120) setTimeout(wait, 1000);
      };
      setTimeout(wait, 1500);
    }
    return { open, maybeShow, ID };
  })();

  // -------------------------------------------------------------------- start
  async function start(m) {
    monaco = m;
    if (monaco) defineLanguage();
    applyTheme();

    const firstVisit = store.get("tabs", null) === null && store.get("code", null) === null;
    WhatsNew.maybeShow();
    $$("[data-new]").forEach((el) => { if (!isNew(el.dataset.new)) el.remove(); });
    const welcome = window.PSEUDO_EXAMPLES[0];
    let savedTabs = store.get("tabs", null);
    if (!Array.isArray(savedTabs) || !savedTabs.length) {
      // first visit, or a browser that used the single-file version
      const oldCode = store.get("code", null);
      savedTabs = [{ name: store.get("name", "main.pseudo"), code: oldCode === null ? welcome.code : oldCode }];
    }
    editor = createEditor($("#editor"), {
      value: "",
      monaco: { glyphMargin: true, lineNumbersMinChars: 3 },
    });
    const startModel = editor.kind === "monaco" ? editor.raw.getModel() : null;
    fileTabs = savedTabs.map((s) => {
      const t = makeTab(String(s.name || "untitled.pseudo"), String(s.code || ""), s.id);
      t.preview = !!s.preview && isMdName(t.name);
      return t;
    });
    inputEditor = createEditor($("#inputEditor"), {
      value: firstVisit ? welcome.input : store.get("input", ""),
      language: "plaintext", small: true, placeholder: "Type input here, one value per line…",
      monaco: {
        fontSize: settings.fontSize - 1, lineHeight: Math.round((settings.fontSize - 1) * 1.65),
        lineNumbersMinChars: 2, glyphMargin: false, folding: false, renderLineHighlight: "none",
        padding: { top: 10, bottom: 10 }, quickSuggestions: false, wordBasedSuggestions: "off",
      },
    });
    initTabs();
    activateTab(fileTabs.find((t) => t.id === store.get("activeTab", null)) || fileTabs[0], false);
    if (startModel) startModel.dispose();

    editor.onChange(() => { markDirty(); scheduleDiagnostics(); clearErrorLine(); });
    inputEditor.onChange(markDirty);
    if (editor.kind === "monaco") {
      editor.raw.onDidChangeCursorPosition((e) => { $("#sbCursor").textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`; });
    }

    initAutoArrow();
    initShortcuts();
    initTouchEditing();
    loadStarCount();
    initSettingsUI();
    applySettings();
    initResizers();
    renderExamples();
    renderReference();
    renderFiles();
    renderTests();
    switchTab("top", "input");
    switchTab("bottom", "output");
    await loadFromHash();
    runDiagnostics();
    initBuddy();
    Dbg.init();
    initFlowchart();
    Exam.init();
    Badges.init();
    Split.init();
    initClassroom();
    initPlan();
    editor.focus();

    // Toolbar wiring
    $("#btnRun").addEventListener("click", run);
    setMView("code");
    $$("#mobileNav [data-mview]").forEach((b) => b.addEventListener("click", () => setMView(b.dataset.mview)));
    $("#btnFormat").addEventListener("click", formatCode);
    $("#btnJs").addEventListener("click", viewJs);
    $("#btnShare").addEventListener("click", share);
    $("#btnClearOut").addEventListener("click", () => { if (!running) clearConsole(); });
    $("#btnCopyOut").addEventListener("click", async () => {
      const text = $$(".out, .in", con).map((n) => n.textContent).join("");
      try { await navigator.clipboard.writeText(text); toast("Output copied"); } catch { toast("Could not copy", "err"); }
    });
    $("#btnClearInput").addEventListener("click", () => { inputEditor.setValue("", true); inputEditor.focus(); });
    $("#btnNewFile").addEventListener("click", newFile);
    $("#btnRunTests").addEventListener("click", runAllTests);
    $("#btnAddTest").addEventListener("click", addTest);
    $("#btnGenTests").addEventListener("click", generateTests);
    $("#btnApproveAll").addEventListener("click", () => {
      const n = tests.filter((t) => t.review).length;
      tests.forEach((t) => { if (t.review && (!results.get(t.id) || results.get(t.id).verdict === "ac")) t.review = false; });
      saveTests();
      renderTests();
      const left = tests.filter((t) => t.review).length;
      toast(left ? `Approved ${n - left}. ${left} with a problem still need fixing` : `Approved ${n} tests`);
    });
    $("#btnClearTests").addEventListener("click", () => {
      if (!tests.length) return;
      const old = tests;
      tests = []; results.clear(); saveTests(); renderTests();
      toast(`Deleted ${old.length} tests`);
    });
    $("#problems").addEventListener("click", () => { if (lastProblems.length) editor.revealLine(lastProblems[0].line, lastProblems[0].col); });
    $("#fileName").addEventListener("input", () => { if ($("#fileName").value.trim()) setTabName(activeTab, $("#fileName").value); });
    $$("[data-tabs] .tab").forEach((t) => t.addEventListener("click", () => switchTab(t.closest("[data-tabs]").dataset.tabs, t.dataset.tab)));
    $$(".dropdown [data-action]").forEach((b) => b.addEventListener("click", () => {
      closeMenus();
      const a = b.dataset.action;
      if (a === "new") newProgram();
      else if (a === "open") $("#openFile").click();
      else if (a === "close") closeTab(activeTab);
      else if (a === "closemany") { seenNew("closeMany"); openCloseMany(); }
      else if (a === "whatsnew") WhatsNew.open();
      else if (a === "mdpreview") toggleMdPreview();
      else if (a === "download") download(isMdTab() ? activeTab.name : activeTab.name.replace(/\.pseudo$/, "") + ".txt", editor.getValue());
      else if (a === "share") share();
      else if (a === "viewjs") viewJs();
      else if (a === "flowchart") openFlowchart();
      else if (a === "exam") $("#btnExam").click();
      else if (a === "badges") Badges.open();
      else if (a === "split") Split.toggle();
      else if (a === "classroom") Classroom.open();
      else if (a === "format") { showOnMobile("code"); formatCode(); }
    }));
    $("#openFile").addEventListener("change", async (e) => {
      const list = [...e.target.files];
      if (!list.length) return;
      for (const f of list) openTab(f.name.replace(/\.(txt|pse|psc)$/i, ".pseudo"), (await f.text()).replace(/\r\n/g, "\n"));
      showOnMobile("code");
      toast(list.length > 1 ? `Opened ${list.length} files in new tabs` : `Opened ${list[0].name}`);
      e.target.value = "";
    });
    $("#uploadFile").addEventListener("change", async (e) => {
      for (const f of e.target.files) files[f.name] = (await f.text()).replace(/\r\n/g, "\n");
      saveFiles(); renderFiles();
      toast(`Uploaded ${e.target.files.length} file${e.target.files.length > 1 ? "s" : ""}`);
      e.target.value = "";
    });
    window.addEventListener("beforeunload", saveState);
  }

  window.App = { start };
})();
