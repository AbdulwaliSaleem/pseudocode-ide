// Vercel serverless function: answers buddy questions with Google Gemini.
// The key is read from the GEMINI_API_KEY environment variable and never reaches the browser.
// GET  /api/buddy  -> { ai: true|false }   (lets the page know whether AI answers are switched on)
// POST /api/buddy  -> { answer: "..." }
// When the free plan is switched on (MONETIZATION_ENABLED=1) a POST needs "Authorization: Bearer <Supabase token>",
// and answers 402 { error, limit } when today's free uses and ad credits are used up.

const billing = require("./_lib/billing.js");

const MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
// Marking a whole school exam (mode "exam") needs careful reading of photos and handwriting, so it uses a
// stronger model by default and falls back to MODEL if that one fails.
const EXAM_MODEL = process.env.GEMINI_EXAM_MODEL || "gemini-flash-latest";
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
    // A teacher setting a class task can describe what they want (Classroom → New task → Write it with AI).
    clip(body.brief, 500).trim() ? `The teacher setting this as a class task asked for: "${clip(body.brief, 500).trim()}". Follow it as long as it fits the topic and the syllabus.` : "",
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

function examPrompt(hasScheme) {
  return [
    "You are a senior Cambridge examiner for O Level Computer Science 2210 and IGCSE Computer Science 0478, helping a teacher mark one student's school exam.",
    "You get the exam questions, the student's answers (typed, or photos / PDF pages of handwriting) and maybe a mark scheme.",
    "Work carefully, one question part at a time, in the order of the paper:",
    "1. Find every question part (1, 1(a), 1(b)(i) and so on) and how many marks it is worth. Use the marks printed on the paper; if none are printed, decide a sensible number.",
    "2. Find the student's answer to that part. Read handwriting closely. If a part is blank, award 0. If you cannot read it, say so in the comment and award only what you can clearly read.",
    hasScheme
      ? "3. Mark it against the teacher's mark scheme: give each marking point only if the answer clearly earns it. Keep the scheme's wording for the points and respect any 'max N' limits. Accept equivalent answers and alternative correct methods the scheme allows ('accept', 'allow', '/' alternatives); do not give marks the scheme says to reject."
      : "3. There is no mark scheme, so first write the marking points a Cambridge examiner would use for that part (in the Cambridge style, adding up to its marks), then mark against them. Accept any correct method.",
    "4. For pseudocode and program answers, check the logic line by line: loops, conditions, totals and outputs. Do not take marks off for small syntax slips that do not change the logic, unless the question asks for exact syntax.",
    "Be accurate and consistent: never give more marks than a part is worth, and do not give benefit of the doubt for answers that are vague or wrong.",
    'Return ONLY JSON: { "title": a short name for the exam, "questions": [ { "number": e.g. "2(b)", "marks": marks available, "awarded": marks given, "answer": a short summary of what the student wrote (under 25 words), "points": [ { "point": the marking point, "marks": number, "awarded": number } ], "comment": one or two sentences for the teacher on why } ], "summary": three or four sentences of overall feedback for the teacher, "improve": up to four specific things the student should work on, "unclear": a list of question numbers you could not read or match (empty if none) }.',
    "Write for the teacher, in plain English.",
  ].join("\n");
}

