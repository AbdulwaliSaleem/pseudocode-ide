/* Turns a parsed pseudocode program into a flowchart (SVG), using the
   symbols from the Cambridge 2210 / 0478 syllabus: terminator, process,
   input/output, decision and subroutine. */
(function () {
  "use strict";

  const GAP = 28, NODE_H = 38, PAD = 22, MAX_CHARS = 46;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  let ctx = null;
  function textW(s) {
    if (!ctx) { ctx = document.createElement("canvas").getContext("2d"); ctx.font = "13px 'JetBrains Mono', ui-monospace, Consolas, monospace"; }
    return Math.ceil(ctx.measureText(s).width);
  }
  const clip = (s) => (s.length > MAX_CHARS ? s.slice(0, MAX_CHARS - 1) + "…" : s);

  // ---------------------------------------------------------------- expressions back to text
  const PREC = { OR: 1, AND: 2, "=": 3, "<>": 3, "<": 3, ">": 3, "<=": 3, ">=": 3, "+": 4, "-": 4, "&": 4, "*": 5, "/": 5, DIV: 5, MOD: 5, "^": 6 };
  const SHOW_OP = { "<=": "≤", ">=": "≥", "<>": "≠" };
  function ex(e, parent) {
    if (!e) return "";
    switch (e.k) {
      case "num": return String(e.v);
      case "str": return JSON.stringify(e.v);
      case "bool": return e.v ? "TRUE" : "FALSE";
      case "var": return e.name;
      case "index": return `${e.name}[${e.idx.map((i) => ex(i)).join(", ")}]`;
      case "call": return `${e.name}(${(e.args || []).map((a) => ex(a)).join(", ")})`;
      case "un": return e.op === "NEG" ? `-${ex(e.e, 9)}` : `NOT ${ex(e.e, 9)}`;
      case "bin": {
        const p = PREC[e.op] || 3;
        const s = `${ex(e.l, p)} ${SHOW_OP[e.op] || e.op} ${ex(e.r, p + 0.5)}`;
        return parent !== undefined && p < parent ? `(${s})` : s;
      }
    }
    return "?";
  }
  const target = (t) => (t.idx ? `${t.name}[${t.idx.map((i) => ex(i)).join(", ")}]` : t.name);

  // ---------------------------------------------------------------- blocks
  // A block has a width w, height h and the x of its centre line (ax). draw(x, y)
  // returns SVG with the block's top-left corner at (x, y); it is entered at
  // (x + ax, y) and left at (x + ax, y + h).
  const EMPTY = { w: 24, h: 0, ax: 12, draw: () => "" };
  const line = (pts, arrow) => `<polyline class="fc-line" points="${pts.map((p) => p.join(",")).join(" ")}"${arrow ? ' marker-end="url(#fcArrow)"' : ""}/>`;
  const label = (x, y, t, anchor) => `<text class="fc-label" x="${x}" y="${y}" text-anchor="${anchor || "middle"}">${t}</text>`;

  function node(shape, text, ln) {
    const t = clip(text);
    const tw = textW(t);
    let w = tw + PAD * 2, h = NODE_H;
    if (shape === "io") w += 28;
    if (shape === "sub") w += 20;
    if (shape === "term") w = Math.max(w, 90);
    if (shape === "dec") { w = Math.max(120, tw * 1.35 + 50); h = Math.max(58, Math.min(90, w * 0.32)); }
    w = Math.max(w, 70);
    return {
      w, h, ax: w / 2, isDec: shape === "dec",
      draw(x, y) {
        let body;
        if (shape === "term") body = `<rect class="fc-shape fc-term" x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`;
        else if (shape === "io") body = `<polygon class="fc-shape fc-io" points="${x + 14},${y} ${x + w},${y} ${x + w - 14},${y + h} ${x},${y + h}"/>`;
        else if (shape === "dec") body = `<polygon class="fc-shape fc-dec" points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}"/>`;
        else if (shape === "sub") body = `<rect class="fc-shape fc-sub" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/><line class="fc-shape-line" x1="${x + 9}" y1="${y}" x2="${x + 9}" y2="${y + h}"/><line class="fc-shape-line" x1="${x + w - 9}" y1="${y}" x2="${x + w - 9}" y2="${y + h}"/>`;
        else body = `<rect class="fc-shape fc-proc" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`;
        return `<g class="fc-node"${ln ? ` data-line="${ln}"` : ""}><title>${esc(text)}${ln ? ` (line ${ln})` : ""}</title>${body}<text class="fc-text" x="${x + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle">${esc(t)}</text></g>`;
      },
    };
  }

  function seq(blocks) {
    blocks = blocks.filter(Boolean);
    if (!blocks.length) return EMPTY;
    const L = Math.max(...blocks.map((b) => b.ax)), Rt = Math.max(...blocks.map((b) => b.w - b.ax));
    const h = blocks.reduce((a, b) => a + b.h, 0) + GAP * (blocks.length - 1);
    return {
      w: L + Rt, h, ax: L,
      draw(x, y) {
        let out = "", cy = y;
        blocks.forEach((b, i) => {
          if (i) { out += line([[x + L, cy - GAP], [x + L, cy]], b.h > 0); }
          out += b.draw(x + L - b.ax, cy);
          cy += b.h + GAP;
        });
        return out;
      },
    };
  }

  function ifBlock(condText, ln, T, E) {
    const D = node("dec", condText, ln);
    const need = D.w / 2 + 18;
    const span = (T.w - T.ax) + E.ax;
    const HG = Math.max(36, 2 * need - span);
    const lx = T.ax, rx = T.w + HG + E.ax, ax = (lx + rx) / 2;
    const w = T.w + HG + E.w, hb = Math.max(T.h, E.h), h = D.h + GAP + hb + GAP / 2;
    return {
      w, h, ax,
      draw(x, y) {
        const dy = y + D.h / 2, by = y + D.h + GAP, my = y + h;
        let out = D.draw(x + ax - D.w / 2, y);
        out += line([[x + ax - D.w / 2, dy], [x + lx, dy], [x + lx, by]], T.h > 0) + label(x + ax - D.w / 2 - 6, dy - 6, "Yes", "end");
        out += line([[x + ax + D.w / 2, dy], [x + rx, dy], [x + rx, by]], E.h > 0) + label(x + ax + D.w / 2 + 6, dy - 6, "No", "start");
        out += T.draw(x, by) + E.draw(x + T.w + HG, by);
        out += line([[x + lx, by + T.h], [x + lx, my], [x + rx, my], [x + rx, by + E.h]]);
        return out;
      },
    };
  }

  function whileBlock(condText, ln, B, yesDown) {
    // yesDown: the body runs while the condition is true (WHILE and FOR).
    const D = node("dec", condText, ln);
    const L = Math.max(D.w / 2, B.ax) + 26, Rt = Math.max(D.w / 2, B.w - B.ax) + 26;
    const h = D.h + GAP + B.h + GAP;
    return {
      w: L + Rt, h, ax: L,
      draw(x, y) {
        const cx = x + L, by = y + D.h + GAP, ly = by + B.h + GAP / 2;
        let out = D.draw(cx - D.w / 2, y);
        out += line([[cx, y + D.h], [cx, by]], B.h > 0) + label(cx + 6, y + D.h + 14, yesDown ? "Yes" : "No", "start");
        out += B.draw(cx - B.ax, by);
        out += line([[cx, by + B.h], [cx, ly], [x + 8, ly], [x + 8, y - GAP / 2], [cx, y - GAP / 2]], true);
        out += line([[cx + D.w / 2, y + D.h / 2], [x + L + Rt - 8, y + D.h / 2], [x + L + Rt - 8, y + h], [cx, y + h]]) + label(cx + D.w / 2 + 6, y + D.h / 2 - 6, yesDown ? "No" : "Yes", "start");
        return out;
      },
    };
  }

  function repeatBlock(condText, ln, B) {
    const D = node("dec", condText, ln);
    const L = Math.max(D.w / 2, B.ax) + 26, Rt = Math.max(D.w / 2, B.w - B.ax);
    const h = B.h + GAP + D.h;
    return {
      w: L + Rt, h, ax: L,
      draw(x, y) {
        const cx = x + L, dy = y + B.h + GAP;
        let out = B.draw(cx - B.ax, y);
        if (B.h > 0) out += line([[cx, y + B.h], [cx, dy]], true);
        out += D.draw(cx - D.w / 2, dy);
        out += line([[cx - D.w / 2, dy + D.h / 2], [x + 8, dy + D.h / 2], [x + 8, y - GAP / 2], [cx, y - GAP / 2]], true) + label(cx - D.w / 2 - 6, dy + D.h / 2 - 6, "No", "end");
        out += label(cx + 6, dy + D.h + 14, "Yes", "start");
        return out;
      },
    };
  }

  // ---------------------------------------------------------------- statements
  function stmts(list) { return seq(list.map(stmt)); }
  function stmt(s) {
    switch (s.k) {
      case "declare": return null;
      case "const": return node("proc", `${s.nameTok.value} ← ${ex(s.value)}`, s.line);
      case "assign": return node("proc", `${target(s.target)} ← ${ex(s.value)}`, s.line);
      case "input": {
        const parts = [];
        if (s.prompt !== null && s.prompt !== undefined) parts.push(node("io", `OUTPUT ${JSON.stringify(s.prompt)}`, s.line));
        parts.push(node("io", `INPUT ${s.targets.map(target).join(", ")}`, s.line));
        return seq(parts);
      }
      case "output": return node("io", `OUTPUT ${s.items.map((i) => ex(i)).join(", ")}`, s.line);
      case "if": return ifBlock(`${ex(s.cond)}?`, s.line, stmts(s.then), s.else && s.else.length ? stmts(s.else) : EMPTY);
      case "case": {
        const subj = ex(s.subject);
        const build = (i) => {
          if (i >= s.clauses.length) return s.otherwise ? stmts(s.otherwise) : EMPTY;
          const c = s.clauses[i];
          const cond = c.labels.map((l) => (l.hi ? `${ex(l.lo)} ≤ ${subj} ≤ ${ex(l.hi)}` : `${subj} = ${ex(l.lo)}`)).join(" OR ");
          return ifBlock(`${cond}?`, c.line || s.line, stmts(c.body), build(i + 1));
        };
        return build(0);
      }
      case "for": {
        const v = s.varTok.value;
        const step = s.step ? ex(s.step) : "1";
        const down = s.step && /^-/.test(step);
        return seq([
          node("proc", `${v} ← ${ex(s.start)}`, s.line),
          whileBlock(`${v} ${down ? "≥" : "≤"} ${ex(s.end)}?`, s.line, seq([stmts(s.body), node("proc", `${v} ← ${v} ${down ? "- " + step.replace(/^-/, "") : "+ " + step}`, s.line)]), true),
        ]);
      }
      case "while": return whileBlock(`${ex(s.cond)}?`, s.line, stmts(s.body), true);
      case "repeat": return repeatBlock(`${ex(s.cond)}?`, s.untilLine, stmts(s.body));
      case "call": return node("sub", `${s.call.name}(${(s.call.args || []).map((a) => ex(a)).join(", ")})`, s.line);
      case "return": return node("proc", s.value ? `RETURN ${ex(s.value)}` : "RETURN", s.line);
      case "openfile": return node("proc", `OPEN ${ex(s.file)} FOR ${s.mode}`, s.line);
      case "readfile": return node("io", `READ ${ex(s.file)} → ${target(s.target)}`, s.line);
      case "writefile": return node("io", `WRITE ${ex(s.value)} → ${ex(s.file)}`, s.line);
      case "closefile": return node("proc", `CLOSE ${ex(s.file)}`, s.line);
      case "sub": return null;
    }
    return null;
  }

  function chart(title, startText, endText, body, ln, endLine) {
    const B = seq([node("term", startText, ln), stmts(body), node("term", endText, endLine)]);
    return { title, B };
  }

  // Builds the whole flowchart: the main program first, then each procedure and function.
  function build(ast) {
    const subs = ast.body.filter((s) => s.k === "sub");
    const main = ast.body.filter((s) => s.k !== "sub");
    const charts = [];
    if (main.length || !subs.length) charts.push(chart("Main program", "START", "STOP", main, 0, 0));
    for (const s of subs) {
      const params = s.params.map((p) => p.name).join(", ");
      const head = `${s.kind} ${s.name}${s.params.length ? `(${params})` : ""}`;
      charts.push(chart(`${s.kind === "FUNCTION" ? "Function" : "Procedure"} ${s.name}`, head, s.kind === "FUNCTION" ? "END FUNCTION" : "RETURN", s.body, s.line, s.endLine));
    }
    const M = 30, TITLE = 34, COLGAP = 70;
    let x = M, H = 0, parts = "";
    for (const c of charts) {
      const w = Math.max(c.B.w, textW(c.title) + 10);
      parts += `<text class="fc-title" x="${x + w / 2}" y="${M + 14}" text-anchor="middle">${esc(c.title)}</text>`;
      parts += c.B.draw(x + (w - c.B.w) / 2, M + TITLE);
      x += w + COLGAP;
      H = Math.max(H, c.B.h);
    }
    const W = x - COLGAP + M, Ht = H + M * 2 + TITLE;
    return {
      width: W, height: Ht,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" class="fc-svg" width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}">
<defs><marker id="fcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="fc-arrowhead"/></marker></defs>
${parts}</svg>`,
    };
  }

  window.Flowchart = { build, exprText: ex };
})();
