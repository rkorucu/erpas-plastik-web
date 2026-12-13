#!/usr/bin/env node
// Site testi (Playwright). Önce build: `BASE_PATH=/erpas-plastik-web node build.js` ya da `node build.js`
// Çalıştırma: BASE_PATH=/erpas-plastik-web node test/site.test.js   (BASE_PATH build ile aynı olmalı)
// Ortam: PORT (varsayılan 8091), CHROME (varsayılan /usr/bin/google-chrome varsa), EKRAN_DIZIN (mobil ekran görüntüleri)
"use strict";
const fs = require("fs"), path = require("path");
const { bul, sunucu, sayac, sayfaListesi, rgb, hex, kontrast, DIST, KOK } = require("./ortak");
const { chromium } = bul("playwright");

const BASE = (process.env.BASE_PATH || "").replace(/\/$/, "");
const PORT = Number(process.env.PORT || 8091);
const KOKURL = `http://127.0.0.1:${PORT}`;
const U = (p) => KOKURL + BASE + p;
const EKRAN = process.env.EKRAN_DIZIN || "";
const firma = JSON.parse(fs.readFileSync(path.join(KOK, "data/firma.json"), "utf8"));
const urunler = JSON.parse(fs.readFileSync(path.join(KOK, "data/urunler.json"), "utf8")).filter((u) => u.yayinda !== false);
const KEY = firma.form.web3formsKey;
const WA = firma.whatsapp.numara;
const CAPLAR = ["75", "90", "110", "125"];
const urunCap = (c) => urunler.find((u) => u.aile === "mandalli" && String(u.cap) === c);
const kangal = urunler.find((u) => u.aile === "kangal");

// Yönlendirme (meta refresh) sayfaları hariç gerçek sayfalar
const gercekSayfalar = () => sayfaListesi().filter((s) => !/http-equiv="refresh"/.test(fs.readFileSync(path.join(DIST, s, "index.html"), "utf8")));
const { ok, ozet } = sayac(BASE ? "BASE" : "kök");
const VP = { mobil: { width: 390, height: 844 }, masaustu: { width: 1366, height: 900 } };

async function baglam(b, ad, w3) {
  const ctx = await b.newContext({ viewport: VP[ad], isMobile: ad === "mobil", hasTouch: ad === "mobil", locale: "tr-TR" });
  // Dış ağ kapalı: web3forms test işleyicisine, diğer her şey boş yanıta (konsolda sahte hata olmasın)
  await ctx.route((url) => !url.href.startsWith(KOKURL), async (route) => {
    const u = route.request().url();
    if (u.startsWith("https://api.web3forms.com/") && w3) return w3(route);
    if (u.startsWith("https://api.web3forms.com/")) return route.abort();
    return route.fulfill({ status: 200, contentType: /\.js(\?|$)/.test(u) ? "text/javascript" : "text/html", body: "" });
  });
  return ctx;
}

function konsolIzle(p) {
  const hatalar = [];
  p.on("console", (m) => { if (m.type() === "error") hatalar.push(m.text()); });
  p.on("pageerror", (e) => hatalar.push(e.message));
  return hatalar;
}

// ---------- 1. Her sayfa ----------
async function sayfaKontrolleri(b) {
  const sayfalar = sayfaListesi();
  ok(sayfalar.length >= 10, `dist içinde ${sayfalar.length} sayfa bulundu`, sayfalar.join(" "));
  const kaynaklar = new Map(); // mutlak URL -> ilk görüldüğü sayfa
  for (const ad of ["mobil", "masaustu"]) {
    const ctx = await baglam(b, ad);
    for (const s of sayfalar) {
      const p = await ctx.newPage();
      const konsol = konsolIzle(p);
      const html = await (await fetch(U(s))).text();
      const r = await p.goto(U(s), { waitUntil: "load" });
      if (/http-equiv="refresh"/.test(html)) { // eski adres yönlendirmesi
        await p.waitForURL((u) => !u.href.endsWith(s), { timeout: 3000 }).catch(() => {});
        await p.waitForLoadState("load");
        ok(p.url() !== U(s) && (await p.evaluate(() => document.querySelectorAll("h1").length)) === 1, `[${ad}] ${s} yönlendirme sayfası çalışan bir sayfaya gidiyor`, p.url());
        await p.close(); continue;
      }
      ok(r.status() === 200, `[${ad}] ${s} HTTP 200`, String(r.status()));
      await p.waitForTimeout(150);
      ok(konsol.length === 0, `[${ad}] ${s} konsol hatası yok`, konsol.join(" | "));
      const tasma = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(tasma <= 0, `[${ad}] ${s} yatay taşma yok`, `${tasma}px`);
      const tasanlar = tasma > 0 ? await p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((e) => e.tagName + "." + e.className).join(", ")) : "";
      if (tasma > 0) console.log("   taşan öğeler:", tasanlar);
      const gorsel = await p.evaluate(async () => {
        const imgs = [...document.images];
        imgs.forEach((i) => { i.loading = "eager"; });
        await Promise.all(imgs.map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 4000); }))));
        return { kirik: imgs.filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src")), altsiz: imgs.filter((i) => !i.hasAttribute("alt")).map((i) => i.getAttribute("src")), sayi: imgs.length };
      });
      ok(gorsel.kirik.length === 0, `[${ad}] ${s} ${gorsel.sayi} görselin hepsi yüklendi`, gorsel.kirik.join(", "));
      ok(gorsel.altsiz.length === 0, `[${ad}] ${s} tüm görsellerde alt özniteliği var`, gorsel.altsiz.join(", "));
      const h1 = await p.locator("h1").count();
      ok(h1 === 1, `[${ad}] ${s} tek H1`, String(h1));
      if (ad === "masaustu") {
        const refs = await p.evaluate(() => [
          ...[...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
          ...[...document.querySelectorAll("img[src],script[src]")].map((e) => e.getAttribute("src")),
          ...[...document.querySelectorAll("link[href]")].filter((l) => l.rel !== "canonical").map((l) => l.getAttribute("href")),
        ]);
        for (const h of refs) {
          const abs = new URL(h, p.url());
          if (abs.origin !== KOKURL) continue;
          if (!kaynaklar.has(abs.href)) kaynaklar.set(abs.href, { sayfa: s, ham: h });
        }
      }
      await p.close();
    }
    await ctx.close();
  }
  // İç bağlantılar ve çapalar
  const htmlOnbellek = new Map();
  let kirikLink = [], kirikCapa = [], tabanDisi = [];
  for (const [abs, { sayfa, ham }] of kaynaklar) {
    const u = new URL(abs);
    if (BASE && !u.pathname.startsWith(BASE + "/") && u.pathname !== BASE) tabanDisi.push(`${sayfa}: ${ham}`);
    const yol = u.origin + u.pathname;
    if (!htmlOnbellek.has(yol)) {
      const r = await fetch(yol);
      htmlOnbellek.set(yol, { durum: r.status, html: await r.text() });
    }
    const { durum, html } = htmlOnbellek.get(yol);
    if (durum !== 200) kirikLink.push(`${sayfa}: ${ham} (${durum})`);
    if (u.hash && u.hash.length > 1 && !html.includes(`id="${decodeURIComponent(u.hash.slice(1))}"`)) kirikCapa.push(`${sayfa}: ${ham}`);
  }
  ok(tabanDisi.length === 0, `tüm iç bağlantılar ${BASE || "/"} altında (${kaynaklar.size} benzersiz iç adres)`, tabanDisi.slice(0, 8).join(" ; "));
  ok(kirikLink.length === 0, `tüm iç bağlantı/kaynaklar 200 döndü`, kirikLink.slice(0, 8).join(" ; "));
  ok(kirikCapa.length === 0, `tüm #çapalar hedef sayfada var`, kirikCapa.slice(0, 8).join(" ; "));
  // 404
  const r404 = await fetch(U("/boyle-bir-sayfa-yok/"));
  const h404 = await r404.text();
  ok(r404.status === 404 && /<h1/.test(h404) && (!BASE || h404.includes(`href="${BASE}/"`)), "olmayan adres 404 sayfası (taban yolu doğru)");
  // sitemap
  const sm = fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8");
  const loclar = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.replace(/^\/erpas-plastik-web/, ""));
  const eksik = loclar.filter((l) => !fs.existsSync(path.join(DIST, l, "index.html")));
  ok(loclar.length > 0 && eksik.length === 0, `sitemap.xml ${loclar.length} adresin hepsi var`, eksik.join(", "));
}

