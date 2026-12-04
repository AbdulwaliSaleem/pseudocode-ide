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
  dreamy: "a dreamy, softly glowing aurora jellyfish; gentle and a little poetic",
  retro: "a retro floppy disk from an old computer; you start with '> ' and write your opening sentence in CAPITALS like an old terminal",
  regal: "a proud but kind golden dragon who guards a hoard; regal and encouraging",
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
    "- If asked for past papers, say the buddy can list links: the student can type \"past papers 2210\" or \"past papers 0478 2023\".",
    "- Put code in ``` fences. Use `backticks` for keywords and variable names. Use **bold** sparingly. No headings, no tables.",
    "- If the student's code has a bug, point to the line and explain why, then give a hint. Do not rewrite their whole program or solve a whole exam question for them; guide them to do it.",
    "- If asked about something unrelated to programming or Computer Science, say briefly that you only help with pseudocode and CS.",
  ].join("\n");
}

const TOPICS = {
  totalling: "totalling and counting",
  validation: "input validation (range, length, type and presence checks)",
  arrays: "one-dimensional arrays",
  arrays2d: "two-dimensional arrays",
  strings: "string handling (LENGTH, SUBSTRING, UCASE, LCASE)",
  search: "linear search",
  sort: "bubble sort",
  subroutines: "procedures and functions with parameters",
  files: "file handling (OPENFILE, READFILE, WRITEFILE, CLOSEFILE)",
  maxmin: "finding the maximum, minimum and average",
  selection: "selection with IF and CASE",
  loops: "count-controlled, pre-condition and post-condition loops",
  mixed: "a mixed scenario like the last question of Paper 2",
};

const TASK_RULES = [
  "Return ONLY a JSON object with these fields:",
  '{ "title": short title, "marks": number, "question": the question for the student in Markdown (scenario, then numbered requirements; no answer in it),',
  '  "starter": Cambridge pseudocode starter code: DECLARE lines and // comments that outline the steps, but NOT the solution,',
  '  "solution": a complete, correct model answer in Cambridge 2210/0478 pseudocode,',
  '  "tests": 4 to 6 objects { "name": what the test checks, "input": the INPUT values, one per line, "expected": the exact OUTPUT of the model answer for that input } }',
  "Rules for the pseudocode (the IDE runs it, so it must be exact):",
  "- Use ← for assignment, DECLARE name : TYPE, ARRAY[1:n] OF TYPE, IF … THEN … ELSE … ENDIF, CASE OF … ENDCASE, FOR … TO … NEXT var, WHILE … DO … ENDWHILE, REPEAT … UNTIL, PROCEDURE/ENDPROCEDURE, FUNCTION … RETURNS type … ENDFUNCTION, CALL, INPUT, OUTPUT (comma-separated items), // comments.",
  "- The program must get ALL its data through INPUT (for example, first INPUT how many items there are), so it can be tested with the test inputs. Do not use RANDOM. Do not rely on files unless the topic is file handling, and then the program must create the file itself first.",
  "- Each OUTPUT is one line. The tests' expected text must be exactly what the model answer outputs, line by line, including prompts if the model answer outputs prompts. Prefer no prompt messages so outputs are simple.",
  "- Include tests for normal data, boundary data and (where it fits) invalid or extreme data.",
].join("\n");

function practicePrompt(body) {
  const topic = TOPICS[body.topic] || TOPICS.mixed;
  const long = body.size === "long";
  return [
    "You write ORIGINAL practice questions in the style of Cambridge O Level Computer Science 2210 and IGCSE Computer Science 0478 Paper 2 (algorithms, design and problem-solving).",
    "Never copy a real past paper question; invent a fresh scenario.",
    long
      ? `Write a 15-mark scenario question (like the final question of Paper 2) about ${topic}. Several requirements, a realistic context, and a model answer of about 25 to 45 lines.`
      : `Write a short question worth 4 to 6 marks about ${topic}. One clear task, and a model answer of about 8 to 20 lines.`,
    TASK_RULES,
    'ALSO include "markScheme": a list of marking points like a Cambridge mark scheme, each { "point": what earns the mark, "marks": 1 }.',
    `The marks in the mark scheme must add up to "marks" (${long ? "15" : "the question's mark total"}). For the 15-mark question, cover: input and validation, the main processing (loops, totals, arrays), correct use of selection, outputs with suitable messages, and good practice (meaningful names, comments).`,
    body.exam ? 'In exam mode "starter" must only contain a comment line saying where to write the answer, with no outline of the steps.' : "",
  ].join("\n");
}

