#!/usr/bin/env node
// Erpas Plastik statik site üreticisi. Bağımlılık yok: `node build.js`
// Ürün ve firma bilgisi yalnızca data/ klasöründe tutulur.
"use strict";
const fs = require("fs");
const path = require("path");

const KOK = __dirname;
const CIKTI = path.join(KOK, "dist");
const firma = JSON.parse(fs.readFileSync(path.join(KOK, "data/firma.json"), "utf8"));
const urunler = JSON.parse(fs.readFileSync(path.join(KOK, "data/urunler.json"), "utf8"));

const k = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const waLink = (metin) => `https://wa.me/${firma.whatsapp.numara}?text=${encodeURIComponent(metin)}`;
const anaTel = firma.telefonlar[0];

const MENU = [
  { url: "/", ad: "Ana Sayfa" },
  { url: "/urunler/", ad: "Ürünler" },
  { url: "/hakkimizda/", ad: "Hakkımızda" },
  { url: "/iletisim/", ad: "İletişim" },
];

const ikon = {
  tel: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.25-.12-1.47-.72-1.7-.8s-.39-.12-.56.12-.64.8-.78.97-.29.18-.53.06a6.7 6.7 0 0 1-3.3-2.9c-.25-.43.25-.4.71-1.33a.45.45 0 0 0-.02-.42c-.06-.12-.56-1.34-.76-1.84s-.4-.42-.56-.42h-.48a.92.92 0 0 0-.66.31 2.8 2.8 0 0 0-.87 2.07 4.86 4.86 0 0 0 1 2.58 11.1 11.1 0 0 0 4.27 3.77c1.58.68 2.2.74 3 .62a2.53 2.53 0 0 0 1.66-1.17 2.06 2.06 0 0 0 .14-1.17c-.06-.1-.23-.16-.48-.28z"/></svg>',
  teklif: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 1.5V8h4.5zM8 12v2h8v-2zm0 4v2h5v-2z"/></svg>',
};

function sayfa({ yol, baslik, aciklama, govde, aktif, jsonld }) {
  const menu = MENU.map((m) => `<li><a href="${m.url}"${m.url === aktif ? ' aria-current="page"' : ""}>${m.ad}</a></li>`).join("");
  const kanonik = firma.siteUrl ? `<link rel="canonical" href="${firma.siteUrl}${yol}">` : "";
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${k(baslik)}</title>
<meta name="description" content="${k(aciklama)}">
${kanonik}
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:title" content="${k(baslik)}">
<meta property="og:description" content="${k(aciklama)}">
<meta name="theme-color" content="#1f4a28">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ""}
</head>
<body>
<a class="atla" href="#icerik">İçeriğe geç</a>
<div class="ust-bant"><div class="kap">
  <span>${k(firma.adres.ilce)} / ${k(firma.adres.il)} · Tarımsal sulama boruları</span>
  <span>Sipariş ve bilgi: <a href="tel:${anaTel.tel}">${k(anaTel.goster)}</a></span>
</div></div>
<header class="baslik">
  <div class="kap">
    <a class="logo" href="/" aria-label="${k(firma.ad)} ana sayfa">
      <img src="/assets/img/favicon.svg" alt="" width="38" height="38">
      <span><strong>${k(firma.adBuyuk)}</strong><span>${k(firma.slogan)}</span></span>
    </a>
    <button class="menu-dugme" type="button" aria-expanded="false" aria-controls="ana-menu"><span class="cizgiler" aria-hidden="true"></span>Menü</button>
    <nav id="ana-menu" class="ana-menu" aria-label="Ana menü">
      <ul>${menu}<li class="menu-teklif"><a class="dugme dugme-ana" href="/iletisim/#teklif">Teklif Al</a></li></ul>
    </nav>
  </div>
