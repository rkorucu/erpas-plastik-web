# Form uç noktası: Cloudflare Worker → Notion

Sitedeki teklif ve bayilik formları `https://form.erpasplastik.com` adresine gönderilir. Bu Worker gelen talebi
Notion'daki **Teklif Talepleri** tablosuna yeni satır olarak yazar. Notion anahtarı yalnız Cloudflare'de "secret"
olarak durur; tarayıcıya ve depoya hiç girmez.

Tablo: https://www.notion.so/435740347b1a81458f1af951d4886946

| Notion sütunu | Teklif formu | Bayilik formu |
|---|---|---|
| Ad Soyad | Ad Soyad | Yetkili Ad Soyad |
| Telefon | Telefon | Cep telefonu |
| Ürün/Ölçü | Ürün - Çap mm | (boş) |
| Miktar | Miktar + birim | (boş) |
| Firma | (boş) | Firma / ticari unvan |
| İl | İl / İlçe | İl / İlçe |
| E-posta | E-posta | E-posta |
| Talep Türü | Teklif | Bayilik |
| Tarih | gönderim anı | gönderim anı |
| Durum | Yeni | Yeni |
| Notlar | müşteri tipi, ne zaman lazım, not, sayfa | faaliyet alanı, hizmet ilçeleri, mesaj |

## Kurulum (bir kez)

### 1. Notion bağlantısı (token)
1. https://app.notion.com/developers/connections adresini açın (çalışma alanının sahibi olarak, tablonun olduğu workspace seçiliyken).
2. **Developer connections** sekmesinde **New connection**: ad `Erpas web formu`, **Authentication method: API token** → **Create connection**.
3. Bağlantının **Configuration** sekmesinden **API token**'ı kopyalayın. Şifre gibi saklayın, kimseyle paylaşmayın.

### 2. Tabloyu bu bağlantıyla paylaşın
Bağlantının **Content access** sekmesinde **Edit access** → **Teklif Talepleri** tablosunu seçin.
Ya da Notion'da tabloyu açıp sağ üstte **•••** → **Connections** → **+ Add connection** → `Erpas web formu`.
(Bunu yapmazsanız Worker "erişim yok" hatası alır ve form ziyaretçiye WhatsApp yedeğini gösterir.)

### 3. Worker'ı yayınlayın (GitHub Actions ile, bilgisayar gerekmez)
1. **Cloudflare API token**: https://dash.cloudflare.com/profile/api-tokens → **Create Token** → **Edit Cloudflare Workers** şablonu → **Use template**.
   - **Permissions** listesine **+ Add more** ile **Zone → DNS → Edit** ekleyin (form.erpasplastik.com kaydını açabilmesi için).
   - **Account Resources**: kendi hesabınız. **Zone Resources**: Specific zone → `erpasplastik.com`.
   - **Continue to summary → Create Token**, çıkan token'ı kopyalayın.
2. **Account ID**: Cloudflare panelinde erpasplastik.com'a girin; sağ alttaki **API** kutusunda **Account ID**'yi kopyalayın.
3. GitHub'da depo → **Settings → Secrets and variables → Actions → New repository secret** ile üç secret ekleyin:
   - `CLOUDFLARE_API_TOKEN` = 1. adımdaki token
   - `CLOUDFLARE_ACCOUNT_ID` = 2. adımdaki Account ID
   - `NOTION_TOKEN` = Notion bağlantısının API token'ı
4. Üç secret eklendikten sonra PR'ı main'e birleştirin: Worker kendiliğinden yayınlanır (Actions → **Form Worker (Notion)**, yeşil tik).
   Sonradan elle yeniden yayınlamak için aynı yerde **Run workflow**. `worker/` her değiştiğinde de kendiliğinden yayınlanır.

Terminalden yapmak isterseniz (Node.js 18+): `cd worker && npx wrangler login && npx wrangler secret put NOTION_TOKEN && npx wrangler deploy`.
`form.erpasplastik.com` DNS kaydını ve sertifikasını Cloudflare kendisi açar (DNS'te `form` adında bir CNAME zaten varsa önce silin).

### 4. Deneyin
```bash
curl -s https://form.erpasplastik.com -H "Origin: https://erpasplastik.com" -H "Content-Type: application/json" \
  -d '{"tur":"teklif","Ad Soyad":"Deneme","Telefon":"0532 000 00 00","Ürün":"Mandallı boru","Çap (mm)":"110","Miktar":"10 adet","İl":"Erzurum","KVKK onayı":"Evet"}'
```
`{"success":true}` dönmeli ve Notion tablosunda "Deneme" satırı görünmeli (sonra silebilirsiniz).
Hata alırsanız: Cloudflare panelinde **Workers & Pages → erpas-form → Logs** satırında Notion'un hata mesajı görünür.

## Yeni talepler
Web3Forms'taki gibi e-posta bildirimi **gelmez**; talepler yalnız Notion tablosuna düşer. Tabloda **Durum = Yeni**
filtreli bir görünüm, bakılmamış talepleri tek bakışta gösterir.

## Test
`node test/worker.test.mjs` (Notion'a gerçek istek atmaz; sahte fetch ile Worker'ın Notion'a gönderdiği satırı kontrol eder).