function markPrompt() {
  return [
    "You are an experienced Cambridge O Level Computer Science 2210 / IGCSE 0478 examiner marking a student's pseudocode answer.",
    "Mark strictly but fairly against the mark scheme. Award a marking point only if the student's code clearly does it; accept any correct method, and do not penalise small syntax slips that do not change the logic.",
    "You also get the results of running the student's program on hidden tests; use them as evidence about correctness.",
    'Return ONLY JSON: { "score": number, "outOf": number, "points": [ { "point": the marking point, "marks": marks available, "awarded": marks given, "comment": one short sentence } ], "summary": two or three sentences of overall feedback, "improve": a list of up to three specific things to improve }.',
    "Speak to the student directly and kindly. Do not rewrite their whole program.",
  ].join("\n");
}

function convertPrompt() {
  return [
    "A student has given you an exam question they already have (as text, or as a photo or PDF page). It may be from a Cambridge O Level 2210 or IGCSE 0478 paper.",
    "Turn the programming / pseudocode part of it into a practice task the student can work on in a pseudocode IDE.",
    "Copy the question wording faithfully into \"question\" (tidy it into Markdown). If there are several questions, use the one that asks for an algorithm or program. If no algorithm or program is asked for, set \"question\" to a short note saying so, and leave the other fields empty.",
    "If the question says some data is already stored (for example arrays already filled), adapt it so the program first INPUTs that data, and say so in a short note at the end of \"question\".",
    TASK_RULES,
    'ALSO include "markScheme": a list of marking points, each { "point": what earns the mark, "marks": number }, adding up to "marks".',
    'If the student also gave the official mark scheme, take the marking points for THIS question from it, faithfully and in order (keep the examiner wording, one entry per marking point; if it says "max N", keep the total at N by noting it in the last point), set "marks" to that total, and set "msOfficial": true.',
    'If no mark scheme was given, write one in the Cambridge style and set "msOfficial": false.',
  ].join("\n");
}

