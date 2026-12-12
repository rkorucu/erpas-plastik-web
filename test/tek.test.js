#!/usr/bin/env node
// Tek dosyalık önizleme (dist-tek/index.html) testi.
// Önce: `node build.js && node tek-sayfa.js` (BASE_PATH olmadan). Çalıştırma: node test/tek.test.js
"use strict";
const fs = require("fs"), path = require("path");
const { bul, sayac, KOK } = require("./ortak");
const { chromium } = bul("playwright");
const { ok, ozet } = sayac("tek");
const DOSYA = "file://" + path.join(KOK, "dist-tek/index.html");

(async () => {
  const b = await chromium.launch(fs.existsSync("/usr/bin/google-chrome") ? { executablePath: "/usr/bin/google-chrome" } : {});
  for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    const e = vp.width < 900 ? "mobil" : "masaustu";
    const c = await b.newContext({ viewport: vp, isMobile: e === "mobil", hasTouch: e === "mobil" });
    const istek = [];
    await c.route(/^https?:/, (r) => {
      if (r.request().url().startsWith("https://api.web3forms.com/")) { istek.push(r.request().postData()); return r.fulfill({ status: 200, contentType: "application/json", body: '{"success":true}' }); }
      return r.fulfill({ status: 200, body: "" });
    });
    const p = await c.newPage();
    const err = []; p.on("pageerror", (x) => err.push(x.message));
    await p.goto(DOSYA);
    ok(await p.locator("#s-ana-sayfa").isVisible(), `[${e}] ana sayfa görünür`);
    const kirik = await p.evaluate(() => [...document.images].filter((i) => i.offsetParent && !i.naturalWidth).length);
    ok(kirik === 0, `[${e}] görünen görseller yüklü`, String(kirik));
    ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `[${e}] taşma yok`);
    // Çap kartından ürün sayfası
    await p.locator("#s-ana-sayfa .kart").filter({ has: p.locator(".cap-rozet", { hasText: /^110 mm$/ }) }).locator("h3 a").click();
    await p.waitForTimeout(200);
    const urunBolum = await p.evaluate(() => [...document.querySelectorAll(".sayfa")].find((s) => !s.hidden)?.id);
    ok(urunBolum === "s-mandalli-yagmurlama-borusu-110", `[${e}] 110 mm kartı ürün bölümünü açıyor`, urunBolum);
    // Ürün bölümündeki "Bu çap için teklif al" -> çap 110 seçili bir form görünmeli
    await p.locator(`#${urunBolum} .urun-ust a.dugme-ana`).click();
    await p.waitForTimeout(300);
    const sonuc = await p.evaluate(() => { const s = [...document.querySelectorAll(".sayfa")].find((x) => !x.hidden); const f = s && s.querySelector("form[data-form=teklif]"); return { bolum: s && s.id, cap: f && f.querySelector('select[data-cap="mandalli"]').value }; });
    ok(sonuc.cap === "110", `[${e}] ürün bölümünde 'Bu çap için teklif al' -> görünen formda çap 110 seçili`, JSON.stringify(sonuc));
    const idTekrar = await p.evaluate(() => { const say = {}; document.querySelectorAll("[id]").forEach((x) => { say[x.id] = (say[x.id] || 0) + 1; }); return Object.entries(say).filter(([, n]) => n > 1).map(([k, n]) => `${k}×${n}`); });
    ok(idTekrar.length === 0, `[${e}] tekrar eden id yok`, idTekrar.slice(0, 8).join(", "));
    // Gönderim
    await p.goto(DOSYA + "#iletisim");
    const f = p.locator("#s-iletisim form[data-form=teklif]");
    await f.locator('select[data-cap="mandalli"]').selectOption("90");
    await f.locator('[name="Miktar"]').fill("50");
    await f.locator('[name="Ad Soyad"]').fill("Test");
    await f.locator('[name="Telefon"]').fill("0532 123 45 67");
    await f.locator('select[name="İl"]').selectOption("Erzurum");
    await f.locator('[name="KVKK onayı"]').check();
    await f.locator('button[type="submit"]').click();
    await p.waitForTimeout(600);
    ok(istek.length === 1 && (await f.locator(".durum").innerText()).includes("ulaştı"), `[${e}] tek sayfa teklif formu gönderiliyor (sahte success:true)`);
    if (e === "mobil") {
      await p.tap(".menu-dugme"); await p.waitForTimeout(150);
      await p.tap("#ana-menu >> text=Hakkımızda"); await p.waitForTimeout(150);
      ok(await p.locator("#s-hakkimizda").isVisible() && !(await p.locator("#ana-menu").isVisible()), "[mobil] menüden Hakkımızda, menü kapandı");
    }
    ok(err.length === 0, `[${e}] JS hatası yok`, err.join("; "));
    await c.close();
  }
  await b.close();
  const o = ozet();
  console.log(`\n[${o.etiket}] Toplam ${o.gecti + o.kaldi} kontrol: ${o.gecti} geçti, ${o.kaldi} kaldı`);
  if (process.env.SONUC_JSON) fs.writeFileSync(process.env.SONUC_JSON, JSON.stringify(o, null, 1));
  process.exit(o.kaldi ? 1 : 0);
})();
