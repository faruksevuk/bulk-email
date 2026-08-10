# Bulk Email

Küçük ekipler için Contact tabanlı, kişiselleştirilmiş toplu e-posta uygulaması.

## Yapı

- `frontend`: React + Vite yönetim paneli
- `backend`: Express, Prisma ve Nodemailer API'si
- `shared`: Gelecekte ortak tipler için ayrılmış workspace

### Frontend dizin yapısı

- `pages`: Mail, Contacts, Audit ve Settings sayfa bileşenleri
- `features`: Mail hazırlama ve SMTP imzası gibi alanlara özgü bileşenler
- `components`: Uygulama genelinde kullanılan ortak arayüz parçaları
- `services`: API istemcisi ve uygulama veri servisleri
- `types`: Frontend domain tiplerinin tek kaynağı
- `utils`: Yan etkisiz formatlama ve dönüştürme yardımcıları

`App.tsx` yalnızca uygulama kabuğunu, aktif sayfayı, ortak veri yüklemeyi ve global bildirimleri yönetir.

## Gereksinimler

- Node.js 22+
- PostgreSQL

## Kurulum

```powershell
npm install
Copy-Item backend/.env.example backend/.env
```

`backend/.env` içindeki `DATABASE_URL` değerini yerel PostgreSQL bağlantınıza göre düzenleyin. `ENCRYPTION_KEY`, SMTP parolalarını şifrelemek için 64 hexadecimal karakterden oluşmalıdır.

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Migration'ları uygulayın ve Prisma client üretin:

```powershell
Push-Location backend
npx prisma migrate deploy
npx prisma generate
Pop-Location
```

## Çalıştırma

Backend, frontend ve teslimat worker'ı ayrı terminallerde başlatılır:

```powershell
npm run dev:backend
npm run dev:frontend
npm run worker --workspace backend
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`

`worker` zorunludur: mail grupları API tarafında kuyruklanır, SMTP gönderimini
worker yapar. Production'da API ile birlikte `npm run start:worker --workspace backend`
komutunu da uzun ömürlü bir process olarak çalıştırın.

Varsayılan frontend API adresi `http://localhost:4000`'dır. Farklı bir backend adresi için frontend klasöründe `VITE_API_BASE_URL` ayarlanabilir.

## SMTP hesabı

SMTP hesabı için hesap adı, SMTP host, port, e-posta adresi ve parola yeterlidir. Yeni hesap oluşturulurken parolanın altında imza türü de seçilir: imzasız, Metin / HTML veya Görsel imza. Backend önce SMTP bağlantısını doğrular; ardından hesap ve imzayı tek transaction içinde kaydeder. Herhangi bir kayıt adımı başarısız olursa hesap oluşturulmaz. Mevcut hesapların imzası hesap kartındaki **İmza ayarları** üzerinden yönetilir. Görsel imza PNG, JPEG ya da WebP olabilir (en fazla 1 MB); isteğe bağlı tek hedef bağlantı görselin tamamına uygulanır ve görsel e-postaya CID ile gömülür. Ayrı sosyal medya bağlantıları gereken imzalar Metin / HTML modunda hazırlanır. Host değerini e-posta sağlayıcınızın hesap türüne ve veri merkezine göre girin.

SMTP hesabı kaydedilirken backend önce DNS, TCP, TLS ve kimlik doğrulama bağlantısını kontrol eder. Kontrol başarısız olursa hata kullanıcıya gösterilir ve bilgiler veritabanına yazılmaz. Kontrol başarılı olursa parola şifrelenerek kayıt oluşturulur. Mevcut bir hesap düzenlenirken parola boş bırakılırsa kayıtlı parola korunur.

## Mail varsayılanları

Ayarlar ekranında uygulama genelinde kullanılacak bir bitiş metni tanımlanabilir. Mail hazırlanırken bu metin tek tıkla gövdeye eklenip kaldırılabilir. Bitiş metni kullanıcı tarafından gövdeye eklenir; hesap imzası ise gönderim sırasında seçilen SMTP hesabına göre backend tarafından uygulanır.

## Abonelikten çıkma

Ticari e-posta gönderimi için **Ayarlar → Bitiş ve abonelikten çıkma** alanındaki public adres zorunludur. Bu adres, backend'in `GET` ve `POST /unsubscribe/:token` endpoint'ine HTTPS üzerinden yönlenmelidir. Her mail için contact'a bağlı, imzalı bir bağlantı üretilir; kullanıcı bağlantıyı onayladığında contact hemen gönderim dışı bırakılır ve ret olayı kaydedilir. Mailde görünen bağlantı metni de aynı ayarlar bölümünden özelleştirilebilir.

Bu endpoint public olmalıdır; örneğin reverse proxy ile `https://posta.firmaniz.com/unsubscribe` adresini backend'e yönlendirebilirsiniz. Uygulama geçerli public adres tanımlanmadan ticari mail gönderimini başlatmaz.

## Production build

Backend CommonJS olarak derlenir; böylece Prisma'nın ürettiği client koduyla Node'da uzantı çözümleme sorunu yaşanmaz.

```powershell
npm run build
npm run start --workspace backend
npm run start:worker --workspace backend
```

## V0 özellikleri

- SMTP credential ekleme, düzenleme, hesap bazlı imza ve aktif/pasif hâle getirme
- Contact ekleme, düzenleme, silme ve abonelikten çıkma durumu
- Herkes, sektörler veya seçilen contact'lar için alıcı seçimi
- Contact/sektör hariç tutma, CC, HTML gövde ve attachment
- `{{firstName}}`, `{{company}}` gibi kişiselleştirme token'ları
- Tek tıkla eklenebilen varsayılan bitiş metni
- Her alıcı için audit kaydı
- SMTP hesabı başına tekil teslimat, rastgele mail/batch gecikmeleri, saatlik ve günlük kota
- Gönderim grubu durum ekranı, batch ilerlemesi, duraklatma, devam ettirme ve iptal

## Güvenlik notu

V0'da authentication yoktur. Uygulamayı yalnızca güvenilir yerel/ağ ortamında çalıştırın; internete açık bir sunucuya koymadan önce kimlik doğrulama ve kısıtlı CORS ekleyin.
