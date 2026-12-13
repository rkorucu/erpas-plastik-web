// Form uç noktası (worker/index.js) birim testi: Notion'a giden isteği sahte fetch ile yakalar.
// Kullanım: node test/worker.test.mjs
import worker, { notionSatiri } from "../worker/index.js";

let kalan = 0;
const ok = (k, ad, ek) => { if (k) console.log("GEÇTİ", ad); else { kalan++; console.log("KALDI", ad, ek ?? ""); } };
const env = { NOTION_TOKEN: "secret_test", NOTION_DATA_SOURCE_ID: "ds-123" };
const giden = [];
let notionYanit = () => new Response("{}", { status: 200 });
globalThis.fetch = async (url, opt) => { giden.push({ url, opt }); return notionYanit(); };
const istek = (govde, origin = "https://erpasplastik.com", method = "POST") =>
  new Request("https://form.erpasplastik.com/", { method, headers: { Origin: origin, "Content-Type": "application/json" }, body: method === "POST" ? (typeof govde === "string" ? govde : JSON.stringify(govde)) : undefined });

const TEKLIF = { tur: "teklif", "Ürün": "Mandallı boru", "Çap (mm)": "110", Miktar: "600 adet", "Ad Soyad": "Test Çiftçi", Telefon: "0532 123 45 67", "İl": "Erzurum", "İlçe": "Pasinler", "Müşteri tipi": "Çiftçi", "Not": "Tarla 20 dönüm", "E-posta": "a@b.com", "KVKK onayı": "Evet", sayfa: "/urunler/110/" };
const BAYI = { tur: "bayilik", "Firma / ticari unvan": "Test Zirai Ltd", "Yetkili Ad Soyad": "Ali Veli", "Cep telefonu": "0532 765 43 21", "İl": "Kars", "İlçe": "Sarıkamış", "Faaliyet alanı": "Zirai malzeme bayisi", Mesaj: "Merhaba", "KVKK onayı": "Evet" };
const yazi = (p) => (p.rich_text || p.title || []).map((x) => x.text.content).join("");

// 1) Teklif -> Notion satırı
let r = await worker.fetch(istek(TEKLIF), env);
let j = await r.json();
ok(r.status === 200 && j.success === true, "teklif: success:true");
ok(r.headers.get("Access-Control-Allow-Origin") === "https://erpasplastik.com", "teklif: CORS erpasplastik.com");
ok(giden.length === 1 && giden[0].url === "https://api.notion.com/v1/pages", "teklif: Notion'a tek istek");
const h = giden[0].opt.headers;
ok(h.Authorization === "Bearer secret_test" && h["Notion-Version"] === "2025-09-03", "teklif: yetki ve sürüm başlığı");
let g = JSON.parse(giden[0].opt.body), p = g.properties;
ok(g.parent.data_source_id === "ds-123", "teklif: doğru tabloya");
ok(yazi(p["Ad Soyad"]) === "Test Çiftçi" && p.Telefon.phone_number === "0532 123 45 67", "teklif: ad ve telefon");
ok(yazi(p["Ürün/Ölçü"]) === "Mandallı boru - 110 mm" && yazi(p.Miktar) === "600 adet", "teklif: ürün/ölçü ve miktar", yazi(p["Ürün/Ölçü"]));
ok(p["Talep Türü"].select.name === "Teklif" && p.Durum.select.name === "Yeni" && !!p.Tarih.date.start, "teklif: tür, durum Yeni, tarih");
ok(yazi(p["İl"]) === "Erzurum / Pasinler" && p["E-posta"].email === "a@b.com", "teklif: il/ilçe, e-posta");
const notlar = yazi(p.Notlar);
ok(notlar.includes("Müşteri tipi: Çiftçi") && notlar.includes("Not: Tarla 20 dönüm") && notlar.includes("Sayfa: /urunler/110/") && !notlar.includes("KVKK") && !notlar.includes("tur:"), "teklif: diğer alanlar Notlar'da", notlar);

// 2) Bayilik
giden.length = 0;
r = await worker.fetch(istek(BAYI), env);
p = JSON.parse(giden[0].opt.body).properties;
ok(r.status === 200 && p["Talep Türü"].select.name === "Bayilik" && yazi(p["Ad Soyad"]) === "Ali Veli" && yazi(p.Firma) === "Test Zirai Ltd" && p.Telefon.phone_number === "0532 765 43 21", "bayilik: tür, yetkili, firma, telefon");
ok(yazi(p.Notlar).includes("Faaliyet alanı: Zirai malzeme bayisi") && !p["E-posta"], "bayilik: faaliyet Notlar'da, e-posta yoksa alan yok");

// 3) Reddedilenler: Notion'a istek gitmemeli
giden.length = 0;
r = await worker.fetch(istek({ ...TEKLIF, botcheck: true }), env);
ok(r.status === 200 && giden.length === 0, "bal küpü: başarı gibi döner, kaydetmez");
r = await worker.fetch(istek({ ...TEKLIF, Telefon: "123" }), env);
ok(r.status === 400 && giden.length === 0, "kısa telefon: 400");
r = await worker.fetch(istek({ ...TEKLIF, "KVKK onayı": "" }), env);
ok(r.status === 400 && giden.length === 0, "KVKK onayı yok: 400");
r = await worker.fetch(istek("{bozuk"), env);
ok(r.status === 400, "bozuk JSON: 400");
r = await worker.fetch(istek({ ...TEKLIF, Not: "x".repeat(30000) }), env);
ok(r.status === 413 && giden.length === 0, "çok büyük gövde: 413");
r = await worker.fetch(istek(null, "https://erpasplastik.com", "GET"), env);
ok(r.status === 405, "GET: 405");
r = await worker.fetch(istek(null, "https://kotu.example", "OPTIONS"), env);
ok(r.status === 204 && r.headers.get("Access-Control-Allow-Origin") !== "https://kotu.example", "yabancı köken CORS izni almıyor");
r = await worker.fetch(istek(TEKLIF), { NOTION_DATA_SOURCE_ID: "x" });
ok(r.status === 500 && giden.length === 0, "token yoksa 500, istek yok");

// 4) Notion hata verirse success:false (site WhatsApp yedeğini gösterir)
notionYanit = () => new Response('{"message":"unauthorized"}', { status: 401 });
r = await worker.fetch(istek(TEKLIF), env);
j = await r.json();
ok(r.status === 502 && j.success === false, "Notion hatası: 502 success:false");

// 5) Uzun alanlar Notion sınırına (2000) kırpılır
const uzun = notionSatiri({ ...TEKLIF, Not: "y".repeat(5000) });
ok(yazi(uzun.ozellikler.Notlar).length <= 2000, "Notlar 2000 karakterle sınırlı");

console.log(kalan ? `${kalan} test KALDI` : "Worker: tüm kontroller geçti.");
process.exit(kalan ? 1 : 0);