</header>
<main id="icerik" tabindex="-1">
${govde}
</main>
<footer class="alt-bilgi">
  <div class="kap">
    <div class="izgara">
      <div>
        <h2>${k(firma.adBuyuk)}</h2>
        <p>${k(firma.faaliyet)}. ${k(firma.adres.ilce)}, ${k(firma.adres.il)}.</p>
        <p>${k(firma.adres.satir)}, ${k(firma.adres.postaKodu)} ${k(firma.adres.ilce)}/${k(firma.adres.il)}</p>
      </div>
      <div>
        <h2>Sayfalar</h2>
        <ul>${MENU.map((m) => `<li><a href="${m.url}">${m.ad}</a></li>`).join("")}<li><a href="/iletisim/#teklif">Teklif Al</a></li></ul>
      </div>
      <div>
        <h2>İletişim</h2>
        <ul>
          ${firma.telefonlar.map((t) => `<li><a href="tel:${t.tel}">${k(t.goster)}</a></li>`).join("")}
          ${firma.whatsapp.etkin ? `<li><a href="${waLink("Merhaba Erpas Plastik, bilgi almak istiyorum.")}" target="_blank" rel="noopener">WhatsApp: ${k(firma.whatsapp.goster)}</a></li>` : ""}
          ${firma.sosyal.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${k(s.ad)}: ${k(s.kullanici)}</a></li>`).join("")}
        </ul>
      </div>
    </div>
    <p class="telif">© ${new Date().getFullYear()} ${k(firma.ad)}. Sitedeki çizimler temsilidir.</p>
  </div>
</footer>
<nav class="mobil-cubuk" aria-label="Hızlı iletişim">
  <a href="tel:${anaTel.tel}">${ikon.tel}Ara</a>
  ${firma.whatsapp.etkin ? `<a class="wa" href="${waLink("Merhaba Erpas Plastik, bilgi almak istiyorum.")}" target="_blank" rel="noopener">${ikon.wa}WhatsApp</a>` : ""}
  <a class="teklif" href="/iletisim/#teklif">${ikon.teklif}Teklif Al</a>
</nav>
<script src="/assets/app.js" defer></script>
</body>
</html>
`;
}

const caplar = (u) => u.olculer.satirlar.map((s) => s.cap).filter(Boolean);
const teklifUrl = (u, cap) => `/iletisim/?urun=${encodeURIComponent(u.slug)}${cap ? `&cap=${encodeURIComponent(cap)}` : ""}#teklif`;

function urunKarti(u) {
  const c = caplar(u);
  return `<article class="kart">
  <img src="/assets/${u.gorsel.dosya}" alt="${k(u.gorsel.alt)}" width="480" height="300" loading="lazy">
  <div class="kart-govde">
    <span class="etiket">${k(u.kategori)}</span>
    <h3><a href="/urunler/${u.slug}/">${k(u.ad)}</a></h3>
    <p>${k(u.ozet)}</p>
    ${c.length ? `<ul class="cip-liste" aria-label="Mevcut çaplar">${c.map((x) => `<li><a class="cip" href="/urunler/${u.slug}/#cap-${x}">${x} mm</a></li>`).join("")}</ul>` : u.aralikNotu ? `<p><small>${k(u.aralikNotu)}</small></p>` : ""}
    <div class="dugmeler">
      <a class="dugme dugme-ikincil" href="/urunler/${u.slug}/">Ürün bilgisi</a>
      <a class="dugme dugme-ana" href="${teklifUrl(u)}">Teklif iste</a>
    </div>
  </div>
</article>`;
}

function organizasyonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: firma.adBuyuk,
    description: firma.faaliyet,
    telephone: anaTel.tel,
    address: { "@type": "PostalAddress", streetAddress: firma.adres.satir, postalCode: firma.adres.postaKodu, addressLocality: firma.adres.ilce, addressRegion: firma.adres.il, addressCountry: "TR" },
    sameAs: firma.sosyal.map((s) => s.url),
  };
}

// --- Sayfalar ---
const sayfalar = [];