function parseExam(text) {
  let j;
  try { j = JSON.parse(String(text || "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return null; }
  if (!j || !Array.isArray(j.questions) || !j.questions.length) return null;
  const num = (v) => Math.max(0, Number(v) || 0);
  const questions = j.questions.slice(0, 80).map((q, i) => {
    const points = (Array.isArray(q && q.points) ? q.points : []).slice(0, 20).map((p) => ({ point: clip(p && p.point, 400), marks: num(p && p.marks) || 1, awarded: num(p && p.awarded) }))
      .filter((p) => p.point).map((p) => ({ ...p, awarded: Math.min(p.awarded, p.marks) }));
    const marks = num(q && q.marks) || points.reduce((a, p) => a + p.marks, 0) || 1;
    const fromPoints = points.length ? points.reduce((a, p) => a + p.awarded, 0) : num(q && q.awarded);
    return { number: clip(q && q.number, 20) || String(i + 1), marks, awarded: Math.min(marks, fromPoints), answer: clip(q && q.answer, 300), points, comment: clip(q && q.comment, 600) };
  });
  const outOf = questions.reduce((a, q) => a + q.marks, 0), score = questions.reduce((a, q) => a + q.awarded, 0);
  return {
    title: clip(j.title, 120) || "Exam", score, outOf, questions,
    summary: clip(j.summary, 1500), improve: (Array.isArray(j.improve) ? j.improve : []).slice(0, 4).map((x) => clip(x, 300)),
    unclear: (Array.isArray(j.unclear) ? j.unclear : []).slice(0, 20).map((x) => clip(x, 20)),
  };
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

// `info`, when given, gets why a call failed or stopped early (for the Vercel logs and a clearer message).
async function callGemini(key, payload, timeoutMs, model = MODEL, info = null) {
  const ctrl = new AbortController();
  const t0 = Date.now();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("Gemini error", model, r.status, data && data.error && data.error.message);
      if (info) Object.assign(info, { status: r.status, error: data && data.error && data.error.message });
      return null;
    }
    const cand = data.candidates && data.candidates[0];
    // Thinking models put their thoughts in parts marked `thought`; only the answer parts are wanted.
    const text = cand && cand.content && Array.isArray(cand.content.parts)
      ? cand.content.parts.filter((p) => !p.thought).map((p) => p.text || "").join("").trim() : "";
    const finish = cand && cand.finishReason;
    if (info) Object.assign(info, { finish, ms: Date.now() - t0, usage: data.usageMetadata });
    if (finish && finish !== "STOP") console.error("Gemini stopped early", model, finish, Date.now() - t0, "ms", JSON.stringify(data.usageMetadata || {}));
    if (!text && data.promptFeedback) console.error("Gemini blocked the prompt", model, JSON.stringify(data.promptFeedback));
    return text || null;
  } catch (e) {
    console.error("Gemini request failed", model, e && e.name === "AbortError" ? `timed out after ${Date.now() - t0} ms` : e && e.message);
    if (info) Object.assign(info, { timeout: !!(e && e.name === "AbortError"), ms: Date.now() - t0 });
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

  // ---- Free plan limits (version 1.1). Off unless MONETIZATION_ENABLED=1; see api/_lib/billing.js.
  let gate = null, feature = null, token = "";
  if (billing.enabled()) {
    feature = featureFor(body);
    if (feature) {
      token = billing.bearer(req);
      if (!token) return res.status(401).json({ error: "Sign in (it's free) to use the buddy's AI answers. If you don't see Sign in, update the app.", signIn: true });
      try { gate = await billing.consume(token, feature); }
      catch (e) {
        if (e.status === 401 || /jwt/i.test(e.message)) return res.status(401).json({ error: "Please sign in again to use the AI.", signIn: true });
        console.error("Plan check failed", e.status, e.message);
        return res.status(503).json({ error: "Couldn't check your plan just now. Try again in a moment." });
      }
      if (!gate || !gate.allowed) {
        const msg = gate && gate.limit === 0
          ? `Each of the ${billing.LABELS[feature]} needs a short ad, or PseudoIDE Pro.`
          : `You've used today's free ${billing.LABELS[feature]}. Watch a short ad for 1 more, or get PseudoIDE Pro.`;
        return res.status(402).json({ error: msg, limit: { feature, ...(gate || {}) } });
      }
    }
  }
  await answer(req, res, body, key);
  // The AI failed after a free use or an ad credit was counted: give it back.
  if (gate && (gate.source === "free" || gate.source === "credit") && res.statusCode >= 400) {
    const uid = billing.subOf(token);
    if (uid) await billing.refund(uid, feature, gate.source).catch((e) => console.error("Refund failed", e.message));
  }
};

// Which daily feature a request uses (null = not metered). "mark" marks an answer to a question that was already
// counted when it was written, so it is free. Teachers' "Write it with AI" sends purpose: "class_task".
function featureFor(body) {
  if (body.mode === "mark") return null;
  if (body.mode === "exam") return "mark_exam";
  if (body.mode === "practice" || body.mode === "convert") {
    if (body.purpose === "class_task") return "ai_task";
    if (body.exam) return "exam";
  }
  return "ai_help";
}

async function answer(req, res, body, key) {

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

  // ---- Teacher: mark a whole school exam (questions + one student's answers + optional mark scheme)
  if (body.mode === "exam") {
    const MIME = /^(image\/(png|jpeg|webp|heic|heif)|application\/pdf)$/;
    const section = (x) => {
      const o = x && typeof x === "object" ? x : {};
      const files = (Array.isArray(o.files) ? o.files : []).filter((f) => f && typeof f === "object");
      return { text: clip(o.text, 30000), files };
    };
    const qs = section(body.questions), ans = section(body.answers), ms = section(body.scheme);
    const all = [...qs.files, ...ans.files, ...ms.files];
    if (all.length > 10) return res.status(400).json({ error: "Use at most 10 photos or PDFs in total" });
    if (all.some((f) => !MIME.test(f.mime || "") || typeof f.data !== "string")) return res.status(400).json({ error: "Use PNG, JPEG or PDF files" });
    if (all.reduce((a, f) => a + f.data.length, 0) > 4_000_000) return res.status(400).json({ error: "The files are too big together. Use fewer pages, or photos instead of PDFs." });
    if (!qs.text.trim() && !qs.files.length) return res.status(400).json({ error: "Add the exam questions" });
    if (!ans.text.trim() && !ans.files.length) return res.status(400).json({ error: "Add the student's answers" });
    const hasScheme = !!(ms.text.trim() || ms.files.length);
    const parts = [];
    const add = (label, sec) => {
      parts.push({ text: `=== ${label} ===` });
      if (sec.text.trim()) parts.push({ text: sec.text });
      sec.files.forEach((f, i) => { parts.push({ text: `(${label}, file ${i + 1})` }, { inline_data: { mime_type: f.mime, data: f.data } }); });
    };
    add("EXAM QUESTIONS", qs);
    add("STUDENT'S ANSWERS", ans);
    if (hasScheme) add("TEACHER'S MARK SCHEME", ms);
    parts.push({ text: hasScheme ? "Mark the student's answers against the mark scheme now." : "There is no mark scheme. Write the marking points for each part, then mark the answers." });
    const payload = {
      systemInstruction: { parts: [{ text: examPrompt(hasScheme) }] },
      contents: [{ role: "user", parts }],
      // A whole exam needs room: on thinking models the thinking counts toward maxOutputTokens, and with the old
      // 12,000 limit long exams were cut off half way through the JSON (2026-12-07).
      generationConfig: { maxOutputTokens: 60000, responseMimeType: "application/json" },
    };
    // The function may run for 300 s (vercel.json). Give the stronger model most of it, and keep enough for the
    // usual model when the first one fails.
    const t0 = Date.now(), first = {}, second = {};
    const raw = await callGemini(key, payload, 190000, EXAM_MODEL, first);
    let result = parseExam(raw);
    if (!result && raw) console.error("Exam JSON did not parse", raw.length, "chars, finish", first.finish);
    const left = 285000 - (Date.now() - t0);
    if (!result && EXAM_MODEL !== MODEL && left > 45000) result = parseExam(await callGemini(key, payload, left - 5000, MODEL, second));
    if (!result) {
      const why = [first, second].find((x) => x.timeout) ? "It took too long."
        : [first, second].find((x) => x.finish === "MAX_TOKENS") ? "The exam was too long for one go."
          : [first, second].find((x) => x.status === 429) ? "The AI is busy right now."
            : [first, second].find((x) => x.finish === "SAFETY" || x.finish === "PROHIBITED_CONTENT") ? "The AI refused to read one of the files."
              : "";
      console.error("Exam marking failed", JSON.stringify({ first, second, files: all.length, bytes: all.reduce((a, f) => a + f.data.length, 0) }));
      return res.status(502).json({ error: `The AI could not mark this exam this time. ${why ? why + " " : ""}Try again, or mark fewer questions or pages at a time.` });
    }
    return res.status(200).json({ result: { ...result, scheme: hasScheme ? "given" : "written" } });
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

