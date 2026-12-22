# KampüsAkış · Akıllı Ders Seçimi ve Sınav Yerleştirme

React arayüzü, ASP.NET Core API ve PostgreSQL kullanan rol tabanlı bir akademik dönem uygulamasıdır. Aktif veritabanı PostgreSQL'dir; SQLite kullanılmaz.

## Öğrenci dönem planlayıcı

Öğrenciler ders kataloğundaki uygun dersleri taslak programa ekleyip haftalık ders yükünü, boş günlerini ve saat çakışmalarını kayıt olmadan önce inceleyebilir. Taslak, tarayıcıda hesap bazında saklanır ve sunucuya kayıt göndermez; kesin ders kaydı sırasında kontenjan ve program kuralları API tarafından yeniden doğrulanır.

## Akademisyen sınav tercihleri

Akademisyenler dersleri için öncelikli gün ve sınav oturumlarını seçebilir, planlama ekibine kısa bir not bırakabilir. Otomatik sınav planı bu seçimleri yumuşak öncelik olarak kullanır: öğrenci ve salon çakışmalarını önceliklerden üstün tutar, gerekirse ilk uygun alternatif oturuma geçer. Yönetici plan ekranı seçilen tercih ile üretilen oturumun eşleşip eşleşmediğini gösterir.

## Hızlı yerel çalışma

