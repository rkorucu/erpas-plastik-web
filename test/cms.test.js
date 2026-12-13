#!/usr/bin/env node
// Yönetim paneli (Sveltia CMS) testi: admin dosyaları, config.yml alan kapsamı, panel kaydı benzetimi.
// Çalıştırma: node test/cms.test.js   (dist/'i BASE_PATH=/erpas-plastik-web ile yeniden üretir; sonunda veriyi geri alır)
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { bul, sunucu, sayac, KOK, DIST } = require("./ortak");
const yaml = bul("js-yaml");
const { chromium } = bul("playwright");

const BASE = "/erpas-plastik-web";
const PORT = Number(process.env.PORT || 8092);
const U = (p) => `http://127.0.0.1:${PORT}${BASE}${p}`;
const { ok, ozet } = sayac("CMS");
const build = () => execFileSync(process.execPath, ["build.js"], { cwd: KOK, env: { ...process.env, BASE_PATH: BASE }, encoding: "utf8" });

// CMS alan tanımına göre verinin her anahtarı tanımlı mı, tipi uyumlu mu
function kapsam(veri, alanlar, yol, eksik, tip) {
  const ad = Object.fromEntries(alanlar.map((f) => [f.name, f]));
  for (const [k, v] of Object.entries(veri)) {
    const f = ad[k];
    if (!f) { eksik.push(`${yol}.${k}`); continue; }
    const w = f.widget || "string";
    const uyum = { string: "string", text: "string", select: "string", color: "string", image: "string", file: "string", number: "number", boolean: "boolean", list: "array", object: "object" }[w];
    const gercek = Array.isArray(v) ? "array" : typeof v;
    if (uyum && gercek !== uyum) tip.push(`${yol}.${k}: veri ${gercek}, alan ${w}`);
    if (w === "select" && f.options) { const ops = f.options.map((o) => (typeof o === "object" ? o.value : o)); if (!ops.includes(v)) tip.push(`${yol}.${k}: "${v}" seçeneklerde yok`); }
    if (w === "object" && f.fields && v && typeof v === "object") kapsam(v, f.fields, `${yol}.${k}`, eksik, tip);
    if (w === "list" && Array.isArray(v)) {
      v.forEach((x, i) => {
        if (f.fields) kapsam(x, f.fields, `${yol}.${k}[${i}]`, eksik, tip);
        else if (f.field) { if (typeof x !== "string") tip.push(`${yol}.${k}[${i}]: tek alanlı listede string bekleniyor`); }
      });
    }
  }
  // Zorunlu (required varsayılan true) alanlar veride var mı
  for (const f of alanlar) if (f.required !== false && !(f.name in veri) && f.widget !== "boolean") eksik.push(`${yol}.${f.name} (zorunlu alan veride yok)`);
}

