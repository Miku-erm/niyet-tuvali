# Niyet Tuvali

Niyet Tuvali, Türkçe isteklerden kişisel bir çalışma tuvali kurar. Kullanıcının isteğine göre bir not, yapılacaklar listesi, geri sayım, bağlantı veya saat önerir. Öneri önce önizlenir ve kullanıcı onaylarsa tuvale kaydedilir.

## Yerel kurulum

Node.js 22 gerekir. Paket kurulumu gerekmez.

1. `.env.example` dosyasını `.env` adıyla kopyala ve `GEMINI_API_KEY` alanını kendi anahtarınla doldur.
2. `npm run dev` komutunu çalıştır.
3. [Yerel uygulamayı aç](http://127.0.0.1:3030).

Giriş ekranından bu tarayıcıda bir hesap oluşturabilirsin. Birlikte kullanılan bir bilgisayarda uygulamadan çıkış yapabilirsin. Başka bir tarayıcıdan giriş yapmak kutuları eşitlemez.

## Mimari

Kullanıcı isteği → Vercel `/api/widget` işlevi → Gemini JSON şeması → tür ve değer doğrulaması → tarayıcı önizlemesi → onay → hesaba ait yerel kayıt.

- Arayüz HTML, CSS ve JavaScript modüllerinden oluşur. Widget’lar beş hazır bileşenle çizilir.
- Giriş ve tuval verisi tarayıcıya özeldir. Oturum `sessionStorage` içinde, kullanıcıya ait kutular ayrı `localStorage` anahtarında tutulur. Yerel parola doğrulayıcısı Web Crypto PBKDF2 ile üretilir.
- Sürükleme ve yeniden boyutlandırma 12 sütunlu bir ızgarada çalışır. Kutuların üst üste kaydedilmesi engellenir. Taşıma ve boyutlandırma düğmeleri ok tuşlarıyla da kullanılabilir.
- Bu çalışma için Gemini anahtarı Vercel sunucu ortam değişkeninde saklanır. Kutunun içerdiği metin tarayıcıda metin olarak çizilir. Bağlantılar yalnızca HTTP ve HTTPS adreslerini kabul eder.
- Geçici sağlayıcı hatası aynı süre sınırı içinde bir kez yeniden denenir. Zaman aşımı, geçersiz yanıt ve aşırı uzun istekler arayüzde hata mesajı gösterir.

## Test

`npm test` şema, hata yönetimi, on örnek istek ve tuval yerleşimi için yerel testleri çalıştırır. Golden örneklerde sağlayıcı cevabı test çiftinden gelir. `npm run eval` aynı on isteği gerçek Gemini ile çalıştırır ve şema ile kutu türünü ayrı sayar.

Yerel test sonucu **17/17 başarılı**. Gemini 3.5 Flash-Lite ile yapılan gerçek model değerlendirmesinde **10/10 yanıt şemayı doğruladı** ve **10/10 yanıt beklenen kutu türünü seçti**. Chromium'da ilk giriş, boş tuval, önizlemeyi reddetme, dört kutu sabitleme, taşıma, boyutlandırma, düzenleme, silme ve yenileme sonrası kalıcılık doğrulandı. Servis hatası ve hesapların birbirinden ayrılması yerel test yanıtlarıyla ayrıca kontrol edildi.

## Teslim

- [Canlı uygulama](https://niyet-tuvali-eta.vercel.app/)
- YouTube demo bağlantısı yükleme tamamlanınca eklenecek.

### Boş tuval

![İlk girişte boş tuval](docs/bos-tuval.png)

### Dört kutulu tuval

![Gerçek Gemini yanıtlarıyla sabitlenen dört kutu](docs/dort-kutulu-tuval.png)