sayfalar.push({
  yol: "/",
  aktif: "/",
  baslik: "Erpas Plastik | Tarımsal Sulama Borusu Üreticisi, Pasinler Erzurum",
  aciklama: "Erpas (Erpaş) Plastik, Erzurum Pasinler'de mandallı yağmurlama borusu ve kangal boru üretir. 75, 90, 110, 125 mm. Fabrikadan toptan satış, bayilik ve Türkiye geneline gönderim.",
  jsonld: organizasyonLd(),
  govde: `
<section class="kahraman" aria-labelledby="h-ana">
  <div class="kap">
    <div>
      <span class="etiket">${k(firma.adres.ilce)}, ${k(firma.adres.il)} · Üretici</span>
      <h1 id="h-ana">Tarımsal sulama borusu, Pasinler'deki tesisimizden doğrudan</h1>
      <p class="giris">Mandallı yağmurlama borusu ve kangal boru üretiyoruz. Çiftçiye, bayiye ve toplu alım yapan müşteriye fabrikadan satış yapıyor, Türkiye geneline gönderiyoruz.</p>
      <div class="dugmeler">
        <a class="dugme dugme-ana" href="/urunler/">Ürünleri incele</a>
        <a class="dugme dugme-ikincil" href="/iletisim/#teklif">Teklif al</a>
      </div>
    </div>
    <div class="kahraman-gorsel">
      <img src="/assets/img/mandalli-boru-cizim.svg" alt="Mandallı bağlantıyla birbirine eklenmiş iki yağmurlama borusunu gösteren çizim" width="480" height="300">
    </div>
  </div>
</section>
<section class="bolum" aria-labelledby="h-urunler">
  <div class="kap">
    <h2 id="h-urunler">Ürettiğimiz borular</h2>
    <div class="izgara izgara-2">${urunler.map(urunKarti).join("")}</div>
  </div>
</section>
<section class="bolum bolum-alt" aria-labelledby="h-neden">
  <div class="kap">
    <h2 id="h-neden">Nasıl çalışıyoruz</h2>
    <div class="izgara izgara-3">
      <div class="ozellik"><span class="ikon" aria-hidden="true">1</span><div><h3>Fabrikadan satış</h3><p>Boruyu kendi tesisimizde üretip aracısız satıyoruz.</p></div></div>
      <div class="ozellik"><span class="ikon" aria-hidden="true">2</span><div><h3>Toptan ve bayilik</h3><p>Toplu alım yapan müşterilerle ve bayilerle çalışıyoruz. Doğu Anadolu'da bayilik için bize ulaşın.</p></div></div>
      <div class="ozellik"><span class="ikon" aria-hidden="true">3</span><div><h3>Türkiye geneline gönderim</h3><p>Siparişleri Türkiye'nin her yerine gönderiyoruz. İhracat talepleri için de yazabilirsiniz.</p></div></div>
    </div>
  </div>
</section>
<section class="bolum" aria-labelledby="h-teklif-cagri">
  <div class="kap">
    <h2 id="h-teklif-cagri">Çap ve miktarı yazın, teklifi WhatsApp'tan alın</h2>
    <p>Hangi çaptan kaç metre ya da kaç adet istediğinizi ve teslim yerini bildirin. Bilmediğiniz bir şey varsa arayın, birlikte belirleyelim.</p>
    <div class="dugmeler">
      <a class="dugme dugme-ana" href="/iletisim/#teklif">Teklif formu</a>
      <a class="dugme dugme-ikincil" href="tel:${anaTel.tel}">Ara: ${k(anaTel.goster)}</a>
    </div>
  </div>
</section>`,
});

sayfalar.push({
  yol: "/urunler/",
  aktif: "/urunler/",
  baslik: "Sulama Boruları: Mandallı Yağmurlama ve Kangal Boru | Erpas Plastik",
  aciklama: "Erpas Plastik ürünleri: 75, 90, 110 ve 125 mm halka mandallı yağmurlama borusu ve kangal sulama borusu. Ölçüleri inceleyin, seçtiğiniz ürün için teklif isteyin.",
  govde: `
<nav class="yol kap" aria-label="Sayfa yolu"><ol><li><a href="/">Ana Sayfa</a></li><li aria-current="page">Ürünler</li></ol></nav>
<section class="bolum" aria-labelledby="h-katalog">
  <div class="kap">
    <h1 id="h-katalog">Ürünler</h1>
    <p>Aşağıda yalnızca Erpas'ın ürettiği ve bilgisini doğruladığımız ürünler yer alır. Ölçü tablosunu görmek için ürüne, fiyat için teklif formuna geçin.</p>
    <div class="izgara izgara-2">${urunler.map(urunKarti).join("")}</div>
    <div class="bilgi-kutu"><p>Aradığınız ölçü listede yoksa <a href="/iletisim/#teklif">teklif formuna</a> yazın ya da <a href="tel:${anaTel.tel}">${k(anaTel.goster)}</a> numarasını arayın.</p></div>
  </div>
</section>`,
});

