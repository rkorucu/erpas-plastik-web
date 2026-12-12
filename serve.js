#!/usr/bin/env node
// Bağımlılıksız yerel sunucu: node serve.js [port]
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const KOK = path.join(__dirname, "dist");
const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const TIP = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".pdf": "application/pdf", ".yml": "text/yaml; charset=utf-8", ".json": "application/json" };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let dosya = path.normalize(path.join(KOK, p));
  if (!dosya.startsWith(KOK)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(dosya) && fs.statSync(dosya).isDirectory()) {
    if (!p.endsWith("/")) { res.writeHead(301, { Location: p + "/" }); return res.end(); }
    dosya = path.join(dosya, "index.html");
  }
  if (!fs.existsSync(dosya)) { res.writeHead(404, { "Content-Type": TIP[".html"] }); return fs.createReadStream(path.join(KOK, "404.html")).pipe(res); }
  res.writeHead(200, { "Content-Type": TIP[path.extname(dosya)] || "application/octet-stream" });
  fs.createReadStream(dosya).pipe(res);
}).listen(PORT, () => console.log(`Erpas Plastik sitesi: http://localhost:${PORT}`));
