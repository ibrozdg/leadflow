# LeadFlow — Apify Workspace

Apify Actor'larını tek panelden çalıştırıp sonuç kayıtlarını görüntüleyen, tek kullanıcılı Next.js paneli. Veritabanı yoktur: çalıştırma geçmişi ve kayıtlar doğrudan Apify hesabından okunur.

## Akışlar

| Akış | Ne yapar | Actor |
| --- | --- | --- |
| Bireysel | Google Haritalar'da kendi adına kayıtlı serbest meslek sahipleri | `compass/crawler-google-places` |
| Şirket | Arama + bölgeye göre işletmeler | `compass/crawler-google-places` |
| Sektör | Bir sektörün bölgedeki işletmeleri | `compass/crawler-google-places` |
| Özel | Seçtiğin herhangi bir Actor, kendi JSON girdinle | panelden girilir |
| Dataset içe aktar | Var olan bir Apify dataset'ini yükler (ücretsiz) | — |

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

- Ücretler Apify hesabından düşer. Google Haritalar Actor'ı kayıt başına ücretlidir; e-posta/sosyal medya zenginleştirmesi ek ücretlidir.
- Panel bir dataset'in ilk 1.000 kaydını yükler.
- Yorum yapanlar, çalışan listeleri gibi kişisel veri üreten Actor eklentileri kapalıdır. Toplanan iletişim bilgilerini pazarlamada kullanmadan önce KVKK ve İYS yükümlülüklerini kontrol et.
