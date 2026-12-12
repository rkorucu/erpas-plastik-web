#!/usr/bin/env node
// dist/ çıktısından tek dosyalık (hash ile gezinen) sürüm üretir: dist-tek/index.html
// Önce `node build.js` çalıştırılmalı. Barındırma gerektirmeyen önizleme/paylaşım içindir.
"use strict";
const fs = require("fs");
const path = require("path");
const D = path.join(__dirname, "dist");
const oku = (p) => fs.readFileSync(path.join(D, p), "utf8");
const urunler = JSON.parse(fs.readFileSync(path.join(__dirname, "data/urunler.json"), "utf8"));

const SAYFALAR = [
  { id: "ana-sayfa", dosya: "index.html", yol: "/" },
  { id: "urunler", dosya: "urunler/index.html", yol: "/urunler/" },
  ...urunler.map((u) => ({ id: u.slug, dosya: `urunler/${u.slug}/index.html`, yol: `/urunler/${u.slug}/` })),
  { id: "hakkimizda", dosya: "hakkimizda/index.html", yol: "/hakkimizda/" },
  { id: "iletisim", dosya: "iletisim/index.html", yol: "/iletisim/" },
];
const basliklar = {};

// İç bağlantıları hash'e çevir
function bagla(html) {
  return html.replace(/href="(\/[^"]*)"/g, (m, h) => {
    const [yolSorgu, capa] = h.split("#");
    const [yol, sorgu] = yolSorgu.split("?");
    if (yol === "/iletisim/" && sorgu) {
      const q = new URLSearchParams(sorgu);
      return `href="#teklif-${q.get("urun")}${q.get("cap") ? "-" + q.get("cap") : ""}"`;
    }
    if (yol === "/iletisim/" && capa === "teklif") return 'href="#teklif"';
    const s = SAYFALAR.find((x) => x.yol === yol);
    if (!s) return m;
    if (capa && capa.startsWith("cap-")) return `href="#${s.id}"`;
    return `href="#${s.id}"`;
  });
}

const svgData = (dosya) => "data:image/svg+xml;base64," + fs.readFileSync(path.join(D, "assets", dosya)).toString("base64");
const gorselGom = (html) => html.replace(/src="\/assets\/(img\/[^"]+\.svg)"/g, (m, f) => `src="${svgData(f)}"`).replace(/href="\/assets\/(img\/favicon\.svg)"/g, (m, f) => `href="${svgData(f)}"`);

const ilk = oku("index.html");
const bolumler = SAYFALAR.map((s) => {
  const html = oku(s.dosya);
  basliklar[s.id] = html.match(/<title>([^<]*)<\/title>/)[1];
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1];
  return `<section class="sayfa" id="s-${s.id}" data-sayfa="${s.id}" hidden>${main}</section>`;
}).join("\n");

let cikti = ilk.replace(/<main[^>]*>[\s\S]*?<\/main>/, `<main id="icerik" tabindex="-1">\n${bolumler}\n</main>`);
cikti = cikti.replace('<link rel="stylesheet" href="/assets/style.css">', `<style>${oku("assets/style.css")}</style>`);
cikti = cikti.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "");
cikti = cikti.replace('<script src="/assets/app.js" defer></script>', `<script>${oku("assets/app.js")}</script>
<script>{
const BASLIK = ${JSON.stringify(basliklar)};
const SAYFA_ID = ${JSON.stringify(SAYFALAR.map((s) => s.id))};
function goster() {
  let h = decodeURIComponent(location.hash.slice(1)) || "ana-sayfa";
  let hedef = h, kaydir = null;
  if (h === "teklif" || h.startsWith("teklif-")) {
    hedef = "iletisim"; kaydir = "teklif";
    if (h.startsWith("teklif-")) {
      const r = h.slice(7), u = ${JSON.stringify(urunler.map((u) => u.slug))}.find((x) => r === x || r.startsWith(x + "-"));
      if (u && window.__teklifDoldur) window.__teklifDoldur(u, r.length > u.length ? r.slice(u.length + 1) : null);
    }
  }
  if (!SAYFA_ID.includes(hedef)) hedef = "ana-sayfa";
  document.querySelectorAll(".sayfa").forEach((s) => { s.hidden = s.dataset.sayfa !== hedef; });
  document.title = BASLIK[hedef];
  const aktif = hedef === "ana-sayfa" ? "ana-sayfa" : (SAYFA_ID.indexOf(hedef) > 1 && SAYFA_ID.indexOf(hedef) < SAYFA_ID.length - 2 ? "urunler" : hedef);
  document.querySelectorAll("#ana-menu a").forEach((a) => { if (a.getAttribute("href") === "#" + aktif) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  const menu = document.getElementById("ana-menu"), d = document.querySelector(".menu-dugme");
  if (menu) menu.classList.remove("acik"); if (d) d.setAttribute("aria-expanded", "false");
  const el = kaydir && document.getElementById(kaydir);
  if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
}
addEventListener("hashchange", goster);
goster();
}</script>`);
cikti = gorselGom(bagla(cikti));
cikti = cikti.replace("</title>", `</title>\n<meta name="claude:search" content="Erpas Plastik tarımsal sulama borusu tanıtım sitesi. Mandallı yağmurlama borusu ve kangal boru ürünlerini, ölçü tablosunu ve iletişim bilgilerini gösterir; ziyaretçi teklif formunu doldurup WhatsApp mesajı hazırlar. Yeşil tonlu, mobil uyumlu firma ve ürün kataloğu sitesi.">`);
fs.mkdirSync(path.join(__dirname, "dist-tek"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "dist-tek/index.html"), cikti);
console.log("dist-tek/index.html", (cikti.length / 1024).toFixed(1), "KB");
