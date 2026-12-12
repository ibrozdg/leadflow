# LeadFlow — Apify Workspace

Apify Actor'larını tek panelden çalıştırıp sonuç kayıtlarını görüntüleyen, tek kullanıcılı Next.js paneli. Veritabanı yoktur: çalıştırma geçmişi ve kayıtlar doğrudan Apify hesabından okunur.

## Akışlar

- **Çoklu kaynak:** aynı aramayı seçtiğin tüm kaynaklarda aynı anda çalıştırır, sonuçları tek tabloda birleştirir.
- **Viral videolar:** verdiğin Instagram hashtag'lerini (en fazla 5) tarar; videoları izlenme, beğeni, yorum, paylaşım ve etkileşim oranına göre sıralar, CSV olarak Excel'e aktarır. Sıralama taranan gönderiler arasındadır (hashtag başına en fazla 500).
- **Özel:** seçtiğin herhangi bir Actor, kendi JSON girdinle.
- **Dataset içe aktar:** var olan bir Apify dataset'ini yükler (ücretsiz).

### Kaynaklar

| Platform | Kaynak | Girdi | Actor |
| --- | --- | --- | --- |
| Google Haritalar | İşletmeler | anahtar kelime + bölge | `compass/crawler-google-places` |
| YouTube | Video ve kanal araması | anahtar kelime | `streamers/youtube-scraper` |
| Instagram | Hesap araması | anahtar kelime | `apify/instagram-scraper` |
| Instagram | Hashtag gönderileri | hashtag | `apify/instagram-hashtag-scraper` |
| TikTok | Video araması | anahtar kelime | `clockworks/tiktok-scraper` |
| TikTok | Hashtag videoları | hashtag | `clockworks/tiktok-scraper` |
| X (Twitter) | Gönderi araması | anahtar kelime | `apidojo/tweet-scraper` |
| X (Twitter) | Hashtag gönderileri | hashtag | `apidojo/tweet-scraper` |
| Facebook | Grup araması | anahtar kelime | `datahamster/facebook-groups-search` |
| Facebook | Grup gönderileri | grup adresi | `apify/facebook-groups-scraper` |
| Facebook | Sayfa bilgileri | sayfa adresi | `apify/facebook-pages-scraper` |
| LinkedIn | Şirket araması | anahtar kelime | `harvestapi/linkedin-company-search` |

Yeni kaynak eklemek için `lib/flows.ts` içindeki `SOURCES` listesine bir satır ve `buildRun` içine girdi eşlemesini ekle.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `APIFY_TOKEN` | Apify Console → Settings → API & Integrations |
| `APP_PASSWORD` | Panele giriş şifresi. Canlıda tanımlı değilse panel kapalı kalır. |

Vercel → Project → Settings → Environment Variables bölümüne ekle, sonra yeniden deploy et. Token yalnızca sunucu rotalarında kullanılır, tarayıcıya gönderilmez.

## Yerelde çalıştırma

```bash
cp .env.example .env.local   # değerleri doldur
npm install
npm run dev
```

## Notlar

- Ücretler Apify hesabından düşer ve her kaynak ayrı bir çalıştırmadır: 12 kaynak × 25 kayıt, 12 ayrı ücretli run demektir.
- Panel her dataset'in ilk 1.000 kaydını yükler.
- Yorum yapanlar, takipçi listeleri, grup üyeleri ve LinkedIn çalışan/kişi profilleri bilinçli olarak eklenmedi. Sosyal medya kayıtları gerçek kişilere ait olabilir; pazarlamada kullanmadan önce KVKK, İYS ve platform koşullarını kontrol et.