for (const u of urunler) {
  const c = caplar(u);
  const tablo = u.olculer.satirlar.length
    ? `<div class="tablo-sarici" tabindex="0" role="region" aria-labelledby="tablo-${u.slug}">
  <table>
    <caption id="tablo-${u.slug}">${k(u.ad)} ölçüleri</caption>
    <thead><tr>${u.olculer.sutunlar.map((s) => `<th scope="col">${k(s.baslik)}</th>`).join("")}<th scope="col"><span class="gizli">Teklif</span></th></tr></thead>
    <tbody>${u.olculer.satirlar.map((r) => `<tr id="cap-${r.id}">${u.olculer.sutunlar.map((s, i) => (i === 0 ? `<th scope="row">${k(r[s.anahtar])}</th>` : `<td>${k(r[s.anahtar])}</td>`)).join("")}<td><a class="dugme dugme-ikincil" href="${teklifUrl(u, r.cap)}" aria-label="${k(r.cap)} mm için teklif iste">Teklif iste</a></td></tr>`).join("")}</tbody>
  </table>
</div>`
    : "";
  sayfalar.push({
    yol: `/urunler/${u.slug}/`,
    aktif: "/urunler/",
    baslik: u.seoBaslik,
    aciklama: u.seoAciklama,
    jsonld: {
      "@context": "https://schema.org",
      "@type": "Product",
      name: u.ad,
      description: u.seoAciklama,
      category: u.kategori,
      brand: { "@type": "Brand", name: firma.adBuyuk },
      manufacturer: { "@type": "Organization", name: firma.adBuyuk },
    },
    govde: `
<nav class="yol kap" aria-label="Sayfa yolu"><ol><li><a href="/">Ana Sayfa</a></li><li><a href="/urunler/">Ürünler</a></li><li aria-current="page">${k(u.kisaAd)}</li></ol></nav>
<div class="kap">
  <div class="urun-ust">
    <figure class="urun-gorsel" style="margin:0">
      <img src="/assets/${u.gorsel.dosya}" alt="${k(u.gorsel.alt)}" width="480" height="300">
      ${u.gorsel.temsili ? `<figcaption class="gorsel-not">Temsili çizimdir. Ürün fotoğrafı eklenecek.</figcaption>` : ""}
    </figure>
    <div>
      <span class="etiket">${k(u.kategori)}</span>
      <h1>${k(u.ad)}</h1>
      <p>${k(u.aciklama)}</p>
      ${c.length ? `<p><strong>Mevcut çaplar:</strong></p><ul class="cip-liste">${c.map((x) => `<li><a class="cip" href="#cap-${x}">${x} mm</a></li>`).join("")}</ul>` : ""}
      ${u.aralikNotu ? `<div class="bilgi-kutu"><p>${k(u.aralikNotu)}</p></div>` : ""}
      <h2 style="font-size:1.15rem;margin-top:1.2rem">Kullanım alanı</h2>
      <ul class="madde-liste">${u.kullanimAlani.map((x) => `<li>${k(x)}</li>`).join("")}</ul>
      <div class="dugmeler">
        <a class="dugme dugme-ana" href="${teklifUrl(u)}">Bu ürün için teklif iste</a>
        ${firma.whatsapp.etkin ? `<a class="dugme dugme-wa" href="${waLink(`Merhaba Erpas Plastik, ${u.ad} hakkında bilgi almak istiyorum.`)}" target="_blank" rel="noopener">WhatsApp'tan sor</a>` : ""}
      </div>
    </div>
  </div>
  <section class="bolum" aria-labelledby="h-olcu" style="padding-top:0">
    <h2 id="h-olcu">Teknik bilgiler</h2>
    ${tablo}
    <div class="bilgi-kutu"><p>${k(u.olculer.not)}</p></div>
    ${u.katalogUrl ? `<p><a href="${u.katalogUrl}">Ürün kataloğunu indir (PDF)</a></p>` : ""}
    ${u.uyumluUrunler.length ? `<h2>Birlikte kullanılan ürünler</h2><ul>${u.uyumluUrunler.map((s) => { const x = urunler.find((y) => y.slug === s); return x ? `<li><a href="/urunler/${x.slug}/">${k(x.ad)}</a></li>` : ""; }).join("")}</ul>` : ""}
  </section>
</div>`,
  });
}

sayfalar.push({
  yol: "/hakkimizda/",
  aktif: "/hakkimizda/",
  baslik: "Hakkımızda | Erpas Plastik, Pasinler Erzurum Sulama Borusu Üretimi",
  aciklama: "Erpas Plastik, Erzurum'un Pasinler ilçesinde tarımsal sulama boruları üreten bir firmadır. Fabrikadan satış, toptan, bayilik ve Türkiye geneline gönderim.",
  jsonld: organizasyonLd(),
  govde: `
<nav class="yol kap" aria-label="Sayfa yolu"><ol><li><a href="/">Ana Sayfa</a></li><li aria-current="page">Hakkımızda</li></ol></nav>
<section class="bolum" aria-labelledby="h-hakkimizda">
  <div class="kap" style="max-width:780px">
    <h1 id="h-hakkimizda">Hakkımızda</h1>
    <p>Erpas Plastik, Erzurum'un Pasinler ilçesine bağlı Büyüktüy'deki tesisinde tarımsal sulama boruları üretir. Ürün yelpazemizin merkezinde halka mandallı yağmurlama boruları ve kangal borular var.</p>
    <p>Ürettiğimiz boruyu fabrikadan doğrudan satıyoruz. Tarlasını sulayacak çiftçiyle de, bölgesinde satış yapacak bayiyle de, toplu alım yapan firmalarla da çalışıyoruz. Siparişleri Türkiye'nin her yerine gönderiyor, ihracat taleplerini de değerlendiriyoruz.</p>
    <p>Doğu Anadolu Bölgesi'nde bayilik ağımızı büyütüyoruz. Bayi olmak istiyorsanız <a href="/iletisim/#teklif">iletişim formundan</a> "Bayi" seçeneğini işaretleyerek bize yazabilirsiniz.</p>
    <p>Eylül 2026'da Erzurum'daki tarım fuarında stant açarak üreticilerle bir araya geldik.</p>
    <p><strong>${k(firma.slogan)}.</strong></p>
    <div class="dugmeler"><a class="dugme dugme-ana" href="/urunler/">Ürünlerimiz</a><a class="dugme dugme-ikincil" href="/iletisim/">İletişim</a></div>
  </div>
</section>`,
});

const urunSecenek = urunler.map((u) => `<option value="${u.slug}" data-caplar="${caplar(u).join(",")}">${k(u.ad)}</option>`).join("");
sayfalar.push({
  yol: "/iletisim/",
  aktif: "/iletisim/",
  baslik: "İletişim ve Teklif Al | Erpas Plastik Pasinler, Erzurum",
  aciklama: "Erpas Plastik iletişim: telefon 0531 827 77 53, WhatsApp sipariş hattı ve Pasinler/Erzurum adresi. Sulama borusu için çap ve miktar yazarak teklif isteyin.",
  jsonld: organizasyonLd(),
  govde: `
<nav class="yol kap" aria-label="Sayfa yolu"><ol><li><a href="/">Ana Sayfa</a></li><li aria-current="page">İletişim</li></ol></nav>
<div class="kap">
  <h1>İletişim ve teklif</h1>
  <div class="izgara izgara-2" style="align-items:start">
    <section aria-labelledby="h-kanallar">
      <h2 id="h-kanallar">Bize ulaşın</h2>
      <ul class="iletisim-liste">
        ${firma.telefonlar.map((t) => `<li><span class="ad">Telefon${t.not ? ` · ${k(t.not)}` : ""}</span><a href="tel:${t.tel}">${k(t.goster)}</a></li>`).join("")}
        ${firma.whatsapp.etkin ? `<li><span class="ad">WhatsApp sipariş</span><a href="${waLink("Merhaba Erpas Plastik, bilgi almak istiyorum.")}" target="_blank" rel="noopener">${k(firma.whatsapp.goster)}</a></li>` : ""}
        <li><span class="ad">Adres</span>${k(firma.adres.satir)}, ${k(firma.adres.postaKodu)} ${k(firma.adres.ilce)}/${k(firma.adres.il)}<br><a href="${firma.adres.haritaUrl}" target="_blank" rel="noopener" style="font-size:1rem">Google Haritalar'da aç</a></li>
        ${firma.sosyal.map((s) => `<li><span class="ad">${k(s.ad)}</span><a href="${s.url}" target="_blank" rel="noopener">${k(s.kullanici)}</a></li>`).join("")}
      </ul>
    </section>
    <section id="teklif" aria-labelledby="h-teklif">
      <h2 id="h-teklif">Teklif iste</h2>
      <p>Formu doldurun, mesajınız WhatsApp'ta hazır hale gelsin. Göndermek için WhatsApp'ta Gönder'e basmanız yeterli.</p>
      <p id="secili-urun-bilgi" class="durum" hidden></p>
      <form id="teklif-formu" class="form" novalidate data-wa="${firma.whatsapp.numara}">
        <div class="alan">
          <label for="urun">Ürün</label>
          <select id="urun" name="urun" required aria-describedby="urun-hata">
            <option value="">Ürün seçin</option>${urunSecenek}
          </select>
          <span id="urun-hata" class="hata" hidden></span>
        </div>
        <div class="iki-sutun">
          <div class="alan" id="cap-alan" hidden>
            <label for="cap">Çap</label>
            <select id="cap" name="cap"></select>
          </div>
          <div class="alan">
            <label for="miktar">Miktar</label>
            <input id="miktar" name="miktar" type="text" inputmode="text" placeholder="Örnek: 500 metre" aria-describedby="miktar-yardim">
            <span id="miktar-yardim" class="yardim">Metre, adet ya da kangal olarak yazabilirsiniz.</span>
          </div>
        </div>
        <fieldset class="alan">
          <legend>Müşteri tipi</legend>
          <div class="secenekler">
            <label><input type="radio" name="musteri" value="Çiftçi" checked> Çiftçi</label>
            <label><input type="radio" name="musteri" value="Bayi"> Bayi</label>
            <label><input type="radio" name="musteri" value="Toptan alım"> Toptan alım</label>
          </div>
        </fieldset>
        <div class="iki-sutun">
          <div class="alan">
            <label for="ad">Adınız</label>
            <input id="ad" name="ad" type="text" autocomplete="name" required aria-describedby="ad-hata">
            <span id="ad-hata" class="hata" hidden></span>
          </div>
          <div class="alan">
            <label for="il">İl / ilçe</label>
            <input id="il" name="il" type="text" autocomplete="address-level2" required aria-describedby="il-hata" placeholder="Örnek: Pasinler, Erzurum">
            <span id="il-hata" class="hata" hidden></span>
          </div>
        </div>
        <div class="alan">
          <label for="not">Notunuz (isteğe bağlı)</label>
          <textarea id="not" name="not" placeholder="Tarla büyüklüğü, su kaynağı, teslim tarihi gibi bilgiler"></textarea>
        </div>
        <button class="dugme dugme-wa" type="submit">${ikon.wa.replace("<svg", '<svg width="22" height="22"')}WhatsApp ile teklif iste</button>
        <div id="form-durum" class="durum" role="status" tabindex="-1" hidden></div>
        <p class="yardim" style="margin:0;font-size:.9rem">WhatsApp kullanmıyorsanız <a href="tel:${anaTel.tel}">${k(anaTel.goster)}</a> numarasını arayabilirsiniz.</p>
      </form>
    </section>
  </div>
</div>`,
});

sayfalar.push({
  yol: "/404.html",
  dosya: "404.html",
  aktif: "",
  baslik: "Sayfa bulunamadı | Erpas Plastik",
  aciklama: "Aradığınız sayfa bulunamadı.",
  govde: `<section class="bolum"><div class="kap"><h1>Sayfa bulunamadı</h1><p>Aradığınız sayfa taşınmış ya da kaldırılmış olabilir.</p><div class="dugmeler"><a class="dugme dugme-ana" href="/urunler/">Ürünlere git</a><a class="dugme dugme-ikincil" href="/">Ana sayfa</a></div></div></section>`,
});

// --- Yazma ---
fs.rmSync(CIKTI, { recursive: true, force: true });
const BASE = (process.env.BASE_PATH || "").replace(/\/$/, "");
const tabanla = (html) => BASE ? html.replace(/(href|src)="\/(?!\/)/g, `$1="${BASE}/`) : html;
for (const s of sayfalar) {
  const hedef = s.dosya ? path.join(CIKTI, s.dosya) : path.join(CIKTI, s.yol, "index.html");
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  fs.writeFileSync(hedef, tabanla(sayfa(s)));
}
fs.cpSync(path.join(KOK, "assets"), path.join(CIKTI, "assets"), { recursive: true });
fs.writeFileSync(path.join(CIKTI, "robots.txt"), `User-agent: *\nAllow: /\n${firma.siteUrl ? `Sitemap: ${firma.siteUrl}/sitemap.xml\n` : ""}`);
if (firma.siteUrl) {
  const urls = sayfalar.filter((s) => !s.dosya).map((s) => `<url><loc>${firma.siteUrl}${s.yol}</loc></url>`).join("");
  fs.writeFileSync(path.join(CIKTI, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
}
console.log(`${sayfalar.length} sayfa üretildi -> dist/`);
