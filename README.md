# Erpas Plastik web sitesi

Bağımlılıksız statik site. Node.js 18+ yeterli.

## Çalıştırma
    npm start            # siteyi üretir ve http://localhost:8080 adresinde açar
    # ya da
    node build.js && node serve.js 8080

`dist/` klasörü yayına hazır statik çıktıdır; herhangi bir statik barındırmaya (Netlify, Cloudflare Pages, cPanel vb.) yüklenebilir.

## İçerik nerede?
- `data/urunler.json`: ürün kartları. **Her kart bir kayıttır**: 75, 90, 110, 125 mm mandallı boru (4 kayıt) + kangal boru. Her kayıt kendi sayfasını üretir: `/urunler/<slug>/`. `yayinda: false` olan kayıt sitede görünmez; `sira` küçük olan önce gelir. `gorsel` boşsa "Temsili çizim" gösterilir.
- `data/firma.json`: telefonlar, WhatsApp, adres ve yol tarifi hedefi (`adres.hedef`), sosyal hesaplar, ana sayfa üst görseli, form adresi (`form.endpoint`), tarayıcı çubuğu rengi (`tema.renk`).
- `assets/style.css`: tüm renkler dosyanın başındaki `:root` bloğundadır (pazarlama brifi paleti).
- `admin/`: yönetim paneli (Sveltia CMS). Build sırasında `dist/admin/` içine olduğu gibi kopyalanır; robots.txt'de engellidir, sitemap'te yoktur.

Build, veri bozuksa (geçersiz slug, tekrar eden slug, çapı olmayan mandallı ürün, hatalı görsel yolu) hata verip durur; böylece bozuk kayıt yayına çıkmaz. GitHub Actions sekmesinde kırmızı çarpı görürseniz son panel kaydını kontrol edin.

## Formlar (teklif ve bayilik)
- Her ürün sayfasında teklif formu vardır (çap kartından gelince çap seçili açılır: `?urun=mandalli&cap=110`). Genel teklif formu `/iletisim/#teklif`, bayilik formu `/bayilik/`.
- `form.endpoint` **doluysa** (`https://form.erpasplastik.com`) form oraya JSON olarak gönderilir. Bu adres `worker/` klasöründeki Cloudflare Worker'dır; talebi Notion'daki **Teklif Talepleri** tablosuna yeni satır olarak yazar (Durum: Yeni). Notion anahtarı yalnız Worker'da durur, sitede yoktur. Aylık sınır yok (Cloudflare ücretsiz planı günde 100.000 istek). Kurulum: `worker/README.md`.
- "Talebiniz bize ulaştı" mesajı yalnız sunucu `success: true` döndürürse gösterilir. Hata ya da zaman aşımında ziyaretçiye WhatsApp bağlantısı ve telefon gösterilir.
- Adres **boşsa** form hiçbir yere gönderilmez; ziyaretçiye form içeriğiyle dolu bir WhatsApp bağlantısı (0531 827 77 53) gösterilir.
- Spam için gizli `botcheck` alanı vardır. KVKK onay kutusu zorunludur; `/kvkk/` sayfasındaki metin **taslaktır**, firmanın resmî metniyle değiştirilmelidir (`build.js` içinde `/kvkk/` bölümü).

## Yönetim paneli (admin) kullanım kılavuzu
Panel adresi: https://erpasplastik.com/admin/

### 1. GitHub token oluşturma (bir kez)
1. GitHub'a `rkorucu` hesabıyla girin. Sağ üstte profil resmi → **Settings** → en altta **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name**: `erpas-panel`. **Expiration**: örn. 1 yıl (süre bitince yenisini oluşturun).
3. **Repository access**: **Only select repositories** → yalnız `rkorucu/erpas-plastik-web` seçin.
4. **Permissions → Repository permissions → Contents**: **Read and write**. (Metadata kendiliğinden "Read-only" olur.) Başka izin vermeyin.
5. **Generate token** deyin ve çıkan `github_pat_...` metnini kopyalayın. Bu metin bir daha gösterilmez; şifre gibi saklayın, kimseyle paylaşmayın.

### 2. Panele giriş
Panel adresini açın → **Sign In with Token** → kopyaladığınız token'ı yapıştırın. Tarayıcı girişi hatırlar.

### 3. Bir çapa fotoğraf ekleme
1. **Site içeriği → Ürünler** açın, listeden ilgili çapı seçin (ör. `3 · 110 mm Mandallı Yağmurlama Borusu`).
2. **Fotoğraf** alanında yükle butonuna basın, telefondan çekilen gerçek fotoğrafı seçin (en fazla 5 MB; panel otomatik olarak WebP'ye küçültür).
3. **Fotoğraf açıklaması** alanına kısa bir tarif yazın (ör. "110 mm mandallı boru ucu ve turuncu mandal").
4. Sağ üstte **Save** (Kaydet). Afiş, yapay zekâ görseli veya başka firmanın fotoğrafını yüklemeyin.
Fotoğrafı kaldırırsanız sayfada yeniden "Temsili çizim" görünür.

### 4. Değişiklikler ne zaman yayına çıkar?
Her kayıt GitHub'a bir commit olarak gider ve yayın otomatik başlar; site **yaklaşık 1–2 dakika** içinde güncellenir. Göremezseniz sayfayı yenileyin (mobilde önbellek için birkaç dakika bekleyin). Yayın durumu: GitHub'da repo → **Actions** sekmesi.

### 5. Başvurular nerede?
Teklif ve bayilik başvuruları panelde **tutulmaz**. Notion'daki **Teklif Talepleri** tablosuna düşer: https://www.notion.so/435740347b1a81458f1af951d4886946

## Tek dosyalık sürüm
    node build.js && node tek-sayfa.js   # -> dist-tek/index.html

Tüm sayfaları tek HTML dosyasında, # bağlantılarıyla gezilir halde toplar (önizleme amaçlı; asıl yayın GitHub Pages'tir).

## Alt klasörde yayın (ör. GitHub Pages)
    BASE_PATH=/depo-adi node build.js

İç bağlantılar ve görsel yolları (panelden yüklenenler dahil: `/assets/img/uploads/...`) veride kökten başlar; build `BASE_PATH` önekini otomatik ekler. Yönetim paneli `admin/` bu dönüşüme girmez.
