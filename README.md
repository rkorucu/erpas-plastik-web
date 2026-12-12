# Erpas Plastik web sitesi

Bağımlılıksız statik site. Node.js 18+ yeterli.

## Çalıştırma
    npm start            # siteyi üretir ve http://localhost:8080 adresinde açar
    # ya da
    node build.js && node serve.js 8080

`dist/` klasörü yayına hazır statik çıktıdır; herhangi bir statik barındırmaya (Netlify, Cloudflare Pages, cPanel vb.) yüklenebilir.

## İçerik nerede?
- `data/urunler.json`: tüm ürünler, ölçü tabloları, SEO başlıkları. Yeni ürün ya da ölçü buraya eklenir, `node build.js` ile sayfalar yeniden üretilir.
  - Tabloya yeni sütun (ör. basınç sınıfı) eklemek için `olculer.sutunlar` listesine `{ "anahtar": "pn", "baslik": "Basınç sınıfı" }` ekleyip her satıra `"pn": "..."` yazın.
  - `katalogUrl` doldurulursa ürün sayfasında PDF bağlantısı çıkar; `uyumluUrunler` listesine başka ürünlerin `slug` değeri yazılırsa "Birlikte kullanılan ürünler" bölümü görünür.
- `data/firma.json`: telefon, WhatsApp, adres, sosyal hesaplar. `siteUrl` alan adı belli olunca doldurulmalı (kanonik bağlantı ve sitemap.xml otomatik üretilir). `eposta` doğrulanınca eklenebilir.
- `assets/`: stil, betik ve görseller. Gerçek ürün fotoğrafları `assets/img/` içine konup `gorsel.dosya` güncellenmeli ve `temsili: false` yapılmalı.

## Teklif akışı
Teklif formu bir sunucuya veri göndermez. Seçilen ürün, çap, miktar, ad ve il bilgisiyle WhatsApp mesajı hazırlar ve 0531 827 77 53 numarasına açar; mesajı kullanıcı WhatsApp'ta gönderir. E-posta ile form almak istenirse bir form servisi (ör. Formspree, Netlify Forms) bağlanmalıdır.

## Tek dosyalık sürüm
    node build.js && node tek-sayfa.js   # -> dist-tek/index.html

Tüm sayfaları tek HTML dosyasında, # bağlantılarıyla gezilir halde toplar (claude.ai yayını bu dosyadan yapıldı).

## Alt klasörde yayın (ör. GitHub Pages)
    BASE_PATH=/depo-adi node build.js