// ---------- 2. Haritalar'dan gelen müşteri akışı ----------
async function musteriAkisi(b) {
  for (const cap of CAPLAR) {
    for (const yolu of ["kart-teklif", "kart-incele"]) {
      const ctx = await baglam(b, "mobil");
      const p = await ctx.newPage();
      await p.goto(U("/"), { referer: "https://www.google.com/maps/" });
      let dokunma = 0;
      const kart = p.locator(".izgara-kart .kart").filter({ has: p.locator(".cap-rozet", { hasText: new RegExp(`^Ø${cap} mm$`) }) });
      const varMi = (await kart.count()) === 1;
      if (!ok(varMi, `[mobil] ana sayfada ${cap} mm kartı var`)) { await ctx.close(); continue; }
      const hedef = yolu === "kart-teklif" ? kart.locator("a.kart-teklif") : kart.locator("a.dugme-incele");
      await hedef.scrollIntoViewIfNeeded();
      await Promise.all([p.waitForLoadState("load"), hedef.tap()]); dokunma++;
      await p.waitForURL(/\/urunler\//);
      const h1 = await p.locator("h1").textContent();
      const urun = await p.locator("form[data-form=teklif] [data-urun-sec]").inputValue();
      const secCap = await p.locator('form[data-form=teklif] select[data-cap="mandalli"]').inputValue();
      ok(dokunma <= 2 && h1.includes(`${cap} mm`) && urun === "Mandallı boru" && secCap === cap,
        `[mobil] ${yolu === "kart-teklif" ? "kartta 'Hemen teklif al'" : "kartta 'İncele'"} ile ${dokunma} dokunuşta ${cap} mm sayfası, formda ürün=Mandallı boru çap=${cap}`, `h1="${h1}" ürün=${urun} çap=${secCap}`);
      if (yolu === "kart-teklif") {
        // scroll-behavior:smooth -> kaydırma bitene kadar bekle (en çok 3 sn)
        await p.waitForFunction(() => { const t = document.getElementById("teklif").getBoundingClientRect().top; return t >= -5 && t < innerHeight; }, null, { timeout: 3000 }).catch(() => {});
        const ust = await p.evaluate(() => document.getElementById("teklif").getBoundingClientRect().top);
        ok(ust >= -5 && ust < 844, `[mobil] ${cap} mm: sayfa teklif formuna kaydırılmış açılıyor`, `top=${ust}`);
      }
      await ctx.close();
    }
  }
  // Genel form ön seçimi + kangal
  const ctx = await baglam(b, "mobil");
  const p = await ctx.newPage();
  await p.goto(U("/iletisim/?urun=mandalli&cap=110#teklif"));
  ok((await p.locator('select[data-cap="mandalli"]').inputValue()) === "110", "/iletisim/?urun=mandalli&cap=110 -> çap 110 seçili");
  await p.goto(U("/iletisim/?urun=kangal&cap=63#teklif"));
  ok((await p.locator("[data-urun-sec]").inputValue()) === "Kangal boru" && (await p.locator('input[data-cap="kangal"]').inputValue()) === "63" && await p.locator('[data-cap-alan="mandalli"]').isHidden(),
    "/iletisim/?urun=kangal&cap=63 -> kangal seçili, çap 63 yazılı, mandallı çap listesi gizli");
  if (kangal) {
    await p.goto(U(`/urunler/${kangal.slug}/`));
    ok((await p.locator("[data-urun-sec]").inputValue()) === "Kangal boru" && (await p.locator('select[name="Birim"]').inputValue()) === "metre", "kangal sayfasında form kangal + metre ile açılıyor");
  }
  // Mobil menü
  await p.goto(U("/"));
  ok(!(await p.locator("#ana-menu").isVisible()), "[mobil] menü başta kapalı");
  await p.tap(".menu-dugme");
  ok(await p.locator("#ana-menu").isVisible() && (await p.getAttribute(".menu-dugme", "aria-expanded")) === "true", "[mobil] menü açılıyor, aria-expanded=true");
  await p.keyboard.press("Escape");
  ok(!(await p.locator("#ana-menu").isVisible()), "[mobil] Escape menüyü kapatıyor");
  await ctx.close();
}

// ---------- 3. Formlar ----------
const DOLDUR = {
  teklif: async (f) => {
    await f.locator('[name="Miktar"]').fill("600");
    await f.locator('[name="Ad Soyad"]').fill("Test Çiftçi");
    await f.locator('[name="Telefon"]').fill("0532 123 45 67");
    await f.locator('select[name="İl"]').selectOption("Erzurum");
    await f.locator('[name="İlçe"]').fill("Horasan");
    await f.locator('input[name="Müşteri tipi"][value="Bayi"]').check();
    await f.locator('input[name="Ne zaman lazım"][value="Hemen"]').check();
    await f.locator('[name="Not"]').fill("Tarla 20 dönüm");
    await f.locator('[name="E-posta"]').fill("test@example.com");
    await f.locator('[name="KVKK onayı"]').check();
  },
  bayilik: async (f) => {
    await f.locator('[name="Firma / ticari unvan"]').fill("Test Zirai Ltd");
    await f.locator('[name="Yetkili Ad Soyad"]').fill("Test Yetkili");
    await f.locator('[name="Cep telefonu"]').fill("0532 765 43 21");
    await f.locator('select[name="İl"]').selectOption("Kars");
    await f.locator('[name="İlçe"]').fill("Sarıkamış");
    await f.locator('select[name="Faaliyet alanı"]').selectOption("Kooperatif");
    await f.locator('input[name="Depo / mağaza var mı"][value="Evet"]').check();
    await f.locator('[name="Hizmet verdiği ilçeler"]').fill("Sarıkamış, Kağızman");
    await f.locator('[name="E-posta"]').fill("bayi@example.com");
    await f.locator('[name="Mesaj"]').fill("Bayilik istiyoruz");
    await f.locator('[name="KVKK onayı"]').check();
  },
};
const BEKLENEN = {
  teklif: { "Ürün": "Mandallı boru", "Çap (mm)": "110", "Miktar": "600 adet", "Ad Soyad": "Test Çiftçi", "Telefon": "0532 123 45 67", "İl": "Erzurum", "İlçe": "Horasan", "Müşteri tipi": "Bayi", "Ne zaman lazım": "Hemen", "Not": "Tarla 20 dönüm", "E-posta": "test@example.com", "KVKK onayı": "Evet" },
  bayilik: { "Firma / ticari unvan": "Test Zirai Ltd", "Yetkili Ad Soyad": "Test Yetkili", "Cep telefonu": "0532 765 43 21", "İl": "Kars", "İlçe": "Sarıkamış", "Faaliyet alanı": "Kooperatif", "Depo / mağaza var mı": "Evet", "Hizmet verdiği ilçeler": "Sarıkamış, Kağızman", "E-posta": "bayi@example.com", "Mesaj": "Bayilik istiyoruz", "KVKK onayı": "Evet" },
};
const SAYFA = { teklif: () => `/urunler/${urunCap("110").slug}/`, bayilik: () => "/bayilik/" };
const KONU = { teklif: /^Teklif talebi/, bayilik: /^Bayilik başvurusu/ };
const BASARI = "Talebiniz bize ulaştı. Sizi telefonla arayacağız.";
const HATA_METNI = `Talebiniz iletilemedi. Lütfen WhatsApp'tan yazın veya ${firma.telefonlar[0].goster}'ü arayın.`;

async function formSenaryo(b, ad, tur, mod) {
  const istekler = [];
  const w3 = async (route) => {
    const req = route.request();
    istekler.push({ method: req.method(), body: req.postData() });
    if (mod === "basarili") { await new Promise((r) => setTimeout(r, 600)); return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, message: "Email sent successfully!" }) }); }
    if (mod === "500") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ success: false, message: "Server error" }) });
    if (mod === "500-yalan") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ success: true }) });
    if (mod === "basarisiz") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: false, message: "Invalid access key" }) });
    if (mod === "html") return route.fulfill({ status: 200, contentType: "text/html", body: "<html>bakım</html>" });
    return route.abort("failed"); // ağ hatası
  };
  const ctx = await baglam(b, ad, w3);
  const p = await ctx.newPage();
  const konsol = konsolIzle(p);
  await p.goto(U(SAYFA[tur]()));
  const f = p.locator(`form[data-form=${tur}]`);
  const etiket = `[${ad}] ${tur} formu`;
  if (mod === "bos") {
    await f.locator('button[type="submit"]').click();
    await p.waitForTimeout(500);
    const hatalar = await f.locator(".hata:not([hidden])").count();
    const durumGorunur = await f.locator(".durum").isVisible();
    const odak = await p.evaluate(() => document.activeElement && document.activeElement.getAttribute("aria-invalid"));
    ok(istekler.length === 0, `${etiket}: boş gönderimde istek gitmiyor`, `${istekler.length} istek`);
    ok(hatalar >= (tur === "teklif" ? 5 : 7) && !durumGorunur && odak === "true", `${etiket}: boş gönderimde ${hatalar} alan hatası, odak ilk hatalı alanda, durum kutusu yok`);
    const renk = await f.locator(".hata:not([hidden])").first().evaluate((e) => getComputedStyle(e).color);
    ok(hex(rgb(renk)) === "#B42318", `${etiket}: hata metni rengi #B42318`, hex(rgb(renk)));
    // Geçersiz telefon
    await DOLDUR[tur](f);
    const telAd = tur === "teklif" ? "Telefon" : "Cep telefonu";
    await f.locator(`[name="${telAd}"]`).fill("12345");
    await f.locator('button[type="submit"]').click();
    await p.waitForTimeout(300);
    ok(istekler.length === 0 && (await f.locator(`[name="${telAd}"][aria-invalid="true"]`).count()) === 1, `${etiket}: kısa telefon numarası reddediliyor, istek gitmiyor`);
    if (ad === "mobil" && EKRAN) await f.screenshot({ path: path.join(EKRAN, `mobil-${tur}-form-hatalar.png`) });
    await ctx.close(); return;
  }
  await DOLDUR[tur](f);
  if (mod === "balkupu") await f.evaluate((form) => { form.querySelector('[name="botcheck"]').checked = true; });
  await f.locator('button[type="submit"]').click();
  if (mod === "basarili") {
    await p.waitForTimeout(150);
    const dugme = f.locator('button[type="submit"]');
    ok((await dugme.textContent()).trim() === "Gönderiliyor…" && await dugme.isDisabled(), `${etiket}: beklerken buton "Gönderiliyor…" ve pasif`);
  }
  await p.waitForTimeout(mod === "basarili" ? 1200 : 900);
  const durumMetni = ((await f.locator(".durum").isVisible()) ? await f.locator(".durum").innerText() : "").replace(/\s+/g, " ");
  if (mod === "balkupu") {
    ok(istekler.length === 0, `${etiket}: bal küpü (botcheck) işaretliyse istek gönderilmiyor`, `${istekler.length} istek gitti, gövdedeki botcheck=${istekler[0] && JSON.parse(istekler[0].body || "{}").botcheck}`);
    ok(!durumMetni.includes("ulaştı"), `${etiket}: bal küpünde "ulaştı" yazmıyor`, durumMetni);
    await ctx.close(); return;
  }
  ok(istekler.length === 1 && istekler[0].method === "POST", `${etiket} [${mod}]: tek POST https://api.web3forms.com/submit`, `${istekler.length} istek`);
  if (istekler[0]) {
    let j = {};
    try { j = JSON.parse(istekler[0].body); } catch (e) { /* */ }
    if (mod === "basarili" || mod === "500") {
      ok(j.access_key === KEY, `${etiket}: JSON access_key = ${KEY}`, String(j.access_key));
      ok(KONU[tur].test(j.subject || ""), `${etiket}: konu "${tur === "teklif" ? "Teklif talebi…" : "Bayilik başvurusu…"}"`, j.subject);
      if (tur === "teklif") ok(/110 mm/.test(j.subject) && /Erzurum/.test(j.subject), `${etiket}: konu çap ve ili içeriyor`, j.subject);
      const eksik = Object.entries(BEKLENEN[tur]).filter(([k, v]) => j[k] !== v).map(([k, v]) => `${k}=${JSON.stringify(j[k])} (beklenen ${v})`);
      ok(eksik.length === 0, `${etiket}: JSON'da tüm alanlar doğru (${Object.keys(BEKLENEN[tur]).length} alan)`, eksik.join("; "));
      ok(j.botcheck === false || j.botcheck === "" || j.botcheck === undefined, `${etiket}: botcheck boş/false`, JSON.stringify(j.botcheck));
      ok(j.replyto === BEKLENEN[tur]["E-posta"], `${etiket}: replyto e-posta`, String(j.replyto));
    }
  }
  if (mod === "basarili") {
    ok(durumMetni.includes(BASARI), `${etiket}: success:true -> "${BASARI}"`, durumMetni);
    const renk = await f.locator(".durum").evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
    ok(hex(rgb(renk[0])) === "#1C7C45" || hex(rgb(renk[0])) === "#14233A", `${etiket}: başarı kutusu renkleri (${hex(rgb(renk[0]))} / ${hex(rgb(renk[1]))})`);
    ok((await f.locator('[name="Ad Soyad"], [name="Yetkili Ad Soyad"]').first().inputValue()) === "", `${etiket}: başarıdan sonra form temizlendi`);
    if (ad === "mobil" && EKRAN) await f.locator(".durum").screenshot({ path: path.join(EKRAN, `mobil-${tur}-basarili.png`) });
  } else {
    ok(!/ulaştı|gönderildi|iletildi\b/i.test(durumMetni), `${etiket} [${mod}]: başarı metni YOK`, durumMetni);
    ok(durumMetni.includes(HATA_METNI), `${etiket} [${mod}]: hata metni "${HATA_METNI}"`, durumMetni);
    const rol = await f.locator(".durum").getAttribute("role");
    ok(rol === "alert", `${etiket} [${mod}]: durum role="alert"`, String(rol));
    const wa = await f.locator(`.durum a[href^="https://wa.me/${WA}?text="]`).first().getAttribute("href").catch(() => null);
    const metin = wa ? decodeURIComponent(wa.split("text=")[1]) : "";
    const icerik = tur === "teklif" ? ["110", "600 adet", "Test Çiftçi", "Erzurum"] : ["bayilik", "Test Zirai Ltd", "Kars", "Sarıkamış"];
    ok(!!wa && icerik.every((x) => metin.includes(x)), `${etiket} [${mod}]: wa.me/${WA} yedek bağlantısı hazır metinle`, wa ? metin.slice(0, 120) : "bağlantı yok");
    ok((await f.locator(`.durum a[href="tel:${firma.telefonlar[0].tel}"]`).count()) === 1, `${etiket} [${mod}]: durum kutusunda Ara bağlantısı`);
    ok((await f.locator('[name="Ad Soyad"], [name="Yetkili Ad Soyad"]').first().inputValue()) !== "", `${etiket} [${mod}]: hata sonrası girilen bilgiler kaybolmadı`);
    if (ad === "mobil" && EKRAN && mod === "ag") await f.locator(".durum").screenshot({ path: path.join(EKRAN, `mobil-${tur}-hata-whatsapp.png`) });
  }
  const gercekHata = konsol.filter((m) => !/Failed to load resource|ERR_FAILED|500/.test(m));
  ok(gercekHata.length === 0, `${etiket} [${mod}]: JS hatası yok`, gercekHata.join(" | "));
  await ctx.close();
}

