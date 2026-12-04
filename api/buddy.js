// Vercel serverless function: answers buddy questions with Google Gemini.
// The key is read from the GEMINI_API_KEY environment variable and never reaches the browser.
// GET  /api/buddy  -> { ai: true|false }   (lets the page know whether AI answers are switched on)
// POST /api/buddy  -> { answer: "..." }

const MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
const LIMIT = 20;                 // requests per visitor…
const WINDOW_MS = 10 * 60 * 1000; // …in each 10 minutes
const hits = new Map();           // best effort: each server instance keeps its own count

const STYLES = {
  wise: "calm and wise, like a night owl; you sometimes say 'Hoo'",
  cheerful: "bright, cheerful and encouraging, like the morning sun",
  formal: "formal and steady, like a marble chess rook; you use chess metaphors now and then",
  noble: "a noble, chivalrous knight; brave and encouraging",
  cozy: "a cozy, clever woodland fox; warm and a little playful",
  bubbly: "a bubbly octopus from the deep sea; you sometimes say 'Blub!'",
  robotic: "a synthwave robot; you write your opening sentence in CAPITALS like a robot, the rest normally",
  chill: "a relaxed, chill penguin; short and laid-back",
  fiery: "an energetic fire sprite; enthusiastic and quick",
  gentle: "a gentle, kind cat; patient and reassuring",
  scholarly: "an old-fashioned ink-drop scholar; polite and a little formal",
  growing: "a little sprout; you like growth metaphors",
  direct: "very direct and brief; no small talk",
};

const clip = (s, n) => String(s == null ? "" : s).slice(0, n);

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= LIMIT) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

function systemPrompt(p) {
  const name = clip(p && p.name, 40) || "Buddy";
  const role = clip(p && p.role, 40) || "helper";
  const style = STYLES[p && p.style] || "friendly and encouraging";
  return [
    `You are ${name}, the ${role}: a compiler buddy inside PseudoIDE, a web IDE for Cambridge O Level Computer Science (2210) and IGCSE Computer Science (0478) pseudocode.`,
    `Personality: ${style}. Keep the personality light; the help itself must be clear.`,
    "You help students aged 14 to 16 learn. Rules:",
    "- Use Cambridge 2210/0478 pseudocode only: DECLARE x : INTEGER, ← for assignment, IF … THEN … ELSE … ENDIF, CASE OF … OTHERWISE … ENDCASE, FOR … TO … STEP … NEXT, WHILE … DO … ENDWHILE, REPEAT … UNTIL, PROCEDURE/ENDPROCEDURE, FUNCTION … RETURNS … /ENDFUNCTION, CALL, INPUT, OUTPUT, ARRAY[1:n] OF type, OPENFILE/READFILE/WRITEFILE/CLOSEFILE, and built-ins such as LENGTH, SUBSTRING, UCASE, LCASE, ROUND, RANDOM, DIV, MOD.",
    "- Keep answers short: at most about 120 words plus one small code example.",
    "- Put code in ``` fences. Use `backticks` for keywords and variable names. Use **bold** sparingly. No headings, no tables.",
    "- If the student's code has a bug, point to the line and explain why, then give a hint. Do not rewrite their whole program or solve a whole exam question for them; guide them to do it.",
    "- If asked about something unrelated to programming or Computer Science, say briefly that you only help with pseudocode and CS.",
  ].join("\n");
}

module.exports = async function handler(req, res) {
  const key = process.env.GEMINI_API_KEY;
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") return res.status(200).json({ ai: !!key });
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!key) return res.status(503).json({ error: "AI answers are not switched on" });

  // Only answer requests coming from this site.
  const origin = req.headers.origin;
  if (origin) {
    try { if (new URL(origin).host !== req.headers.host) return res.status(403).json({ error: "Forbidden" }); }
    catch { return res.status(403).json({ error: "Forbidden" }); }
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) return res.status(429).json({ error: "Too many questions. Wait a few minutes and try again." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body.question !== "string" || !body.question.trim()) return res.status(400).json({ error: "Missing question" });

  const question = clip(body.question, 600);
  const code = clip(body.code, 6000);
  const error = body.error && typeof body.error === "object"
    ? `${clip(body.error.message, 300)}${body.error.line ? ` (line ${Number(body.error.line) || "?"})` : ""}` : "";
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  const contents = [];
  for (const m of history) {
    if (!m || typeof m.text !== "string") continue;
    const role = m.who === "user" ? "user" : "model";
    const text = clip(m.text, 1200);
    if (contents.length && contents[contents.length - 1].role === role) contents[contents.length - 1].parts[0].text += "\n" + text;
    else contents.push({ role, parts: [{ text }] });
  }
  while (contents.length && contents[0].role !== "user") contents.shift();
  if (contents.length && contents[contents.length - 1].role === "user") contents.pop();

  let ctx = "";
  if (code.trim()) ctx += `The student's current code (line numbers added):\n\`\`\`\n${code.split("\n").map((l, i) => `${i + 1}  ${l}`).join("\n")}\n\`\`\`\n`;
  if (error) ctx += `The last run ended with this error: ${error}\n`;
  contents.push({ role: "user", parts: [{ text: (ctx ? ctx + "\n" : "") + "Question: " + question }] });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt(body.persona) }] },
        contents,
        generationConfig: { maxOutputTokens: 700, temperature: 0.6 },
      }),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("Gemini error", r.status, data && data.error && data.error.message);
      return res.status(502).json({ error: "The AI service did not answer" });
    }
    const cand = data.candidates && data.candidates[0];
    const text = cand && cand.content && Array.isArray(cand.content.parts)
      ? cand.content.parts.map((p) => p.text || "").join("").trim() : "";
    if (!text) return res.status(502).json({ error: "Empty answer" });
    return res.status(200).json({ answer: text });
  } catch (e) {
    console.error("Gemini request failed", e && e.message);
    return res.status(502).json({ error: "The AI service did not answer" });
  } finally {
    clearTimeout(timer);
  }
};
