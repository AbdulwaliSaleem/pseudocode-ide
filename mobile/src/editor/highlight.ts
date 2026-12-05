/**
 * Syntax colouring for the phone editor. Same token groups as the website's Monaco setup
 * (js/app.js: IO_WORDS, OP_WORDS, CONST_WORDS, TYPE_WORDS, CTRL_WORDS, BUILTIN_NAMES), so colours match the site.
 * Pure functions, no React: tested by scripts/test-editor.js.
 */
import { BUILTINS, KEYWORDS, TYPES } from '../engine/generated/language';
import type { TokenKind } from '../theme/colors';

export type Token = { text: string; kind: TokenKind };

const IO = new Set(['INPUT', 'OUTPUT', 'PRINT', 'OPENFILE', 'READFILE', 'WRITEFILE', 'CLOSEFILE', 'READ', 'WRITE', 'APPEND', 'CALL', 'RETURN']);
const OPS = new Set(['AND', 'OR', 'NOT', 'DIV', 'MOD']);
const CONSTS = new Set(['TRUE', 'FALSE']);
const TYPE_SET = new Set([...TYPES, 'ARRAY']);
const KW = new Set(KEYWORDS);
const FN = new Set(BUILTINS);

// Order matters: comments and strings first so their contents aren't coloured as code.
const RULES: [RegExp, TokenKind | 'word'][] = [
  [/^\/\/.*/, 'com'],
  [/^"[^"]*"?/, 'str'],
  [/^[“][^”]*[”]?/, 'str'],
  [/^'[^']*'?/, 'str'],
  [/^\d+\.\d+|^\d+/, 'num'],
  [/^[A-Za-z_]\w*/, 'word'],
  [/^(←|<-|:=)/, 'as'],
  [/^(<>|<=|>=|[=<>+\-*/^&≤≥≠])/, 'op'],
  [/^[()[\],:]/, 'delim'],
  [/^\s+/, 'id'],
];

function wordKind(w: string): TokenKind {
  if (IO.has(w)) return 'io';
  if (OPS.has(w)) return 'op';
  if (CONSTS.has(w)) return 'num';
  if (TYPE_SET.has(w)) return 'ty';
  if (KW.has(w)) return 'kw';
  if (FN.has(w)) return 'fn';
  return 'id';
}

/** Splits one line into coloured tokens. Joining the tokens' text gives back the line exactly. */
export function tokenizeLine(line: string): Token[] {
  const out: Token[] = [];
  let rest = line;
  while (rest.length) {
    let matched = false;
    for (const [re, kind] of RULES) {
      const m = re.exec(rest);
      if (!m || !m[0]) continue;
      const text = m[0];
      push(out, text, kind === 'word' ? wordKind(text) : kind);
      rest = rest.slice(text.length);
      matched = true;
      break;
    }
    if (!matched) { push(out, rest[0], 'id'); rest = rest.slice(1); }
  }
  return out;
}

// Merge neighbours of the same kind: fewer <Text> nodes, faster rendering.
function push(out: Token[], text: string, kind: TokenKind) {
  const last = out[out.length - 1];
  if (last && last.kind === kind) last.text += text;
  else out.push({ text, kind });
}

/** Tokenizes a whole program, one token list per line. */
export function tokenize(code: string): Token[][] {
  return code.split('\n').map(tokenizeLine);
}
