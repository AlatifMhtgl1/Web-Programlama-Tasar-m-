# Problem and scope

Universite ders secimi ve sinav yerlestirmesi; kontenjan, haftalik ders cakismasi, salon kapasitesi, sinav cakismasi ve yetkiye gore bilgi goruntuleme kurallarini birlikte yonetmelidir.

## Kullanicilar

- Ogrenci: hesap acar, dersleri arar ve kayit olur, haftalik programini ve yayindaki sinav koltugunu gorur.
- Akademisyen: kendi derslerini ve kayitli ogrencileri gorur, sinav gun/saat tercihi verir ve yayindaki gorevlerini gorur.
- Yonetici: ders, salon, donem, kullanici rolleri, toplu aktarim, sinav plani ve salon raporlarini yonetir.

## Temel kurallar

- Ders kaydi yalnizca secim doneminde yapilir; kontenjan ve haftalik saat cakismasi sunucuda tekrar denetlenir.
- Bir ogrenci ayni anda iki sinava atanamaz. Her atamada tek ogrenci, tek salon ve benzersiz sira numarasi bulunur.
- Salon kapasitesi asilmaz. Taslak plan yayinlanmadan once tekrar dogrulanir.
- Ogrenci ve akademisyen yalnizca kendileriyle ilgili veriyi ve yayindaki sinavlari gorebilir.
- Sifreler Identity PasswordHasher ile hashlenir; JWT anahtari ve LLM anahtari kaynak koduna yazilmaz.

Ornek gelistirme kayitlari yapaydir. Gercek ogrenci veya akademik veri kullanmayin.
*** Add File: C:/Users/abdüllatif/Desktop/wpd/AI_LOG.md
# AI usage log

| Tarih | Kullanilan yardim | Uygulanan degisiklik | Dogrulama |
|---|---|---|---|
| 2026-11-30 | Kod inceleme ve hata ayiklama | PostgreSQL yapilandirmasi, parola hashleme, yetki kontrolleri, ders kaydi kurallari, sinav yerlestirme, rol bazli asistan baglami ve arayuz duzenlemeleri | .NET build, Vite build/lint ve API uc-uca senaryolari |

Degisiklikler ogrenci tarafindan okunup aciklanabilecek kucuk controller, model ve servis siniflarina ayrilmistir.