Gerekenler: .NET 10 SDK, Node.js (Vite'ın desteklediği güncel LTS) ve npm. Veritabanı için Neon PostgreSQL veya başka bir PostgreSQL sunucusu gerekir.

1. Neon'dan PostgreSQL bağlantı adresini alın. Bu proje için boş bir geliştirme veritabanı kullanın.
2. Bağlantı adresini repoya girmeden yerel .NET User Secrets'a kaydedin: `./tools/dotnet/dotnet.exe user-secrets set "DATABASE_URL" "postgresql://..." --project backend/backend.csproj`.
3. API'yi `./tools/dotnet/dotnet.exe run --project backend/backend.csproj --launch-profile http` ile başlatın. İlk açılışta boş PostgreSQL veritabanında şema oluşturulur ve geliştirme örnek verileri eklenir.
4. Başka terminalde frontend klasöründe `npm install` ve `npm run dev` çalıştırın; `http://localhost:5173` adresini açın.
5. API belgeleri `http://localhost:5146/swagger`, API sağlık kontrolü `http://localhost:5146/health`, PostgreSQL bağlantı kontrolü `http://localhost:5146/health/database` adresindedir.

Geliştirme hesapları ve örnek veriler yayın ortamında otomatik oluşturulmaz. Herkese açık kayıt ekranı öğrenci hesabı açar; yöneticiler akademisyen ve öğrenci hesaplarını yönetim panelindeki **Hesap rolleri ve erişim** bölümünden ekleyebilir veya rollerini değiştirebilir. Hesap parolaları API tarafından hash'lenerek PostgreSQL'de saklanır.

### Yerel deneme hesapları

Docker Compose veya `SEED_DEMO_DATA=true` ile boş bir geliştirme veritabanı ilk kez açıldığında aşağıdaki hesaplar ve örnek ders verileri eklenir. Şifreler giriş ekranında gösterilmez; bu hesapları yalnızca yerel geliştirmede kullanın.

| Rol | E-posta | Şifre |
|---|---|---|
| Yönetici | `admin@kampusakisi.test` | `AkisAdmin2026!Demo` |
| Akademisyen | `akademisyen@kampusakisi.test` | `Akademisyen2026!Demo` |
| Öğrenci | `ogrenci@kampusakisi.test` | `Ogrenci2026!Demo` |

Seed yalnızca veritabanında henüz kullanıcı yoksa çalışır. Eski SQLite dosyaları bu PostgreSQL veritabanına otomatik aktarılmaz.

Değerlendirme için giriş ekranındaki **Test paneli** kısayolu, test hesabıyla bütün rolleri ayrı ayrı denemeyi sağlar. Test kullanıcısı: `testwebprogramlama@kampusakisi.test` / `TestWebProgramlama2026!`. Yönetici, kullanıcı yönetiminden **Test kullanıcısı** rolüyle hesap oluşturabilir; test panelindeki öğrenci, akademisyen ve yönetici düğmeleri ilgili demo hesaplarına geçirir.

## Yerel PostgreSQL container seçeneği

Docker Desktop açıksa VS Code'da `Ctrl+Shift+P` → `Tasks: Run Task` → `Tam projeyi başlat` seçin. Bu görev PostgreSQL'i başlatır, API imajını oluşturur ve frontend geliştirme sunucusunu açar. Yerel `.env` dosyasındaki PostgreSQL ve JWT sırları Git'e eklenmez. Veritabanı `postgres_data` adlı kalıcı volume'de saklanır.

Kayıtları pgAdmin'de görmek için yeni bir sunucu bağlantısı açın: host `127.0.0.1`, port `5432`, maintenance database `kampusakisi`, kullanıcı `kampusakisi`; şifre kök klasördeki Git'e eklenmeyen `.env` dosyasındaki `POSTGRES_PASSWORD` değeridir. Seed hesabı ve örnek dersler boş veritabanına ilk açılışta eklenir.

Neon bağlantı adresini yerel User Secrets'ta tutun. Groq anahtarı yalnızca asistan aşamasında sunucu ortamına eklenir; gizli değerleri Git'e koymayın.

## CSV / Excel aktarımı

Yönetici paneli en fazla 5 MB CSV veya XLSX dosyası kabul eder. İlk satır başlıktır:

- Öğrenciler: Email,AdSoyad,OgrenciNo,Sifre (yeni hesap için en az 8 karakter, harf ve rakam içeren şifre gerekir).
- Dersler: Kod,Ad,Kontenjan,AkademisyenEmail,Gun,Baslangic,Bitis,Derslik.
- Ders kayıtları: Email,DersKodu; kayıt dönemi, çakışma ve kontenjan kuralları yine uygulanır.

Aynı e-posta, ders kodu veya öğrenci-ders kaydı ikinci kez eklenmez. Satır numarası ve doğrulama hataları özet olarak döner.
Yönetim panelindeki **Veri aktarımı** sekmesinden indirilebilen `demo-student-import.csv`, bir geçerli ve bir hatalı örnek satır içerir; doğrulama sonucu bir ekleme ve bir atlanan satır olmalıdır.

## LLM asistanı

Asistan, Groq Responses API ve `openai/gpt-oss-20b` modelini kullanır. API anahtarı `GROQ_API_KEY` olarak yalnızca sunucuda tutulur. Anahtar veya servis yoksa arayüz açık hata gösterir; SSS yedeği kullanılmaz. Sunucu, role göre izin verilen ders/sınav bağlamını gönderir ve kullanıcının kendi sohbet geçmişini gösterir. Yalnızca sentetik proje verisi kullanın.

## Yayına alma

Yayın altyapısı kökteki `render.yaml` ile tanımlıdır: React arayüzü Render Static Site, ASP.NET Core API Render Docker Web Service, PostgreSQL ise Neon üzerinde çalışır. İki Render servisi Frankfurt bölgesinde yapılandırılmıştır; Neon bölgesini de uygulamaya en yakın Avrupa bölgesinden seçin.

1. GitHub'daki `main` dalında `render.yaml` bulunduğundan emin olun ve Render'da **New > Blueprint** ile bu depoyu bağlayın.
2. Neon'da boş bir PostgreSQL veritabanı oluşturun. Bağlantı dizesini Render API servisinin `DATABASE_URL` değişkenine girin; uygulama bağlantıyı TLS ile kurar ve boş veritabanının şemasını ilk açılışta oluşturur.
3. API servisinde `AllowedOrigins` değerini, Render frontend servisinin yayınlanan tam origin adresiyle ayarlayın (ör. `https://kampusakisi-frontend.onrender.com`; sona `/` eklemeyin).
4. Frontend servisinde `VITE_API_URL` değerini API adresi ve `/api` yolu ile ayarlayın (ör. `https://kampusakisi-api.onrender.com/api`), sonra frontend'i yeniden deploy edin.
5. İlk yönetici hesabı için API ortamında `BootstrapAdmin__Email` ve en az 16 karakterli, harf ve rakam içeren `BootstrapAdmin__Password` değerlerini tanımlayın. İlk açılış boş veritabanında yönetici oluşturur. Örnek/demo hesapları üretim ortamında eklenmez.
6. Asistan kullanılacaksa `GROQ_API_KEY` değerini yalnızca API servisinin gizli ortam değişkenlerine girin. Render `Jwt__Key` değerini otomatik üretir. Hiçbir sır değerini Git'e veya bu sohbete koymayın.

Render ücretsiz web servisi 15 dakika trafik almadığında uykuya geçer ve sonraki ilk istekte yaklaşık bir dakika içinde açılır; bu kurulum canlı demo içindir, kesintisiz üretim hizmeti değildir. Sürekli erişilebilirlik gerekiyorsa API için ücretli Render planı seçin. Neon bağlantı adresini, admin parolasını veya gerçek kullanıcı verilerini repoya eklemeyin. Yerel Docker veritabanı otomatik olarak canlıya kopyalanmaz; mevcut verilerin aktarımı ayrıca yedekleme ve kullanıcı onayı gerektirir.

## Doğrulama

frontend klasöründe `npm run lint` ve `npm run build`; depo kökünde `./tools/dotnet/dotnet.exe build backend/backend.csproj` çalıştırın.