async function formlar(b) {
  for (const tur of ["teklif", "bayilik"]) {
    for (const mod of ["bos", "basarili", "500", "500-yalan", "basarisiz", "html", "ag", "balkupu"]) await formSenaryo(b, "mobil", tur, mod);
    for (const mod of ["bos", "basarili", "ag"]) await formSenaryo(b, "masaustu", tur, mod);
  }
  // Kangal teklif: çap yazılır, birim metre
  const istek = [];
  const ctx = await baglam(b, "mobil", (r) => { istek.push(r.request().postData()); return r.fulfill({ status: 200, contentType: "application/json", body: '{"success":true}' }); });
  const p = await ctx.newPage();
  await p.goto(U(`/urunler/${kangal.slug}/`));
  const f = p.locator("form[data-form=teklif]");
  await f.locator('input[data-cap="kangal"]').fill("63");
  await DOLDUR.teklif(f);
  await f.locator('button[type="submit"]').click();
  await p.waitForTimeout(800);
  const j = istek[0] ? JSON.parse(istek[0]) : {};
  ok(j["Ürün"] === "Kangal boru" && j["Çap (mm)"] === "63" && j["Miktar"] === "600 metre" && /kangal/.test(j.subject || ""), "kangal teklifi: ürün, yazılan çap 63, birim metre JSON'da", JSON.stringify(j).slice(0, 200));
  await f.locator('input[data-cap="kangal"]').fill("20");
  await DOLDUR.teklif(f);
  await f.locator('button[type="submit"]').click();
  await p.waitForTimeout(300);
  ok(istek.length === 1, "kangal çapı 32–125 dışında (20) reddediliyor");
  await ctx.close();
}

