// Erpas Plastik form uç noktası (Cloudflare Worker).
// Sitedeki teklif ve bayilik formları buraya JSON POST eder; Worker talebi
// Notion'daki "Teklif Talepleri" veritabanına yeni satır olarak yazar.
// Notion anahtarı (NOTION_TOKEN) yalnız burada, Cloudflare "secret" olarak durur; tarayıcıya hiç gitmez.

const NOTION_VERSION = "2025-09-03";
const MAKS_ALAN = 2000; // Notion metin alanı sınırı
const MAKS_GOVDE = 20000; // bayt

const IZINLI_KOKENLER = [
  "https://erpasplastik.com",
  "https://www.erpasplastik.com",
  "https://rkorucu.github.io",
];

function corsBasliklari(origin, env) {
  const ekler = (env.EK_KOKENLER || "").split(",").map((x) => x.trim()).filter(Boolean);
  const izinli = IZINLI_KOKENLER.concat(ekler).includes(origin);
  return {
    "Access-Control-Allow-Origin": izinli ? origin : IZINLI_KOKENLER[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function yanit(govde, durum, cors) {
  return new Response(JSON.stringify(govde), {
    status: durum,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors },
  });
}

const metin = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim()).slice(0, MAKS_ALAN);
const rt = (v) => ({ rich_text: v ? [{ type: "text", text: { content: v } }] : [] });

// Form verisini Notion satırına çevir. Dışa açık: test edilebilsin.
export function notionSatiri(veri, simdi = new Date()) {
  const tur = veri.tur === "bayilik" ? "bayilik" : "teklif";
  const al = (ad) => metin(veri[ad]);
  const kullanilan = new Set(["tur", "botcheck", "KVKK onayı", "sayfa"]);
  const kullan = (...adlar) => { adlar.forEach((a) => kullanilan.add(a)); return adlar.map(al); };

  let adSoyad, telefon, urun = "", miktar = "", firma = "";
  if (tur === "bayilik") {
    [adSoyad, telefon, firma] = kullan("Yetkili Ad Soyad", "Cep telefonu", "Firma / ticari unvan");
  } else {
    let urunAd, cap;
    [adSoyad, telefon, urunAd, cap, miktar] = kullan("Ad Soyad", "Telefon", "Ürün", "Çap (mm)", "Miktar");
    urun = [urunAd, cap ? cap + " mm" : ""].filter(Boolean).join(" - ");
  }
  const [il, ilce, eposta] = kullan("İl", "İlçe", "E-posta");

  // Geri kalan her şey (müşteri tipi, ne zaman lazım, not, mesaj...) Notlar'a satır satır
  const notlar = Object.keys(veri)
    .filter((k) => !kullanilan.has(k))
    .map((k) => [metin(k).slice(0, 60), metin(veri[k])])
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`);
  if (veri.sayfa) notlar.push(`Sayfa: ${metin(veri.sayfa)}`);

  const ozellikler = {
    "Ad Soyad": { title: [{ type: "text", text: { content: adSoyad || "(isimsiz)" } }] },
    Telefon: { phone_number: telefon || null },
    "Ürün/Ölçü": rt(urun),
    "Talep Türü": { select: { name: tur === "bayilik" ? "Bayilik" : "Teklif" } },
    Tarih: { date: { start: simdi.toISOString() } },
    Durum: { select: { name: "Yeni" } },
    "İl": rt([il, ilce].filter(Boolean).join(" / ")),
    Miktar: rt(miktar),
    Firma: rt(firma),
    "Notlar": rt(notlar.join("\n").slice(0, MAKS_ALAN)),
  };
  if (eposta && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta)) ozellikler["E-posta"] = { email: eposta };
  return { tur, adSoyad, telefon, ozellikler };
}

export default {
  async fetch(istek, env) {
    const cors = corsBasliklari(istek.headers.get("Origin") || "", env);
    if (istek.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (istek.method !== "POST") return yanit({ success: false, message: "Yalnız POST" }, 405, cors);
    if (!env.NOTION_TOKEN || !env.NOTION_DATA_SOURCE_ID) return yanit({ success: false, message: "Sunucu ayarı eksik" }, 500, cors);

    const ham = await istek.text();
    if (ham.length > MAKS_GOVDE) return yanit({ success: false, message: "Çok büyük" }, 413, cors);
    let veri;
    try { veri = JSON.parse(ham); } catch { return yanit({ success: false, message: "Geçersiz JSON" }, 400, cors); }
    if (!veri || typeof veri !== "object" || Array.isArray(veri)) return yanit({ success: false, message: "Geçersiz veri" }, 400, cors);

    // Bal küpü: botlar gizli kutuyu işaretler. Bota başarı gibi görün, kaydetme.
    if (veri.botcheck === true || veri.botcheck === "on") return yanit({ success: true }, 200, cors);

    const { adSoyad, telefon, ozellikler } = notionSatiri(veri);
    if (!adSoyad || telefon.replace(/\D/g, "").length < 10) return yanit({ success: false, message: "Ad ve telefon gerekli" }, 400, cors);
    if (veri["KVKK onayı"] !== "Evet") return yanit({ success: false, message: "KVKK onayı gerekli" }, 400, cors);

    const r = await fetch("https://api.notion.com/v1/pages", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.NOTION_TOKEN}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: env.NOTION_DATA_SOURCE_ID }, properties: ozellikler }),
    });
    if (!r.ok) {
      console.log("Notion hatası", r.status, (await r.text()).slice(0, 500));
      return yanit({ success: false, message: "Kayıt yapılamadı" }, 502, cors);
    }
    return yanit({ success: true }, 200, cors);
  },
};
