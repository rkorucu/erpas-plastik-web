// Testler için ortak yardımcılar: modül bulma, alt dizinli statik sunucu, sonuç sayacı.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");

const KOK = path.join(__dirname, "..");
const DIST = path.join(KOK, "dist");

// playwright / js-yaml repo dışındaki bir dizinde kurulu olabilir (NODE_PATH veya bilinen yerler)
function bul(ad) {
  const yerler = [
    ...(process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean),
    "/tmp/pwdeps/node_modules",
    "/opt/node22/lib/node_modules",
  ];
  try { return require(ad); } catch (_) { /* devam */ }
  for (const y of yerler) { try { return require(path.join(y, ad)); } catch (_) { /* devam */ } }
  throw new Error(`${ad} bulunamadı. Repo dışında kurun: mkdir /tmp/pwdeps && cd /tmp/pwdeps && npm i ${ad}`);
}

const TIP = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".yml": "text/yaml; charset=utf-8", ".json": "application/json" };

// dist/ klasörünü BASE altında sunar (GitHub Pages gibi). BASE dışındaki istekler 404.
function sunucu(base, port) {
  return new Promise((coz) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const bulunamadi = () => {
        res.writeHead(404, { "Content-Type": TIP[".html"] });
        const f = path.join(DIST, "404.html");
        return fs.existsSync(f) ? fs.createReadStream(f).pipe(res) : res.end("404");
      };
      if (base) {
        if (p !== base && !p.startsWith(base + "/")) return bulunamadi();
        p = p.slice(base.length) || "/";
      }
      let dosya = path.normalize(path.join(DIST, p));
      if (!dosya.startsWith(DIST)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(dosya) && fs.statSync(dosya).isDirectory()) {
        if (!p.endsWith("/")) { res.writeHead(301, { Location: base + p + "/" }); return res.end(); }
        dosya = path.join(dosya, "index.html");
      }
      if (!fs.existsSync(dosya)) return bulunamadi();
      res.writeHead(200, { "Content-Type": TIP[path.extname(dosya).toLowerCase()] || "application/octet-stream" });
      fs.createReadStream(dosya).pipe(res);
    });
    srv.listen(port, "127.0.0.1", () => coz(srv));
  });
}

function sayac(etiket) {
  const satirlar = [];
  let gecti = 0, kaldi = 0;
  const ok = (kosul, mesaj, ayrinti = "") => {
    if (kosul) gecti++; else kaldi++;
    const s = `${kosul ? "GEÇTİ" : "KALDI"} [${etiket}] ${mesaj}${!kosul && ayrinti ? " -> " + ayrinti : ""}`;
    satirlar.push(s);
    console.log(s);
    return kosul;
  };
  const ozet = () => ({ etiket, gecti, kaldi, satirlar });
  return { ok, ozet };
}

// dist içindeki HTML sayfalarının yolları ("/", "/urunler/", ...)
function sayfaListesi() {
  const out = [];
  (function gez(d) {
    for (const f of fs.readdirSync(d)) {
      const t = path.join(d, f);
      if (fs.statSync(t).isDirectory()) { if (f !== "admin" && f !== "assets") gez(t); }
      else if (f === "index.html") out.push("/" + path.relative(DIST, d).split(path.sep).join("/") + (d === DIST ? "" : "/"));
    }
  })(DIST);
  return out.map((x) => x.replace(/^\/\//, "/")).sort();
}

// Renk yardımcıları
function rgb(s) {
  const m = String(s).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(",").map((x) => parseFloat(x));
  return { r, g, b, a };
}
const hex = (c) => c ? "#" + [c.r, c.g, c.b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase() : String(c);
function parlaklik(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function kontrast(a, b) {
  const [x, y] = [parlaklik(a), parlaklik(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

module.exports = { bul, sunucu, sayac, sayfaListesi, rgb, hex, kontrast, KOK, DIST };