// ---------- 4. Bağlantılar ve mobil çubuk ----------
async function baglantilar(b) {
  const tumHref = new Set();
  const ctx = await baglam(b, "masaustu");
  const p = await ctx.newPage();
  for (const s of gercekSayfalar()) {
    await p.goto(U(s));
    (await p.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")))).forEach((h) => tumHref.add(h));
    // Telefon metni ile tel: linki birebir aynı mı
    const uyumsuz = await p.$$eval('a[href^="tel:"]', (as) => as.map((a) => [a.getAttribute("href").slice(4), a.textContent.replace(/[^\d]/g, "")]).filter(([t, m]) => m.length >= 10 && ("+90" + m.replace(/^0/, "")) !== t && ("+" + m) !== t));
    ok(uyumsuz.length === 0, `${s}: görünen numara ile tel: bağlantısı aynı`, JSON.stringify(uyumsuz));
  }
  const h = [...tumHref];
  ok(h.includes("tel:+905318277753"), "tel:+905318277753 var");
  ok(h.includes("tel:+905414257762"), "tel:+905414257762 var");
  ok(h.some((x) => x.startsWith(`https://wa.me/${WA}?text=`)), `wa.me/${WA}?text=… bağlantısı var`);
  const yt = h.filter((x) => x.startsWith("https://www.google.com/maps/dir/?api=1&destination="));
  ok(yt.length > 0 && /ERPAS|Pasinler/i.test(decodeURIComponent(yt[0])), "Google Maps yol tarifi (maps/dir/?api=1&destination=…) var", yt[0]);
  ok(h.some((x) => /^https:\/\/www\.instagram\.com\/erpas\.plastik25\/?$/.test(x)), "Instagram bağlantısı var");
  const yeniSekme = await (async () => { await p.goto(U("/iletisim/")); return p.$$eval('a[href^="http"]', (as) => as.filter((a) => a.target === "_blank" && !/noopener/.test(a.rel)).length); })();
  ok(yeniSekme === 0, "yeni sekmede açılan dış bağlantılarda rel=noopener");
  ok(!(await p.locator(".mobil-cubuk").isVisible()), "[masaüstü] mobil sabit çubuk gizli");
  await ctx.close();

  const m = await baglam(b, "mobil");
  const q = await m.newPage();
  for (const s of ["/", `/urunler/${urunCap("110").slug}/`, "/bayilik/"]) {
    await q.goto(U(s));
    const cubuk = q.locator(".mobil-cubuk");
    const bilgi = await cubuk.evaluate((e) => ({ etiketler: [...e.querySelectorAll("a")].map((a) => a.firstChild && [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("")), hrefler: [...e.querySelectorAll("a")].map((a) => a.getAttribute("href")), alt: e.getBoundingClientRect().bottom, yuk: e.getBoundingClientRect().height }));
    ok(await cubuk.isVisible() && Math.abs(bilgi.alt - 844) < 2, `[mobil] ${s} sabit çubuk ekranın altında görünür`);
    ok(JSON.stringify(bilgi.etiketler) === JSON.stringify(["Ara", "WhatsApp", "Teklif"]), `[mobil] ${s} çubuk sırası Ara | WhatsApp | Teklif`, JSON.stringify(bilgi.etiketler));
    ok(bilgi.hrefler[0] === "tel:+905318277753" && bilgi.hrefler[1].startsWith(`https://wa.me/${WA}`) && /#teklif$/.test(bilgi.hrefler[2]), `[mobil] ${s} çubuk bağlantıları doğru`, bilgi.hrefler.join(" | "));
    await q.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await q.waitForTimeout(200);
    const sonAlt = await q.evaluate(() => document.querySelector(".telif").getBoundingClientRect().bottom);
    ok(sonAlt <= 844 - bilgi.yuk + 1, `[mobil] ${s} sayfa sonu (telif satırı) çubuğun altında kalmıyor`, `telif alt=${sonAlt}, çubuk üst=${844 - bilgi.yuk}`);
    // Dokunma hedefleri
    const kucuk = await q.$$eval(".dugme, .mobil-cubuk a", (as) => as.filter((a) => a.offsetParent && a.getBoundingClientRect().height < 44).map((a) => a.textContent.trim().slice(0, 30) + ":" + Math.round(a.getBoundingClientRect().height)));
    ok(kucuk.length === 0, `[mobil] ${s} butonlar en az 44px yüksek`, kucuk.join(", "));
  }
  await m.close();
}

// ---------- 5. Ürünler -> kart -> İncele -> detay -> Teklif Al ----------
async function inceleAkisi(b) {
  const ctx = await baglam(b, "mobil");
  const p = await ctx.newPage();
  const konsol = konsolIzle(p);
  for (const sayfa of ["/", "/urunler/"]) {
    await p.goto(U(sayfa));
    // İç içe etkileşimli öğe yok; kartta yalnız iki odaklanabilir öğe (İncele + Hemen teklif al)
    const ic = await p.$$eval(".izgara-kart .kart", (ks) => ks.map((k) => ({ ice: k.querySelectorAll("a a, a button, button a, a [tabindex], button button").length, odak: k.querySelectorAll("a[href], button, input, select, textarea, [tabindex]").length })));
    ok(ic.length === 5 && ic.every((x) => x.ice === 0 && x.odak === 2), `${sayfa}: 5 kartta iç içe etkileşimli öğe yok, kart başına 2 odaklanabilir öğe`, JSON.stringify(ic));
  }
  for (const u of [...CAPLAR.map(urunCap), kangal]) {
    const cap = u.aile === "mandalli" ? String(u.cap) : null;
    const rozet = cap ? `Ø${cap} mm` : "Ø32–125 mm";
    await p.goto(U("/urunler/"));
    const kart = p.locator(".izgara-kart .kart").filter({ has: p.locator(".cap-rozet", { hasText: new RegExp(`^${rozet}$`) }) });
    const incele = kart.locator("a", { hasText: /^İncele/ });
    if (!ok((await incele.count()) === 1, `/urunler/: ${rozet} kartında tek 'İncele' düğmesi`)) continue;
    await incele.scrollIntoViewIfNeeded();
    await Promise.all([p.waitForURL(`**/urunler/${u.slug}/`), incele.tap()]);
    const g = await p.locator("[data-ana-gorsel]").evaluate((i) => ({ src: i.getAttribute("src"), alt: i.alt, w: i.naturalWidth }));
    const beklenenSrc = u.gorsel ? u.gorsel : (u.aile === "kangal" ? "/assets/img/kangal-boru-cizim.svg" : "/assets/img/mandalli-boru-cizim.svg");
    const beklenenAlt = u.gorsel ? u.gorselAlt : (u.aile === "kangal" ? /kangal/i : /mandallı/i);
    const h1 = (await p.locator("h1").textContent()).trim();
    ok(h1 === u.ad && g.src === BASE + beklenenSrc && g.w > 0 && (beklenenAlt instanceof RegExp ? beklenenAlt.test(g.alt) : g.alt === beklenenAlt),
      `'İncele' (${rozet}) -> /urunler/${u.slug}/, H1 "${u.ad}", doğru görsel ve alt metin`, `h1=${h1} src=${g.src} alt=${g.alt}`);
    ok((await p.locator(".urun-bilgi .cap-rozet").textContent()) === rozet, `${u.slug}: detayda rozet ${rozet}`);
    ok((await p.locator("form[data-form=teklif] [data-urun-sec]").inputValue()) === (cap ? "Mandallı boru" : "Kangal boru") && (!cap || (await p.locator('form[data-form=teklif] select[data-cap="mandalli"]').inputValue()) === cap), `${u.slug}: formda ürün${cap ? " ve çap " + cap : ""} seçili`);
    const secilen = (await p.locator("[data-secilen-metin]").textContent()).trim();
    ok(secilen === (cap ? `${cap} mm mandallı yağmurlama borusu` : "Kangal boru"), `${u.slug}: form üstünde "Seçilen: ${secilen}"`);
    // Doğrulanmış teknik tablo: veri kadar satır, boş satır yok; boş alanların blokları yok
    const tablo = await p.$$eval(".teknik-tablo tr", (tr) => tr.map((r) => [r.querySelector("th").textContent.trim(), r.querySelector("td").textContent.trim()]));
    const beklenen = (u.ozellikler || []).filter((o) => o.ad && o.deger).map((o) => [o.ad, o.deger]);
    ok(JSON.stringify(tablo) === JSON.stringify(beklenen), `${u.slug}: teknik tablo yalnız doğrulanmış ${beklenen.length} satır`, JSON.stringify(tablo));
    const bos = await p.evaluate(() => ({ video: !!document.querySelector("#h-video, video, iframe[src*=youtube]"), kod: !!document.querySelector(".urun-kodu"), ek: !!document.querySelector("#h-ek"), kucuk: document.querySelectorAll("[data-kucuk]").length }));
    const fotoSayisi = new Set([u.gorsel, ...(u.galeri || []).map((g) => g.dosya)].filter(Boolean)).size;
    const beklenenKucuk = fotoSayisi >= 2 ? fotoSayisi : 0;
    ok(!bos.video && !bos.kod && !bos.ek && bos.kucuk === beklenenKucuk, `${u.slug}: video/ürün kodu/ek parçalar boş -> blok yok; küçük resim şeridi ${beklenenKucuk} (fotoğraf sayısı ${fotoSayisi})`, JSON.stringify(bos));
    // Diğer ölçüler: kendisi hariç tüm ürünler, her biri kendi sayfasına İncele
    const diger = await p.$$eval("#h-diger ~ .izgara-kart .dugme-incele", (as) => as.map((a) => a.getAttribute("href")));
    const bekD = urunler.filter((x) => x.slug !== u.slug).map((x) => `${BASE}/urunler/${x.slug}/`);
    ok(JSON.stringify(diger) === JSON.stringify(bekD), `${u.slug}: 'Diğer ölçüler' ${bekD.length} kart, her biri doğru sayfaya İncele`, JSON.stringify(diger));
  }
  // Kartın tamamı tıklanır: görsele dokununca da detay açılır
  await p.goto(U("/"));
  const k110 = p.locator("#kart-" + urunCap("110").slug);
  await k110.locator("img").scrollIntoViewIfNeeded();
  const kutu = await k110.locator(".kart-gorsel img").boundingBox();
  const katman = await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.className || "", [kutu.x + kutu.width / 2, kutu.y + kutu.height / 2]);
  ok(katman.includes("dugme-incele"), "Kart görselinin üstündeki tıklama katmanı İncele bağlantısı", katman);
  await Promise.all([p.waitForURL(`**/urunler/${urunCap("110").slug}/`), p.touchscreen.tap(kutu.x + kutu.width / 2, kutu.y + kutu.height / 2)]);
  ok(p.url().endsWith(`/urunler/${urunCap("110").slug}/`), "Kart görseline dokununca 110 mm detay sayfası açılıyor (kartın tamamı tıklanır)");
  // Büyüt: klavye ile aç, Escape ile kapat, odak geri dönsün; dokunarak aç, Kapat ile kapat
  await p.locator("[data-buyut]").focus();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(150);
  const acik = await p.evaluate(() => { const d = document.querySelector("dialog.buyutme"); const i = d.querySelector("img"); return { acik: d.open, src: i && i.getAttribute("src"), alt: i && i.alt, odak: document.activeElement.textContent.trim(), url: location.href }; });
  ok(acik.acik && acik.src === (await p.locator("[data-ana-gorsel]").getAttribute("src")) && !!acik.alt && acik.odak === "Kapat" && !acik.url.includes(".svg"), "Büyüt (Enter): <dialog> açılıyor, aynı görsel + alt metin, odak 'Kapat'ta", JSON.stringify(acik));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  const kapali = await p.evaluate(() => ({ acik: document.querySelector("dialog.buyutme").open, odak: document.activeElement.hasAttribute("data-buyut") }));
  ok(!kapali.acik && kapali.odak, "Escape büyütmeyi kapatıyor, odak 'Büyüt'e dönüyor", JSON.stringify(kapali));
  await p.locator("[data-ana-gorsel]").tap();
  await p.waitForTimeout(150);
  const acik2 = await p.evaluate(() => document.querySelector("dialog.buyutme").open);
  await p.locator("[data-kapat]").tap();
  await p.waitForTimeout(150);
  ok(acik2 && !(await p.evaluate(() => document.querySelector("dialog.buyutme").open)), "Fotoğrafa dokununca büyütme açılıyor, 'Kapat' kapatıyor");
  ok(konsol.length === 0, "İncele akışında konsol hatası yok", konsol.join(" | "));
  await ctx.close();

  // Mobil: ana sayfadaki 90 mm kartı -> İncele -> Teklif Al -> gönder; talepte 90 mm, WhatsApp metinlerinde 90 mm
  const istekler = [];
  const ctx2 = await baglam(b, "mobil", async (route) => { istekler.push(route.request().postData()); return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) }); });
  const q = await ctx2.newPage();
  await q.goto(U("/"));
  const k90 = q.locator(".izgara-kart .kart").filter({ has: q.locator(".cap-rozet", { hasText: /^Ø90 mm$/ }) });
  await k90.locator(".dugme-incele").scrollIntoViewIfNeeded();
  await Promise.all([q.waitForURL(`**/urunler/${urunCap("90").slug}/`), k90.locator(".dugme-incele").tap()]);
  const wa90 = "Merhaba, 90 mm mandallı yağmurlama borusu (90'lık) için fiyat istiyorum. Miktar: ___ adet. İl: ___";
  const waCta = decodeURIComponent((await q.getAttribute(".urun-cta .dugme-wa", "href")).split("text=")[1]);
  const waCubuk = decodeURIComponent((await q.getAttribute(".mobil-cubuk .wa", "href")).split("text=")[1]);
  ok(waCta === wa90 && waCubuk === wa90, "[mobil] 90 mm detay: CTA ve alt çubuk WhatsApp metni '90 mm … (90'lık)' içeriyor", `${waCta} | ${waCubuk}`);
  await q.locator(".urun-cta .dugme-ana").tap();
  await q.waitForFunction(() => { const t = document.getElementById("teklif").getBoundingClientRect().top; return t >= -5 && t < innerHeight; }, null, { timeout: 3000 }).catch(() => {});
  const ust = await q.evaluate(() => document.getElementById("teklif").getBoundingClientRect().top);
  ok(ust >= -5 && ust < 844, "[mobil] 'Teklif Al' forma kaydırıyor", `top=${ust}`);
  const f = q.locator("form[data-form=teklif]");
  ok((await f.locator('select[data-cap="mandalli"]').inputValue()) === "90", "[mobil] 90 mm sayfasında form çapı 90 seçili");
  await DOLDUR.teklif(f);
  await f.locator('button[type="submit"]').tap();
  await q.waitForTimeout(900);
  const j = istekler[0] ? JSON.parse(istekler[0]) : {};
  ok(istekler.length === 1 && j["Ürün"] === "Mandallı boru" && j["Çap (mm)"] === "90" && /90 mm/.test(j.subject || "") && j.access_key === KEY, "[mobil] 90 mm detaydan gönderilen talepte Çap (mm)=90 ve konu '90 mm' (Web3Forms'a giden JSON)", JSON.stringify(j).slice(0, 220));
  ok((await f.locator(".durum").innerText()).includes(BASARI), "[mobil] 90 mm talebi: sunucu success:true -> 'Talebiniz bize ulaştı'");
  // Ağ hatasında WhatsApp yedeği de 90 mm içermeli
  await ctx2.unroute(() => true).catch(() => {});
  await ctx2.close();
  const ctx3 = await baglam(b, "mobil", (route) => route.abort("failed"));
  const r = await ctx3.newPage();
  await r.goto(U(`/urunler/${urunCap("90").slug}/?urun=mandalli&cap=90#teklif`));
  const f3 = r.locator("form[data-form=teklif]");
  await DOLDUR.teklif(f3);
  await f3.locator('button[type="submit"]').tap();
  await r.waitForTimeout(900);
  const yedek = decodeURIComponent(((await f3.locator('.durum a[href*="wa.me"]').first().getAttribute("href")) || "").split("text=")[1] || "");
  ok(/Çap \(mm\): 90/.test(yedek) && /Mandallı boru/.test(yedek), "[mobil] gönderim başarısızsa WhatsApp yedek mesajı 'Çap (mm): 90' içeriyor", yedek.slice(0, 160));
  // Seçim değişince "Seçilen" satırı güncelleniyor
  await f3.locator('select[data-cap="mandalli"]').selectOption("125");
  ok((await r.locator("[data-secilen-metin]").textContent()).trim() === "125 mm mandallı yağmurlama borusu" && await r.locator("[data-secilen-gorsel]").isHidden(), "Formda çap 125'e değişince 'Seçilen' satırı güncelleniyor (90 mm görseli gizleniyor)");
  await ctx3.close();
}