(async () => {
  const urunYol = path.join(KOK, "data/urunler.json");
  const orijinal = fs.readFileSync(urunYol, "utf8");
  const firmaYol = path.join(KOK, "data/firma.json");
  const firmaOrijinal = fs.readFileSync(firmaYol, "utf8");
  const yuklenen = path.join(KOK, "assets/img/uploads/test-75mm.jpg");
  const yuklenen2 = path.join(KOK, "assets/img/uploads/test-75mm-mandal.png");
  let srv, b;
  try {
    build();
    srv = await sunucu(BASE, PORT);
    for (const p of ["/admin/", "/admin/index.html", "/admin/config.yml"]) {
      const r = await fetch(U(p));
      ok(r.status === 200, `${BASE}${p} 200`, String(r.status));
    }
    const adminHtml = await (await fetch(U("/admin/index.html"))).text();
    ok(/@sveltia\/cms|decap-cms|netlify-cms/.test(adminHtml), "admin/index.html CMS betiğini yüklüyor");
    ok(/noindex/.test(adminHtml), "admin noindex");
    ok(/notion\.so\//.test(adminHtml) && !/web3forms/i.test(adminHtml), "admin: başvuruların Notion'daki tabloda olduğu notu");
    const robots = fs.readFileSync(path.join(DIST, "robots.txt"), "utf8");
    ok(robots.includes(`Disallow: ${BASE}/admin/`), "robots.txt admin'i engelliyor");

    const cfgMetin = await (await fetch(U("/admin/config.yml"))).text();
    let cfg;
    try { cfg = yaml.load(cfgMetin); ok(true, "config.yml geçerli YAML"); } catch (e) { ok(false, "config.yml geçerli YAML", e.message); return; }
    ok(cfg.backend && cfg.backend.name === "github" && cfg.backend.repo === "rkorucu/erpas-plastik-web" && cfg.backend.branch === "main", "backend github rkorucu/erpas-plastik-web, branch main", JSON.stringify(cfg.backend));
    const wf = fs.readFileSync(path.join(KOK, ".github/workflows/pages.yml"), "utf8");
    ok(/branches:\s*\[main\]/.test(wf) && /BASE_PATH:\s*""/.test(wf), "Pages iş akışı main'den kök yolla (erpasplastik.com) yayınlıyor (panel kaydı yayını tetikler)");
    ok(fs.existsSync(path.join(KOK, cfg.media_folder)) && execFileSync("git", ["ls-files", cfg.media_folder], { cwd: KOK, encoding: "utf8" }).trim() !== "", `media_folder ${cfg.media_folder} var ve repoda izleniyor`);
    ok(cfg.public_folder === "/" + cfg.media_folder, `public_folder (${cfg.public_folder}) media_folder ile eşleşiyor`);

    const dosyalar = cfg.collections.flatMap((c) => c.files || []);
    const fUrun = dosyalar.find((f) => f.file === "data/urunler.json");
    const fFirma = dosyalar.find((f) => f.file === "data/firma.json");
    ok(!!fUrun && !!fFirma, "config.yml data/urunler.json ve data/firma.json dosyalarını tanımlıyor");
    // Ürünler: root list
    const urunler = JSON.parse(orijinal);
    const kok = fUrun.fields[0];
    ok(fUrun.fields.length === 1 && kok.widget === "list" && kok.root === true, "urunler.json kök dizi olarak (list, root: true) tanımlı");
    let eksik = [], tip = [];
    urunler.forEach((u, i) => kapsam(u, kok.fields, `urunler[${i}]`, eksik, tip));
    const kullanilan = [...new Set(urunler.flatMap((u) => Object.keys(u)))];
    ok(eksik.length === 0, `urunler.json'daki tüm anahtarlar (${kullanilan.length}) CMS alanı olarak tanımlı`, eksik.join(", "));
    ok(tip.length === 0, "urunler.json değer tipleri CMS widget'larıyla uyumlu", tip.join(", "));
    eksik = []; tip = [];
    const firma = JSON.parse(fs.readFileSync(path.join(KOK, "data/firma.json"), "utf8"));
    kapsam(firma, fFirma.fields, "firma", eksik, tip);
    ok(eksik.length === 0, `firma.json'daki tüm anahtarlar (iç içe dahil) CMS alanı olarak tanımlı`, eksik.join(", "));
    ok(tip.length === 0, "firma.json değer tipleri CMS widget'larıyla uyumlu", tip.join(", "));
    // build.js'in okuduğu ama veride olmayan anahtar var mı (CMS'te eklenmesi gereken)
    const buildJs = fs.readFileSync(path.join(KOK, "build.js"), "utf8");
    const firmaOkunan = [...new Set([...buildJs.matchAll(/firma\.([a-zA-Z]+)/g)].map((m) => m[1]))].filter((k) => k !== "json");
    const firmaTanimsiz = firmaOkunan.filter((k) => !fFirma.fields.some((f) => f.name === k));
    ok(firmaTanimsiz.length === 0, "build.js'in okuduğu tüm firma.* alanları CMS'te tanımlı", firmaTanimsiz.join(", "));
    const urunOkunan = [...new Set([...buildJs.matchAll(/\bu\.([a-zA-Z]+)/g)].map((m) => m[1]))];
    const urunTanimsiz = urunOkunan.filter((k) => !kok.fields.some((f) => f.name === k));
    ok(urunTanimsiz.length === 0, "build.js'in okuduğu tüm ürün alanları CMS'te tanımlı", urunTanimsiz.join(", "));

    // --- Panel kaydı benzetimi: 75 mm ürününe fotoğraf + yeni özet ---
    srv.close();
    fs.copyFileSync(path.join(KOK, "assets/img/logo.jpg"), yuklenen);
    fs.copyFileSync(path.join(KOK, "assets/img/apple-touch-icon.png"), yuklenen2);
    const degisik = JSON.parse(orijinal);
    const u75 = degisik.find((u) => u.cap === "75");
    const OZET = "TEST: panelden güncellenen 75 mm özet metni.";
    u75.ozet = OZET;
    u75.gorsel = "/assets/img/uploads/test-75mm.jpg";
    u75.gorselAlt = "TEST 75 mm boru fotoğrafı";
    // Galeri: ana fotoğrafın tekrarı + 1 yeni fotoğraf -> 2 farklı fotoğraf; video, ürün kodu, ek parçalar dolu
    u75.galeri = [{ dosya: "/assets/img/uploads/test-75mm.jpg", alt: "tekrar" }, { dosya: "/assets/img/uploads/test-75mm-mandal.png", alt: "TEST 75 mm mandal yakın çekim" }];
    u75.video = "https://www.youtube.com/watch?v=abcdefghijk";
    u75.urunKodu = "TEST-75";
    u75.ekParcalar = ["TEST conta"];
    const sira125 = degisik.find((u) => u.cap === "125");
    sira125.yayinda = false;
    fs.writeFileSync(urunYol, JSON.stringify(degisik, null, 2) + "\n");
    build();
    srv = await sunucu(BASE, PORT);
    b = await chromium.launch(fs.existsSync("/usr/bin/google-chrome") ? { executablePath: "/usr/bin/google-chrome" } : {});
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    await ctx.route((url) => !url.href.startsWith(`http://127.0.0.1:${PORT}`), (r) => r.fulfill({ status: 200, body: "" }));
    const p = await ctx.newPage();
    await p.goto(U("/"));
    const kart = p.locator(`#kart-${u75.slug}`);
    const k = await kart.evaluate(async (e) => { const i = e.querySelector("img"); i.loading = "eager"; if (!i.complete) await new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 3000); }); return { src: i.getAttribute("src"), w: i.naturalWidth, alt: i.alt, not: (e.querySelector("figcaption") || {}).textContent || "", metin: e.innerText }; });
    ok(k.src === `${BASE}/assets/img/uploads/test-75mm.jpg` && k.w > 0, "Benzetim: ana sayfa 75 mm kartında yüklenen fotoğraf (taban yolu eklenmiş) görünüyor", JSON.stringify(k).slice(0, 200));
    ok(k.alt === "TEST 75 mm boru fotoğrafı" && !/Temsili/.test(k.not), "Benzetim: alt metin panelden, gerçek fotoğrafta 'Temsili çizim/görsel' yok", k.not);
    ok((await p.locator(`#kart-${u75.slug} .kart-baslik`).textContent()) === u75.ad, "Benzetim: ana sayfa kartında ürün adı panel verisinden");
    ok((await p.locator(".izgara-kart .kart .cap-rozet", { hasText: /^125 mm$/ }).count()) === 0, "Benzetim: yayinda=false yapılan 125 mm ana sayfadan kalktı");
    await p.goto(U(`/urunler/${u75.slug}/`));
    ok((await p.locator(".urun-ozet").textContent()) === OZET, "Benzetim: 75 mm detay sayfasında panelden güncellenen özet");
    const ug = await p.locator("[data-ana-gorsel]").evaluate((i) => ({ src: i.getAttribute("src"), w: i.naturalWidth }));
    ok(ug.src === `${BASE}/assets/img/uploads/test-75mm.jpg` && ug.w > 0, "Benzetim: 75 mm ürün sayfasında fotoğraf görünüyor", JSON.stringify(ug));
    // Galeri: 2 farklı fotoğraf -> 2 küçük resim (tekrar eden dosya bir kez), ilki aria-current
    const kucuk = await p.$$eval("[data-kucuk]", (bs) => bs.map((b) => ({ src: b.querySelector("img").getAttribute("src"), aktif: b.getAttribute("aria-current") })));
    ok(kucuk.length === 2 && kucuk[0].aktif === "true" && kucuk[1].aktif === null && kucuk[1].src === `${BASE}/assets/img/uploads/test-75mm-mandal.png`, "Benzetim: galeri 2 fotoğrafla küçük resim şeridi çıkıyor, aynı dosya tekrarlanmıyor", JSON.stringify(kucuk));
    await p.locator("[data-kucuk]").nth(1).click();
    const sonra = await p.evaluate(() => ({ src: document.querySelector("[data-ana-gorsel]").getAttribute("src"), alt: document.querySelector("[data-ana-gorsel]").alt, aktif: [...document.querySelectorAll("[data-kucuk]")].map((b) => b.getAttribute("aria-current")), buyut: document.querySelector("[data-buyut]").getAttribute("href") }));
    ok(sonra.src.endsWith("test-75mm-mandal.png") && sonra.alt === "TEST 75 mm mandal yakın çekim" && JSON.stringify(sonra.aktif) === '[null,"true"]' && sonra.buyut.endsWith("test-75mm-mandal.png"), "Benzetim: 2. küçük resme dokununca ana fotoğraf, alt metin, Büyüt hedefi ve aria-current değişiyor", JSON.stringify(sonra));
    const kenar = await p.$$eval("[data-kucuk]", (bs) => bs.map((b) => getComputedStyle(b).borderTopWidth + " " + getComputedStyle(b).borderTopColor));
    ok(kenar[1] === "3px rgb(43, 87, 151)" && kenar[0] === "1px rgb(201, 211, 224)", "Benzetim: aktif küçük resim 3px #2B5797, pasif 1px #C9D3E0", JSON.stringify(kenar));
    const dolu = await p.evaluate(() => ({ video: document.querySelector("#h-video ~ .video-kap iframe")?.getAttribute("src"), kod: document.querySelector(".urun-kodu")?.textContent.trim(), tabloKod: [...document.querySelectorAll(".teknik-tablo tr")].some((r) => r.textContent.includes("TEST-75")), ek: [...document.querySelectorAll("#h-ek ~ ul li")].map((l) => l.textContent), wa: decodeURIComponent(document.querySelector(".urun-cta .dugme-wa").getAttribute("href").split("text=")[1]) }));
    ok(dolu.video === "https://www.youtube-nocookie.com/embed/abcdefghijk" && dolu.kod === "Ürün kodu: TEST-75" && dolu.tabloKod && JSON.stringify(dolu.ek) === '["TEST conta"]', "Benzetim: video (YouTube gizli mod), ürün kodu ve ek parçalar yalnız doluyken görünüyor", JSON.stringify(dolu));
    ok(dolu.wa === "Merhaba, 75 mm mandallı yağmurlama borusu (75'lik) için fiyat istiyorum. Miktar: ___ adet. İl: ___ Ürün kodu: TEST-75", "Benzetim: WhatsApp metninin sonunda 'Ürün kodu: TEST-75'", dolu.wa);
    const og = await p.getAttribute('meta[property="og:image"]', "content");
    ok(/\/assets\/img\/uploads\/test-75mm\.jpg$/.test(og || "") && og.startsWith("https://erpasplastik.com/"), "Benzetim: og:image yüklenen fotoğraf (tam adres)", og);
    await p.goto(U(`/urunler/${degisik.find((u) => u.cap === "90").slug}/`));
    const bos90 = await p.evaluate(() => document.querySelectorAll("#h-video, .urun-kodu, #h-ek").length);
    ok(bos90 === 0, "Benzetim: video/kod/ek parça alanları boş olan 90 mm sayfasında bu bloklar yok", String(bos90));
    const sm = fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8");
    ok(!sm.includes(sira125.slug) && !fs.existsSync(path.join(DIST, "urunler", sira125.slug)), "Benzetim: yayından kalkan ürün sitemap'te ve dist'te yok");
    await ctx.close();
    // Panelde form adresi silinirse: formlar yalnız WhatsApp moduna düşmeli, "ulaştı" denmemeli
    fs.writeFileSync(urunYol, orijinal);
    const fm = JSON.parse(firmaOrijinal); fm.form.endpoint = "";
    fs.writeFileSync(firmaYol, JSON.stringify(fm, null, 2) + "\n");
    build();
    const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const giden = [];
    await ctx2.route((url) => !url.href.startsWith(`http://127.0.0.1:${PORT}`), (r) => { giden.push(r.request().url()); return r.fulfill({ status: 200, body: "" }); });
    const q = await ctx2.newPage();
    await q.goto(U("/bayilik/"));
    const f = q.locator("form[data-form=bayilik]");
    ok((await f.getAttribute("data-endpoint")) === null && (await f.getAttribute("action")) === null, "Adres boşken formda data-endpoint/action yok");
    await f.locator('[name="Firma / ticari unvan"]').fill("Test Ltd");
    await f.locator('[name="Yetkili Ad Soyad"]').fill("Test");
    await f.locator('[name="Cep telefonu"]').fill("0532 765 43 21");
    await f.locator('select[name="İl"]').selectOption("Kars");
    await f.locator('[name="İlçe"]').fill("Merkez");
    await f.locator('select[name="Faaliyet alanı"]').selectOption("Diğer");
    await f.locator('[name="KVKK onayı"]').check();
    await f.locator('button[type="submit"]').click();
    await q.waitForTimeout(500);
    const dm = await f.locator(".durum").innerText();
    const wa = await f.locator('.durum a[href^="https://wa.me/905318277753?text="]').count();
    ok(giden.every((x) => !/form\.erpasplastik\.com|notion/.test(x)) && dm.includes("Mesajınız WhatsApp'ta hazır. Göndermek için WhatsApp'ta Gönder'e basın.") && !/ulaştı/.test(dm) && wa === 1, "Adres boşken: form isteği yok, 'Mesajınız WhatsApp'ta hazır…' + wa.me bağlantısı, 'ulaştı' yok", dm);
    await ctx2.close();
    fs.writeFileSync(firmaYol, firmaOrijinal);
    // Bozuk kayıt: build hata vermeli, yayını düşürmemeli
    const bozuk = JSON.parse(orijinal); bozuk[0].cap = ""; bozuk[1].slug = "Boşluklu Slug";
    let videoHata = false;
    const bozukVideo = JSON.parse(orijinal); bozukVideo[0].video = "javascript:alert(1)";
    fs.writeFileSync(urunYol, JSON.stringify(bozukVideo, null, 2));
    try { build(); } catch (e) { videoHata = /video/.test(String(e.stderr)); }
    ok(videoHata, "Geçersiz video adresi build'i açık hata mesajıyla durduruyor");
    fs.writeFileSync(urunYol, JSON.stringify(bozuk, null, 2));
    let hataVerdi = false;
    try { build(); } catch (e) { hataVerdi = /Veri hatası/.test(String(e.stderr)); }
    ok(hataVerdi, "Bozuk panel kaydı (boş çap, geçersiz slug) build'i açık hata mesajıyla durduruyor");
  } catch (e) {
    ok(false, "beklenmeyen hata", e.stack);
  } finally {
    fs.writeFileSync(urunYol, orijinal);
    fs.writeFileSync(firmaYol, firmaOrijinal);
    if (fs.existsSync(yuklenen)) fs.unlinkSync(yuklenen);
    if (fs.existsSync(yuklenen2)) fs.unlinkSync(yuklenen2);
    if (b) await b.close();
    if (srv) srv.close();
    build();
    const geri = execFileSync("git", ["status", "--porcelain", "data", "assets"], { cwd: KOK, encoding: "utf8" }).trim();
    ok(geri === "", "Benzetim geri alındı (data/ ve assets/ temiz)", geri);
  }
  const o = ozet();
  console.log(`\n[${o.etiket}] Toplam ${o.gecti + o.kaldi} kontrol: ${o.gecti} geçti, ${o.kaldi} kaldı`);
  if (process.env.SONUC_JSON) fs.writeFileSync(process.env.SONUC_JSON, JSON.stringify(o, null, 1));
  process.exit(o.kaldi ? 1 : 0);
})();
