// Tiny static file server for local development: node tools/serve.js [port] [--mock-ai] [--mock-pay]
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const port = +process.argv[2] || 5173;
// --mock-ai: fake Gemini answers for local testing (see tools/dev/gemini-mock.js).
if (process.argv.includes("--mock-ai")) { require("./dev/gemini-mock.js"); process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "mock"; console.log("  Using fake AI answers (--mock-ai)"); }
// --mock-pay: the free plan switched on, with fake ads and a fake Pro checkout (see tools/dev/billing-mock.js).
const billingMock = process.argv.includes("--mock-pay") ? require("./dev/billing-mock.js") : null;
if (billingMock) console.log("  Free plan ON with fake ads and payments (--mock-pay). Open /?mock=supabase");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
// The serverless functions in api/ (files starting with _ are helpers, not routes, as on Vercel).
const API = new Set(fs.readdirSync(path.join(root, "api")).filter((f) => f.endsWith(".js") && !f.startsWith("_")).map((f) => f.slice(0, -3)));
// Runs a function in api/ the way Vercel would (set GEMINI_API_KEY to try AI answers locally).
function runApi(fn, req, res) {
  let raw = "";
  req.setEncoding("utf8");
  req.on("data", (c) => { raw += c; if (raw.length > 6e6) req.destroy(); });
  req.on("end", async () => {
    req.rawBody = raw;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); return res; };
    try { await fn(req, res); }
    catch (e) { console.error(e); if (!res.headersSent) res.status(500).json({ error: "Server error" }); }
  });
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/api/dev-billing" && billingMock) return runApi(billingMock.route, req, res);
  if (p.startsWith("/api/") && API.has(p.slice(5))) return runApi(require(path.join(root, "api", p.slice(5) + ".js")), req, res);
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": (types[path.extname(file)] || "application/octet-stream") + "; charset=utf-8", "Cache-Control": "no-store" });
    res.end(data);
  });
});

// If the port is busy (e.g. another copy is already running), try the next one.
let tryPort = port;
server.on("error", (err) => {
  if (err.code === "EADDRINUSE" && tryPort < port + 20) {
    console.log(`Port ${tryPort} is busy, trying ${tryPort + 1}...`);
    server.listen(++tryPort);
  } else {
    console.error(err.message);
    process.exit(1);
  }
});
server.on("listening", () => console.log(`
  PseudoIDE running at http://localhost:${tryPort}
  Press Ctrl+C to stop.
`));
server.listen(tryPort);