// ---------- 6. Brif uyumu ----------
async function brif(b) {
  const ctx = await baglam(b, "masaustu");
  const p = await ctx.newPage();
  await p.goto(U("/"));
  const stil = (sel, ...props) => p.locator(sel).first().evaluate((e, props) => { const c = getComputedStyle(e); return Object.fromEntries(props.map((x) => [x, c[x]])); }, props);
  const etkinZemin = (sel) => p.locator(sel).first().evaluate((e) => { for (let x = e; x; x = x.parentElement) { const bg = getComputedStyle(x).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return bg; } return "rgb(255, 255, 255)"; });
  const renkKontrol = async (ad, sel, beklenenRenk, beklenenZemin, enAz = 4.5) => {
    const c = await stil(sel, "color");
    const z = await etkinZemin(sel);
    const cr = kontrast(rgb(c.color), rgb(z));
    ok(hex(rgb(c.color)) === beklenenRenk, `${ad}: yazı rengi ${beklenenRenk}`, hex(rgb(c.color)));
    if (beklenenZemin) ok(hex(rgb(z)) === beklenenZemin, `${ad}: zemin ${beklenenZemin}`, hex(rgb(z)));
    ok(cr >= enAz, `${ad}: kontrast ${cr.toFixed(2)} ≥ ${enAz}`, cr.toFixed(2));
    return cr;
  };
  // Palet B (brif 13): hesaplanan renkler
  await renkKontrol("Gövde metni / sayfa zemini (body)", "body", "#14233A", "#FFFFFF");
  await renkKontrol("Header", "header.baslik .logo strong", "#FFFFFF", "#3263A5");
  await renkKontrol("Footer", "footer.alt-bilgi p", "#C9D3E0", "#0B2A55");
  await renkKontrol("Slider 'Teklif Al'", ".slayt.aktif .dugme-ana", "#14233A", "#F28A1E");
  await renkKontrol("Header 'Teklif Al'", ".menu-teklif .dugme-ana", "#14233A", "#F28A1E");
  await renkKontrol("WhatsApp ile yazın", ".bolum-yesil .dugme-wa", "#FFFFFF", "#1C7C45");
  await renkKontrol("Metin içi link", "#h-fabrika ~ p a", "#2B5797", null);
  await renkKontrol("H2 başlık", "#h-urunler", "#14233A", "#EAF2FB");
  await renkKontrol("İkincil buton (Yol Tarifi Al)", ".iletisim-liste .dugme-ikincil", "#2B5797", "#FFFFFF");
  await renkKontrol("'Fabrikadan doğrudan satış' zemini", "#h-nasil", "#14233A", "#E9F5EC");
  await renkKontrol("Bayilik bandı", "#h-bayilik-bant", "#FFFFFF", "#1E6B3C");
  await renkKontrol("Bayilik bandı düğmesi (Teklif Al stili)", ".bant-yesil .dugme-ana", "#14233A", "#F28A1E");
  await renkKontrol("Slider rozeti", ".slayt.aktif .slayt-rozet", "#14233A", "#F28A1E");
  const ik = await stil(".iletisim-liste .dugme-ikincil", "borderTopWidth", "borderTopColor");
  ok(ik.borderTopWidth === "2px" && hex(rgb(ik.borderTopColor)) === "#2B5797", "İkincil buton: 2px #2B5797 kenar", JSON.stringify(ik));
  const lk = await stil("#h-fabrika ~ p a", "textDecorationLine");
  ok(/underline/.test(lk.textDecorationLine), "Metin içi link altı çizili", lk.textDecorationLine);
  const cta = await stil(".slayt.aktif .dugme-ana", "height", "fontSize", "fontWeight");
  ok(parseFloat(cta.height) >= 48 && parseFloat(cta.fontSize) >= 16.9 && Number(cta.fontWeight) >= 700, "Teklif Al ≥48px yükseklik, 17px, 700", JSON.stringify(cta));
  const tema = await p.getAttribute('meta[name="theme-color"]', "content");
  ok(String(tema).toUpperCase() === "#3263A5", "theme-color #3263A5", tema);
  const font = await p.evaluate(async () => { await document.fonts.ready; return { h2: getComputedStyle(document.querySelector("#h-urunler")).fontFamily, govde: getComputedStyle(document.body).fontFamily, yuklu: document.fonts.check('700 26px "Barlow"', "Ölçünüzü seçin"), agirlik: getComputedStyle(document.querySelector("#h-urunler")).fontWeight }; });
  ok(/^"?Barlow/.test(font.h2) && font.agirlik === "700" && font.yuklu && /^system-ui/.test(font.govde), "Başlıklar Barlow 700 (self-host, yüklendi), gövde sistem yığını", JSON.stringify(font));
  // Odak halkası: klavyeyle açık zemindeki ilk bağlantıya gel
  let odak = null;
  for (let i = 0; i < 60; i++) {
    await p.keyboard.press("Tab");
    odak = await p.evaluate(() => { const e = document.activeElement; if (!e || e.closest(".koyu-alan, .slider") || e.classList.contains("atla") || e.closest(".mobil-cubuk") || e.tagName === "BODY") return null; const c = getComputedStyle(e); return { metin: e.textContent.trim().slice(0, 30), stil: c.outlineStyle, gen: c.outlineWidth, renk: c.outlineColor, bosluk: c.outlineOffset }; });
    if (odak) break;
  }
  ok(odak && odak.stil !== "none" && odak.gen === "3px" && hex(rgb(odak.renk)) === "#2B5797", "Odak halkası açık zeminde 3px #2B5797", JSON.stringify(odak));
  await p.goto(U("/"));
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
  const koyuOdak = await p.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return { el: e.className || e.tagName, renk: c.outlineColor, stil: c.outlineStyle }; });
  ok(hex(rgb(koyuOdak.renk)) === "#FFFFFF" && koyuOdak.stil !== "none", "Mavi zeminde (header logo) odak halkası 3px beyaz", JSON.stringify(koyuOdak));

  // Metinler (brif 13)
  const t = async (sel) => (await p.locator(sel).first().innerText()).replace(/\s+/g, " ").trim();
  const metinDugumleri = (sel) => p.$$eval(sel, (as) => as.map((a) => [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim()));
  ok((await t("h1")) === "Mandallı yağmurlama boruları", "H1 = 1. slayt başlığı", await t("h1"));
  const slaytMetin = await p.$$eval("[data-slayt]", (ss) => ss.map((s) => [s.querySelector(".slayt-baslik").textContent.trim(), s.querySelector(".slayt-alt").textContent.trim(), [...s.querySelectorAll(".slayt-dugmeler a")].map((a) => [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim())]));
  ok(JSON.stringify(slaytMetin) === JSON.stringify([
    ["Mandallı yağmurlama boruları", "75, 90, 110 ve 125 mm. Fabrikadan doğrudan satış, Türkiye geneline gönderim.", ["Teklif Al", "Ürünleri İncele"]],
    ["Pasinler'de üretiyoruz", "Borularımız Erzurum Pasinler'deki fabrikamızda üretilir.", ["Teklif Al", "Yol Tarifi Al"]],
    ["Türkiye geneline gönderim", "Toptan siparişlerinizi fabrikadan Türkiye geneline gönderiyoruz.", ["Teklif Al", "Bayilik Başvurusu"]],
  ]), "Slider metinleri ve düğmeleri brif 13 ile birebir", JSON.stringify(slaytMetin));
  const slaytHref = await p.$$eval("[data-slayt] .slayt-dugmeler a", (as) => as.map((a) => a.getAttribute("href")));
  ok(slaytHref[0] === `${BASE}/iletisim/#teklif` && slaytHref[1] === "#urunler" && slaytHref[2] === `${BASE}/iletisim/#teklif` && slaytHref[3].startsWith("https://www.google.com/maps/dir/?api=1&destination=") && slaytHref[5] === `${BASE}/bayilik/`, "Slider bağlantıları: Teklif Al -> site içi form, Ürünleri İncele -> #urunler, Yol Tarifi, Bayilik", JSON.stringify(slaytHref));
  const menu = await p.$$eval("#ana-menu a", (as) => as.map((a) => a.textContent.trim()));
  ok(JSON.stringify(menu) === JSON.stringify(["Ürünler", "Bayilik", "Hakkımızda", "İletişim", "Teklif Al"]), "Menü sırası: Ürünler · Bayilik · Hakkımızda · İletişim + Teklif Al", JSON.stringify(menu));
  ok((await p.getAttribute("header .logo", "href")) === (BASE || "") + "/", "Logo ana sayfaya gidiyor");
  ok((await p.getAttribute("header .baslik-ara", "href")) === "tel:+905318277753", "Header'da Ara bağlantısı (tel:)");
  const ikonlar = await p.$$eval('link[rel="icon"]', (ls) => ls.map((l) => l.getAttribute("href")));
  ok(ikonlar.some((h) => h.endsWith("/logo-yuvarlak-32.png")) && ikonlar.some((h) => h.endsWith("/logo-yuvarlak-192.png")), "Favicon: logo-yuvarlak 32 + 192", JSON.stringify(ikonlar));
  const bolumler = await p.$$eval("main > section", (ss) => ss.map((s) => s.className.split(" ")[0] + (s.querySelector("h2") ? ":" + s.querySelector("h2").textContent.trim() : "")));
  const sira = ["slider", "Ölçünüzü seçin", "Fabrikadan doğrudan satış", "Fabrika ve sevkiyat", "Doğu Anadolu'da bayimiz olun", "İletişim ve yol tarifi"];
  const idx = sira.map((x) => bolumler.findIndex((bb) => bb.includes(x)));
  ok(idx.every((x, i) => x >= 0 && (i === 0 || x > idx[i - 1])), "Ana sayfa bölüm sırası brif 13 ile aynı (slider, ölçü kartları, doğrudan satış, fabrika ve sevkiyat, bayilik bandı, iletişim)", JSON.stringify(bolumler));
  const adimD = await metinDugumleri(".bolum-yesil .dugmeler a");
  ok(JSON.stringify(adimD) === JSON.stringify(["Teklif Al", "WhatsApp ile yazın"]), "Doğrudan satış: Teklif Al (birincil) + WhatsApp ile yazın (ikincil)", JSON.stringify(adimD));
  const fabrikaFoto = await p.$$eval("#h-fabrika ~ .foto-izgara img", (is) => is.map((i) => i.getAttribute("src").split("/").pop()));
  ok(["erpas-fabrika-dis-cephe.jpg", "erpas-depo-mandalli-borular.jpg", "erpas-mandal-yakin.jpg"].every((f) => fabrikaFoto.includes(f)), "Fabrika ve sevkiyat: fabrika dış cephe, depo, mandal yakın plan fotoğrafları", JSON.stringify(fabrikaFoto));
  ok((await p.locator(".izgara-olcu .kart").count()) === 4 && (await p.locator(".izgara-kangal .kart").count()) === 1 && (await p.locator('#urunler a.dugme[href$="/urunler/"]').innerText()).trim() === "Tüm ürünler", "Ölçü kartları 4 + altında kangal kartı + 'Tüm ürünler'");
  const olcuSutun = await p.locator(".izgara-olcu").evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  ok(olcuSutun === 4, "Masaüstünde ölçü kartları 4 sütun", String(olcuSutun));
  const notlar = await p.$$eval(".izgara-olcu .kart", (ks) => ks.map((k) => (k.querySelector(".gorsel-not") || {}).textContent || ""));
  ok(JSON.stringify(notlar) === JSON.stringify(["Baskıdan doğrulandı", "Temsili görsel", "Temsili görsel", "Temsili görsel"]), "Kart notları: 75 'Baskıdan doğrulandı', diğerleri 'Temsili görsel'", JSON.stringify(notlar));
  const metinDugum = (a) => [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
  const kartlar = await p.$$eval(".izgara-kart .kart", (ks) => ks.map((k) => ({ rozet: k.querySelector(".cap-rozet").textContent, baslik: k.querySelector(".kart-baslik").textContent, piyasa: (k.querySelector(".piyasa") || {}).textContent || "", dugmeler: [...k.querySelectorAll(".dugme")].map((a) => [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim()), incele: k.querySelector(".dugme-incele").getAttribute("href"), teklif: [...k.querySelector(".kart-teklif").childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim(), teklifHref: k.querySelector(".kart-teklif").getAttribute("href") })));
  const PIY = { 75: "75'lik", 90: "90'lık", 110: "110'luk", 125: "125'lik" };
  ok(kartlar.length === 5 && CAPLAR.every((c, i) => kartlar[i].rozet === `Ø${c} mm` && kartlar[i].baslik === `${c} mm Mandallı Yağmurlama Borusu` && kartlar[i].piyasa === `Piyasada: ${PIY[c]} boru` && JSON.stringify(kartlar[i].dugmeler) === '["İncele"]' && kartlar[i].incele.endsWith(`/urunler/mandalli-yagmurlama-borusu-${c}/`) && kartlar[i].teklif === "Hemen teklif al" && kartlar[i].teklifHref.includes(`urun=mandalli&cap=${c}#teklif`)) && kartlar[4].rozet === "Ø32–125 mm" && kartlar[4].incele.endsWith(`/urunler/${kangal.slug}/`),
    "Kartlar (brif 09 §2): rozet Ø75…Ø125 + Ø32–125, başlık 'NN mm Mandallı Yağmurlama Borusu', 'Piyasada: …', tek düğme 'İncele' -> kendi sayfası, 'Hemen teklif al' (?urun=&cap=)", JSON.stringify(kartlar).slice(0, 400));
  await renkKontrol("Kart 'İncele' düğmesi", ".izgara-kart .dugme-incele", "#FFFFFF", "#2B5797", 7);
  await renkKontrol("Ölçü rozeti", ".izgara-kart .cap-rozet", "#FFFFFF", "#3263A5", 6);
  const rozetCizgi = await stil(".izgara-kart .cap-rozet", "borderBottomWidth", "borderBottomColor");
  ok(rozetCizgi.borderBottomWidth === "3px" && hex(rgb(rozetCizgi.borderBottomColor)) === "#F28A1E", "Çap rozeti: 3px #F28A1E alt çizgi", JSON.stringify(rozetCizgi));
  await renkKontrol("'Temsili görsel' etiketi", ".izgara-kart .gorsel-not", "#475569", "#FFFFFF", 4.5);
  const kartStil = await p.locator(".izgara-kart .kart").first().evaluate((k) => { const i = k.querySelector("img"); const r = i.getBoundingClientRect(); const d = k.querySelector(".dugme-incele"); return { oran: r.width / r.height, fit: getComputedStyle(i).objectFit, zemin: getComputedStyle(k.querySelector(".gorsel")).backgroundColor, dYuk: d.getBoundingClientRect().height, dGen: d.getBoundingClientRect().width, govdeGen: k.querySelector(".kart-govde").clientWidth - parseFloat(getComputedStyle(k.querySelector(".kart-govde")).paddingLeft) * 2, turuncu: [...k.querySelectorAll("*")].filter((e) => /rgb\(242, 138, 30\)/.test(getComputedStyle(e).backgroundColor)).length }; });
  ok(Math.abs(kartStil.oran - 4 / 3) < 0.02 && kartStil.fit === "cover" && hex(rgb(kartStil.zemin)) === "#EEF1F5", "Kart görseli 4:3, object-fit:cover, zemin #EEF1F5", JSON.stringify(kartStil));
  ok(kartStil.dYuk >= 48 && Math.abs(kartStil.dGen - kartStil.govdeGen) < 2 && kartStil.turuncu === 0, "'İncele' tam genişlik, ≥48px; kartta turuncu zemin yok", JSON.stringify(kartStil));
  const adimlar = await p.$$eval("#h-nasil ~ .adimlar h3", (h) => h.map((x) => x.textContent));
  ok(JSON.stringify(adimlar) === JSON.stringify(["Ölçüyü seçin", "Teklif isteyin", "Fabrikadan teslim veya sevkiyat"]), "Doğrudan satış: 3 adım brifle aynı", JSON.stringify(adimlar));
  ok((await p.locator('.bant a.dugme[href$="/bayilik/"]').innerText()).trim() === "Bayilik Başvurusu", "Bayilik bandı 'Bayilik Başvurusu' -> /bayilik/");
  ok((await p.locator("#h-iletisim ~ .iletisim-izgara iframe").count()) === 1 && (await p.locator('#h-iletisim ~ .iletisim-izgara a[href^="tel:"]').count()) === 2, "Ana sayfa iletişim: iki telefon + harita");
  ok((await p.locator('a[href$="/hakkimizda/"]', { hasText: "Hakkımızda" }).count()) >= 1, "Fabrika tanıtımında Hakkımızda bağlantısı");

  // Görseller: YZ afişi yok, çizimler "Temsili çizim"
  const tumGorsel = [];
  for (const s of gercekSayfalar()) {
    await p.goto(U(s));
    const g = await p.$$eval("img", (is) => is.map((i) => ({ src: i.getAttribute("src"), alt: i.getAttribute("alt"), not: i.closest("figure") && i.closest("figure").querySelector("figcaption") ? i.closest("figure").querySelector("figcaption").textContent.trim() : null, marka: !!i.closest("header .logo") })));
    g.forEach((x) => tumGorsel.push({ ...x, s }));
    const metin = await p.evaluate(() => document.body.innerText);
    const yasak = metin.match(/\b\d+([.,]\d+)?\s*(bar|atü|atm|PN\s?\d+)\b|₺|\bTL\b|\bTSE\b|\bISO\s?\d|sertifika|kapasite|\d+\s*yıl(lık)? (tecrübe|deneyim)|(19|20)\d\d'?(den|dan|ten|tan) beri|\d+\s*(saat|dakika|gün) içinde (dön|ara)/i);
    ok(!yasak, `${s}: teyitsiz fiyat/basınç/sertifika/yıl/kapasite/dönüş süresi yazılmamış`, yasak && yasak[0]);
  }
  const yz = tumGorsel.filter((x) => /afis|afiş|kampanya|poster|ig-\d|instagram|yz|ai[-_.]/i.test(x.src));
  ok(yz.length === 0, "YZ/afiş görseli kullanılmıyor", yz.map((x) => x.src).join(", "));
  const izinsiz = tumGorsel.filter((x) => !/(cizim\.svg|logo(-96)?\.jpg|\/uploads\/|\/img\/slider\/slide-\d-[a-z-]+-900x1200\.jpg)/.test(x.src));
  ok(izinsiz.length === 0, "Yalnız çizim, logo, panel yüklemesi ve ERPAS slider fotoğrafları kullanılıyor", izinsiz.map((x) => x.src).join(", "));
  const cizimNotsuz = tumGorsel.filter((x) => /cizim\.svg/.test(x.src) && x.not !== "Temsili çizim");
  ok(cizimNotsuz.length === 0, `Tüm çizimlerin (${tumGorsel.filter((x) => /cizim/.test(x.src)).length}) altında "Temsili çizim"`, cizimNotsuz.map((x) => x.s + " " + x.src).join(", "));
  const logoDis = tumGorsel.filter((x) => /logo/.test(x.src) && !x.marka);
  ok(logoDis.length === 0, "Logo yalnız marka alanında (header)", logoDis.map((x) => x.s).join(", "));
  const altBos = tumGorsel.filter((x) => !x.marka && !(x.alt || "").trim());
  ok(altBos.length === 0, "İçerik görsellerinde Türkçe alt metin dolu", altBos.map((x) => x.s + " " + x.src).join(", "));

  // Ürün sayfası etiketleri
  await p.goto(U(`/urunler/${urunCap("110").slug}/`));
  const ud = await p.$$eval(".urun-cta a", (as) => as.map((a) => [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim()));
  ok(JSON.stringify(ud) === JSON.stringify(["Teklif Al", "WhatsApp'tan Yaz", "Ara"]), "Ürün sayfası CTA bloğu: Teklif Al · WhatsApp'tan Yaz · Ara", JSON.stringify(ud));
  await renkKontrol("Ürün sayfası 'Teklif Al'", ".urun-cta .dugme-ana", "#14233A", "#F28A1E");
  await renkKontrol("Ürün sayfası 'WhatsApp'tan Yaz'", ".urun-cta .dugme-wa", "#FFFFFF", "#1C7C45");
  await renkKontrol("Ürün sayfası 'Ara'", ".urun-cta .dugme-ikincil", "#2B5797", "#FFFFFF");
  ok((await p.locator(".urun-cta .dugme-ana").getAttribute("href")).endsWith("#teklif"), "Ürün sayfası 'Teklif Al' -> #teklif");
  const etiketler = { diger: await t("#h-diger"), buyut: (await p.locator("[data-buyut]").evaluate(metinDugum)), kapat: (await p.locator("[data-kapat]").textContent()).trim(), gonder: (await p.locator("form[data-form=teklif] button[type=submit]").textContent()).trim() };
  ok(JSON.stringify(etiketler) === JSON.stringify({ diger: "Diğer ölçüler", buyut: "Büyüt", kapat: "Kapat", gonder: "Teklif İste" }), "Detay etiketleri birebir: Diğer ölçüler · Büyüt · Kapat · Teklif İste", JSON.stringify(etiketler));
  const cip = await p.locator(".cip-aktif").evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
  ok(hex(rgb(cip[1])) === "#F28A1E" && kontrast(rgb(cip[0]), rgb(cip[1])) >= 4.5, `Aktif çap çipi turuncu, yazı kontrastı ${kontrast(rgb(cip[0]), rgb(cip[1])).toFixed(2)}`, `${hex(rgb(cip[0]))} / ${hex(rgb(cip[1]))}`);
  const waUrun = decodeURIComponent((await p.getAttribute(".urun-cta .dugme-wa", "href")).split("text=")[1]);
  ok(waUrun === "Merhaba, 110 mm mandallı yağmurlama borusu (110'luk) için fiyat istiyorum. Miktar: ___ adet. İl: ___", "Ürün sayfası WhatsApp hazır mesajı brif 09 şablonuyla aynı", waUrun);
  await p.goto(U(`/urunler/${kangal.slug}/`));
  const waKangal = decodeURIComponent((await p.getAttribute(".urun-cta .dugme-wa", "href")).split("text=")[1]);
  ok(waKangal === "Merhaba, ___ mm kangal boru için fiyat istiyorum. Miktar: ___ metre. İl: ___", "Kangal sayfası WhatsApp mesajı brif 09 kangal şablonuyla aynı", waKangal);
  await p.goto(U(`/urunler/${urunCap("110").slug}/`));
  ok((await p.locator('form[data-form=teklif] button[type=submit]').innerText()).trim() === "Teklif İste", "Teklif formu gönder butonu 'Teklif İste'");
  const alanlar = await p.$$eval("form[data-form=teklif] label, form[data-form=teklif] legend", (ls) => ls.map((l) => l.textContent.replace(/\*|\(isteğe bağlı\)/g, "").trim()).filter(Boolean));
  const gerekli = ["Ürün", "Çap", "Miktar", "Ad Soyad", "Telefon", "İl", "İlçe", "Müşteri tipi", "Ne zaman lazım?", "Not", "E-posta"];
  ok(gerekli.every((x) => alanlar.includes(x)), "Teklif formunda brifteki tüm alanlar", gerekli.filter((x) => !alanlar.includes(x)).join(", "));
  const ilSayisi = await p.locator('form[data-form=teklif] select[name="İl"] option').count();
  ok(ilSayisi === 82, "İl listesi 81 il (+ boş seçenek)", String(ilSayisi));
  const soluk = await p.locator("form .yardim").first().evaluate((e) => getComputedStyle(e).color);
  ok(hex(rgb(soluk)) === "#475569", "Soluk metin (form yardım) #475569", hex(rgb(soluk)));

  // Bayilik
  await p.goto(U("/bayilik/"));
  const fayda = await p.$$eval(".fayda-liste h2", (h) => h.map((x) => x.textContent.trim()));
  ok(JSON.stringify(fayda) === JSON.stringify(["Fabrika fiyatı", "Bölgesel öncelik", "Sevkiyat"]), "Bayilik: önce 3 fayda", JSON.stringify(fayda));
  const sonra = await p.evaluate(() => { const h = [...document.querySelectorAll("h2")].find((x) => /Başvurudan sonra ne olur/.test(x.textContent)); const f = document.querySelector("form[data-form=bayilik]"); return !!h && !!(h.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); });
  ok(sonra, "Bayilik: 'Başvurudan sonra ne olur?' formdan önce");
  ok((await p.locator('form[data-form=bayilik] button[type=submit]').innerText()).trim() === "Başvuruyu Gönder", "Bayilik gönder butonu 'Başvuruyu Gönder'");
  const faal = await p.$$eval('select[name="Faaliyet alanı"] option', (o) => o.map((x) => x.textContent).slice(1));
  ok(JSON.stringify(faal) === JSON.stringify(["Zirai malzeme bayisi", "Tesisatçı", "Kooperatif", "Diğer"]), "Faaliyet alanı seçenekleri brifle aynı");
  // Her sayfada bayilik bağlantısı
  const bayiYok = [];
  for (const s of gercekSayfalar()) { await p.goto(U(s)); if ((await p.locator('a[href$="/bayilik/"]').count()) === 0) bayiYok.push(s); }
  ok(bayiYok.length === 0, "Her sayfada /bayilik/ bağlantısı var", bayiYok.join(", "));
  await ctx.close();

  // Mobil çubuk renkleri
  const m = await baglam(b, "mobil");
  const q = await m.newPage();
  await q.goto(U("/"));
  const cub = await q.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)); return { zemin: c(".mobil-cubuk").backgroundColor, ara: c(".mobil-cubuk a").color, wa: c(".mobil-cubuk .wa").backgroundColor, waYazi: c(".mobil-cubuk .wa").color, tek: c(".mobil-cubuk .teklif").backgroundColor, tekYazi: c(".mobil-cubuk .teklif").color }; });
  ok(hex(rgb(cub.zemin)) === "#0B2A55" && hex(rgb(cub.ara)) === "#FFFFFF", "Mobil çubuk zemini #0B2A55, Ara beyaz", JSON.stringify(cub));
  ok(hex(rgb(cub.wa)) === "#1C7C45" && hex(rgb(cub.waYazi)) === "#FFFFFF" && kontrast(rgb(cub.wa), rgb(cub.waYazi)) >= 4.5, `Mobil çubuk WhatsApp #1C7C45/beyaz (${kontrast(rgb(cub.wa), rgb(cub.waYazi)).toFixed(2)})`);
  ok(hex(rgb(cub.tek)) === "#F28A1E" && hex(rgb(cub.tekYazi)) === "#14233A", `Mobil çubuk Teklif #F28A1E/#14233A (${kontrast(rgb(cub.tek), rgb(cub.tekYazi)).toFixed(2)})`);
  // Ekran görüntüleri
  if (EKRAN) {
    fs.mkdirSync(EKRAN, { recursive: true });
    for (const [ad, s] of [["ana-sayfa", "/"], ["urun-110mm", `/urunler/${urunCap("110").slug}/`], ["bayilik", "/bayilik/"], ["iletisim", "/iletisim/"]]) {
      await q.goto(U(s)); await q.waitForTimeout(200);
      await q.screenshot({ path: path.join(EKRAN, `mobil-${ad}.png`), fullPage: true });
    }
  }
  await m.close();
}

// ---------- 7. Ana sayfa slider'ı ve ilk ekran (brif 13, rakip tablosu §a) ----------
async function slider(b) {
  const durum = (p) => p.evaluate(() => {
    const k = document.querySelector("[data-slider]");
    const ss = [...k.querySelectorAll("[data-slayt]")];
    return {
      aktif: Number(k.getAttribute("data-aktif")),
      gorunen: ss.findIndex((s) => s.classList.contains("aktif")),
      gizli: ss.map((s) => s.getAttribute("aria-hidden") === "true" && s.inert),
      nokta: [...k.querySelectorAll("[data-nokta]")].findIndex((n) => n.getAttribute("aria-current") === "true"),
      durdur: k.querySelector("[data-durdur]").getAttribute("aria-label"),
      oynuyor: window.__erpasSlider ? window.__erpasSlider.oynuyor() : null,
      canli: k.querySelector(".slaytlar").getAttribute("aria-live"),
    };
  });
  // --- Mobil: yapı, ilk ekran, düğmeler, kaydırma ---
  const ctx = await baglam(b, "mobil");
  const p = await ctx.newPage();
  const konsol = konsolIzle(p);
  await p.clock.install();
  await p.goto(U("/"));
  const yapi = await p.evaluate(() => {
    const k = document.querySelector("[data-slider]");
    const ss = [...k.querySelectorAll("[data-slayt]")];
    return {
      rol: k.getAttribute("role"), tanim: k.getAttribute("aria-roledescription"), ad: k.getAttribute("aria-label"),
      slayt: ss.map((s) => [s.getAttribute("role"), s.getAttribute("aria-roledescription"), s.getAttribute("aria-label")]),
      resim: ss.map((s) => { const i = s.querySelector("img"); const src = s.querySelector("source"); return { fp: i.getAttribute("fetchpriority"), lazy: i.getAttribute("loading"), mobil: i.getAttribute("src"), masa: src && src.getAttribute("srcset"), media: src && src.getAttribute("media") }; }),
      dugmeler: [...k.querySelectorAll(".slider-dugme")].map((d) => d.getAttribute("aria-label")),
      noktalar: k.querySelectorAll("button[data-nokta]").length,
    };
  });
  const n = yapi.slayt.length;
  ok(yapi.rol === "region" && yapi.tanim === "carousel" && !!yapi.ad, "Slider: role=region, aria-roledescription=carousel, adı var", JSON.stringify(yapi).slice(0, 200));
  ok(n >= 3 && yapi.slayt.every((s, i) => s[0] === "group" && s[1] === "slide" && s[2] === `${i + 1} / ${n}`), `Slider: ${n} slayt, her biri aria-roledescription=slide ve "i / ${n}" etiketli`, JSON.stringify(yapi.slayt));
  ok(yapi.resim[0].fp === "high" && !yapi.resim[0].lazy && yapi.resim.slice(1).every((r) => r.lazy === "lazy"), "Slider: 1. görsel eager + fetchpriority=high, diğerleri lazy", JSON.stringify(yapi.resim));
  ok(yapi.resim.every((r) => /-900x1200\.jpg$/.test(r.mobil) && /-1600x900\.jpg$/.test(r.masa) && /min-width/.test(r.media)), "Slider: <picture> mobil 900x1200, masaüstü 1600x900", JSON.stringify(yapi.resim));
  ok(JSON.stringify(yapi.dugmeler) === JSON.stringify(["Önceki slayt", "Durdur", "Sonraki slayt"]) && yapi.noktalar === n, "Slider: Önceki / Durdur / Sonraki düğmeleri (aria-label) ve nokta düğmeleri", JSON.stringify(yapi.dugmeler));
  let d = await durum(p);
  ok(d.aktif === 0 && d.nokta === 0 && JSON.stringify(d.gizli) === JSON.stringify(yapi.slayt.map((_, i) => i !== 0)) && d.oynuyor === true && d.canli === "off", "Slider başlangıç: 1. slayt aktif, diğerleri aria-hidden+inert, otomatik oynuyor, aria-live=off", JSON.stringify(d));
  // İlk ekran: 1. slayttaki iki düğme kaydırmadan görünür (alt çubuğun üstünde)
  const ilk = await p.evaluate(() => { const cubuk = document.querySelector(".mobil-cubuk").getBoundingClientRect().top; return [...document.querySelectorAll("[data-slayt]:first-child .slayt-dugmeler a")].map((a) => { const r = a.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return { metin: a.textContent.trim(), ust: Math.round(r.top), alt: Math.round(r.bottom), cubuk: Math.round(cubuk), ustte: document.elementFromPoint(x, y)?.closest("a") === a }; }); });
  ok(ilk.length === 2 && ilk.every((x) => x.ust >= 0 && x.alt <= x.cubuk && x.ustte) && (await p.evaluate(() => scrollY)) === 0, "[mobil 390] 1. slaytta 'Teklif Al' ve 'Ürünleri İncele' kaydırmadan görünür ve tıklanabilir", JSON.stringify(ilk));
  // Otomatik geçiş ~6 sn
  await p.clock.runFor(5500);
  ok((await durum(p)).aktif === 0, "Otomatik geçiş 6 sn'den önce olmuyor");
  await p.clock.runFor(1200);
  d = await durum(p);
  ok(d.aktif === 1 && d.nokta === 1 && d.gizli[0] && !d.gizli[1], "6 sn sonra 2. slayta geçiyor (nokta ve aria-hidden güncel)", JSON.stringify(d));
  await p.clock.runFor(700);
  // Sonraki / önceki / döngü
  const tikla = async (sel) => { await p.locator(sel).tap(); await p.clock.runFor(700); return durum(p); };
  d = await tikla("[data-sonraki]");
  ok(d.aktif === 2 && d.nokta === 2, "'Sonraki slayt' 3. slayta geçiyor", JSON.stringify(d));
  d = await tikla("[data-sonraki]");
  ok(d.aktif === 0 && d.nokta === 0, "Son slayttan 'Sonraki' 1. slayta dönüyor (sonsuz döngü)", JSON.stringify(d));
  d = await tikla("[data-onceki]");
  ok(d.aktif === n - 1, "1. slayttan 'Önceki' son slayta dönüyor", JSON.stringify(d));
  d = await tikla("[data-nokta='0']");
  ok(d.aktif === 0 && d.nokta === 0, "Nokta düğmesi ilgili slayta götürüyor, aria-current güncel", JSON.stringify(d));
  // Sola kayma: ileri geçişte gelen slayt sağdan gelir, giden sola çıkar
  await p.locator("[data-sonraki]").tap();
  await p.clock.runFor(300);
  const yon = await p.evaluate(() => { const ss = [...document.querySelectorAll("[data-slayt]")]; return { giden: ss[0].getBoundingClientRect().left, gelen: ss[1].getBoundingClientRect().left }; });
  ok(yon.giden < 0 && yon.gelen > 0, "İleri geçişte slaytlar sola kayıyor", JSON.stringify(yon));
  await p.clock.runFor(700);
  // Durdur / Oynat
  d = await tikla("[data-durdur]");
  ok(d.durdur === "Oynat" && d.oynuyor === false && d.canli === "polite", "'Durdur' -> etiket 'Oynat', otomatik geçiş duruyor, aria-live=polite", JSON.stringify(d));
  await p.locator("h2#h-urunler").evaluate((e) => { e.tabIndex = -1; e.focus(); });
  const once = (await durum(p)).aktif;
  await p.clock.runFor(13000);
  ok((await durum(p)).aktif === once, "Durdurulmuşken 13 sn'de slayt değişmiyor");
  d = await tikla("[data-durdur]");
  ok(d.durdur === "Durdur", "'Oynat' -> etiket tekrar 'Durdur'", JSON.stringify(d));
  // Odak slider içindeyken otomatik geçiş durur
  ok(d.oynuyor === false, "Odak slider içindeyken (düğmede) otomatik geçiş duruyor", JSON.stringify(d));
  await p.locator("h2#h-urunler").focus();
  ok((await durum(p)).oynuyor === true, "Odak slider'dan çıkınca otomatik geçiş sürüyor");
  // Sekme gizlenince durur
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  ok((await durum(p)).oynuyor === false, "Sekme gizlenince otomatik geçiş duruyor");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  ok((await durum(p)).oynuyor === true, "Sekme görünür olunca otomatik geçiş sürüyor");
  // Parmakla kaydırma (gerçek dokunma olayları, CDP)
  await p.evaluate(() => window.scrollTo(0, 0));
  const cdp = await ctx.newCDPSession(p);
  const kaydir = async (x1, x2, y) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y }] });
    for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / 6, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.clock.runFor(700);
    return durum(p);
  };
  const bas = (await durum(p)).aktif;
  d = await kaydir(320, 60, 250);
  ok(d.aktif === (bas + 1) % n, "Parmakla sola kaydırma sonraki slayta geçiyor", JSON.stringify({ bas, ...d }));
  d = await kaydir(60, 320, 250);
  ok(d.aktif === bas, "Parmakla sağa kaydırma önceki slayta dönüyor", JSON.stringify(d));
  d = await kaydir(200, 190, 250);
  ok(d.aktif === bas, "Küçük dokunuş (10 px) slayt değiştirmiyor", JSON.stringify(d));
  const kayma = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(kayma <= 0, "Slider yatay taşma yapmıyor", String(kayma));
  ok(konsol.length === 0, "Slider testinde konsol hatası yok", konsol.join(" | "));
  await ctx.close();

  // --- Azaltılmış hareket: otomatik geçiş kapalı, geçiş anında ---
  const az = await b.newContext({ viewport: VP.mobil, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await az.route((url) => !url.href.startsWith(KOKURL), (r) => r.fulfill({ status: 200, body: "" }));
  const q = await az.newPage();
  await q.clock.install();
  await q.goto(U("/"));
  await q.emulateMedia({ reducedMotion: "reduce" });
  d = await durum(q);
  ok(d.oynuyor === false && d.durdur === "Oynat", "prefers-reduced-motion: otomatik geçiş kapalı, düğme 'Oynat'", JSON.stringify(d));
  await q.clock.runFor(20000);
  ok((await durum(q)).aktif === 0, "prefers-reduced-motion: 20 sn'de slayt değişmiyor");
  await q.locator("[data-sonraki]").tap();
  const ani = await q.evaluate(() => { const ss = document.querySelectorAll("[data-slayt]"); return { sure: getComputedStyle(ss[1]).transitionDuration, sol: ss[1].getBoundingClientRect().left, aktif: document.querySelector("[data-slider]").getAttribute("data-aktif") }; });
  ok(ani.aktif === "1" && Math.abs(ani.sol) < 1 && /^0s/.test(ani.sure), "prefers-reduced-motion: 'Sonraki' anında geçiyor (geçiş süresi 0)", JSON.stringify(ani));
  await az.close();

  // --- Masaüstü: fareyle üzerine gelince durma, 4 İncele, yol tarifi ---
  const m = await baglam(b, "masaustu");
  const r = await m.newPage();
  await r.clock.install();
  await r.goto(U("/"));
  await r.mouse.move(5, 880);
  ok((await durum(r)).oynuyor === true, "[masaüstü] slider otomatik oynuyor");
  await r.hover(".slider .slayt-baslik");
  ok((await durum(r)).oynuyor === false, "[masaüstü] fare slider üzerindeyken otomatik geçiş duruyor");
  await r.mouse.move(5, 880);
  ok((await durum(r)).oynuyor === true, "[masaüstü] fare çıkınca otomatik geçiş sürüyor");
  // Fareyle sürükleme de çalışır
  const kutu = await r.locator(".slaytlar").boundingBox();
  await r.mouse.move(kutu.x + kutu.width * 0.8, kutu.y + 100); await r.mouse.down();
  await r.mouse.move(kutu.x + kutu.width * 0.3, kutu.y + 100, { steps: 6 }); await r.mouse.up();
  await r.clock.runFor(700);
  ok((await durum(r)).aktif === 1, "[masaüstü] fareyle sola sürükleme sonraki slayta geçiyor");
  const ilkMasa = await r.evaluate(() => [...document.querySelectorAll("[data-slayt]:first-child .slayt-dugmeler a")].map((a) => a.getBoundingClientRect().bottom));
  ok(ilkMasa.every((y) => y > 0 && y < 900), "[masaüstü] 1. slayt düğmeleri ilk ekranda", JSON.stringify(ilkMasa));
  const yt = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(firma.adres.hedef)}`;
  ok((await r.locator("#h-iletisim ~ .iletisim-izgara a.dugme-ikincil").getAttribute("href")) === yt && (await r.locator("#h-iletisim ~ .iletisim-izgara a.dugme-ikincil").evaluate((a) => [...a.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join("").trim())) === "Yol Tarifi Al", "Ana sayfa 'Yol Tarifi Al' -> Google Haritalar yol tarifi (hedef: ERPAS PLASTİK, Pasinler)", yt);
  ok((await r.locator("#h-iletisim ~ .iletisim-izgara a.dugme-ikincil").getAttribute("target")) === "_blank", "Yol tarifi yeni sekmede açılıyor");
  for (const cap of CAPLAR) {
    await r.goto(U("/"));
    const incele = r.locator(".izgara-olcu .kart").filter({ has: r.locator(".cap-rozet", { hasText: new RegExp(`^Ø${cap} mm$`) }) }).locator(".dugme-incele");
    await Promise.all([r.waitForURL(`**/urunler/mandalli-yagmurlama-borusu-${cap}/`), incele.click()]);
    const h1 = (await r.locator("h1").textContent()).trim();
    const sec = await r.locator('form[data-form=teklif] select[data-cap="mandalli"]').inputValue();
    const teknik = await r.evaluate(() => { const h = document.querySelector("#h-teknik"); const cta = document.querySelector(".urun-cta"); return { metin: h && h.textContent.trim(), sonra: !!(h && cta.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING), ust: h && Math.round(h.getBoundingClientRect().top) }; });
    ok(h1 === `${cap} mm Mandallı Yağmurlama Borusu` && sec === cap, `[masaüstü] ana sayfa ${cap} mm 'İncele' -> kendi sayfası, formda ${cap} seçili`, `h1=${h1} çap=${sec}`);
    ok(teknik.metin === "Teknik Özellikler" && teknik.sonra && teknik.ust < 900, `[masaüstü] ${cap} mm: 'Teknik Özellikler' CTA'dan hemen sonra, ilk ekranda`, JSON.stringify(teknik));
    const mandal = await r.$$eval("[data-kucuk] img", (is) => is.map((i) => [i.getAttribute("src").split("/").pop(), i.alt]));
    ok(mandal.some(([f, alt]) => f === "erpas-mandal-yakin.jpg" && /turuncu halka mandal yakın plan/i.test(alt)) && !mandal.some(([f, alt]) => f === "erpas-mandal-yakin.jpg" && /vana|ek parça|bağlantı parça/i.test(alt)), `[masaüstü] ${cap} mm galerisinde mandal yakın planı (parça etiketi yok)`, JSON.stringify(mandal));
  }
  ok((await r.locator("#h-ek").count()) === 0, "Ek parçalar bölümü yok (doğrulanmadı)");
  await m.close();

  // --- Mobil: 90 kartı -> İncele -> Teklif Al -> form 90 seçili; teknik özellikler CTA'nın hemen altında ---
  const m2 = await baglam(b, "mobil");
  const s2 = await m2.newPage();
  await s2.goto(U("/"));
  const k90 = s2.locator(".izgara-olcu .kart").filter({ has: s2.locator(".cap-rozet", { hasText: /^Ø90 mm$/ }) });
  await k90.locator(".dugme-incele").scrollIntoViewIfNeeded();
  await Promise.all([s2.waitForURL("**/urunler/mandalli-yagmurlama-borusu-90/"), k90.locator(".dugme-incele").tap()]);
  const sira = await s2.evaluate(() => { const cta = document.querySelector(".urun-cta").getBoundingClientRect(); const t = document.querySelector("#h-teknik").getBoundingClientRect(); return { ctaAlt: Math.round(cta.bottom), teknikUst: Math.round(t.top) }; });
  ok(sira.teknikUst > sira.ctaAlt && sira.teknikUst - sira.ctaAlt < 80, "[mobil] 90 mm: 'Teknik Özellikler' CTA bloğunun hemen altında", JSON.stringify(sira));
  ok((await s2.locator("header .menu-teklif a").getAttribute("href")) === "#teklif" && (await s2.locator(".mobil-cubuk .teklif").getAttribute("href")) === "#teklif", "[mobil] ürün sayfasında header ve alt çubuk 'Teklif' -> sayfadaki form");
  await s2.locator(".urun-cta .dugme-ana").tap();
  ok((await s2.locator('form[data-form=teklif] select[data-cap="mandalli"]').inputValue()) === "90" && (await s2.locator("[data-secilen-metin]").textContent()).trim() === "90 mm mandallı yağmurlama borusu", "[mobil] 90 mm 'Teklif Al' -> formda 90 seçili, 'Seçilen: 90 mm…'");
  await m2.close();

  // --- JS kapalı: 1. slayt görünür, diğerleri kaydırılarak erişilebilir ---
  const nj = await b.newContext({ viewport: VP.mobil, javaScriptEnabled: false });
  await nj.route((url) => !url.href.startsWith(KOKURL), (rt) => rt.fulfill({ status: 200, body: "" }));
  const t = await nj.newPage();
  await t.goto(U("/"));
  const njs = await t.evaluate(() => { const kutu = document.querySelector(".slaytlar"); const ss = [...document.querySelectorAll("[data-slayt]")]; return { ilkSol: Math.round(ss[0].getBoundingClientRect().left), kaydirilir: kutu.scrollWidth > kutu.clientWidth + 100, gizli: ss.filter((s) => s.hasAttribute("inert") || s.getAttribute("aria-hidden")).length, kontrol: getComputedStyle(document.querySelector("[data-kontrol]")).display, baslik: getComputedStyle(ss[0].querySelector(".slayt-baslik")).visibility }; });
  ok(njs.ilkSol === 0 && njs.kaydirilir && njs.gizli === 0 && njs.kontrol === "none" && njs.baslik === "visible", "JS kapalı: 1. slayt görünür, diğer slaytlar yatay kaydırmayla erişilebilir, kontroller gizli", JSON.stringify(njs));
  await nj.close();

  // --- Düzen kayması (CLS) ---
  const c = await baglam(b, "mobil");
  const v = await c.newPage();
  await v.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); });
  await v.goto(U("/"), { waitUntil: "load" });
  await v.waitForTimeout(800);
  const cls = await v.evaluate(() => window.__cls);
  ok(cls < 0.02, `[mobil] ana sayfa düzen kayması (CLS) ${cls.toFixed(4)} < 0.02`, String(cls));
  await c.close();
}

(async () => {
  const srv = await sunucu(BASE, PORT);
  const exe = process.env.CHROME || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
  const b = await chromium.launch(exe ? { executablePath: exe } : {});
  try {
    const sec = (process.env.BOLUM || "1,2,3,4,5,6,7").split(",");
    if (sec.includes("1")) await sayfaKontrolleri(b);
    if (sec.includes("2")) await musteriAkisi(b);
    if (sec.includes("3")) await formlar(b);
    if (sec.includes("4")) await baglantilar(b);
    if (sec.includes("5")) await inceleAkisi(b);
    if (sec.includes("6")) await brif(b);
    if (sec.includes("7")) await slider(b);
  } catch (e) {
    ok(false, "test çalışırken beklenmeyen hata", e.stack);
  }
  await b.close(); srv.close();
  const o = ozet();
  console.log(`\n[${o.etiket}] Toplam ${o.gecti + o.kaldi} kontrol: ${o.gecti} geçti, ${o.kaldi} kaldı`);
  if (process.env.SONUC_JSON) fs.writeFileSync(process.env.SONUC_JSON, JSON.stringify(o, null, 1));
  process.exit(o.kaldi ? 1 : 0);
})();
