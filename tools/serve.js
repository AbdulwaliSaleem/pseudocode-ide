// Tiny static file server for local development: node tools/serve.js [port]
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const port = +process.argv[2] || 5173;
// --mock-ai: fake Gemini answers for local testing (see tools/dev/gemini-mock.js).
if (process.argv.includes("--mock-ai")) { require("./dev/gemini-mock.js"); process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "mock"; console.log("  Using fake AI answers (--mock-ai)"); }
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
// Runs the serverless function in api/ the way Vercel would (set GEMINI_API_KEY to try AI answers locally).
function runApi(name, req, res) {
  let raw = "";
  req.on("data", (c) => { raw += c; if (raw.length > 6e6) req.destroy(); });
  req.on("end", async () => {
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); return res; };
    try { await require(path.join(root, "api", name + ".js"))(req, res); }
    catch (e) { console.error(e); if (!res.headersSent) res.status(500).json({ error: "Server error" }); }
  });
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/api/buddy" || p === "/api/config") return runApi(p.slice(5), req, res);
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
