#!/usr/bin/env node
// Erpas Plastik statik site üreticisi. Bağımlılık yok: `node build.js`
// Ürün ve firma bilgisi yalnızca data/ klasöründe tutulur (yönetim paneli: /admin/).
"use strict";
const fs = require("fs");
const path = require("path");

const KOK = __dirname;
const CIKTI = path.join(KOK, "dist");
const BASE = (process.env.BASE_PATH || "").replace(/\/$/, "");
const firma = JSON.parse(fs.readFileSync(path.join(KOK, "data/firma.json"), "utf8"));
const tumUrunler = JSON.parse(fs.readFileSync(path.join(KOK, "data/urunler.json"), "utf8"));

// --- Yardımcılar ---
const k = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const s = (v) => (v == null ? "" : String(v)).trim();
const waNumara = s(firma.whatsapp?.numara);
const waEtkin = firma.whatsapp?.etkin !== false && /^\d{10,15}$/.test(waNumara);
const waLink = (metin) => `https://wa.me/${waNumara}?text=${encodeURIComponent(metin)}`;
const telefonlar = (firma.telefonlar || []).filter((t) => s(t.tel));
const anaTel = telefonlar[0];
const formKey = s(firma.form?.web3formsKey) || null; // boşsa null: formlar WhatsApp moduna düşer
const yolTarifi = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s(firma.adres?.hedef) || `${firma.adBuyuk}, ${firma.adres?.satir}, ${firma.adres?.ilce}/${firma.adres?.il}`)}`;
const haritaGomme = `https://maps.google.com/maps?q=${encodeURIComponent(s(firma.adres?.hedef))}&z=14&output=embed`;
const temaRenk = /^#[0-9a-fA-F]{3,8}$/.test(s(firma.tema?.renk)) ? s(firma.tema.renk) : "#3263A5";
const siteUrl = s(firma.siteUrl).replace(/\/$/, "");
const WA_GENEL = "Merhaba Erpas Plastik, bilgi almak istiyorum.";