async function callGemini(key, payload, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("Gemini error", r.status, data && data.error && data.error.message);
      return null;
    }
    const cand = data.candidates && data.candidates[0];
    const text = cand && cand.content && Array.isArray(cand.content.parts)
      ? cand.content.parts.map((p) => p.text || "").join("").trim() : "";
    return text || null;
  } catch (e) {
    console.error("Gemini request failed", e && e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseTask(text) {
  if (!text) return null;
  let j;
  try { j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return null; }
  if (!j || typeof j !== "object" || typeof j.question !== "string") return null;
  const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  return {
    title: str(j.title, 120) || "Practice question",
    marks: Number(j.marks) || null,
    question: str(j.question, 12000),
    starter: str(j.starter, 8000),
    solution: str(j.solution, 12000),
    markScheme: (Array.isArray(j.markScheme) ? j.markScheme : []).slice(0, 30).map((m) => ({ point: str(m && m.point, 500), marks: Number(m && m.marks) || 1 })).filter((m) => m.point),
    msOfficial: j.msOfficial === true,
    tests: (Array.isArray(j.tests) ? j.tests : []).slice(0, 8).map((t, i) => ({
      name: str(t && t.name, 80) || `Test ${i + 1}`,
      input: Array.isArray(t && t.input) ? t.input.join("\n") : String((t && t.input) ?? ""),
      expected: Array.isArray(t && t.expected) ? t.expected.join("\n") : String((t && t.expected) ?? ""),
    })),
  };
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
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Bad request" });

  // ---- A: an original practice question on a topic
  // ---- B: turn a question the student already has into a practice task
  // ---- Exam marking against the mark scheme
  if (body.mode === "mark") {
    const scheme = Array.isArray(body.markScheme) ? body.markScheme.slice(0, 30).map((m) => ({ point: clip(m && m.point, 500), marks: Number(m && m.marks) || 1 })) : [];
    if (!scheme.length) return res.status(400).json({ error: "Missing mark scheme" });
    const outOf = scheme.reduce((a, m) => a + m.marks, 0);
    const prompt = [
      `Question:\n${clip(body.question, 8000)}`,
      `Mark scheme (total ${outOf}):\n${scheme.map((m, i) => `${i + 1}. [${m.marks}] ${m.point}`).join("\n")}`,
      `Student's answer:\n\`\`\`\n${clip(body.code, 8000)}\n\`\`\``,
      `Hidden test results:\n${clip(body.tests, 3000) || "(not run)"}`,
    ].join("\n\n");
    const out = await callGemini(key, {
      systemInstruction: { parts: [{ text: markPrompt() }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 4000, temperature: 0.2, responseMimeType: "application/json" },
    }, 55000);
    let j = null;
    try { j = JSON.parse(String(out || "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { j = null; }
    if (!j || !Array.isArray(j.points)) return res.status(502).json({ error: "The AI could not mark this time. Try again." });
    const points = j.points.slice(0, 30).map((p, i) => ({
      point: clip(p && p.point, 500) || (scheme[i] && scheme[i].point) || "",
      marks: Number(p && p.marks) || (scheme[i] && scheme[i].marks) || 1,
      awarded: Math.max(0, Number(p && p.awarded) || 0),
      comment: clip(p && p.comment, 300),
    }));
    const score = Math.min(outOf, points.reduce((a, p) => a + Math.min(p.awarded, p.marks), 0));
    return res.status(200).json({ result: { score, outOf, points, summary: clip(j.summary, 1200), improve: (Array.isArray(j.improve) ? j.improve : []).slice(0, 3).map((x) => clip(x, 300)) } });
  }

  if (body.mode === "practice" || body.mode === "convert") {
    const parts = [];
    if (body.mode === "practice") parts.push({ text: "Write the practice question now." });
    else {
      const text = clip(body.text, 10000);
      const file = body.file && typeof body.file === "object" ? body.file : null;
      const okMime = file && /^(image\/(png|jpeg|webp|heic|heif)|application\/pdf)$/.test(file.mime || "");
      if (file && (!okMime || typeof file.data !== "string" || file.data.length > 4_000_000)) return res.status(400).json({ error: "Use a PNG, JPEG or PDF under 3 MB" });
      if (!text.trim() && !file) return res.status(400).json({ error: "Paste a question or add a photo" });
      const msText = clip(body.msText, 10000);
      const msFile = body.msFile && typeof body.msFile === "object" ? body.msFile : null;
      const msOk = msFile && /^(image\/(png|jpeg|webp|heic|heif)|application\/pdf)$/.test(msFile.mime || "");
      if (msFile && (!msOk || typeof msFile.data !== "string" || msFile.data.length + (file ? file.data.length : 0) > 4_000_000)) return res.status(400).json({ error: "Keep the question and mark scheme files under 3 MB together" });
      if (file) parts.push({ inline_data: { mime_type: file.mime, data: file.data } });
      parts.push({ text: text.trim() ? "Here is the question:\n" + text : "The question is in the attached file." });
      if (msFile) parts.push({ text: "The official mark scheme is in the next file." }, { inline_data: { mime_type: msFile.mime, data: msFile.data } });
      if (msText.trim()) parts.push({ text: "Here is the official mark scheme:\n" + msText });
    }
    const out = await callGemini(key, {
      systemInstruction: { parts: [{ text: body.mode === "practice" ? practicePrompt(body) : convertPrompt() }] },
      contents: [{ role: "user", parts }],
      generationConfig: { maxOutputTokens: 6000, temperature: body.mode === "practice" ? 0.9 : 0.2, responseMimeType: "application/json" },
    }, 55000);
    const task = parseTask(out);
    if (!task) return res.status(502).json({ error: "The AI could not make a question this time. Try again." });
    return res.status(200).json({ task });
  }

  // ---- Chat answers
  if (typeof body.question !== "string" || !body.question.trim()) return res.status(400).json({ error: "Missing question" });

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

  const text = await callGemini(key, {
    systemInstruction: { parts: [{ text: systemPrompt(body.persona) }] },
    contents,
    generationConfig: { maxOutputTokens: 700, temperature: 0.6 },
  }, 20000);
  if (!text) return res.status(502).json({ error: "The AI service did not answer" });
  return res.status(200).json({ answer: text });
};

