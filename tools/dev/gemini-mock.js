// Local testing only: a fake Gemini so the AI features can be tried without a key.
// Loaded by `node tools/serve.js 5791 --mock-ai`. It patches fetch() for calls to Google's API
// and returns canned answers: a marking result, a practice question, or a short chat reply.
// Keep the shapes in step with api/buddy.js when its prompts or JSON change.
const real = global.fetch;
global.fetch = async (u, o) => {
  if (String(u).includes("generativelanguage")) {
    const b = JSON.parse(o.body);
    const sys = b.systemInstruction.parts[0].text;
    await new Promise((r) => setTimeout(r, 600));
    let text;
    if (sys.includes("helping a teacher mark one student's school exam")) {
      text = JSON.stringify({ title: "Year 10 mock, Paper 2", questions: [
        { number: "1(a)", marks: 2, awarded: 2, answer: "Validation checks that data is sensible; range check", points: [{ point: "Checks data is reasonable", marks: 1, awarded: 1 }, { point: "Names a check", marks: 1, awarded: 1 }], comment: "Both points made." },
        { number: "1(b)", marks: 4, awarded: 2, answer: "A FOR loop that totals marks but never resets Total", points: [{ point: "Loop for 30 students", marks: 1, awarded: 1 }, { point: "Total set to 0", marks: 1, awarded: 0 }, { point: "Adds each mark", marks: 1, awarded: 1 }, { point: "Outputs the average", marks: 1, awarded: 0 }], comment: "The loop is right but Total is never set to 0 and the average is not output." },
      ], summary: "A fair attempt. Definitions are good; the program needs care with totals.", improve: ["Initialise totals before loops", "Output what the question asks for"], unclear: [] });
    } else if (sys.includes("You are an experienced")) {
      text = JSON.stringify({ score: 4, outOf: 6, points: [{ point: "Inputs the number of members", marks: 1, awarded: 1, comment: "Done well." }, { point: "Loop for each member", marks: 1, awarded: 1, comment: "Correct FOR loop." }, { point: "Running total", marks: 2, awarded: 1, comment: "Total not set to 0 first." }, { point: "Highest fee", marks: 1, awarded: 0, comment: "Missing." }, { point: "Outputs", marks: 1, awarded: 1, comment: "Good." }], summary: "A solid start.", improve: ["Set Total to 0 before the loop", "Track the highest fee"] });
    } else if (b.generationConfig.responseMimeType) {
      text = JSON.stringify({ title: "Club fees", marks: 6, question: "Input how many members, then each fee. Output the total and the highest fee.", starter: "// Write your answer here", markScheme: [{ point: "Inputs the number of members", marks: 1 }, { point: "Loop for each member", marks: 1 }, { point: "Running total", marks: 2 }, { point: "Highest fee", marks: 1 }, { point: "Outputs", marks: 1 }],
        msOfficial: JSON.stringify(b.contents).includes("official mark scheme"), solution: "INPUT Count\nTotal ← 0\nHighest ← 0\nFOR I ← 1 TO Count\n    INPUT Fee\n    Total ← Total + Fee\n    IF Fee > Highest\n      THEN\n        Highest ← Fee\n    ENDIF\nNEXT I\nOUTPUT Total\nOUTPUT Highest\n",
        tests: [{ name: "Three members", input: "3\n10\n25\n5", expected: "x" }, { name: "None", input: "0", expected: "x" }] });
    } else text = "mock chat answer";
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
  }
  return real(u, o);
};
