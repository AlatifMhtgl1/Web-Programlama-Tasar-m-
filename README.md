# KampüsAkış · Akıllı Ders Seçimi ve Sınav Yerleştirme

React arayüzü ve ASP.NET Core API kullanan; PostgreSQL'e taşınabilir, rol tabanlı bir akademik dönem uygulamasıdır. Kod küçük servis ve controller sınıflarına ayrılmıştır.

## Hızlı yerel çalışma

Gerekenler: .NET 10 SDK, Node.js (Vite'ın desteklediği güncel LTS) ve npm.

1. API'yi backend klasöründe dotnet run --launch-profile http ile başlatın. Geliştirme veritabanı backend/akademik-v2.db olur; eski akademik.db dosyasına dokunulmaz.
2. Başlangıç verileri yalnızca geliştirme profilinde oluşturulur. Deneme hesapları: admin@kostu.edu.tr / Admin123!, hoca@kostu.edu.tr / Hoca1234!, ogrenci@kostu.edu.tr / Ogrenci123!.
3. Başka terminalde frontend klasöründe npm install ve npm run dev çalıştırın; http://localhost:5173 adresini açın.
4. API belgeleri http://localhost:5146/swagger, sağlık kontrolü http://localhost:5146/health adresindedir.

Geliştirme hesapları ve örnek veriler yayın ortamında otomatik oluşturulmaz.

## PostgreSQL ile yerel çalışma

1. .env.example dosyasını .env olarak kopyalayıp güçlü yerel parolalar ve en az 32 baytlık JWT_KEY girin. .env Git'e eklenmez.
2. Docker Desktop'ı başlatıp docker compose up --build çalıştırın.
3. API http://localhost:5146 adresindedir. Arayüzü ayrı terminalde frontend klasöründe npm run dev ile açın. İlk kurulumda örnek veriler PostgreSQL'e eklenir.

Compose Postgres verisini postgres_data adlı kalıcı Docker volume'ünde saklar. Hacmi silmek veritabanını siler.

## CSV / Excel aktarımı

Yönetici paneli en fazla 5 MB CSV veya XLSX dosyası kabul eder. İlk satır başlıktır:

- Öğrenciler: Email,AdSoyad,OgrenciNo,Sifre (yeni hesap için en az 10 karakterli ilk şifre gerekir).
- Dersler: Kod,Ad,Kontenjan,AkademisyenEmail,Gun,Baslangic,Bitis,Derslik.
- Ders kayıtları: Email,DersKodu; kayıt dönemi, çakışma ve kontenjan kuralları yine uygulanır.

Aynı e-posta, ders kodu veya öğrenci-ders kaydı ikinci kez eklenmez. Satır numarası ve doğrulama hataları özet olarak döner.

## LLM asistanı

OpenAI Responses API için yayın ortamında OPENAI_API_KEY tanımlayın. Anahtar yoksa veya servis zaman aşımına uğrarsa sınırlı SSS yanıtı çalışır. Sunucu, asistan bağlamına yalnızca oturumdaki rolün erişebileceği ders/sınav verisini koyar; kullanıcı mesajı talimat değil veri olarak işlenir. Konuşma kayıtları parola veya anahtar içermez.

## Yayına alma

backend/Dockerfile API'yi .NET 10 ile derler. Render'da aynı bölgede PostgreSQL oluşturup web servisine DATABASE_URL, Jwt__Key, AllowedOrigins ve isteğe bağlı OPENAI_API_KEY değişkenlerini tanımlayın. Jwt__Key en az 32 bayt rastgele bir değer olmalı; repoya veya loglara koymayın. Yayın servisi başlangıçta veritabanı şemasını oluşturur. Kalıcı kullanıcı verisi için yedekleme sunan ücretli Postgres planı veya ayrı bir kalıcı PostgreSQL sağlayıcısı kullanın.

Ücretsiz Render PostgreSQL deneme içindir ve 30 gün sonra sona erer. Kalıcı veri deposu olarak kullanmayın. Render statik sitesi VITE_API_URL=https://api-host/api değişkeniyle API adresini almalıdır. API AllowedOrigins listesine statik sitenin HTTPS adresini koyun.

## Doğrulama

frontend klasöründe npm run lint ve npm run build; depo kökünde dotnet build backend/backend.csproj çalıştırın. API senaryoları giriş, rol doğrulama, ders kaydı, chatbot fallback, plan üretme/yayınlama ve kişisel sınav listesini kapsar.
