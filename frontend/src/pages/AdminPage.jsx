import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  BookOpen,
  CalendarDays,
  ClipboardList,
  AlertTriangle,
  GripVertical,
  Pencil,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import http from "../api/http";

function normalizeSearch(value) {
  return String(value || "").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ı", "i").replaceAll("ş", "s").replaceAll("ğ", "g").replaceAll("ü", "u").replaceAll("ö", "o").replaceAll("ç", "c");
}

export default function AdminPage({ user }) {
  const dersFormRef = useRef(null);
  const derslikFormRef = useRef(null);
  const manuelKullaniciSirasiAnahtari = `kampusakisi:admin-user-order:${user?.id ?? "admin"}`;
  const [sekme, setSekme] = useState("ders-donem"); // "ders-donem" | "veri-yukle" | "sinav-plani" | "raporlar"
  const [mesaj, setMesaj] = useState("");
  const [hata, setHata] = useState("");
  const [apiDurumu, setApiDurumu] = useState("yukleniyor");

  // Ders & Derslik & Dönem state'leri (FR-2.1, FR-2.3, FR-2.4)
  const [dersForm, setDersForm] = useState({
    kod: "",
    ad: "",
    akademisyenId: "",
    kontenjan: 35,
    gun: "Pzt",
    baslangic: "09:00",
    bitis: "11:00",
    derslik: "",
  });
  const [duzenlenenDersId, setDuzenlenenDersId] = useState(null);
  const [dersler, setDersler] = useState([]);
  const [dersArama, setDersArama] = useState("");
  const [kontenjanFiltresi, setKontenjanFiltresi] = useState("hepsi");
  const [silinecekDers, setSilinecekDers] = useState(null);
  const [dersSiliniyor, setDersSiliniyor] = useState(false);

  const [derslikForm, setDerslikForm] = useState({
    ad: "",
    kapasite: 40,
  });
  const [duzenlenenDerslikId, setDuzenlenenDerslikId] = useState(null);

  const [donemForm, setDonemForm] = useState({
    ad: "2026-2027 Güz Dönemi",
    secimBaslangic: "2026-10-01",
    secimBitis: "2026-12-15",
    sinavBaslangic: "2027-01-10",
    sinavBitis: "2027-01-22",
    oturumlar: "09:00-12:00;13:00-16:00",
    sinavSuresiDakika: 90,
  });

  // Excel/CSV yükleme state'leri (FR-3.1 - FR-3.5)
  const [dosya, setDosya] = useState(null);
  const [yuklemeOzeti, setYuklemeOzeti] = useState({ toplam: 0, eklenen: 0, guncellenen: 0, atlanan: 0, hatalar: [] });
  const [planDurumu, setPlanDurumu] = useState("Taslak");
  const [sinavPlani, setSinavPlani] = useState([]);
  const [yerlesemeyenler, setYerlesemeyenler] = useState([]);
  const [raporlar, setRaporlar] = useState([]);
  const [kullanicilar, setKullanicilar] = useState([]);
  const [kullaniciForm, setKullaniciForm] = useState({ adSoyad: "", email: "", password: "", rol: "Akademisyen", ogrenciNo: "" });
  const [kullaniciKaydediliyor, setKullaniciKaydediliyor] = useState(false);
  const [parolaSifirlamaPaneliAcik, setParolaSifirlamaPaneliAcik] = useState(() => new URLSearchParams(window.location.search).get("password-reset") === "1");
  const [parolaSifirlamaForm, setParolaSifirlamaForm] = useState({ studentPassword: "", lecturerPassword: "" });
  const [parolaSifirlaniyor, setParolaSifirlaniyor] = useState(false);
  const [salonlar, setSalonlar] = useState([]);
  const [genelBakis, setGenelBakis] = useState({ courses: 0, students: 0, lecturers: 0, rooms: 0, enrollments: 0, publishedExams: 0 });
  const [kullaniciArama, setKullaniciArama] = useState("");
  const [rolFiltresi, setRolFiltresi] = useState("hepsi");
  const [durumFiltresi, setDurumFiltresi] = useState("hepsi");
  const [kullaniciSiralamasi, setKullaniciSiralamasi] = useState("ad-asc");
  const [manuelKullaniciSirasi, setManuelKullaniciSirasi] = useState(() => {
    try {
      const savedOrder = JSON.parse(localStorage.getItem(manuelKullaniciSirasiAnahtari) || "[]");
      return Array.isArray(savedOrder) ? savedOrder.map(String) : [];
    } catch (error) {
      console.error("Hesap sıralaması yüklenemedi.", error);
      return [];
    }
  });
  const [suruklenenKullaniciId, setSuruklenenKullaniciId] = useState(null);
  const genelBakisYukle = async () => {
    try { const { data } = await http.get("/admin/overview"); setGenelBakis(data); } catch { /* Kalan yönetim bölümleri çalışmaya devam eder. */ }
  };
  const yonetimVerileriniYukle = useCallback(async () => {
    const results = await Promise.allSettled([
      http.get("/admin/overview"),
      http.get("/admin/reports"),
      http.get("/admin/users"),
      http.get("/admin/rooms"),
      http.get("/admin/courses"),
      http.get("/admin/terms"),
      http.get("/admin/exams"),
    ]);
    const [overview, reports, users, rooms, courses, term, exams] = results;
    const loadedCount = results.filter((result) => result.status === "fulfilled").length;

    if (overview.status === "fulfilled") setGenelBakis(overview.value.data);
    if (reports.status === "fulfilled") setRaporlar(reports.value.data);
    if (users.status === "fulfilled") setKullanicilar(users.value.data);
    if (rooms.status === "fulfilled") setSalonlar(rooms.value.data);
    if (courses.status === "fulfilled") setDersler(courses.value.data);
    if (term.status === "fulfilled" && term.value.data) {
      setDonemForm((current) => ({ ...current, ...term.value.data }));
    }
    if (exams.status === "fulfilled") {
      setSinavPlani(exams.value.data.exams || []);
      setYerlesemeyenler(exams.value.data.unplaced || []);
      setPlanDurumu(exams.value.data.status || "Taslak");
    }

    if (users.status === "fulfilled" && rooms.status === "fulfilled") {
      setDersForm((current) => ({ ...current,
        akademisyenId: current.akademisyenId || String(users.value.data.find((x) => x.rol === "Akademisyen")?.id || ""),
        derslik: current.derslik || rooms.value.data[0]?.ad || ""
      }));
    }

    setApiDurumu(loadedCount === results.length ? "cevrimici" : loadedCount > 0 ? "kismi" : "kesik");
    if (loadedCount === results.length) setHata("");
    else if (loadedCount > 0) setHata("Bazı yönetim verileri yüklenemedi. Yeniden deneyebilir veya kullanılabilen bölümlerde devam edebilirsiniz.");
    else setHata("Yönetim API'sine ulaşılamadı. Veritabanı ve API çalıştığında yeniden deneyin.");
  }, [setSinavPlani]);

  useEffect(() => { void Promise.resolve().then(yonetimVerileriniYukle); }, [yonetimVerileriniYukle]);

  const temizleUyari = () => {
    setMesaj("");
    setHata("");
  };

  const sekmeDegistir = (nextTab) => { setSekme(nextTab); temizleUyari(); };

  const filtreliKullanicilar = useMemo(() => {
    const query = normalizeSearch(kullaniciArama.trim());
    return kullanicilar.filter((account) => {
      const matchesQuery = !query || [account.adSoyad, account.email, account.ogrenciNo, account.rol]
        .some((value) => normalizeSearch(value).includes(query));
      const matchesRole = rolFiltresi === "hepsi" || account.rol === rolFiltresi;
      const matchesStatus = durumFiltresi === "hepsi" || (durumFiltresi === "etkin" ? account.aktif : !account.aktif);
      return matchesQuery && matchesRole && matchesStatus;
      }).sort((a, b) => {
        const byName = a.adSoyad.localeCompare(b.adSoyad, "tr", { sensitivity: "base" });
        if (kullaniciSiralamasi === "ad-desc") return -byName;
        if (kullaniciSiralamasi === "rol") {
          const roleOrder = { Admin: 0, Test: 1, Akademisyen: 2, Ogrenci: 3 };
          return (roleOrder[a.rol] ?? 4) - (roleOrder[b.rol] ?? 4) || byName;
        }
        if (kullaniciSiralamasi === "manuel") {
          const aIndex = manuelKullaniciSirasi.indexOf(String(a.id));
          const bIndex = manuelKullaniciSirasi.indexOf(String(b.id));
          if (aIndex < 0 && bIndex < 0) return byName;
          if (aIndex < 0) return 1;
          if (bIndex < 0) return -1;
          return aIndex - bIndex || byName;
        }
        return byName;
      });
  }, [kullanicilar, kullaniciArama, rolFiltresi, durumFiltresi, kullaniciSiralamasi, manuelKullaniciSirasi]);

  const filtreliDersler = useMemo(() => {
    const query = normalizeSearch(dersArama.trim());
    return dersler.filter((course) => {
      const matchesQuery = !query || [course.kod, course.ad, course.akademisyen]
        .some((value) => normalizeSearch(value).includes(query));
      const capacity = Number(course.kontenjan) || 0;
      const enrollment = Number(course.kayitliSayisi) || 0;
      const fillRate = capacity > 0 ? enrollment / capacity : 1;
      const matchesCapacity = kontenjanFiltresi === "hepsi" ||
        (kontenjanFiltresi === "yer-var" && enrollment < capacity) ||
        (kontenjanFiltresi === "dolmak-uzere" && fillRate >= 0.8) ||
        (kontenjanFiltresi === "dolu" && enrollment >= capacity);
      return matchesQuery && matchesCapacity;
    });
  }, [dersler, dersArama, kontenjanFiltresi]);
  const dersYonetimOzeti = useMemo(() => {
    const kapasite = dersler.reduce((sum, course) => sum + (Number(course.kontenjan) || 0), 0);
    const kayitli = dersler.reduce((sum, course) => sum + (Number(course.kayitliSayisi) || 0), 0);
    const dolmakUzere = dersler.filter((course) => {
      const capacity = Number(course.kontenjan) || 0;
      const enrollment = Number(course.kayitliSayisi) || 0;
      return capacity > 0 && enrollment / capacity >= 0.8;
    }).length;
    return {
      toplamKapasite: kapasite,
      bosYer: Math.max(0, kapasite - kayitli),
      doluluk: kapasite > 0 ? Math.round(kayitli / kapasite * 100) : 0,
      dolmakUzere,
    };
  }, [dersler]);
  const raporOzeti = useMemo(() => {
    const kapasite = raporlar.reduce((sum, item) => sum + (Number(item.kapasite) || 0), 0);
    const kullanilan = raporlar.reduce((sum, item) => sum + (Number(item.kullanilan) || 0), 0);
    const cakismaSayisi = raporlar.reduce((sum, item) => sum + (Number(item.cakismaSayisi) || 0), 0);
    const cakisanDerslik = raporlar.filter((item) => Number(item.cakismaSayisi) > 0).length;
    return {
      doluluk: kapasite > 0 ? Math.round(kullanilan / kapasite * 100) : 0,
      cakismaSayisi,
      cakisanDerslik,
      cakismaYuzdesi: raporlar.length > 0 ? Math.round(cakisanDerslik / raporlar.length * 100) : 0,
    };
  }, [raporlar]);

  const handleDersEkle = async (e) => {
    e.preventDefault();
    temizleUyari();
    if (!dersForm.kod.trim() || !dersForm.ad.trim() || Number(dersForm.kontenjan) <= 0) {
      setHata("Ders kodu, ders adı ve sıfırdan büyük bir kontenjan girilmelidir.");
      return;
    }
    try {
      const body = { ...dersForm, akademisyenId: Number(dersForm.akademisyenId), kontenjan: Number(dersForm.kontenjan) };
      if (duzenlenenDersId) await http.put(`/admin/courses/${duzenlenenDersId}`, body);
      else await http.post("/admin/courses", body);
    } catch (err) {
      setHata(err.response?.data?.message || "İşlem tamamlanamadı. Sunucu bağlantısını kontrol edin.");
      return;
    }
    setMesaj(`'${dersForm.kod}' dersi ${duzenlenenDersId ? "güncellendi" : "kaydedildi"}.`);
    setDuzenlenenDersId(null);
    setDersForm({ kod: "", ad: "", akademisyenId: dersForm.akademisyenId, kontenjan: 35, gun: "Pzt", baslangic: "09:00", bitis: "11:00", derslik: dersForm.derslik });
    const { data } = await http.get("/admin/courses"); setDersler(data);
    await genelBakisYukle();
  };

  const handleDersDuzenle = (course) => {
    const slot = course.saatler?.[0] || {};
    setDersForm({ kod: course.kod, ad: course.ad, akademisyenId: String(course.akademisyenId), kontenjan: course.kontenjan,
      gun: slot.gun || "Pzt", baslangic: slot.baslangic || "09:00", bitis: slot.bitis || "11:00", derslik: slot.derslik || "" });
    setDuzenlenenDersId(course.id); temizleUyari(); requestAnimationFrame(() => dersFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const handleDersSil = async () => {
    if (!silinecekDers || dersSiliniyor) return;
    const course = silinecekDers;
    temizleUyari();
    setDersSiliniyor(true);
    try {
      await http.delete(`/admin/courses/${course.id}?confirm=true`);
      const { data } = await http.get("/admin/courses"); setDersler(data);
      if (duzenlenenDersId === course.id) {
        setDuzenlenenDersId(null);
        setDersForm({ kod: "", ad: "", akademisyenId: "", kontenjan: 35, gun: "Pzt", baslangic: "09:00", bitis: "11:00", derslik: "" });
      }
      await genelBakisYukle();
      setMesaj(`${course.kod} dersi silindi.`);
      setSilinecekDers(null);
    } catch (err) {
      setHata(err.response?.data?.message || "Ders silinemedi.");
      setSilinecekDers(null);
    } finally {
      setDersSiliniyor(false);
    }
  };

  const handleDerslikEkle = async (e) => {
    e.preventDefault();
    temizleUyari();
    if (!derslikForm.ad.trim() || Number(derslikForm.kapasite) <= 0) {
      setHata("Derslik adı ve sıfırdan büyük kapasite değeri girilmelidir.");
      return;
    }
    try {
      if (duzenlenenDerslikId) await http.put(`/admin/rooms/${duzenlenenDerslikId}`, { ...derslikForm, kapasite: Number(derslikForm.kapasite) });
      else await http.post("/admin/rooms", { ...derslikForm, kapasite: Number(derslikForm.kapasite) });
    } catch (err) {
      setHata(err.response?.data?.message || "İşlem tamamlanamadı. Sunucu bağlantısını kontrol edin.");
      return;
    }
    setMesaj(`'${derslikForm.ad}' dersliği ${duzenlenenDerslikId ? "güncellendi" : "kaydedildi"}.`);
    setDuzenlenenDerslikId(null);
    setDerslikForm({ ad: "", kapasite: 40 });
    const { data } = await http.get("/admin/rooms");
    setSalonlar(data);
    await genelBakisYukle();
    if (!dersForm.derslik && data.length) setDersForm((current) => ({ ...current, derslik: data[0].ad }));
  };

  const handleDerslikSil = async (room) => {
    if (!window.confirm(`${room.ad} dersliği silinsin mi? Kullanıldığı ders veya sınav varsa silme engellenir.`)) return;
    temizleUyari();
    try {
      await http.delete(`/admin/rooms/${room.id}`);
      const { data } = await http.get("/admin/rooms"); setSalonlar(data);
      if (duzenlenenDerslikId === room.id) { setDuzenlenenDerslikId(null); setDerslikForm({ ad: "", kapasite: 40 }); }
      await genelBakisYukle();
      setDersForm((current) => ({ ...current, derslik: current.derslik === room.ad ? (data[0]?.ad || "") : current.derslik }));
      setMesaj(`${room.ad} dersliği silindi.`);
    } catch (err) { setHata(err.response?.data?.message || "Derslik silinemedi."); }
  };

  const handleDerslikDuzenle = (room) => {
    setDerslikForm({ ad: room.ad, kapasite: room.kapasite });
    setDuzenlenenDerslikId(room.id);
    temizleUyari();
    requestAnimationFrame(() => derslikFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const handleRolDegistir = async (account, role, active = account.aktif) => {
    if (account.id === user?.id && (role !== "Admin" || !active)) {
      setHata("Kendi yönetici hesabınızın rolünü veya etkinliğini değiştiremezsiniz.");
      return;
    }
    try {
      await http.put("/admin/users/" + account.id, { rol: role, aktif: active });
      const { data } = await http.get("/admin/users"); setKullanicilar(data); await genelBakisYukle(); setMesaj("Kullanıcı yetkisi güncellendi.");
    } catch (err) { setHata(err.response?.data?.message || "Kullanıcı güncellenemedi."); }
  };

  const handleKullaniciSil = async (account) => {
    if (account.id === user?.id || !window.confirm(`${account.adSoyad} hesabı kalıcı olarak silinsin mi? İlişkili kayıtları olan hesaplar silinemez.`)) return;
    temizleUyari();
    try {
      await http.delete(`/admin/users/${account.id}`);
      setKullanicilar((current) => current.filter((item) => item.id !== account.id));
      await genelBakisYukle();
      setMesaj(`${account.adSoyad} hesabı silindi.`);
    } catch (err) {
      setHata(err.response?.data?.message || "Kullanıcı silinemedi.");
    }
  };

  const handleKullaniciSirala = (draggedId, targetId) => {
    if (draggedId === targetId) return;
    const orderedAccounts = [...kullanicilar].sort((a, b) => {
      const aIndex = manuelKullaniciSirasi.indexOf(String(a.id));
      const bIndex = manuelKullaniciSirasi.indexOf(String(b.id));
      if (aIndex < 0 && bIndex < 0) return a.adSoyad.localeCompare(b.adSoyad, "tr", { sensitivity: "base" });
      if (aIndex < 0) return 1;
      if (bIndex < 0) return -1;
      return aIndex - bIndex;
    });
    const ids = orderedAccounts.map((account) => String(account.id));
    const from = ids.indexOf(String(draggedId));
    const to = ids.indexOf(String(targetId));
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    setManuelKullaniciSirasi(ids);
    try {
      localStorage.setItem(manuelKullaniciSirasiAnahtari, JSON.stringify(ids));
      setHata("");
    } catch (error) {
      console.error("Hesap sıralaması kaydedilemedi.", error);
      setHata("Sıralama bu tarayıcıya kaydedilemedi; sayfa yenilenince sıfırlanabilir.");
    }
  };

  const handleKullaniciEkle = async (e) => {
    e.preventDefault();
    temizleUyari();
    setKullaniciKaydediliyor(true);
    try {
      const { data: account } = await http.post("/admin/users", kullaniciForm);
      const { data } = await http.get("/admin/users");
      setKullanicilar(data);
      await genelBakisYukle();
      setKullaniciForm({ adSoyad: "", email: "", password: "", rol: "Akademisyen", ogrenciNo: "" });
      setMesaj(`${account.adSoyad} hesabı veritabanına kaydedildi.`);
    } catch (err) {
      setHata(err.response?.data?.message || "Hesap oluşturulamadı.");
    } finally {
      setKullaniciKaydediliyor(false);
    }
  };

  const handleDonemKaydet = async (e) => {
    e.preventDefault();
    temizleUyari();
    try {
      await http.post("/admin/terms", { ...donemForm, sinavSuresiDakika: Number(donemForm.sinavSuresiDakika) });
    } catch (err) {
      setHata(err.response?.data?.message || "İşlem tamamlanamadı. Sunucu bağlantısını kontrol edin.");
      return;
    }
    setMesaj("Dönem, ders seçim penceresi ve sınav oturumları güncellendi.");
  };

  const handleParolalariEsitle = async (e) => {
    e.preventDefault();
    if (!window.confirm("Bu işlem tüm etkin öğrenci ve akademisyen hesaplarının giriş parolasını değiştirecek. Devam edilsin mi?")) return;
    setParolaSifirlaniyor(true);
    temizleUyari();
    try {
      const { data } = await http.post("/admin/users/reset-active-passwords", parolaSifirlamaForm);
      setMesaj(`${data.students} etkin öğrenci ve ${data.lecturers} etkin akademisyen hesabının parolası güncellendi.`);
      setParolaSifirlamaForm({ studentPassword: "", lecturerPassword: "" });
      setParolaSifirlamaPaneliAcik(false);
      window.history.replaceState({}, "", window.location.pathname);
    } catch (err) {
      setHata(err.response?.data?.message || "Etkin hesap parolaları güncellenemedi.");
    } finally {
      setParolaSifirlaniyor(false);
    }
  };

  const handleDosyaSec = (e) => {
    temizleUyari();
    const secilen = e.target.files?.[0];
    if (!secilen) return;

    const gecerliUzanti = secilen.name.toLowerCase().endsWith(".xlsx") || secilen.name.toLowerCase().endsWith(".csv");
    const maxBoyut = 5 * 1024 * 1024; // 5 MB (FR-3.5)

    if (!gecerliUzanti) {
      setHata("Yalnızca .xlsx veya .csv uzantılı dosyalar kabul edilir.");
      e.target.value = "";
      return;
    }
    if (secilen.size > maxBoyut) {
      setHata("Dosya boyutu en fazla 5 MB olabilir.");
      e.target.value = "";
      return;
    }
    setDosya(secilen);
  };

  const handleDosyaYukle = async (e) => {
    e.preventDefault();
    temizleUyari();
    if (!dosya) {
      setHata("Lütfen önce bir .xlsx veya .csv dosyası seçin.");
      return;
    }

    const formData = new FormData();
    formData.append("file", dosya);

    try {
      const { data } = await http.post("/admin/imports", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (data?.summary) setYuklemeOzeti(data.summary);
      await yonetimVerileriniYukle();
      const summary = data?.summary;
      if (summary?.atlanan > 0) {
        setHata(`'${dosya.name}' dosyasında ${summary.atlanan} satır atlandı. Hata raporunu kontrol edin.`);
      } else {
        setMesaj(`'${dosya.name}' dosyası işlendi: ${summary?.eklenen || 0} eklendi, ${summary?.guncellenen || 0} güncellendi.`);
      }
    } catch (err) {
      setHata(err.response?.data?.message || "İşlem tamamlanamadı. Sunucu bağlantısını kontrol edin.");
      return;
    }
  };

  const handlePlanUret = async () => {
    temizleUyari();
    if (planDurumu === "Taslak" && sinavPlani.length > 0) {
      const onay = window.confirm("Mevcut bir Taslak sınav planı bulunuyor. Yeniden plan üretmek istediğinize emin misiniz?");
      if (!onay) return;
    }

    try {
      const { data } = await http.post("/admin/exams/generate");
      if (Array.isArray(data?.unplaced)) setYerlesemeyenler(data.unplaced);
      const { data: currentPlan } = await http.get("/admin/exams");
      setSinavPlani(currentPlan.exams || []);
      setYerlesemeyenler(currentPlan.unplaced || data?.unplaced || []);
      setPlanDurumu(currentPlan.status || "Taslak");
      setMesaj("Sınav planı Taslak olarak üretildi.");
    } catch (err) {
      setHata(err.response?.data?.message || "İşlem tamamlanamadı. Sunucu bağlantısını kontrol edin.");
      return;
    }
  };

  const handlePlanYayinla = async () => {
    temizleUyari();
    try {
      await http.post("/admin/exams/publish");
      const { data } = await http.get("/admin/exams");
      setSinavPlani(data.exams || []);
      setYerlesemeyenler(data.unplaced || []);
      setPlanDurumu(data.status || "Yayında");
    } catch (err) {
      setHata(err.response?.data?.message || "İşlem tamamlanamadı. Sunucu bağlantısını kontrol edin.");
      return;
    }
    await genelBakisYukle();
    setMesaj("Sınav planı yayınlandı; öğrenci ve akademisyenlere görünür duruma geçti.");
  };

  const handleOturumKaydet = async (exam) => {
    const match = exam.oturum.match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/);
    if (!match) { setHata("Tarih biçimi gg.aa.yyyy ss:dd olmalıdır."); return; }
    try {
      const starts = new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4]), Number(match[5]))).toISOString();
      await http.put("/admin/exams/" + exam.id, { baslangic: starts }); setMesaj("Sınav saati güncellendi.");
    } catch (err) { setHata(err.response?.data?.message || "Sınav saati güncellenemedi."); }
  };

  const handleCsvIndir = async () => {
    try {
      const { data } = await http.get("/admin/reports/export", { responseType: "blob" });
      const link = document.createElement("a"); link.href = URL.createObjectURL(data); link.download = "salon-raporu.csv"; link.click(); URL.revokeObjectURL(link.href);
    } catch { setHata("Rapor indirilemedi."); }
  };

  const displayName = user?.adSoyad?.trim() || "Yönetici";

  return (
    <main className="dashboard-page admin-dashboard">
      <header className="dashboard-hero admin-hero">
        <div className="dashboard-hero-copy">
          <div className="dashboard-eyebrow">KAMPÜS OPERASYON MERKEZİ</div>
          <h1>Merhaba, {displayName}.<br />Kampüsünüz tek merkezde.</h1>
          <p>Dönem akışını yönetin, verileri içe aktarın ve sınav programını güvenle planlayın.</p>
        </div>
        <aside className="dashboard-hero-side">
          <small>YÖNETİM DURUMU</small>
          <strong>{planDurumu === "Yayında" ? "Sınav programı yayında" : sinavPlani.length ? "Sınav planı taslak" : "Planlama alanı hazır"}</strong>
          <span>{genelBakis.courses} ders ve {genelBakis.rooms} derslik için yönetim araçları kullanılabilir.</span>
          <div className="admin-api-status-row">
            <span className={`dashboard-status ${apiDurumu === "kesik" || apiDurumu === "kismi" ? "closed" : ""} ${apiDurumu === "yukleniyor" ? "pending" : ""}`}>
              {apiDurumu === "cevrimici" ? "API bağlantısı hazır" : apiDurumu === "yukleniyor" ? "Yönetim verileri yükleniyor" : apiDurumu === "kismi" ? "Kısmi bağlantı" : "API bağlantısı yok"}
            </span>
            <button type="button" className="admin-refresh-button" onClick={() => { setApiDurumu("yukleniyor"); yonetimVerileriniYukle(); }} disabled={apiDurumu === "yukleniyor"}>
              <RefreshCw size={13} /> {apiDurumu === "cevrimici" ? "Verileri yenile" : "Yeniden dene"}
            </button>
          </div>
        </aside>
      </header>

      <section className="dashboard-kpi-grid admin-kpi-grid" aria-label="Sistem özeti">
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><BookOpen size={19} /></div><div><span>Aktif ders</span><strong>{genelBakis.courses}</strong><small>ders kataloğunda</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><Users size={19} /></div><div><span>Öğrenci</span><strong>{genelBakis.students}</strong><small>{genelBakis.lecturers} akademisyen hesabı</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><Building2 size={19} /></div><div><span>Derslik</span><strong>{genelBakis.rooms}</strong><small>tanımlı kampüs alanı</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><ClipboardList size={19} /></div><div><span>Ders kaydı</span><strong>{genelBakis.enrollments}</strong><small>öğrenci-ders eşleşmesi</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><CalendarDays size={19} /></div><div><span>Yayınlanan sınav</span><strong>{genelBakis.publishedExams}</strong><small>aktif sınav oturumu</small></div></article>
      </section>

      <div className="admin-tabbar" role="tablist" aria-label="Yönetim bölümleri">
        <button type="button" role="tab" aria-selected={sekme === "ders-donem"} onClick={() => sekmeDegistir("ders-donem")} className={`admin-tab ${sekme === "ders-donem" ? "active" : ""}`}><BookOpen size={15} />Dersler & dönem</button>
        <button type="button" role="tab" aria-selected={sekme === "veri-yukle"} onClick={() => sekmeDegistir("veri-yukle")} className={`admin-tab ${sekme === "veri-yukle" ? "active" : ""}`}><FileSpreadsheet size={15} />Veri aktarımı</button>
        <button type="button" role="tab" aria-selected={sekme === "sinav-plani"} onClick={() => sekmeDegistir("sinav-plani")} className={`admin-tab ${sekme === "sinav-plani" ? "active" : ""}`}><CalendarRange size={15} />Sınav planı</button>
        <button type="button" role="tab" aria-selected={sekme === "raporlar"} onClick={() => sekmeDegistir("raporlar")} className={`admin-tab ${sekme === "raporlar" ? "active" : ""}`}><Download size={15} />Raporlar</button>
      </div>

      {mesaj && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{mesaj}</span>
        </div>
      )}

      {hata && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {hata}
        </div>
      )}

      {/* 1. DERS / DERSLİK / DÖNEM */}
      {sekme === "ders-donem" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form ref={dersFormRef} onSubmit={handleDersEkle} className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-sm">
            <h2 className="font-bold text-slate-800 text-base">{duzenlenenDersId ? "Dersi Düzenle" : "Ders Ekle"}</h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Ders Kodu (Örn: YMH305)"
                value={dersForm.kod}
                onChange={(e) => setDersForm({ ...dersForm, kod: e.target.value })}
                className="border border-slate-300 rounded-lg px-3 py-2"
              />
              <input
                type="number"
                min="1"
                placeholder="Kontenjan"
                value={dersForm.kontenjan}
                onChange={(e) => setDersForm({ ...dersForm, kontenjan: e.target.value })}
                className="border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <input
              type="text"
              placeholder="Ders Adı"
              value={dersForm.ad}
              onChange={(e) => setDersForm({ ...dersForm, ad: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={dersForm.gun}
                onChange={(e) => setDersForm({ ...dersForm, gun: e.target.value })}
                className="border border-slate-300 rounded-lg px-2 py-2"
              >
                <option value="Pzt">Pzt</option>
                <option value="Sal">Sal</option>
                <option value="Çar">Çar</option>
                <option value="Per">Per</option>
                <option value="Cum">Cum</option>
              </select>
              <input
                type="text"
                value={dersForm.baslangic}
                onChange={(e) => setDersForm({ ...dersForm, baslangic: e.target.value })}
                className="border border-slate-300 rounded-lg px-2 py-2"
              />
              <input
                type="text"
                value={dersForm.bitis}
                onChange={(e) => setDersForm({ ...dersForm, bitis: e.target.value })}
                className="border border-slate-300 rounded-lg px-2 py-2"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={dersForm.akademisyenId} onChange={(e) => setDersForm({ ...dersForm, akademisyenId: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2">
                <option value="">Akademisyen seçin</option>
                {kullanicilar.filter((x) => x.rol === "Akademisyen" && x.aktif).map((x) => <option key={x.id} value={x.id}>{x.adSoyad}</option>)}
              </select>
              <select value={dersForm.derslik} onChange={(e) => setDersForm({ ...dersForm, derslik: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2">
                <option value="">Derslik seçin</option>
                {salonlar.map((x) => <option key={x.id} value={x.ad}>{x.ad} · {x.kapasite} kişi</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg font-medium cursor-pointer">
                {duzenlenenDersId ? "Değişiklikleri Kaydet" : "Dersi Kaydet"}
              </button>
              {duzenlenenDersId && <button type="button" onClick={() => { setDuzenlenenDersId(null); setDersForm({ kod: "", ad: "", akademisyenId: "", kontenjan: 35, gun: "Pzt", baslangic: "09:00", bitis: "11:00", derslik: "" }); }} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer"><X className="w-4 h-4" /> Vazgeç</button>}
            </div>
          </form>

          <form ref={derslikFormRef} onSubmit={handleDerslikEkle} className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-sky-600" />
              <h2 className="font-bold text-slate-800 text-base">{duzenlenenDerslikId ? "Dersliği Düzenle" : "Derslik Ekle"}</h2>
            </div>
            <input
              type="text"
              placeholder="Derslik Adı (Örn: D-101)"
              value={derslikForm.ad}
              onChange={(e) => setDerslikForm({ ...derslikForm, ad: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
            <input
              type="number"
              min="1"
              placeholder="Kapasite"
              value={derslikForm.kapasite}
              onChange={(e) => setDerslikForm({ ...derslikForm, kapasite: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg font-medium cursor-pointer">
                {duzenlenenDerslikId ? "Değişiklikleri Kaydet" : "Dersliği Kaydet"}
              </button>
              {duzenlenenDerslikId && <button type="button" onClick={() => { setDuzenlenenDerslikId(null); setDerslikForm({ ad: "", kapasite: 40 }); }} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer"><X className="w-4 h-4" /> Vazgeç</button>}
            </div>
          </form>

          <section className="lg:col-span-2 admin-courses-panel">
            <div className="admin-courses-heading">
              <div>
                <span className="admin-section-kicker">KATALOG YÖNETİMİ</span>
                <h2>Dersler ve kapasite</h2>
                <p>Ders programlarını, akademisyenleri ve kontenjan durumunu tek bakışta yönetin.</p>
              </div>
              <span className="admin-course-count">{filtreliDersler.length}<small> / {dersler.length} ders</small></span>
            </div>
            <div className="admin-course-insights" aria-label="Ders kataloğu özeti">
              <article><span className="admin-insight-icon"><BookOpen size={16} /></span><div><small>Aktif katalog</small><strong>{dersler.length} ders</strong></div></article>
              <article><span className="admin-insight-icon open"><Users size={16} /></span><div><small>Boş kontenjan</small><strong>{dersYonetimOzeti.bosYer} yer</strong></div></article>
              <article><span className="admin-insight-icon warning"><AlertTriangle size={16} /></span><div><small>Dolmak üzere</small><strong>{dersYonetimOzeti.dolmakUzere} ders</strong></div></article>
              <article className="admin-overall-fill"><div><small>Genel doluluk</small><strong>%{dersYonetimOzeti.doluluk}</strong></div><span>{dersYonetimOzeti.toplamKapasite} toplam kapasite</span></article>
            </div>
            {dersler.length > 0 && <div className="admin-course-toolbar">
              <label className="course-search"><Search size={16} /><input value={dersArama} onChange={(e) => setDersArama(e.target.value)} placeholder="Ders kodu, adı veya akademisyen ara" aria-label="Dersleri ara" /></label>
              <select value={kontenjanFiltresi} onChange={(e) => setKontenjanFiltresi(e.target.value)} aria-label="Kontenjan doluluğuna göre filtrele">
                <option value="hepsi">Tüm dersler</option>
                <option value="yer-var">Yer bulunanlar</option>
                <option value="dolmak-uzere">%80 ve üzeri dolu</option>
                <option value="dolu">Kontenjanı dolanlar</option>
              </select>
            </div>}
            {dersler.length === 0 ? <div className="admin-course-empty"><BookOpen size={25} /><strong>Katalog henüz boş</strong><span>İlk dersi ekleyerek dönem planınızı oluşturmaya başlayın.</span></div> : filtreliDersler.length === 0 ? <div className="admin-course-empty"><Search size={24} /><strong>Sonuç bulunamadı</strong><span>Arama kelimesini veya kontenjan filtresini değiştirebilirsiniz.</span><button type="button" onClick={() => { setDersArama(""); setKontenjanFiltresi("hepsi"); }}>Filtreleri temizle</button></div> : <div className="admin-course-grid">
              {filtreliDersler.map((course) => {
                const slot = course.saatler?.[0];
                const capacity = Number(course.kontenjan) || 0;
                const enrollment = Number(course.kayitliSayisi) || 0;
                const seatsLeft = Math.max(0, capacity - enrollment);
                const fillRate = capacity > 0 ? Math.min(100, Math.round(enrollment / capacity * 100)) : 0;
                const status = enrollment >= capacity
                  ? { label: "Kontenjan dolu", tone: "full" }
                  : fillRate >= 80
                    ? { label: "Son yerler", tone: "warning" }
                    : { label: "Kayıt açık", tone: "open" };
                return <article className="admin-course-card" key={course.id}>
                  <div className="admin-course-card-top">
                    <span className="admin-course-mark"><BookOpen size={17} /></span>
                    <span className={`admin-course-status ${status.tone}`}><i />{status.label}</span>
                  </div>
                  <div className="admin-course-title">
                    <span>{course.kod}</span>
                    <h3>{course.ad}</h3>
                  </div>
                  <div className="admin-course-details">
                    <div><small>AKADEMİSYEN</small><strong><Users size={13} />{course.akademisyen}</strong></div>
                    <div><small>DERS PROGRAMI</small><strong><CalendarDays size={13} />{slot ? `${slot.gun} · ${slot.baslangic}–${slot.bitis}` : "Tanımlanmamış"}</strong></div>
                    <div><small>DERSLİK</small><strong><Building2 size={13} />{slot?.derslik || "Atanmamış"}</strong></div>
                  </div>
                  <div className="admin-course-capacity">
                    <div><span>Kontenjan kullanımı</span><strong>{enrollment}<small> / {capacity}</small></strong></div>
                    <div className="admin-capacity-track" role="progressbar" aria-label={`${course.kod} kontenjan doluluğu`} aria-valuenow={fillRate} aria-valuemin={0} aria-valuemax={100}><span className={fillRate >= 80 ? "warning" : ""} style={{ width: `${fillRate}%` }} /></div>
                    <div className="admin-course-capacity-foot"><span>%{fillRate} dolu</span><span>{seatsLeft} boş yer</span></div>
                  </div>
                  <div className="admin-course-actions">
                    <button type="button" className="admin-course-manage" onClick={() => handleDersDuzenle(course)} aria-label={`${course.kod} ders programını düzenle`}><Pencil size={14} />Programı düzenle</button>
                    <button type="button" className="admin-course-delete" onClick={() => setSilinecekDers(course)} aria-label={`${course.kod} dersini sil`}><Trash2 size={15} /><span>Sil</span></button>
                  </div>
                </article>;
              })}
            </div>}
          </section>

          <section className="lg:col-span-2 admin-rooms-panel">
            <div className="admin-rooms-heading"><div><span className="admin-section-kicker">KAMPÜS ALANLARI</span><h2>Derslikler ve kullanım</h2><p>Derslik kapasitesini ve o alanda planlanmış dersleri izleyin.</p></div><span className="admin-course-count">{salonlar.length}<small>derslik</small></span></div>
            {salonlar.length === 0 ? <div className="admin-course-empty"><Building2 size={25} /><strong>Henüz derslik tanımlanmamış</strong><span>Yeni bir derslik ekleyerek ders programlarını oluşturmaya başlayın.</span></div> : <div className="admin-room-grid">
              {salonlar.map((room) => {
                const roomCourses = dersler.filter((course) => course.saatler?.some((slot) => slot.derslik === room.ad));
                const peakEnrollment = roomCourses.reduce((peak, course) => Math.max(peak, Number(course.kayitliSayisi) || 0), 0);
                const peakRate = room.kapasite > 0 ? Math.min(100, Math.round(peakEnrollment / room.kapasite * 100)) : 0;
                return <article className="admin-room-card" key={room.id}>
                  <div className="admin-room-card-head"><span className="admin-room-mark"><Building2 size={17} /></span><span className={`admin-room-state ${roomCourses.length ? "assigned" : ""}`}><i />{roomCourses.length ? `${roomCourses.length} ders atanmış` : "Program boş"}</span></div>
                  <h3>{room.ad}</h3>
                  <div className="admin-room-capacity"><span>Fiziksel kapasite</span><strong>{room.kapasite}<small> kişi</small></strong></div>
                  <div className="admin-room-peak">
                    <div><span>En kalabalık mevcut ders</span><strong>{peakEnrollment}/{room.kapasite}</strong></div>
                    <div className="admin-capacity-track" role="progressbar" aria-label={`${room.ad} en yoğun ders kullanımı`} aria-valuenow={peakRate} aria-valuemin={0} aria-valuemax={100}><span className={peakRate >= 80 ? "warning" : ""} style={{ width: `${peakRate}%` }} /></div>
                  </div>
                  <div className="admin-room-courses"><small>BU DERSLİKTE</small><span>{roomCourses.length ? roomCourses.map((course) => course.kod).join(" · ") : "Henüz ders programlanmamış"}</span></div>
                  <div className="admin-room-actions">
                    <button type="button" onClick={() => handleDerslikDuzenle(room)} aria-label={`${room.ad} derslik bilgilerini düzenle`}><Pencil size={13} />Kapasiteyi düzenle</button>
                    <button type="button" onClick={() => handleDerslikSil(room)} aria-label={`${room.ad} dersliğini sil`}><Trash2 size={14} /><span>Sil</span></button>
                  </div>
                </article>;
              })}
            </div>}
          </section>

          <form onSubmit={handleDonemKaydet} className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <CalendarRange className="w-5 h-5 text-sky-600" />
              <h2 className="font-bold text-slate-800 text-base">Dönem, Seçim Penceresi ve Sınav Oturumları</h2>
            </div>
            <div className="admin-term-grid">
              <label>Dönem adı<input type="text" required value={donemForm.ad} onChange={(e) => setDonemForm({ ...donemForm, ad: e.target.value })} /></label>
              <label>Ders seçimi başlangıcı<input type="date" required value={donemForm.secimBaslangic} onChange={(e) => setDonemForm({ ...donemForm, secimBaslangic: e.target.value })} /></label>
              <label>Ders seçimi bitişi<input type="date" required value={donemForm.secimBitis} onChange={(e) => setDonemForm({ ...donemForm, secimBitis: e.target.value })} /></label>
              <label>Sınav dönemi başlangıcı<input type="date" required value={donemForm.sinavBaslangic} onChange={(e) => setDonemForm({ ...donemForm, sinavBaslangic: e.target.value })} /></label>
              <label>Sınav dönemi bitişi<input type="date" required value={donemForm.sinavBitis} onChange={(e) => setDonemForm({ ...donemForm, sinavBitis: e.target.value })} /></label>
              <label>Sınav süresi (dakika)<input type="number" min="30" max="240" required value={donemForm.sinavSuresiDakika} onChange={(e) => setDonemForm({ ...donemForm, sinavSuresiDakika: e.target.value })} /></label>
              <label className="admin-term-sessions">Günlük sınav oturumları<span className="admin-field-hint">Örnek biçim: 09:00-12:00;13:00-16:00</span><input type="text" required value={donemForm.oturumlar} onChange={(e) => setDonemForm({ ...donemForm, oturumlar: e.target.value })} /></label>
            </div>
            <button type="submit" className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg font-medium cursor-pointer">
              Dönem Ayarlarını Kaydet
            </button>
          </form>
          <section className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-slate-800">Hesap rolleri ve erişim</h2><p className="text-xs text-slate-500 mt-1">Hesapları arayın, sıralayın ve erişim durumlarını yönetin.</p></div><span className="course-state">{filtreliKullanicilar.length} / {kullanicilar.length} hesap</span></div>
            {parolaSifirlamaPaneliAcik && <form onSubmit={handleParolalariEsitle} className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 md:grid-cols-3">
              <p className="text-xs text-amber-950 md:col-span-3">Etkin tüm öğrenci ({kullanicilar.filter((account) => account.rol === "Ogrenci" && account.aktif).length}) ve akademisyen ({kullanicilar.filter((account) => account.rol === "Akademisyen" && account.aktif).length}) hesapları etkilenir; kurumsal e-posta kullanan hesaplar da dahildir. Yeni parolaları aşağıya girip işlemi onaylayın.</p>
              <label className="text-xs font-medium text-slate-700">Öğrenci parolası<input required type="password" autoComplete="new-password" minLength={8} maxLength={128} value={parolaSifirlamaForm.studentPassword} onChange={(event) => setParolaSifirlamaForm({ ...parolaSifirlamaForm, studentPassword: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <label className="text-xs font-medium text-slate-700">Akademisyen parolası<input required type="password" autoComplete="new-password" minLength={8} maxLength={128} value={parolaSifirlamaForm.lecturerPassword} onChange={(event) => setParolaSifirlamaForm({ ...parolaSifirlamaForm, lecturerPassword: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <div className="flex items-end"><button type="submit" disabled={parolaSifirlaniyor} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60">{parolaSifirlaniyor ? "Güncelleniyor..." : "Tüm etkin parolaları güncelle"}</button></div>
            </form>}
            <form onSubmit={handleKullaniciEkle} className="grid gap-3 rounded-lg bg-slate-50 p-3 md:grid-cols-3">
              <label className="text-xs font-medium text-slate-600">Ad soyad<input required maxLength={120} value={kullaniciForm.adSoyad} onChange={(e) => setKullaniciForm({ ...kullaniciForm, adSoyad: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <label className="text-xs font-medium text-slate-600">E-posta<input required type="email" autoComplete="email" value={kullaniciForm.email} onChange={(e) => setKullaniciForm({ ...kullaniciForm, email: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <label className="text-xs font-medium text-slate-600">Rol<select value={kullaniciForm.rol} onChange={(e) => setKullaniciForm({ ...kullaniciForm, rol: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="Akademisyen">Akademisyen</option><option value="Ogrenci">Öğrenci</option><option value="Test">Test kullanıcısı</option></select></label>
              <label className="text-xs font-medium text-slate-600">Geçici şifre<input required type="password" autoComplete="new-password" minLength={8} maxLength={128} value={kullaniciForm.password} onChange={(e) => setKullaniciForm({ ...kullaniciForm, password: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /><span className="mt-1 block font-normal">8-128 karakter; harf ve rakam içermeli.</span></label>
              {kullaniciForm.rol === "Ogrenci" && <label className="text-xs font-medium text-slate-600">Öğrenci numarası<input value={kullaniciForm.ogrenciNo} onChange={(e) => setKullaniciForm({ ...kullaniciForm, ogrenciNo: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>}
              <div className="flex items-end"><button type="submit" disabled={kullaniciKaydediliyor} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60">{kullaniciKaydediliyor ? "Kaydediliyor..." : "Hesap oluştur"}</button></div>
            </form>
            <div className="admin-user-toolbar">
              <label className="course-search"><Search size={16} /><input value={kullaniciArama} onChange={(e) => setKullaniciArama(e.target.value)} placeholder="Ad, e-posta veya öğrenci numarası ara" aria-label="Kullanıcıları ara" /></label>
              <select value={rolFiltresi} onChange={(e) => setRolFiltresi(e.target.value)} aria-label="Role göre filtrele"><option value="hepsi">Tüm roller</option><option value="Ogrenci">Öğrenciler</option><option value="Akademisyen">Akademisyenler</option><option value="Admin">Yöneticiler</option><option value="Test">Test kullanıcıları</option></select>
              <select value={durumFiltresi} onChange={(e) => setDurumFiltresi(e.target.value)} aria-label="Duruma göre filtrele"><option value="hepsi">Tüm durumlar</option><option value="etkin">Etkin hesaplar</option><option value="pasif">Devre dışı</option></select>
              <select value={kullaniciSiralamasi} onChange={(e) => setKullaniciSiralamasi(e.target.value)} aria-label="Hesap sıralaması"><option value="ad-asc">Ad (A–Z)</option><option value="ad-desc">Ad (Z–A)</option><option value="rol">Role göre</option><option value="manuel">Manuel (sürükle)</option></select>
            </div>
            {kullaniciSiralamasi === "manuel" && <p className="admin-user-sort-hint">Hesapları tutamaçtan fareyle sürükleyip istediğiniz sıraya bırakın. Sıralama bu tarayıcıda saklanır.</p>}
            <div className="divide-y divide-slate-100">
              {filtreliKullanicilar.map((account) => <div
                key={account.id}
                className={`admin-user-row ${suruklenenKullaniciId === account.id ? "is-dragging" : ""}`}
                onDragOver={(event) => { if (kullaniciSiralamasi === "manuel") { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }}
                onDrop={(event) => {
                  if (kullaniciSiralamasi !== "manuel") return;
                  event.preventDefault();
                  const draggedId = event.dataTransfer.getData("text/plain");
                  if (draggedId) handleKullaniciSirala(draggedId, account.id);
                  setSuruklenenKullaniciId(null);
                }}
              >
                {kullaniciSiralamasi === "manuel" && <button
                  type="button"
                  draggable
                  className="admin-user-drag-handle"
                  title="Hesabı sürükleyerek sırala"
                  aria-label={`${account.adSoyad} hesabını sürükleyerek sırala`}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", String(account.id));
                    setSuruklenenKullaniciId(account.id);
                  }}
                  onDragEnd={() => setSuruklenenKullaniciId(null)}
                ><GripVertical size={17} /></button>}
                <div className="admin-user-info"><b>{account.adSoyad}</b><span>{account.email}{account.ogrenciNo ? ` · ${account.ogrenciNo}` : ""}</span></div>
                <div className="flex items-center gap-2">
                  <span className={`course-state ${account.aktif ? "enrolled" : "warning"}`}>{account.aktif ? "Etkin" : "Pasif"}</span>
                  <select value={account.rol} onChange={(e) => handleRolDegistir(account, e.target.value)} disabled={account.id === user?.id} className="rounded border border-slate-300 px-2 py-1" aria-label={`${account.adSoyad} rolü`}>
                    <option value="Ogrenci">Öğrenci</option><option value="Akademisyen">Akademisyen</option><option value="Admin">Yönetici</option><option value="Test">Test kullanıcısı</option>
                  </select>
                  <button type="button" disabled={account.id === user?.id} onClick={() => handleRolDegistir(account, account.rol, !account.aktif)} className="admin-user-toggle">{account.aktif ? "Devre dışı bırak" : "Etkinleştir"}</button>
                  <button type="button" disabled={account.id === user?.id} onClick={() => handleKullaniciSil(account)} aria-label={`${account.adSoyad} hesabını sil`} className="admin-user-toggle"><Trash2 size={14} /> Sil</button>
                </div>
              </div>)}
              {filtreliKullanicilar.length === 0 && <div className="empty-state"><Users size={22} /><strong>Eşleşen hesap bulunamadı</strong><span>Arama veya filtre ölçütlerini değiştirebilirsiniz.</span><button className="course-filter active" type="button" onClick={() => { setKullaniciArama(""); setRolFiltresi("hepsi"); setDurumFiltresi("hepsi"); }}>Filtreleri temizle</button></div>}
            </div>
          </section>
        </div>
      )}

      {/* 2. EXCEL / CSV YÜKLEME */}
      {sekme === "veri-yukle" && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4 text-sm">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-sky-600" />
            <h2 className="font-bold text-slate-800 text-base">Öğrenci / Ders / Kayıt Listesi Yükle (.xlsx / .csv)</h2>
          </div>

          <form onSubmit={handleDosyaYukle} className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={handleDosyaSec}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Dosyayı Yükle ve Doğrula</span>
            </button>
            <a href="/demo-student-import.csv" download className="text-xs font-semibold text-sky-700 underline underline-offset-2">Örnek CSV indir (1 geçerli, 1 hatalı satır)</a>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Toplam Satır</div>
              <div className="text-lg font-bold text-slate-800">{yuklemeOzeti.toplam}</div>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-emerald-700">Eklenen</div>
              <div className="text-lg font-bold text-emerald-800">{yuklemeOzeti.eklenen}</div>
            </div>
            <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
              <div className="text-xs text-sky-700">Güncellenen</div>
              <div className="text-lg font-bold text-sky-800">{yuklemeOzeti.guncellenen}</div>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
              <div className="text-xs text-amber-800">Atlanan</div>
              <div className="text-lg font-bold text-amber-900">{yuklemeOzeti.atlanan}</div>
            </div>
          </div>

          {yuklemeOzeti.hatalar?.length > 0 && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
              <div className="font-semibold mb-1">Hatalı Satır Raporu:</div>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                {yuklemeOzeti.hatalar.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 3. SINAV PLANI */}
      {sekme === "sinav-plani" && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-sky-600" />
              <h2 className="font-bold text-slate-800 text-base">Sınav Takvimi ve Salon/Sıra Yerleştirme</h2>
              <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800">
                Durum: {planDurumu}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handlePlanUret}
                className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Takvim Üret</span>
              </button>
              <button
                type="button"
                onClick={handlePlanYayinla}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium cursor-pointer"
              >
                Planı Yayınla
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3">Ders</th>
                  <th className="py-2.5 px-3">Oturum (Elle Düzenlenebilir)</th>
                  <th className="py-2.5 px-3">Salon</th>
                  <th className="py-2.5 px-3">Akademisyen tercihi</th>
                  <th className="py-2.5 px-3">Öğrenci Sayısı</th>
                  <th className="py-2.5 px-3">Durum</th>
                </tr>
              </thead>
              <tbody>
                {sinavPlani.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100">
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {s.dersKod} - {s.dersAd}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={s.oturum}
                        disabled={s.durum !== "Taslak"}
                        onChange={(e) => setSinavPlani((prev) => prev.map((item) => item.id === s.id ? { ...item, oturum: e.target.value } : item))}
                        onBlur={() => handleOturumKaydet(s)}
                        className="border border-slate-300 rounded px-2.5 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{s.salon}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      {s.lecturerPreference ? (
                        <div className="grid gap-1">
                          {s.lecturerPreference.days.length > 0 && <span>Gün: {s.lecturerPreference.days.join(", ")}</span>}
                          {s.lecturerPreference.sessions.length > 0 && <span>Oturum: {s.lecturerPreference.sessions.join(", ")}</span>}
                          {s.lecturerPreference.note && <span>Not: {s.lecturerPreference.note}</span>}
                          {s.lecturerPreference.matched === null
                            ? <span className="text-slate-400">Yapılandırılmış zaman tercihi yok</span>
                            : s.lecturerPreference.matched
                              ? <span className="font-semibold text-emerald-700">Öncelikli tercihle eşleşti</span>
                              : <span className="font-semibold text-amber-700">Çakışma nedeniyle alternatif saat</span>}
                        </div>
                      ) : <span className="text-slate-400">Tercih yok</span>}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{s.ogrenciSayisi}</td>
                    <td className="py-2.5 px-3"><span className={`course-state ${s.durum === "Yayında" ? "enrolled" : "warning"}`}>{s.durum}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {yerlesemeyenler.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              Yerleştirilemeyen kayıtlar: {yerlesemeyenler.join(", ")}
            </div>
          )}
        </div>
      )}

      {/* 4. RAPORLAR */}
      {sekme === "raporlar" && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-800 text-base">Salon Doluluk ve Çakışma Raporları</h2>
            <button
              type="button"
              onClick={handleCsvIndir}
              className="bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>CSV Dışa Aktar</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <article className="rounded-lg border border-sky-200 bg-sky-50 p-3"><div className="text-xs text-sky-800">Ağırlıklı salon doluluğu</div><strong className="mt-1 block text-xl text-sky-950">%{raporOzeti.doluluk}</strong><small className="text-xs text-sky-700">En yüksek eşzamanlı kullanım / toplam kapasite</small></article>
              <article className="rounded-lg border border-amber-200 bg-amber-50 p-3"><div className="text-xs text-amber-800">Çakışan derslik oranı</div><strong className="mt-1 block text-xl text-amber-950">%{raporOzeti.cakismaYuzdesi}</strong><small className="text-xs text-amber-700">{raporOzeti.cakisanDerslik} / {raporlar.length} derslik · {raporOzeti.cakismaSayisi} çakışma</small></article>
              <article className="rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="text-xs text-slate-600">Raporlanan derslik</div><strong className="mt-1 block text-xl text-slate-900">{raporlar.length}</strong><small className="text-xs text-slate-600">Gerçek sınav yerleşimlerinden hesaplanır</small></article>
            </div>
            {raporlar.map((r) => (
              <div key={r.salon} className="border border-slate-200 rounded-lg p-3">
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>
                    {r.salon} ({r.kullanilan}/{r.kapasite} kapasite)
                  </span>
                  <span>
                    Doluluk: %{r.dolulukYuzde} | Çakışma: {r.cakismaSayisi} (%{r.cakismaYuzde || 0})
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-sky-600 h-full rounded-full"
                    style={{ width: `${Math.min(100, r.dolulukYuzde)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {silinecekDers && (
        <div className="admin-modal-backdrop">
          <section className="admin-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="course-delete-title" aria-describedby="course-delete-description">
            <div className="admin-confirm-icon"><Trash2 size={20} /></div>
            <button type="button" className="admin-confirm-close" onClick={() => setSilinecekDers(null)} aria-label="Silme penceresini kapat" disabled={dersSiliniyor}><X size={17} /></button>
            <span className="admin-confirm-eyebrow">KATALOG İŞLEMİ</span>
            <h2 id="course-delete-title">Dersi katalogdan kaldır?</h2>
            <p id="course-delete-description">Bu işlem geri alınamaz. Dersin mevcut kayıtları ve sınav planı etkilenebilir.</p>
            <div className="admin-confirm-course">
              <span>{silinecekDers.kod}</span>
              <strong>{silinecekDers.ad}</strong>
              <small>{silinecekDers.akademisyen} · {silinecekDers.kayitliSayisi} kayıtlı öğrenci</small>
            </div>
            {silinecekDers.kayitliSayisi > 0 && <div className="admin-confirm-warning"><ShieldCheck size={15} />{silinecekDers.kayitliSayisi} öğrencinin bu ders kaydı silinecek. Devam etmeden önce doğru dersi seçtiğinizi kontrol edin.</div>}
            <div className="admin-confirm-actions">
              <button type="button" onClick={() => setSilinecekDers(null)} disabled={dersSiliniyor}>Vazgeç</button>
              <button type="button" onClick={handleDersSil} disabled={dersSiliniyor}><Trash2 size={14} />{dersSiliniyor ? "Ders siliniyor…" : "Dersi kalıcı sil"}</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}