// Güvenli dış bağlantı: yalnız http(s)
const guvenliUrl = (u) => (/^https?:\/\/[^\s"<>]+$/.test(s(u)) ? s(u) : "");
// Site içi görsel yolu (CMS "/assets/img/uploads/x.webp" biçiminde kaydeder)
function gorselYolu(g) {
  g = s(g);
  if (!g) return "";
  if (!g.startsWith("/")) g = "/" + g;
  if (g.startsWith("//") || !/^\/[^\s"'<>]+$/.test(g)) throw new Error(`Geçersiz görsel yolu: ${g}`);
  return g;
}
// Video: YouTube bağlantısı (gizlilik modunda gömülür) ya da site içi / https .mp4/.webm dosyası
function videoBilgi(v) {
  v = s(v);
  const yt = v.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#][^\s"<>]*)?$/);
  if (yt) return { tur: "youtube", src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  if (/\.(mp4|webm)$/i.test(v)) {
    if (guvenliUrl(v) && v.startsWith("https://")) return { tur: "dosya", src: v };
    try { const g = gorselYolu(v); if (g) return { tur: "dosya", src: g }; } catch (_) { /* geçersiz */ }
  }
  return null;
}
const disLink = (href, icerik, attr = "") => `<a href="${k(href)}" target="_blank" rel="noopener"${attr}>${icerik}<span class="gizli"> (yeni sekmede açılır)</span></a>`;

// --- Veri doğrulama: bozuk CMS kaydı yayını düşürmesin, build hata versin ---
const hatalar = [];
if (!Array.isArray(tumUrunler)) hatalar.push("data/urunler.json bir dizi olmalı");
const goruldu = new Set();
for (const [i, u] of (Array.isArray(tumUrunler) ? tumUrunler : []).entries()) {
  const yer = `urunler[${i}] (${u?.slug ?? "?"})`;
  if (!/^[a-z0-9-]+$/.test(s(u.slug))) hatalar.push(`${yer}: slug yalnız küçük harf, rakam ve tire içermeli`);
  if (goruldu.has(u.slug)) hatalar.push(`${yer}: slug tekrar ediyor`);
  goruldu.add(u.slug);
  if (!["mandalli", "kangal"].includes(u.aile)) hatalar.push(`${yer}: aile "mandalli" ya da "kangal" olmalı`);
  if (!s(u.ad)) hatalar.push(`${yer}: ad boş`);
  if (u.aile === "mandalli" && !/^\d{2,3}$/.test(s(u.cap))) hatalar.push(`${yer}: mandallı ürün için çap (mm) sayı olmalı`);
  try { gorselYolu(u.gorsel); } catch (e) { hatalar.push(`${yer}: ${e.message}`); }
  if (u.galeri != null && !Array.isArray(u.galeri)) hatalar.push(`${yer}: galeri bir liste olmalı`);
  for (const [j, g] of (Array.isArray(u.galeri) ? u.galeri : []).entries()) {
    try { if (!gorselYolu(g?.dosya)) hatalar.push(`${yer}: galeri[${j}] fotoğraf boş`); } catch (e) { hatalar.push(`${yer}: galeri[${j}]: ${e.message}`); }
  }
  if (s(u.video) && !videoBilgi(u.video)) hatalar.push(`${yer}: video YouTube bağlantısı ya da .mp4/.webm dosyası olmalı`);
  if (u.ekParcalar != null && !Array.isArray(u.ekParcalar)) hatalar.push(`${yer}: ekParcalar bir liste olmalı`);
}
try { gorselYolu(firma.anasayfa?.heroGorsel); } catch (e) { hatalar.push(`firma.anasayfa.heroGorsel: ${e.message}`); }
if (!anaTel) hatalar.push("firma.telefonlar en az bir telefon içermeli");
if (hatalar.length) {
  console.error("Veri hatası, site üretilmedi:\n - " + hatalar.join("\n - "));
  process.exit(1);
}

const urunler = tumUrunler
  .filter((u) => u.yayinda !== false)
  .sort((a, b) => (Number(a.sira) || 999) - (Number(b.sira) || 999));
const mandallilar = urunler.filter((u) => u.aile === "mandalli");
const kangallar = urunler.filter((u) => u.aile === "kangal");
const MANDALLI_CAPLAR = mandallilar.map((u) => s(u.cap));

const urunUrl = (u) => `/urunler/${u.slug}/`;
const teklifUrl = (u) => `${urunUrl(u)}?urun=${u.aile}${u.aile === "mandalli" ? `&cap=${encodeURIComponent(s(u.cap))}` : ""}#teklif`;
// Piyasa adı ("90'lık") yalnız ürünün doğrulanmış özelliklerinden okunur
const piyasaAdi = (u) => s((u.ozellikler || []).find((o) => /piyasa/i.test(s(o.ad)))?.deger);
const rozetMetni = (u) => (u.aile === "mandalli" ? `Ø${s(u.cap)} mm` : "Ø32–125 mm");
// WhatsApp şablonu: brif 09 §5
const waUrunMetni = (u) => {
  const kod = s(u.urunKodu) ? ` Ürün kodu: ${s(u.urunKodu)}` : "";
  return u.aile === "mandalli"
    ? `Merhaba, ${s(u.cap)} mm mandallı yağmurlama borusu${piyasaAdi(u) ? ` (${piyasaAdi(u)})` : ""} için fiyat istiyorum. Miktar: ___ adet. İl: ___${kod}`
    : `Merhaba, ${s(u.cap) || "___"} mm kangal boru için fiyat istiyorum. Miktar: ___ metre. İl: ___${kod}`;
};
const secilenMetni = (u) => (u.aile === "mandalli" ? `${s(u.cap)} mm mandallı yağmurlama borusu` : "Kangal boru");
const CIZIM = {
  mandalli: { dosya: "/assets/img/mandalli-boru-cizim.svg", alt: "Mandallı bağlantıyla birbirine eklenmiş iki yağmurlama borusunu gösteren çizim" },
  kangal: { dosya: "/assets/img/kangal-boru-cizim.svg", alt: "Rulo halinde sarılmış kangal boruyu gösteren çizim" },
};
const TEMSILI_GORSEL_NOT = "Temsili görsel: ERPAS fabrika stoğu. Ölçü fotoğrafta ayırt edilemeyebilir.";
// Ürünün fotoğrafları: ana fotoğraf + galeri, aynı dosya iki kez yok. Boşsa [] (çizim gösterilir).
function urunFotolari(u) {
  const liste = [];
  const ekle = (dosya, alt, temsili) => {
    const g = gorselYolu(dosya);
    if (g && !liste.some((x) => x.dosya === g)) liste.push({ dosya: g, alt: s(alt) || `${u.ad} fotoğrafı`, temsili: !!temsili });
  };
  ekle(u.gorsel, u.gorselAlt, u.gorselTemsili === true);
  for (const g of Array.isArray(u.galeri) ? u.galeri : []) ekle(g?.dosya, g?.alt, false);
  return liste;
}
// Ana görsel: gerçek foto ya da çizim (+ "Temsili çizim"/"Temsili görsel" notu)
function anaGorsel(u) {
  const f = urunFotolari(u)[0];
  if (f) {
    // Temsili fotoğrafta "Temsili görsel"; çapı doğrulanmış fotoğrafta (ör. baskısı okunan 75 mm) panelden girilen etiket
    const etiket = f.temsili ? "Temsili görsel" : (f.dosya === gorselYolu(u.gorsel) ? s(u.gorselEtiket) : "");
    return { ...f, not: etiket, uzunNot: f.temsili ? TEMSILI_GORSEL_NOT : "" };
  }
  const c = CIZIM[u.aile];
  return { dosya: c.dosya, alt: c.alt, cizim: true, not: "Temsili çizim", uzunNot: "Temsili çizim" };
}
function urunGorsel(u, { tembel = true } = {}) {
  const g = anaGorsel(u);
  const yukle = tembel ? ' loading="lazy"' : "";
  return `<figure class="gorsel"><img src="${k(g.dosya)}" alt="${k(g.alt)}" width="480" height="360"${yukle}>${g.not ? `<figcaption class="gorsel-not">${k(g.not)}</figcaption>` : ""}</figure>`;
}

const MENU = [
  { url: "/urunler/", ad: "Ürünler" },
  { url: "/bayilik/", ad: "Bayilik" },
  { url: "/hakkimizda/", ad: "Hakkımızda" },
  { url: "/iletisim/", ad: "İletişim" },
];

const ikon = {
  tel: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.25-.12-1.47-.72-1.7-.8s-.39-.12-.56.12-.64.8-.78.97-.29.18-.53.06a6.7 6.7 0 0 1-3.3-2.9c-.25-.43.25-.4.71-1.33a.45.45 0 0 0-.02-.42c-.06-.12-.56-1.34-.76-1.84s-.4-.42-.56-.42h-.48a.92.92 0 0 0-.66.31 2.8 2.8 0 0 0-.87 2.07 4.86 4.86 0 0 0 1 2.58 11.1 11.1 0 0 0 4.27 3.77c1.58.68 2.2.74 3 .62a2.53 2.53 0 0 0 1.66-1.17 2.06 2.06 0 0 0 .14-1.17c-.06-.1-.23-.16-.48-.28z"/></svg>',
  teklif: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 1.5V8h4.5zM8 12v2h8v-2zm0 4v2h5v-2z"/></svg>',
  harita: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
};

const waDugme = (metin, etiket = "WhatsApp'tan Yaz", sinif = "dugme dugme-wa") =>
  waEtkin ? disLink(waLink(metin), `${ikon.wa}${etiket}`, ` class="${sinif}"`) : "";
const araDugme = (t = anaTel, sinif = "dugme dugme-ikincil", etiket = "") => etiket
  ? `<a class="${sinif}" href="tel:${k(t.tel)}">${ikon.tel}${k(etiket)}<span class="gizli">: ${k(t.goster)}</span></a>`
  : `<a class="${sinif}" href="tel:${k(t.tel)}">${ikon.tel}Ara: ${k(t.goster)}</a>`;
const yolTarifiDugme = (sinif = "dugme dugme-ikincil") => disLink(yolTarifi, `${ikon.harita}Yol Tarifi Al`, ` class="${sinif}"`);

function sayfa({ onYukle, yol, baslik, aciklama, govde, aktif, jsonld, teklifHedef = "/iletisim/#teklif", ogGorsel, noindex, waMetin = WA_GENEL }) {
  const menu = MENU.map((m) => `<li><a href="${m.url}"${m.url === aktif ? ' aria-current="page"' : ""}>${m.ad}</a></li>`).join("");
  const kanonik = siteUrl && !noindex ? `<link rel="canonical" href="${k(siteUrl + yol)}">` : "";
  const og = siteUrl + (ogGorsel || "/assets/img/logo.jpg");
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${k(baslik)}</title>
<meta name="description" content="${k(aciklama)}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
${kanonik}
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="${k(firma.adBuyuk)}">
<meta property="og:title" content="${k(baslik)}">
<meta property="og:description" content="${k(aciklama)}">
${siteUrl ? `<meta property="og:image" content="${k(og)}">` : ""}
<meta name="theme-color" content="${temaRenk}">
<link rel="icon" href="/assets/img/logo-yuvarlak-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/assets/img/logo-yuvarlak-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/barlow-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">
${onYukle || ""}
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
<a class="atla" href="#icerik">İçeriğe geç</a>
<header class="baslik koyu-alan">
  <div class="kap">
    <a class="logo" href="/" aria-label="${k(firma.adBuyuk)} ana sayfa">
      <img src="/assets/img/logo-96.jpg" alt="" width="44" height="44">
      <span><strong>${k(firma.adBuyuk)}</strong><span>${k(firma.slogan)}</span></span>
    </a>
    <a class="baslik-ara" href="tel:${k(anaTel.tel)}">${ikon.tel}<span class="ara-kisa">Ara</span><span class="ara-uzun"><span class="gizli">Ara: </span>${k(anaTel.goster)}</span></a>
    <button class="menu-dugme" type="button" aria-expanded="false" aria-controls="ana-menu"><span class="cizgiler" aria-hidden="true"></span><span class="menu-yazi">Menü</span></button>
    <nav id="ana-menu" class="ana-menu" aria-label="Ana menü">
      <ul>${menu}<li class="menu-teklif"><a class="dugme dugme-ana" href="${teklifHedef}">Teklif Al</a></li></ul>
    </nav>
  </div>
</header>
<main id="icerik" tabindex="-1">
${govde}
</main>
<footer class="alt-bilgi koyu-alan">
  <div class="kap">
    <div class="izgara">
      <div>
        <h2>${k(firma.adBuyuk)}</h2>
        <p>${k(firma.faaliyet)}. Fabrika: ${k(firma.adres.ilce)} / ${k(firma.adres.il)}.</p>
        <p>${k(firma.adres.satir)}, ${k(firma.adres.postaKodu)} ${k(firma.adres.ilce)}/${k(firma.adres.il)}</p>
        <p>Türkiye geneline gönderim · Doğu Anadolu'da bayilik</p>
        <p>${disLink(yolTarifi, "Yol Tarifi Al")}</p>
      </div>
      <div>
        <h2>Sayfalar</h2>
        <ul><li><a href="/">Ana Sayfa</a></li>${MENU.map((m) => `<li><a href="${m.url}">${m.ad}</a></li>`).join("")}<li><a href="/iletisim/#teklif">Teklif Al</a></li><li><a href="/kvkk/">KVKK aydınlatma metni</a></li></ul>
      </div>
      <div>
        <h2>İletişim</h2>
        <ul>
          ${telefonlar.map((t) => `<li>${k(t.kisi || "Telefon")}${t.not ? ` (${k(t.not)})` : ""}: <a href="tel:${k(t.tel)}">${k(t.goster)}</a></li>`).join("")}
          ${waEtkin ? `<li>${disLink(waLink(WA_GENEL), `WhatsApp: ${k(firma.whatsapp.goster)}`)}</li>` : ""}
          ${s(firma.eposta) ? `<li><a href="mailto:${k(firma.eposta)}">${k(firma.eposta)}</a></li>` : ""}
          ${(firma.sosyal || []).filter((x) => guvenliUrl(x.url)).map((x) => `<li>${disLink(guvenliUrl(x.url), `${k(x.ad)}: ${k(x.kullanici)}`)}</li>`).join("")}
        </ul>
      </div>
    </div>
    <p class="telif">© ${new Date().getFullYear()} ${k(firma.ad)}. Fotoğrafı olmayan ürünlerde gösterilen görseller temsili çizimdir.</p>
  </div>
</footer>
<nav class="mobil-cubuk" aria-label="Hızlı iletişim">
  <a href="tel:${k(anaTel.tel)}">${ikon.tel}Ara</a>
  ${waEtkin ? `<a class="wa" href="${k(waLink(waMetin))}" target="_blank" rel="noopener">${ikon.wa}WhatsApp<span class="gizli"> (yeni sekmede açılır)</span></a>` : ""}
  <a class="teklif" href="${teklifHedef}">${ikon.teklif}Teklif</a>
</nav>
<script src="/assets/app.js" defer></script>
</body>
</html>
`;
}

// --- Bileşenler ---
// Ürün kartı (brif 09 §2): 4:3 görsel, rozet, başlık, piyasa adı, tek "İncele" düğmesi.
// Kartın tamamı tıklanır: "İncele" bağlantısının ::after katmanı kartı kaplar (iç içe bağlantı yok);
// "Hemen teklif al" bu katmanın üstünde ayrı bir bağlantıdır.
function urunKarti(u, { idli = false, baslik = "h3" } = {}) {
  const piyasa = piyasaAdi(u);
  return `<article class="kart urun-kart"${idli ? ` id="kart-${u.slug}"` : ""} data-urun="${k(u.slug)}">
  <div class="kart-gorsel">
    ${urunGorsel(u)}
    <span class="cap-rozet">${k(rozetMetni(u))}</span>
  </div>
  <div class="kart-govde">
    <${baslik} class="kart-baslik">${k(u.ad)}</${baslik}>
    ${piyasa ? `<p class="piyasa">Piyasada: ${k(piyasa)} boru</p>` : ""}
    <a class="dugme dugme-incele" href="${urunUrl(u)}">İncele<span class="gizli">: ${k(u.ad)}</span></a>
    <a class="kart-teklif" href="${k(teklifUrl(u))}">Hemen teklif al<span class="gizli">: ${k(u.ad)}</span></a>
  </div>
</article>`;
}

const ILLER = ["Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ankara", "Antalya", "Ardahan", "Artvin", "Aydın", "Balıkesir", "Bartın", "Batman", "Bayburt", "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum", "Denizli", "Diyarbakır", "Düzce", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun", "Gümüşhane", "Hakkari", "Hatay", "Iğdır", "Isparta", "İstanbul", "İzmir", "Kahramanmaraş", "Karabük", "Karaman", "Kars", "Kastamonu", "Kayseri", "Kırıkkale", "Kırklareli", "Kırşehir", "Kilis", "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Mardin", "Mersin", "Muğla", "Muş", "Nevşehir", "Niğde", "Ordu", "Osmaniye", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop", "Sivas", "Şanlıurfa", "Şırnak", "Tekirdağ", "Tokat", "Trabzon", "Tunceli", "Uşak", "Van", "Yalova", "Yozgat", "Zonguldak"];
if (ILLER.length !== 81) throw new Error("İl listesi 81 olmalı");
const ilSecenek = `<option value="">İl seçin</option>${ILLER.map((x) => `<option>${x}</option>`).join("")}`;

// Form ortak parçaları. name = e-postada/WhatsApp'ta görünen Türkçe etiket.
let formSayac = 0;
function alan({ id, etiket, zorunlu, girdi, yardim }) {
  return `<div class="alan">
  <label for="${id}">${etiket}${zorunlu ? ' <span class="zorunlu" aria-hidden="true">*</span>' : ' <span class="istege">(isteğe bağlı)</span>'}</label>
  ${girdi}
  ${yardim ? `<span id="${id}-yardim" class="yardim">${yardim}</span>` : ""}
  <span id="${id}-hata" class="hata" hidden></span>
</div>`;
}
const desc = (id, yardim) => `aria-describedby="${yardim ? `${id}-yardim ` : ""}${id}-hata"`;
function secimler(ad, id, liste, etiket) {
  return `<fieldset class="alan"><legend>${etiket} <span class="istege">(isteğe bağlı)</span></legend><div class="secenekler">${liste.map((x, i) => `<label><input type="radio" name="${ad}" value="${x}" id="${id}-${i}"> ${x}</label>`).join("")}</div></fieldset>`;
}
function formKabuk({ tur, konu, icerik, dugme, waMetin }) {
  const n = ++formSayac;
  const anahtar = formKey
    ? ` action="https://api.web3forms.com/submit" method="POST" data-key="${k(formKey)}"`
    : "";
  return `<form class="form" novalidate data-form="${tur}" data-wa="${waEtkin ? waNumara : ""}" data-tel="${k(anaTel.tel)}" data-tel-goster="${k(anaTel.goster)}" data-konu="${k(konu)}"${anahtar} id="form-${n}">
  ${formKey ? `<input type="hidden" name="access_key" value="${k(formKey)}"><input type="hidden" name="subject" value="${k(konu)} (web sitesi)"><input type="hidden" name="from_name" value="${k(firma.adBuyuk)} web sitesi">` : ""}
  <input type="checkbox" name="botcheck" class="bal-kupu" tabindex="-1" autocomplete="off" aria-hidden="true">
  <p class="yardim"><span aria-hidden="true">*</span> işaretli alanlar zorunludur.</p>
  ${icerik}
  <div class="alan onay">
    <label for="kvkk-${n}"><input type="checkbox" id="kvkk-${n}" name="KVKK onayı" value="Evet" required aria-describedby="kvkk-${n}-not kvkk-${n}-hata"> <span><a href="/kvkk/">Aydınlatma metnini</a> okudum; talebim için benimle iletişime geçilmesini kabul ediyorum. <span class="zorunlu" aria-hidden="true">*</span></span></label>
    <span id="kvkk-${n}-not" class="yardim">Bilgileriniz yalnızca talebinize dönüş yapmak için kullanılır.</span>
    <span id="kvkk-${n}-hata" class="hata" hidden></span>
  </div>
  <button class="dugme dugme-ana dugme-genis" type="submit" data-etiket="${dugme}">${dugme}</button>
  <div class="durum" role="status" tabindex="-1" hidden></div>
  <noscript><p class="bilgi-kutu">Form için tarayıcınızda JavaScript açık olmalı. Dilerseniz <a href="tel:${k(anaTel.tel)}">${k(anaTel.goster)}</a> numarasını arayın${waEtkin ? ` ya da <a href="${k(waLink(waMetin))}">WhatsApp'tan yazın</a>` : ""}.</p></noscript>
</form>`;
}

function teklifFormu(u) {
  const aile = u ? u.aile : "mandalli";
  const n = formSayac + 1;
  const id = (x) => `${x}-${n}`;
  const capSec = `<select id="${id("cap")}" name="Çap (mm)" required ${desc(id("cap"))} data-cap="mandalli"${aile === "kangal" ? " disabled" : ""}>
    <option value="">Çap seçin</option>${MANDALLI_CAPLAR.map((c) => `<option value="${k(c)}"${u && u.aile === "mandalli" && s(u.cap) === c ? " selected" : ""}>${k(c)} mm</option>`).join("")}
  </select>`;
  const capYaz = `<input id="${id("capk")}" name="Çap (mm)" type="number" inputmode="numeric" min="32" max="125" required ${desc(id("capk"), true)} data-cap="kangal"${aile === "mandalli" ? " disabled" : ""}>`;
  const icerik = `
  ${alan({ id: id("urun"), etiket: "Ürün", zorunlu: true, girdi: `<select id="${id("urun")}" name="Ürün" required ${desc(id("urun"))} data-urun-sec>
    <option value="Mandallı boru" data-aile="mandalli"${aile === "mandalli" ? " selected" : ""}>Mandallı boru</option>
    <option value="Kangal boru" data-aile="kangal"${aile === "kangal" ? " selected" : ""}>Kangal boru</option>
  </select>` })}
  <div class="iki-sutun">
    <div data-cap-alan="mandalli"${aile === "kangal" ? " hidden" : ""}>${alan({ id: id("cap"), etiket: "Çap", zorunlu: true, girdi: capSec })}</div>
    <div data-cap-alan="kangal"${aile === "mandalli" ? " hidden" : ""}>${alan({ id: id("capk"), etiket: "Çap (mm)", zorunlu: true, girdi: capYaz, yardim: "32 ile 125 mm arası" })}</div>
    <div class="alan">
      <label for="${id("miktar")}">Miktar <span class="zorunlu" aria-hidden="true">*</span></label>
      <div class="miktar">
        <input id="${id("miktar")}" name="Miktar" type="number" inputmode="numeric" min="1" required ${desc(id("miktar"))}>
        <select name="Birim" aria-label="Miktar birimi"><option${aile === "mandalli" ? " selected" : ""}>adet</option><option${aile === "kangal" ? " selected" : ""}>metre</option></select>
      </div>
      <span id="${id("miktar")}-hata" class="hata" hidden></span>
    </div>
  </div>
  <div class="iki-sutun">
    ${alan({ id: id("ad"), etiket: "Ad Soyad", zorunlu: true, girdi: `<input id="${id("ad")}" name="Ad Soyad" type="text" autocomplete="name" required ${desc(id("ad"))}>` })}
    ${alan({ id: id("tel"), etiket: "Telefon", zorunlu: true, girdi: `<input id="${id("tel")}" name="Telefon" type="tel" autocomplete="tel" inputmode="tel" required ${desc(id("tel"), true)}>`, yardim: "Örnek: 0532 123 45 67" })}
  </div>
  <div class="iki-sutun">
    ${alan({ id: id("il"), etiket: "İl", zorunlu: true, girdi: `<select id="${id("il")}" name="İl" required autocomplete="address-level1" ${desc(id("il"))}>${ilSecenek}</select>` })}
    ${alan({ id: id("ilce"), etiket: "İlçe", girdi: `<input id="${id("ilce")}" name="İlçe" type="text" autocomplete="address-level2" ${desc(id("ilce"))}>` })}
  </div>
  ${secimler("Müşteri tipi", id("tip"), ["Çiftçi", "Bayi", "Toptancı", "Diğer"], "Müşteri tipi")}
  ${secimler("Ne zaman lazım", id("zaman"), ["Hemen", "1 ay içinde", "Sezon başı"], "Ne zaman lazım?")}
  ${alan({ id: id("not"), etiket: "Not", girdi: `<textarea id="${id("not")}" name="Not" ${desc(id("not"))} placeholder="Tarla büyüklüğü, su kaynağı, teslim yeri gibi bilgiler"></textarea>` })}
  ${alan({ id: id("eposta"), etiket: "E-posta", girdi: `<input id="${id("eposta")}" name="E-posta" type="email" autocomplete="email" ${desc(id("eposta"))}>` })}`;
  return formKabuk({ tur: "teklif", konu: "Teklif talebi", icerik, dugme: "Teklif İste", waMetin: u ? waUrunMetni(u) : WA_GENEL });
}

function bayilikFormu() {
  const n = formSayac + 1;
  const id = (x) => `${x}-${n}`;
  const icerik = `
  ${alan({ id: id("firma"), etiket: "Firma / ticari unvan", zorunlu: true, girdi: `<input id="${id("firma")}" name="Firma / ticari unvan" type="text" autocomplete="organization" required ${desc(id("firma"))}>` })}
  <div class="iki-sutun">
    ${alan({ id: id("ad"), etiket: "Yetkili Ad Soyad", zorunlu: true, girdi: `<input id="${id("ad")}" name="Yetkili Ad Soyad" type="text" autocomplete="name" required ${desc(id("ad"))}>` })}
    ${alan({ id: id("tel"), etiket: "Cep telefonu", zorunlu: true, girdi: `<input id="${id("tel")}" name="Cep telefonu" type="tel" autocomplete="tel" inputmode="tel" required ${desc(id("tel"), true)}>`, yardim: "Örnek: 0532 123 45 67" })}
  </div>
  <div class="iki-sutun">
    ${alan({ id: id("il"), etiket: "İl", zorunlu: true, girdi: `<select id="${id("il")}" name="İl" required autocomplete="address-level1" ${desc(id("il"))}>${ilSecenek}</select>` })}
    ${alan({ id: id("ilce"), etiket: "İlçe", zorunlu: true, girdi: `<input id="${id("ilce")}" name="İlçe" type="text" autocomplete="address-level2" required ${desc(id("ilce"))}>` })}
  </div>
  ${alan({ id: id("faaliyet"), etiket: "Faaliyet alanı", zorunlu: true, girdi: `<select id="${id("faaliyet")}" name="Faaliyet alanı" required ${desc(id("faaliyet"))}><option value="">Seçin</option><option>Zirai malzeme bayisi</option><option>Tesisatçı</option><option>Kooperatif</option><option>Diğer</option></select>` })}
  ${secimler("Depo / mağaza var mı", id("depo"), ["Evet", "Hayır"], "Depo / mağaza var mı?")}
  ${alan({ id: id("ilceler"), etiket: "Hizmet verdiği ilçeler", girdi: `<input id="${id("ilceler")}" name="Hizmet verdiği ilçeler" type="text" ${desc(id("ilceler"))} placeholder="Örnek: Pasinler, Horasan, Köprüköy">` })}
  ${alan({ id: id("eposta"), etiket: "E-posta", girdi: `<input id="${id("eposta")}" name="E-posta" type="email" autocomplete="email" ${desc(id("eposta"))}>` })}
  ${alan({ id: id("mesaj"), etiket: "Mesaj", girdi: `<textarea id="${id("mesaj")}" name="Mesaj" ${desc(id("mesaj"))}></textarea>` })}`;
  return formKabuk({ tur: "bayilik", konu: "Bayilik başvurusu", icerik, dugme: "Başvuruyu Gönder", waMetin: "Merhaba Erpas Plastik, bayilik başvurusu yapmak istiyorum." });
}

function organizasyonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: firma.adBuyuk,
    description: firma.faaliyet,
    telephone: anaTel.tel,
    ...(siteUrl ? { url: siteUrl + "/", logo: siteUrl + "/assets/img/logo.jpg", image: siteUrl + "/assets/img/logo.jpg" } : {}),
    address: { "@type": "PostalAddress", streetAddress: firma.adres.satir, postalCode: firma.adres.postaKodu, addressLocality: firma.adres.ilce, addressRegion: firma.adres.il, addressCountry: "TR" },
    sameAs: (firma.sosyal || []).map((x) => guvenliUrl(x.url)).filter(Boolean),
  };
}

const iletisimBlok = `<div class="iletisim-izgara">
  <ul class="iletisim-liste">
    ${telefonlar.map((t) => `<li><span class="ad">${k(t.kisi || "Telefon")}${t.not ? ` · ${k(t.not)}` : ""}</span><a href="tel:${k(t.tel)}">${k(t.goster)}</a></li>`).join("")}
    ${waEtkin ? `<li><span class="ad">WhatsApp sipariş</span>${disLink(waLink(WA_GENEL), k(firma.whatsapp.goster))}</li>` : ""}
    ${s(firma.eposta) ? `<li><span class="ad">E-posta</span><a href="mailto:${k(firma.eposta)}">${k(firma.eposta)}</a></li>` : ""}
    <li><span class="ad">Adres (fabrika)</span>${k(firma.adres.satir)}, ${k(firma.adres.postaKodu)} ${k(firma.adres.ilce)}/${k(firma.adres.il)}
      <div class="dugmeler">${yolTarifiDugme()}</div></li>
    ${(firma.sosyal || []).filter((x) => guvenliUrl(x.url)).map((x) => `<li><span class="ad">${k(x.ad)}</span>${disLink(guvenliUrl(x.url), k(x.kullanici))}</li>`).join("")}
  </ul>
  ${s(firma.adres?.hedef) ? `<div class="harita"><iframe src="${k(haritaGomme)}" title="${k(firma.adBuyuk)} konumu, Google Haritalar" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>` : ""}
</div>`;

const yol = (...parcalar) => `<nav class="yol kap" aria-label="Sayfa yolu"><ol><li><a href="/">Ana Sayfa</a></li>${parcalar.map(([ad, url], i) => (i === parcalar.length - 1 ? `<li aria-current="page">${k(ad)}</li>` : `<li><a href="${url}">${k(ad)}</a></li>`)).join("")}</ol></nav>`;

// --- Sayfalar ---
const sayfalar = [];

// Ana sayfa slider'ı (brif 13 / görsel teslim 12): ERPAS'ın kendi fotoğrafları, doğrulanmış metinler
const SLAYTLAR = [
  {
    dosya: "slide-1-mandalli-borular",
    alt: "ERPAS deposunda bağlanmış, uçları turuncu mandallı yağmurlama borusu demetleri",
    baslik: "Mandallı yağmurlama boruları",
    metin: "75, 90, 110 ve 125 mm. Fabrikadan doğrudan satış, Türkiye geneline gönderim.",
    ikinci: `<a class="dugme dugme-saydam" href="#urunler">Ürünleri İncele</a>`,
  },
  {
    dosya: "slide-2-pasinler-fabrika",
    alt: "ERPAS Plastik'in Erzurum Pasinler'deki fabrika binası",
    baslik: "Pasinler'de üretiyoruz",
    metin: "Borularımız Erzurum Pasinler'deki fabrikamızda üretilir.",
    ikinci: disLink(yolTarifi, "Yol Tarifi Al", ' class="dugme dugme-saydam"'),
  },
  {
    dosya: "slide-3-turkiye-geneli-sevkiyat",
    alt: "ERPAS deposunda sevkiyata hazır mandallı yağmurlama boruları",
    baslik: "Türkiye geneline gönderim",
    metin: "Toptan siparişlerinizi fabrikadan Türkiye geneline gönderiyoruz.",
    ikinci: `<a class="dugme dugme-saydam" href="/bayilik/">Bayilik Başvurusu</a>`,
  },
];
const sliderYol = (d, boy) => `/assets/img/slider/${d}-${boy}.jpg`;
const sliderBlok = `<section class="slider" role="region" aria-roledescription="carousel" aria-label="ERPAS Plastik tanıtım" data-slider>
  <div class="slaytlar" id="slaytlar" aria-live="off">
    ${SLAYTLAR.map((sl, i) => `<div class="slayt${i === 0 ? " aktif" : ""}" role="group" aria-roledescription="slide" aria-label="${i + 1} / ${SLAYTLAR.length}" id="slayt-${i + 1}" data-slayt>
      <picture>
        <source media="(min-width: 768px)" srcset="${sliderYol(sl.dosya, "1600x900")}" width="1600" height="900">
        <img src="${sliderYol(sl.dosya, "900x1200")}" alt="${k(sl.alt)}" width="900" height="1200"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">
      </picture>
      <div class="slayt-metin">
        <div class="kap">
          <p class="slayt-rozet">Pasinler / Erzurum üretimi</p>
          <${i === 0 ? "h1" : "h2"} class="slayt-baslik"${i === 0 ? ' id="h-ana"' : ""}>${k(sl.baslik)}</${i === 0 ? "h1" : "h2"}>
          <p class="slayt-alt">${k(sl.metin)}</p>
          <div class="slayt-dugmeler"><a class="dugme dugme-ana" href="/iletisim/#teklif">Teklif Al</a>${sl.ikinci}</div>
        </div>
      </div>
    </div>`).join("\n    ")}
  </div>
  <div class="slider-kontrol" data-kontrol hidden>
    <div class="kap">
      <button type="button" class="slider-dugme" data-onceki aria-controls="slaytlar" aria-label="Önceki slayt"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button type="button" class="slider-dugme" data-durdur aria-controls="slaytlar" aria-label="Durdur"><svg class="ik-durdur" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/></svg><svg class="ik-oynat" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg></button>
      <button type="button" class="slider-dugme" data-sonraki aria-controls="slaytlar" aria-label="Sonraki slayt"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="noktalar">${SLAYTLAR.map((sl, i) => `<button type="button" class="nokta" data-nokta="${i}" aria-controls="slaytlar" aria-label="${i + 1}. slayt: ${k(sl.baslik)}"${i === 0 ? ' aria-current="true"' : ""}></button>`).join("")}</div>
    </div>
  </div>
</section>`;

const FABRIKA_FOTO = [
  { dosya: "/assets/img/uploads/erpas-fabrika-dis-cephe.jpg", alt: "ERPAS Plastik'in Pasinler'deki fabrika binası", not: "Pasinler'deki fabrikamız" },
  { dosya: "/assets/img/uploads/erpas-depo-mandalli-borular.jpg", alt: "ERPAS deposunda turuncu mandallı yağmurlama boruları", not: "Depoda mandallı borular" },
  { dosya: "/assets/img/uploads/erpas-mandal-yakin.jpg", alt: "Turuncu halka mandal yakın plan (ERPAS deposu)", not: "Turuncu halka mandallar" },
  { dosya: "/assets/img/uploads/erpas-kangal-boru.jpg", alt: "ERPAS deposunda rulo halinde kangal borular", not: "Kangal borular" },
];

sayfalar.push({
  yol: "/",
  aktif: "/",
  baslik: "Erpas Plastik | Mandallı Yağmurlama Borusu Üreticisi, Pasinler Erzurum",
  aciklama: "Fabrikadan tarlaya mandallı yağmurlama borusu: 75, 90, 110, 125 mm halka mandallı boru ve 32–125 mm kangal boru. Pasinler/Erzurum'dan Türkiye geneline gönderim.",
  jsonld: organizasyonLd(),
  ogGorsel: sliderYol(SLAYTLAR[0].dosya, "1600x900"),
  onYukle: `<link rel="preload" as="image" href="${sliderYol(SLAYTLAR[0].dosya, "900x1200")}" media="(max-width: 767px)" fetchpriority="high">
<link rel="preload" as="image" href="${sliderYol(SLAYTLAR[0].dosya, "1600x900")}" media="(min-width: 768px)" fetchpriority="high">`,
  govde: `
${sliderBlok}
<section id="urunler" class="bolum bolum-gok" aria-labelledby="h-urunler">
  <div class="kap">
    <h2 id="h-urunler">Ölçünüzü seçin</h2>
    <p class="bolum-giris">Halka mandallı yağmurlama borusu, ${mandallilar.length} ölçü. Ürünü inceleyin, teklif isteyin.</p>
    <div class="izgara izgara-kart izgara-olcu">${mandallilar.map((u) => urunKarti(u, { idli: true })).join("")}</div>
    ${kangallar.length ? `<div class="izgara izgara-kart izgara-kangal">${kangallar.map((u) => urunKarti(u, { idli: true })).join("")}</div>` : ""}
    <div class="dugmeler"><a class="dugme dugme-ikincil" href="/urunler/">Tüm ürünler</a></div>
  </div>
</section>
<section class="bolum bolum-yesil" aria-labelledby="h-nasil">
  <div class="kap">
    <h2 id="h-nasil">Fabrikadan doğrudan satış</h2>
    <p class="bolum-giris">Aracı yok, 3 adımda teklif.</p>
    <ol class="adimlar">
      <li><h3>Ölçüyü seçin</h3><p>75, 90, 110 veya 125 mm mandallı boru ya da kangal boru.</p></li>
      <li><h3>Teklif isteyin</h3><p>Formda miktarı ve ili yazın, sizi telefonla arayalım.</p></li>
      <li><h3>Fabrikadan teslim veya sevkiyat</h3><p>Pasinler'deki fabrikadan teslim alın ya da Türkiye geneline gönderelim.</p></li>
    </ol>
    <div class="dugmeler dugmeler-dikey"><a class="dugme dugme-ana" href="/iletisim/#teklif">Teklif Al</a>${waDugme(WA_GENEL, "WhatsApp ile yazın")}</div>
  </div>
</section>
<section class="bolum" aria-labelledby="h-fabrika">
  <div class="kap">
    <h2 id="h-fabrika">Fabrika ve sevkiyat</h2>
    <p class="bolum-giris">Borularımız Erzurum Pasinler'deki fabrikamızda üretilir. Çiftçiye, bayiye ve toplu alım yapan firmalara fabrikadan doğrudan satıyor, siparişleri Türkiye geneline gönderiyoruz.</p>
    <div class="foto-izgara">${FABRIKA_FOTO.map((f) => `<figure class="foto"><img src="${k(f.dosya)}" alt="${k(f.alt)}" width="480" height="360" loading="lazy"><figcaption>${k(f.not)}</figcaption></figure>`).join("")}</div>
    <p>Güncel fiyat için <a href="/iletisim/#teklif">teklif isteyin</a>. <a href="/hakkimizda/">Hakkımızda daha fazlası</a></p>
  </div>
</section>
<section class="bant bant-yesil koyu-alan" aria-labelledby="h-bayilik-bant">
  <div class="kap">
    <div>
      <h2 id="h-bayilik-bant">Doğu Anadolu'da bayimiz olun</h2>
      <p>Zirai malzeme bayisi, tesisatçı ya da kooperatifseniz ERPAS borularını fabrikadan alıp bölgenizde satın.</p>
    </div>
    <a class="dugme dugme-ana" href="/bayilik/">Bayilik Başvurusu</a>
  </div>
</section>
<section class="bolum" aria-labelledby="h-iletisim">
  <div class="kap">
    <h2 id="h-iletisim">İletişim ve yol tarifi</h2>
    ${iletisimBlok}
  </div>
</section>`,
});

sayfalar.push({
  yol: "/urunler/",
  aktif: "/urunler/",
  baslik: "Mandallı Yağmurlama Borusu 75–125 mm ve Kangal Boru | Erpas Plastik",
  aciklama: "Erpas Plastik ürünleri: 75, 90, 110 ve 125 mm halka mandallı yağmurlama borusu ve 32–125 mm kangal sulama borusu. Çapınızı seçin, teklif isteyin.",
  govde: `
${yol(["Ürünler", "/urunler/"])}
<section class="bolum" aria-labelledby="h-katalog">
  <div class="kap">
    <h1 id="h-katalog">Ürünler</h1>
    <p>Yalnızca Pasinler'deki fabrikamızda ürettiğimiz borular. Ürünü inceleyin ya da o çap için hemen teklif alın.</p>
    ${mandallilar.length ? `<h2 id="mandalli">Mandallı yağmurlama boruları</h2>
    <div class="izgara izgara-kart izgara-4">${mandallilar.map((u) => urunKarti(u)).join("")}</div>` : ""}
    ${kangallar.length ? `<h2 id="kangal" class="ust-bosluk">Kangal boru</h2>
    <div class="izgara izgara-kart izgara-4">${kangallar.map((u) => urunKarti(u)).join("")}</div>` : ""}
    ${mandallilar.length ? `<h2 class="ust-bosluk">Mandallı boru çapları</h2>
    <div class="tablo-sarici" tabindex="0" role="region" aria-labelledby="tablo-mandalli">
      <table>
        <caption id="tablo-mandalli">Halka mandallı yağmurlama borusu çapları</caption>
        <thead><tr><th scope="col">Çap</th><th scope="col">Piyasada bilinen adı</th><th scope="col"><span class="gizli">Teklif</span></th></tr></thead>
        <tbody>${mandallilar.map((u) => `<tr id="cap-${k(u.cap)}"><th scope="row"><a href="${urunUrl(u)}">${k(u.cap)} mm</a></th><td>${k((u.ozellikler || []).find((o) => /piyasa/i.test(o.ad))?.deger || u.kisaAd)}</td><td><a class="dugme dugme-ikincil dugme-kucuk" href="${k(teklifUrl(u))}">Bu çap için teklif al<span class="gizli">: ${k(u.cap)} mm</span></a></td></tr>`).join("")}</tbody>
      </table>
    </div>
    <div class="bilgi-kutu"><p>Basınç sınıfı, boru boyu ve et kalınlığı teyit edildikten sonra eklenecek. Bu bilgiler için <a href="tel:${k(anaTel.tel)}">${k(anaTel.goster)}</a> numarasını arayın.</p></div>` : ""}
  </div>
</section>`,
});

// Ürün detayı (brif 09 §3): galeri + büyütme, başlık/rozet, özet, CTA, teknik tablo, (varsa) video ve ek parçalar,
// "Diğer ölçüler" kartları, seçili ölçüyle teklif formu.
function galeriBlok(u) {
  const fotolar = urunFotolari(u);
  const g = anaGorsel(u);
  const kucukler = fotolar.length >= 2
    ? `<ul class="kucukler" aria-label="Ürün fotoğrafları">${fotolar.map((f, i) => `<li><button type="button" class="kucuk" data-kucuk data-not="${k(f.temsili ? TEMSILI_GORSEL_NOT : "")}"${i === 0 ? ' aria-current="true"' : ""} aria-label="Fotoğraf ${i + 1} / ${fotolar.length}: ${k(f.alt)}"><img src="${k(f.dosya)}" alt="${k(f.alt)}" width="120" height="90" loading="lazy"></button></li>`).join("")}</ul>`
    : "";
  return `<div class="galeri" data-galeri>
    <figure class="gorsel galeri-ana">
      <img src="${k(g.dosya)}" alt="${k(g.alt)}" width="800" height="600" data-ana-gorsel>
      <a class="buyut" href="${k(g.dosya)}" data-buyut aria-haspopup="dialog">Büyüt<span class="gizli">: ${k(g.alt)}</span></a>
      <figcaption class="gorsel-not" data-gorsel-not${g.uzunNot ? "" : " hidden"}>${k(g.uzunNot)}</figcaption>
    </figure>
    ${kucukler}
    <dialog class="buyutme" aria-label="Büyütülmüş fotoğraf: ${k(u.ad)}">
      <div class="buyutme-ic" data-buyutme-ic></div>
      <button type="button" class="dugme dugme-ikincil" data-kapat>Kapat</button>
    </dialog>
  </div>`;
}

function videoBlok(u) {
  const v = videoBilgi(u.video);
  if (!v) return "";
  const icerik = v.tur === "youtube"
    ? `<div class="video-kap"><iframe src="${k(v.src)}" title="${k(u.ad)} videosu" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
    : `<video class="video-kap" src="${k(v.src)}" controls preload="none" playsinline>Tarayıcınız videoyu oynatamıyor.</video>`;
  return `<section class="bolum-ic" aria-labelledby="h-video"><h2 id="h-video">Ürün videosu</h2>${icerik}</section>`;
}

for (const u of urunler) {
  const kardesler = urunler.filter((x) => x.aile === u.aile && x.aile === "mandalli");
  const digerleri = urunler.filter((x) => x.slug !== u.slug);
  const og = urunFotolari(u)[0]?.dosya;
  const piyasa = piyasaAdi(u);
  const kod = s(u.urunKodu);
  const teknik = (u.ozellikler || []).filter((o) => s(o?.ad) && s(o?.deger));
  if (kod) teknik.push({ ad: "Ürün kodu", deger: kod });
  const ekParcalar = (Array.isArray(u.ekParcalar) ? u.ekParcalar : []).map(s).filter(Boolean);
  const g = anaGorsel(u);
  sayfalar.push({
    yol: urunUrl(u),
    aktif: "/urunler/",
    baslik: s(u.seoBaslik) || `${u.ad} | ${firma.ad}`,
    aciklama: s(u.seoAciklama) || s(u.ozet),
    teklifHedef: "#teklif",
    waMetin: waUrunMetni(u),
    ogGorsel: og || undefined,
    jsonld: [{
      "@context": "https://schema.org",
      "@type": "Product",
      name: u.ad,
      description: s(u.seoAciklama) || s(u.ozet),
      category: u.kategori,
      ...(kod ? { sku: kod } : {}),
      ...(og && siteUrl ? { image: urunFotolari(u).map((f) => siteUrl + f.dosya) } : {}),
      brand: { "@type": "Brand", name: firma.adBuyuk },
      manufacturer: { "@type": "Organization", name: firma.adBuyuk },
    }, ...(siteUrl ? [{
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [["Ana Sayfa", "/"], ["Ürünler", "/urunler/"], [u.kisaAd || u.ad, urunUrl(u)]].map(([name, y], i) => ({ "@type": "ListItem", position: i + 1, name, item: siteUrl + y })),
    }] : [])],
    govde: `
${yol(["Ürünler", "/urunler/"], [u.kisaAd || u.ad, urunUrl(u)])}
<div class="kap">
  <div class="urun-ust">
    ${galeriBlok(u)}
    <div class="urun-bilgi">
      <span class="cap-rozet">${k(rozetMetni(u))}</span>
      <h1>${k(u.ad)}</h1>
      ${piyasa ? `<p class="piyasa">Piyasada: ${k(piyasa)} boru</p>` : ""}
      ${kod ? `<p class="urun-kodu">Ürün kodu: <strong>${k(kod)}</strong></p>` : ""}
      <p class="urun-ozet">${k(u.ozet)}</p>
      <div class="urun-cta">
        <a class="dugme dugme-ana dugme-tam" href="#teklif">Teklif Al<span class="gizli">: ${k(u.ad)}</span></a>
        <div class="cta-ikili">
          ${waDugme(waUrunMetni(u))}
          ${araDugme(anaTel, "dugme dugme-ikincil", "Ara")}
        </div>
      </div>
    ${teknik.length ? `<section class="bolum-ic teknik-bolum" aria-labelledby="h-teknik">
        <h2 id="h-teknik">Teknik Özellikler</h2>
        <div class="tablo-sarici"><table class="teknik-tablo">
          <caption class="gizli">${k(u.ad)} teknik bilgileri</caption>
          <tbody>${teknik.map((o) => `<tr><th scope="row">${k(o.ad)}</th><td>${k(o.deger)}</td></tr>`).join("")}</tbody>
        </table></div>
        ${s(u.teknikNot) ? `<div class="bilgi-kutu"><p>${k(u.teknikNot)}</p></div>` : ""}
      </section>` : ""}
      ${kardesler.length > 1 ? `<p class="kucuk-baslik">Diğer çaplar:</p><ul class="cip-liste">${kardesler.map((x) => (x.slug === u.slug ? `<li><span class="cip cip-aktif" aria-current="page">${k(x.cap)} mm</span></li>` : `<li><a class="cip" href="${urunUrl(x)}">${k(x.cap)} mm</a></li>`)).join("")}</ul>` : ""}
    </div>
  </div>
  <div class="urun-detay">
    <section class="bolum-ic" aria-labelledby="h-hakkinda">
      <h2 id="h-hakkinda">Ürün hakkında</h2>
      <p>${k(u.aciklama)}</p>
      ${(u.kullanimAlani || []).length ? `<h3>Kullanım alanı</h3><ul class="madde-liste">${u.kullanimAlani.map((x) => `<li>${k(x)}</li>`).join("")}</ul>` : ""}
    </section>
    ${videoBlok(u)}
    ${ekParcalar.length ? `<section class="bolum-ic" aria-labelledby="h-ek"><h2 id="h-ek">Ek parçalar</h2><ul class="madde-liste ek-parcalar">${ekParcalar.map((x) => `<li>${k(x)}</li>`).join("")}</ul></section>` : ""}
  </div>
  ${digerleri.length ? `<section class="bolum-ic" aria-labelledby="h-diger">
    <h2 id="h-diger">Diğer ölçüler</h2>
    <div class="izgara izgara-kart izgara-4">${digerleri.map((x) => urunKarti(x)).join("")}</div>
  </section>` : ""}
  <section id="teklif" class="bolum form-bolum" aria-labelledby="h-teklif">
    <h2 id="h-teklif">Teklif iste: ${k(u.kisaAd || u.ad)}</h2>
    <div class="secilen" data-secilen data-aile="${k(u.aile)}" data-cap="${k(s(u.cap))}">
      <figure class="secilen-gorsel" data-secilen-gorsel><img src="${k(g.dosya)}" alt="${k(g.alt)}" width="96" height="72" loading="lazy">${g.cizim ? '<figcaption class="gorsel-not">Temsili çizim</figcaption>' : ""}</figure>
      <p><span class="secilen-etiket">Seçilen:</span> <strong data-secilen-metin>${k(secilenMetni(u))}</strong></p>
    </div>
    <p>Formu doldurun, sizi telefonla arayalım. Türkiye'nin her yerine gönderiyoruz.</p>
    ${teklifFormu(u)}
  </section>
</div>`,
  });
}

sayfalar.push({
  yol: "/bayilik/",
  aktif: "/bayilik/",
  baslik: "Bayilik Başvurusu | Erpas Plastik Sulama Boruları, Doğu Anadolu",
  aciklama: "Erpas Plastik Doğu Anadolu'da bayi arıyor. Mandallı yağmurlama borusu ve kangal boru için fabrika fiyatıyla çalışmak üzere bayilik başvurusu yapın.",
  govde: `
${yol(["Bayilik", "/bayilik/"])}
<section class="bolum" aria-labelledby="h-bayilik">
  <div class="kap">
    <h1 id="h-bayilik">Bayilik</h1>
    <p class="giris-koyu">Doğu Anadolu'da bayilik ağımızı kuruyoruz. Zirai malzeme bayisi, tesisatçı ya da kooperatifseniz mandallı yağmurlama borusu ve kangal boruyu fabrikadan alarak bölgenizde satabilirsiniz.</p>
    <ul class="fayda-liste">
      <li><h2>Fabrika fiyatı</h2><p>Boruyu aracı olmadan, doğrudan üreticiden alırsınız.</p></li>
      <li><h2>Bölgesel öncelik</h2><p>Doğu Anadolu'da bayi arıyoruz; başvurular il ve ilçeye göre değerlendirilir.</p></li>
      <li><h2>Sevkiyat</h2><p>Pasinler'deki fabrikadan bölgenize sevkiyat; Türkiye geneline gönderim.</p></li>
    </ul>
    <h2>Başvurudan sonra ne olur?</h2>
    <ol class="adimlar">
      <li><h3>Başvurunuz bize ulaşır</h3><p>Formu gönderdiğinizde bilgileriniz firmamıza iletilir.</p></li>
      <li><h3>Sizi arıyoruz</h3><p>Bölgenizi, müşterilerinizi ve ihtiyaçlarınızı telefonda konuşuyoruz.</p></li>
      <li><h3>Çalışma koşullarını paylaşıyoruz</h3><p>Uygun görülürse fiyat ve sevkiyat koşullarını size iletiyoruz.</p></li>
    </ol>
  </div>
</section>
<section id="basvuru" class="bolum bolum-alt" aria-labelledby="h-basvuru">
  <div class="kap dar">
    <h2 id="h-basvuru">Bayilik başvuru formu</h2>
    ${bayilikFormu()}
    <p class="yardim ust-bosluk">Sorunuz varsa <a href="tel:${k(anaTel.tel)}">${k(anaTel.goster)}</a> numarasını arayabilirsiniz.</p>
  </div>
</section>`,
});

sayfalar.push({
  yol: "/hakkimizda/",
  aktif: "/hakkimizda/",
  baslik: "Hakkımızda | Erpas Plastik, Pasinler Erzurum Sulama Borusu Üretimi",
  aciklama: "Erpas Plastik, Erzurum'un Pasinler ilçesinde tarımsal sulama boruları üreten bir firmadır. Fabrikadan satış, toptan, bayilik ve Türkiye geneline gönderim.",
  jsonld: organizasyonLd(),
  govde: `
${yol(["Hakkımızda", "/hakkimizda/"])}
<section class="bolum" aria-labelledby="h-hakkimizda">
  <div class="kap dar">
    <h1 id="h-hakkimizda">Hakkımızda</h1>
    <p>Erpas Plastik, Erzurum'un Pasinler ilçesine bağlı Büyüktüy'deki tesisinde tarımsal sulama boruları üretir. Ürün yelpazemizin merkezinde 75, 90, 110 ve 125 mm halka mandallı yağmurlama boruları ve 32–125 mm kangal borular var.</p>
    <p>Ürettiğimiz boruyu fabrikadan doğrudan satıyoruz. Tarlasını sulayacak çiftçiyle de, bölgesinde satış yapacak bayiyle de, toplu alım yapan firmalarla da çalışıyoruz. Siparişleri Türkiye'nin her yerine gönderiyor, ihracat taleplerini de değerlendiriyoruz.</p>
    <p>Doğu Anadolu Bölgesi'nde bayilik ağımızı büyütüyoruz. Bayi olmak istiyorsanız <a href="/bayilik/">bayilik sayfasından</a> başvurabilirsiniz.</p>
    <p>Erzurum'daki tarım fuarında stant açarak üreticilerle bir araya geldik.</p>
    <p><strong>${k(firma.slogan)}.</strong></p>
    <div class="dugmeler"><a class="dugme dugme-ana" href="/urunler/">Ürünlerimiz</a><a class="dugme dugme-ikincil" href="/bayilik/">Bayilik</a>${yolTarifiDugme()}</div>
  </div>
</section>`,
});

sayfalar.push({
  yol: "/iletisim/",
  aktif: "/iletisim/",
  baslik: "İletişim ve Teklif Al | Erpas Plastik Pasinler, Erzurum",
  aciklama: `Erpas Plastik iletişim: telefon ${anaTel.goster}, WhatsApp sipariş hattı, Pasinler/Erzurum adresi ve yol tarifi. Çap ve miktar yazarak teklif isteyin.`,
  teklifHedef: "#teklif",
  jsonld: organizasyonLd(),
  govde: `
${yol(["İletişim", "/iletisim/"])}
<div class="kap">
  <h1>İletişim ve teklif</h1>
  <section aria-labelledby="h-kanallar">
    <h2 id="h-kanallar" class="gizli">Bize ulaşın</h2>
    ${iletisimBlok}
  </section>
  <section id="teklif" class="bolum form-bolum" aria-labelledby="h-teklif">
    <h2 id="h-teklif">Teklif iste</h2>
    <p>Formu doldurun, sizi telefonla arayalım. Bayilik için <a href="/bayilik/">bayilik başvuru formunu</a> kullanın.</p>
    ${teklifFormu(null)}
  </section>
</div>`,
});

sayfalar.push({
  yol: "/kvkk/",
  aktif: "",
  baslik: "KVKK Aydınlatma Metni (taslak) | Erpas Plastik",
  aciklama: "Erpas Plastik web sitesi formları için kişisel verilerin işlenmesine ilişkin aydınlatma metni (taslak).",
  govde: `
${yol(["KVKK aydınlatma metni", "/kvkk/"])}
<section class="bolum" aria-labelledby="h-kvkk">
  <div class="kap dar">
    <h1 id="h-kvkk">Kişisel verilerin işlenmesi hakkında aydınlatma metni</h1>
    <div class="uyari-kutu"><p><strong>TASLAK.</strong> Bu metin genel bilgilendirme amaçlı bir taslaktır. Resmî aydınlatma metni ${k(firma.ad)} tarafından tamamlanarak bu sayfada yayımlanacaktır.</p></div>
    <h2>Veri sorumlusu</h2>
    <p>${k(firma.ad)}, ${k(firma.adres.satir)}, ${k(firma.adres.postaKodu)} ${k(firma.adres.ilce)}/${k(firma.adres.il)}.</p>
    <h2>Hangi bilgiler toplanır?</h2>
    <p>Teklif ve bayilik formlarında yazdığınız bilgiler: ad soyad, firma adı, telefon, il/ilçe, isteğe bağlı e-posta ve talebinize ilişkin notlar.</p>
    <h2>Ne amaçla kullanılır?</h2>
    <p>Bu bilgiler yalnızca teklif ya da bayilik talebinize dönüş yapmak, sizinle iletişime geçmek ve siparişinizi hazırlamak için kullanılır.</p>
    <h2>Nasıl iletilir?</h2>
    <p>Form bilgileri bir form iletim hizmeti aracılığıyla firmamızın e-posta adresine iletilir. WhatsApp ile yazmayı seçerseniz mesajınız WhatsApp üzerinden gönderilir.</p>
    <h2>Haklarınız</h2>
    <p>6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamındaki haklarınızla ilgili sorularınız için <a href="tel:${k(anaTel.tel)}">${k(anaTel.goster)}</a> numarasından bize ulaşabilirsiniz.</p>
  </div>
</section>`,
});

sayfalar.push({
  yol: "/404.html",
  dosya: "404.html",
  aktif: "",
  noindex: true,
  baslik: "Sayfa bulunamadı | Erpas Plastik",
  aciklama: "Aradığınız sayfa bulunamadı.",
  govde: `<section class="bolum"><div class="kap"><h1>Sayfa bulunamadı</h1><p>Aradığınız sayfa taşınmış ya da kaldırılmış olabilir.</p><div class="dugmeler"><a class="dugme dugme-ana" href="/urunler/">Ürünlere git</a><a class="dugme dugme-ikincil" href="/">Ana sayfa</a></div></div></section>`,
});

// Eski adresler -> yeni sayfaya yönlendirme (sitemap dışı)
const YONLENDIRMELER = [{ yol: "/urunler/mandalli-yagmurlama-borusu/", hedef: "/urunler/" }].filter((y) => !urunler.some((u) => urunUrl(u) === y.yol));

// --- Yazma ---
fs.rmSync(CIKTI, { recursive: true, force: true });
const tabanla = (html) => (BASE ? html.replace(/(href|src|srcset)="\/(?!\/)/g, `$1="${BASE}/`) : html);
for (const sf of sayfalar) {
  const hedef = sf.dosya ? path.join(CIKTI, sf.dosya) : path.join(CIKTI, sf.yol, "index.html");
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  fs.writeFileSync(hedef, tabanla(sayfa(sf)));
}
for (const y of YONLENDIRMELER) {
  const hedef = path.join(CIKTI, y.yol, "index.html");
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  fs.writeFileSync(hedef, `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${BASE}${y.hedef}"><title>Taşındı</title>${siteUrl ? `<link rel="canonical" href="${siteUrl}${y.hedef}">` : ""}</head><body><p>Bu sayfa taşındı: <a href="${BASE}${y.hedef}">${BASE}${y.hedef}</a></p></body></html>`);
}
fs.cpSync(path.join(KOK, "assets"), path.join(CIKTI, "assets"), { recursive: true });
fs.cpSync(path.join(KOK, "admin"), path.join(CIKTI, "admin"), { recursive: true }); // tabanla() uygulanmaz
// Özel alan adı: siteUrl github.io değilse CNAME dosyası yaz
if (siteUrl && !/\.github\.io$/.test(new URL(siteUrl).hostname)) fs.writeFileSync(path.join(CIKTI, "CNAME"), new URL(siteUrl).hostname + "\n");
fs.writeFileSync(path.join(CIKTI, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: ${BASE}/admin/\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ""}`);
if (siteUrl) {
  const urls = sayfalar.filter((x) => !x.dosya).map((x) => `<url><loc>${k(siteUrl + x.yol)}</loc></url>`).join("");
  fs.writeFileSync(path.join(CIKTI, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
}
console.log(`${sayfalar.length} sayfa${YONLENDIRMELER.length ? ` + ${YONLENDIRMELER.length} yönlendirme` : ""} üretildi -> dist/${formKey ? "" : " (form anahtarı yok: formlar WhatsApp modunda)"}`);
