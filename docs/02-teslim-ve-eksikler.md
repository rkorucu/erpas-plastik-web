# Erpas Plastik web sitesi: teslim notu (12.12.2026)

## Çalıştırma
Klasör: `erpas-web/site/` (aynı içerik `erpas-plastik-site.zip` içinde).

    cd site
    npm start        # = node build.js && node serve.js 8080  ->  http://localhost:8080

Bağımlılık yok, Node.js 18+ yeterli. Yayın için `dist/` klasörü olduğu gibi yüklenir. Canlıya alma yapılmadı.

## Sayfalar
| URL | İçerik |
|---|---|
| `/` | Başlık, Ürünler ve Teklif düğmeleri, doğrulanmış 2 ürün grubu, çalışma şekli |
| `/urunler/` | Doğrulanmış ürün listesi (2 ürün; arama/filtre bu sayıda gereksiz) |
| `/urunler/mandalli-yagmurlama-borusu/` | 75/90/110/125 mm ölçü tablosu, satır bazında "Teklif iste" |
| `/urunler/kangal-boru/` | Açıklama + 32–125 mm üretim aralığı notu (model bazında çap yok) |
| `/hakkimizda/` | Kamuya açık kaynaklardan doğrulanmış kısa tanıtım |
| `/iletisim/` | 2 telefon, WhatsApp, adres + harita bağlantısı, Instagram, teklif formu |

## Test özeti (Playwright + Chrome, masaüstü 1366px ve mobil 390px)
133 otomatik kontrolün tamamı geçti (`test/test.js`):
- 6 sayfa x 2 görünüm: HTTP 200, konsol hatası yok, yatay taşma yok, görseller yükleniyor, her görselde alt metin, tek H1, başlık uzunluğu 75 karakter altı.
- Tüm iç bağlantılar ve sayfa içi çapalar (`#cap-75` ... `#teklif`) çalışıyor. 404 sayfası var.
- Mobil menü: açılıyor, `aria-expanded` güncelleniyor, Escape ile kapanıyor, menüden gezinme çalışıyor. Mobilde alt sabit Ara / WhatsApp / Teklif çubuğu görünüyor, masaüstünde gizli.
- Klavye: ilk Tab "İçeriğe geç" bağlantısına gidiyor, odak çerçevesi görünür.
- Teklif akışı: ürün tablosunda 90 mm satırından "Teklif iste" > formda ürün ve 90 mm otomatik seçili > boş gönderimde hata mesajı ve WhatsApp açılmıyor > doldurulunca `wa.me/905318277753` doğru mesajla açılıyor. Kangal boru seçildiğinde doğrulanmamış çap listesi gösterilmiyor.
- Ekran görüntüleri: `ekran-goruntuleri/`. Testte görülüp düzeltilenler: mobilde ölçü tablosu taşması, gizli çap alanının görünmesi, görsellerin kart genişliğini doldurmaması.
- Test edilmeyen: wa.me ve tel: bağlantılarının gerçek telefonda açılması (test ortamı dış ağa kapalı; bağlantı adresleri doğrulandı).

## Teklif kanalı hakkında
Form verisini alacak bir e-posta ya da form servisi yok. Bu yüzden form, seçilen ürünle dolu bir WhatsApp mesajı hazırlar; numara Erpas'ın Instagram'da "Whatsapp Sipariş" diye yayımladığı 0531 827 77 53. Site "gönderildi" demez, kullanıcıya WhatsApp'ta Gönder'e basmasını söyler.

## Yayına almadan önce Erpas'tan istenecekler
**Zorunlu**
1. Marka yazımı onayı: kamuya açık hesaplarda "ERPAS", talepte "Erpaş". Sitede "Erpas Plastik" kullanıldı.
2. Alan adı (erpasplastik.com / .com.tr müsait mi?) ve barındırma tercihi. Alan adı gelince `data/firma.json` > `siteUrl` doldurulacak.
3. Logo dosyası (SVG veya yüksek çözünürlüklü PNG). Şu an geçici damla simgesi + metin logo var.
4. Gerçek ürün fotoğrafları (mandallı boru bağlantısı, kangal rulo, tesis/üretim hattı) ve kullanım izni. Şu an "Temsili çizim" etiketli SVG'ler var.
5. Ürün teknik bilgileri, her çap için: malzeme (PE80/PE100?), basınç sınıfı (PN/atm), boru boyu, et kalınlığı, standart. Kangal boru için çap listesi ve rulo uzunlukları.
6. İki telefonun da sitede yer alması onayı (0541 425 77 62 yalnızca bir Facebook gönderisinde geçiyor) ve WhatsApp'ın teklif kanalı olarak kullanılması onayı.

**Önerilen**
7. Kurumsal e-posta adresi (form servisi bağlanırsa teklifler e-postaya da düşer).
8. Çalışma saatleri (Google'da Salı saati diğer günlerden farklı görünüyor).
9. Tam ticari unvan, vergi bilgileri ve KVKK aydınlatma metni (form kişisel veri topladığında gerekir).
10. Katalog/fiyat listesi PDF'i, ek parça veya damla sulama ürünü varsa listesi.
11. Belgeler/sertifikalar (sahibi "resmi belgeler var" demiş; türü görülmeden sitede yazılmadı).
12. Müşteri yorumlarının sitede kullanımı için izin (Google: 5,0 / 8 yorum).
