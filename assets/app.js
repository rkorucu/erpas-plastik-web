// Erpas Plastik - menü, ürün galerisi ve formlar (teklif + bayilik)
(function () {
  "use strict";

  // --- Mobil menü ---
  var dugme = document.querySelector(".menu-dugme");
  var menu = document.getElementById("ana-menu");
  if (dugme && menu) {
    var kapat = function (odakla) {
      dugme.setAttribute("aria-expanded", "false");
      menu.classList.remove("acik");
      if (odakla) dugme.focus();
    };
    dugme.addEventListener("click", function () {
      var acik = dugme.getAttribute("aria-expanded") === "true";
      if (acik) return kapat(false);
      dugme.setAttribute("aria-expanded", "true");
      menu.classList.add("acik");
      var ilk = menu.querySelector("a");
      if (ilk) ilk.focus();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && dugme.getAttribute("aria-expanded") === "true") kapat(true);
    });
    document.addEventListener("click", function (e) {
      if (dugme.getAttribute("aria-expanded") === "true" && !menu.contains(e.target) && !dugme.contains(e.target)) kapat(false);
    });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) kapat(false); });
  }

  // --- Ürün galerisi: küçük resimle ana fotoğrafı değiştir, <dialog> ile büyüt ---
  document.querySelectorAll("[data-galeri]").forEach(function (galeri) {
    var ana = galeri.querySelector("[data-ana-gorsel]");
    var buyut = galeri.querySelector("[data-buyut]");
    var not = galeri.querySelector("[data-gorsel-not]");
    var pencere = galeri.querySelector("dialog");
    var kucukler = galeri.querySelectorAll("[data-kucuk]");
    kucukler.forEach(function (k) {
      k.addEventListener("click", function () {
        var img = k.querySelector("img");
        ana.src = img.getAttribute("src");
        ana.alt = img.alt;
        buyut.href = img.getAttribute("src");
        var gizliAd = buyut.querySelector(".gizli");
        if (gizliAd) gizliAd.textContent = ": " + img.alt;
        if (not) { var n = k.getAttribute("data-not") || ""; not.textContent = n; not.hidden = !n; }
        kucukler.forEach(function (x) { if (x === k) x.setAttribute("aria-current", "true"); else x.removeAttribute("aria-current"); });
      });
    });
    var ac = function (e) {
      if (!pencere || typeof pencere.showModal !== "function") return; // eski tarayıcı: bağlantı görseli açar
      e.preventDefault();
      var ic = pencere.querySelector("[data-buyutme-ic]");
      ic.innerHTML = "";
      ic.appendChild(el("img", { src: ana.getAttribute("src"), alt: ana.alt }));
      pencere.showModal();
      pencere.querySelector("[data-kapat]").focus();
    };
    buyut.addEventListener("click", ac);
    ana.addEventListener("click", ac);
    if (pencere) {
      pencere.querySelector("[data-kapat]").addEventListener("click", function () { pencere.close(); });
      pencere.addEventListener("click", function (e) { if (e.target === pencere) pencere.close(); }); // arka plana dokununca kapan
      pencere.addEventListener("close", function () { buyut.focus(); });
    }
  });

  // --- Formlar ---
  var GIZLI_ALANLAR = { access_key: 1, subject: 1, from_name: 1, botcheck: 1, "KVKK onayı": 1, Birim: 1 };
  var params = new URLSearchParams(window.location.search);

  function el(etiket, ozellik, metin) {
    var e = document.createElement(etiket);
    for (var k in ozellik || {}) e.setAttribute(k, ozellik[k]);
    if (metin) e.textContent = metin;
    return e;
  }

  function hataGoster(alan, mesaj) {
    var h = document.getElementById(alan.id + "-hata");
    alan.setAttribute("aria-invalid", mesaj ? "true" : "false");
    if (h) { h.textContent = mesaj || ""; h.hidden = !mesaj; }
  }

  // Teklif formu: ürün seçimine göre çap alanını değiştir (mandallı: liste, kangal: mm yazılır)
  function capAyarla(form) {
    var sec = form.querySelector("[data-urun-sec]");
    if (!sec) return;
    var aile = sec.options[sec.selectedIndex].getAttribute("data-aile");
    form.querySelectorAll("[data-cap-alan]").forEach(function (kutu) {
      var aktif = kutu.getAttribute("data-cap-alan") === aile;
      kutu.hidden = !aktif;
      kutu.querySelectorAll("[data-cap]").forEach(function (g) { g.disabled = !aktif; });
    });
    var birim = form.querySelector('select[name="Birim"]');
    if (birim && !birim.dataset.dokunuldu) birim.value = aile === "kangal" ? "metre" : "adet";
    secilenGuncelle(form);
  }

  // Ürün sayfasında formun üstündeki "Seçilen: …" satırını formdaki seçime göre güncelle
  function secilenGuncelle(form) {
    var bolum = form.closest("section");
    var kutu = bolum && bolum.querySelector("[data-secilen]");
    var sec = form.querySelector("[data-urun-sec]");
    if (!kutu || !sec) return;
    var aile = sec.options[sec.selectedIndex].getAttribute("data-aile");
    var capG = form.querySelector('[data-cap="' + aile + '"]');
    var cap = capG ? capG.value.trim() : "";
    var metin = aile === "kangal"
      ? (cap ? cap + " mm kangal boru" : "Kangal boru")
      : (cap ? cap + " mm mandallı yağmurlama borusu" : "Mandallı yağmurlama borusu (çap seçin)");
    kutu.querySelector("[data-secilen-metin]").textContent = metin;
    var gorsel = kutu.querySelector("[data-secilen-gorsel]");
    if (gorsel) gorsel.hidden = !(aile === kutu.getAttribute("data-aile") && (aile === "kangal" || cap === kutu.getAttribute("data-cap")));
  }

  // URL'den ?urun=mandalli|kangal&cap=110 ile ön seçim
  function onSecim(form) {
    var sec = form.querySelector("[data-urun-sec]");
    if (!sec) return;
    var urun = params.get("urun");
    var cap = params.get("cap");
    if (urun === "mandalli" || urun === "kangal") {
      for (var i = 0; i < sec.options.length; i++) {
        if (sec.options[i].getAttribute("data-aile") === urun) sec.selectedIndex = i;
      }
    }
    capAyarla(form);
    if (cap && /^\d{2,3}$/.test(cap)) {
      var capSec = form.querySelector('select[data-cap="mandalli"]');
      var capYaz = form.querySelector('input[data-cap="kangal"]');
      if (urun !== "kangal" && capSec) {
        for (var j = 0; j < capSec.options.length; j++) if (capSec.options[j].value === cap) capSec.selectedIndex = j;
      } else if (capYaz) capYaz.value = cap;
    }
    secilenGuncelle(form);
  }

  function dogrula(form) {
    var ilk = null;
    form.querySelectorAll("[required]").forEach(function (g) {
      if (g.disabled) return hataGoster(g, "");
      var mesaj = "";
      if (g.type === "checkbox") { if (!g.checked) mesaj = "Devam etmek için aydınlatma metnini onaylayın."; }
      else if (!g.value.trim()) mesaj = "Bu alan zorunludur.";
      else if (g.type === "tel" && g.value.replace(/\D/g, "").length < 10) mesaj = "Telefon numarasını alan koduyla yazın (en az 10 rakam).";
      else if (g.type === "number" && !g.checkValidity()) mesaj = g.min && g.max ? "Lütfen " + g.min + " ile " + g.max + " arasında bir sayı yazın." : "Lütfen geçerli bir sayı yazın.";
      hataGoster(g, mesaj);
      if (mesaj && !ilk) ilk = g;
    });
    var ep = form.querySelector('input[type="email"]');
    if (ep && ep.value.trim() && !ep.checkValidity()) { hataGoster(ep, "E-posta adresi geçerli görünmüyor."); if (!ilk) ilk = ep; }
    else if (ep) hataGoster(ep, "");
    if (ilk) ilk.focus();
    return !ilk;
  }

  // Formdaki dolu alanları [etiket, değer] çiftleri olarak al
  function ciftler(form) {
    var veri = new FormData(form);
    var liste = [];
    var birim = veri.get("Birim") || "";
    veri.forEach(function (deger, ad) {
      if (GIZLI_ALANLAR[ad]) return;
      deger = String(deger).trim();
      if (!deger) return;
      if (ad === "Miktar" && birim) deger += " " + birim;
      liste.push([ad, deger]);
    });
    return liste;
  }

  function konuYap(form, liste) {
    var bul = function (ad) { for (var i = 0; i < liste.length; i++) if (liste[i][0] === ad) return liste[i][1]; return ""; };
    var tur = form.getAttribute("data-form");
    if (tur === "bayilik") return "Bayilik başvurusu: " + bul("Firma / ticari unvan") + " (" + bul("İl") + ")";
    var cap = bul("Çap (mm)");
    return "Teklif talebi: " + (cap ? cap + " mm " : "") + bul("Ürün").toLowerCase() + ", " + bul("Miktar") + " - " + bul("Ad Soyad") + " (" + bul("İl") + ")";
  }

  function waMetni(form, liste) {
    var bas = form.getAttribute("data-form") === "bayilik"
      ? "Merhaba Erpas Plastik, bayilik başvurusu yapmak istiyorum."
      : "Merhaba Erpas Plastik, teklif almak istiyorum.";
    return [bas].concat(liste.map(function (c) { return c[0] + ": " + c[1]; })).join("\n");
  }

  function kilitle(form, acik) {
    var b = form.querySelector('button[type="submit"]');
    b.disabled = acik;
    b.setAttribute("aria-busy", acik ? "true" : "false");
    b.textContent = acik ? "Gönderiliyor…" : b.getAttribute("data-etiket");
  }

  // tur: "ok" | "hata" | "wa"
  function durum(form, tur, waUrl) {
    var kutu = form.querySelector(".durum");
    var tel = form.getAttribute("data-tel");
    var telGoster = form.getAttribute("data-tel-goster");
    kutu.innerHTML = "";
    kutu.className = "durum durum-" + tur;
    kutu.setAttribute("role", tur === "hata" ? "alert" : "status");
    var metin = {
      ok: "Talebiniz bize ulaştı. Sizi telefonla arayacağız.",
      hata: "Talebiniz iletilemedi. Lütfen WhatsApp'tan yazın veya " + telGoster + "'ü arayın.",
      wa: "Mesajınız WhatsApp'ta hazır. Göndermek için WhatsApp'ta Gönder'e basın."
    }[tur];
    kutu.appendChild(el("p", {}, metin));
    if (tur !== "ok") {
      var p = el("p", { "class": "dugmeler" });
      if (waUrl) {
        var a = el("a", { href: waUrl, target: "_blank", rel: "noopener", "class": "dugme dugme-wa" }, "WhatsApp'tan Yaz");
        a.appendChild(el("span", { "class": "gizli" }, " (yeni sekmede açılır)"));
        p.appendChild(a);
      }
      p.appendChild(el("a", { href: "tel:" + tel, "class": "dugme dugme-ikincil" }, "Ara: " + telGoster));
      kutu.appendChild(p);
    }
    kutu.hidden = false;
    kutu.focus();
  }

  async function gonder(form) {
    var liste = ciftler(form);
    var waNo = form.getAttribute("data-wa");
    var wa = waNo ? "https://wa.me/" + waNo + "?text=" + encodeURIComponent(waMetni(form, liste)) : "";
    var key = form.getAttribute("data-key");
    var bot = form.querySelector('[name="botcheck"]');
    if (bot && bot.checked) return; // bot: sessizce bırak, hiçbir yere gönderme
    if (!key) {
      return durum(form, "wa", wa); // yalnız WhatsApp modu: "ulaştı" denmez
    }
    var veri = {};
    liste.forEach(function (c) { veri[c[0]] = c[1]; });
    veri.access_key = key;
    veri.subject = konuYap(form, liste);
    veri.from_name = "Erpas Plastik web sitesi";
    veri.botcheck = !!(bot && bot.checked);
    var kvkk = form.querySelector('[name="KVKK onayı"]');
    if (kvkk && kvkk.checked) veri["KVKK onayı"] = "Evet";
    if (veri["E-posta"]) veri.replyto = veri["E-posta"];
    kilitle(form, true);
    var ac = new AbortController();
    var zaman = setTimeout(function () { ac.abort(); }, 15000);
    try {
      var r = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        signal: ac.signal,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(veri)
      });
      var j = await r.json().catch(function () { return {}; });
      if (r.ok && j && j.success === true) { // TEK başarı yolu
        form.reset();
        onSecim(form);
        durum(form, "ok", wa);
      } else {
        durum(form, "hata", wa);
      }
    } catch (e) {
      durum(form, "hata", wa);
    } finally {
      clearTimeout(zaman);
      kilitle(form, false);
    }
  }

  document.querySelectorAll("form[data-form]").forEach(function (form) {
    var sec = form.querySelector("[data-urun-sec]");
    if (sec) sec.addEventListener("change", function () { capAyarla(form); });
    form.querySelectorAll("[data-cap]").forEach(function (g) {
      g.addEventListener("change", function () { secilenGuncelle(form); });
      g.addEventListener("input", function () { secilenGuncelle(form); });
    });
    var birim = form.querySelector('select[name="Birim"]');
    if (birim) birim.addEventListener("change", function () { birim.dataset.dokunuldu = "1"; });
    onSecim(form);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (form.querySelector('button[type="submit"]').disabled) return;
      if (!dogrula(form)) return;
      gonder(form);
    });
  });

  // Test kancası
  window.__erpasForm = { gonder: gonder, ciftler: ciftler, konuYap: konuYap };
})();
