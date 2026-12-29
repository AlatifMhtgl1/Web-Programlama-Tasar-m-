import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowDownToLine, ArrowRight, BookOpen, CalendarDays, CheckCircle2, Heart,
  Clock3, GraduationCap, Printer, Search, Users, XCircle,
} from "lucide-react";
import http from "../api/http";

const GUNLER = ["Pzt", "Sal", "Çar", "Per", "Cum"];
const FILTERS = [
  { id: "tum", label: "Tüm dersler" },
  { id: "kayitli", label: "Kayıtlılarım" },
  { id: "uygun", label: "Uygun dersler" },
  { id: "cakisma", label: "Çakışanlar" },
  { id: "favoriler", label: "Favorilerim" },
];

function saatDakikaya(value) {
  const [hour, minute] = (value || "0:0").split(":").map(Number);
  return hour * 60 + minute;
}

function slotsOverlap(first, second) {
  const normalizeDay = (day) => String(day || "").toLocaleLowerCase("tr-TR").replaceAll("c", "ç");
  if (normalizeDay(first.gun) !== normalizeDay(second.gun)) return false;
  return saatDakikaya(first.baslangic) < saatDakikaya(second.bitis) && saatDakikaya(second.baslangic) < saatDakikaya(first.bitis);
}

function normalizeSearch(value) {
  return String(value || "").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ı", "i").replaceAll("ş", "s").replaceAll("ğ", "g").replaceAll("ü", "u").replaceAll("ö", "o").replaceAll("ç", "c");
}

export default function StudentPage({ user }) {
  const accountKey = String(user?.id ?? user?.email ?? "student").toLocaleLowerCase("tr-TR");
  const favoriteStorageKey = `kampusakisi:favorites:${accountKey}`;
  const planStorageKey = `kampusakisi:course-plan:${accountKey}`;
  const [dersler, setDersler] = useState([]);
  const [arama, setArama] = useState("");
  const [filtre, setFiltre] = useState("tum");
  const [yukleniyor, setYukleniyor] = useState(true);
  const [islemId, setIslemId] = useState(null);
  const [mesaj, setMesaj] = useState(null);
  const [kayitAcikMi, setKayitAcikMi] = useState(true);
  const [donemBilgisi, setDonemBilgisi] = useState("2026-2027 Güz Dönemi");
  const [favoriteIds, setFavoriteIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteStorageKey) || "[]");
      return new Set(Array.isArray(saved) ? saved.filter(Number.isInteger) : []);
    } catch (error) {
      console.error("Ders favorileri okunamadı.", error);
      return new Set();
    }
  });
  const [plannedIds, setPlannedIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(planStorageKey) || "[]");
      return new Set(Array.isArray(saved) ? saved.filter(Number.isInteger) : []);
    } catch (error) {
      console.error("Ders planı okunamadı.", error);
      return new Set();
    }
  });

  const dersleriYukle = useCallback(async (showLoading = true) => {
    if (showLoading) setYukleniyor(true);
    try {
      const { data } = await http.get("/courses");
      setDersler(Array.isArray(data) ? data : data?.courses || []);
      if (typeof data?.enrollmentOpen === "boolean") setKayitAcikMi(data.enrollmentOpen);
      if (data?.termInfo) setDonemBilgisi(data.termInfo);
    } catch {
      if (showLoading) setDersler([]);
      setMesaj({ tip: "hata", metin: "Dersler alınamadı. Sunucu bağlantısını kontrol edin." });
    } finally {
      setYukleniyor(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => dersleriYukle(true));
  }, [dersleriYukle]);

  useEffect(() => {
    const readIds = (key) => {
      try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return new Set(Array.isArray(value) ? value.filter(Number.isInteger) : []); }
      catch { return new Set(); }
    };
    const onStorage = (event) => {
      if (event.key === favoriteStorageKey) setFavoriteIds(readIds(favoriteStorageKey));
      if (event.key === planStorageKey) setPlannedIds(readIds(planStorageKey));
    };
    const onFocus = () => { void dersleriYukle(false); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("focus", onFocus); };
  }, [favoriteStorageKey, planStorageKey, dersleriYukle]);

  const kayitliDersler = useMemo(() => dersler.filter((course) => course.kayitliMi), [dersler]);
  const plannedCourses = useMemo(
    () => dersler.filter((course) => !course.kayitliMi && plannedIds.has(course.id)),
    [dersler, plannedIds],
  );
  const planCourses = useMemo(() => [...kayitliDersler, ...plannedCourses], [kayitliDersler, plannedCourses]);
  const planSummary = useMemo(() => {
    const daySlots = Object.fromEntries(GUNLER.map((day) => [day, []]));
    let totalMinutes = 0;
    const conflicts = [];

    for (const course of planCourses) {
      for (const slot of course.saatler || []) {
        const start = saatDakikaya(slot.baslangic);
        const end = saatDakikaya(slot.bitis);
        totalMinutes += Math.max(0, end - start);
        if (daySlots[slot.gun]) daySlots[slot.gun].push({ ...slot, course });
      }
    }

    for (const day of GUNLER) {
      const blocks = daySlots[day];
      for (let firstIndex = 0; firstIndex < blocks.length; firstIndex += 1) {
        for (let secondIndex = firstIndex + 1; secondIndex < blocks.length; secondIndex += 1) {
          const first = blocks[firstIndex];
          const second = blocks[secondIndex];
          if (first.course.id !== second.course.id && slotsOverlap(first, second)) {
            conflicts.push(`${first.course.kod} ve ${second.course.kod} · ${day} ${first.baslangic}–${first.bitis}`);
          }
        }
      }
    }

    return {
      weeklyHours: (totalMinutes / 60).toLocaleString("tr-TR", { maximumFractionDigits: 1 }),
      freeDays: GUNLER.filter((day) => daySlots[day].length === 0).length,
      conflicts,
    };
  }, [planCourses]);
  const cakismaHaritasi = useMemo(() => {
    const map = {};
    for (const course of dersler) {
      if (course.kayitliMi) continue;
      for (const selected of kayitliDersler) {
        const collision = (course.saatler || []).flatMap((slot) => (selected.saatler || []).map((chosen) => ({ slot, chosen })))
          .find(({ slot, chosen }) => slotsOverlap(slot, chosen));
        if (collision) {
          map[course.id] = `${selected.kod} ile ${collision.chosen.gun} ${collision.chosen.baslangic}–${collision.chosen.bitis} saatlerinde çakışıyor`;
          break;
        }
      }
    }
    return map;
  }, [dersler, kayitliDersler]);

  const uygunDersSayisi = kayitAcikMi
    ? dersler.filter((course) => !course.kayitliMi && !cakismaHaritasi[course.id] && course.kayitliSayisi < course.kontenjan).length
    : 0;
  const haftalikDersSayisi = kayitliDersler.reduce((count, course) => count + (course.saatler || []).length, 0);
  const bosKoltuk = dersler.reduce((count, course) => count + Math.max(0, course.kontenjan - course.kayitliSayisi), 0);
  const visibleCourses = useMemo(() => {
    const query = normalizeSearch(arama.trim());
    return dersler.filter((course) => {
      const matchesSearch = !query || [course.kod, course.ad, course.akademisyen].some((value) => normalizeSearch(value).includes(query));
      const full = course.kayitliSayisi >= course.kontenjan;
      const matchesFilter = filtre === "tum" ||
        (filtre === "kayitli" && course.kayitliMi) ||
        (filtre === "uygun" && !course.kayitliMi && !full && !cakismaHaritasi[course.id] && kayitAcikMi) ||
        (filtre === "cakisma" && Boolean(cakismaHaritasi[course.id])) ||
        (filtre === "favoriler" && favoriteIds.has(course.id));
      return matchesSearch && matchesFilter;
    });
  }, [dersler, arama, filtre, cakismaHaritasi, kayitAcikMi, favoriteIds]);

  const toggleFavorite = (courseId) => {
    const validIds = new Set(dersler.map((course) => course.id));
    const next = new Set([...favoriteIds].filter((id) => validIds.has(id)));
    if (next.has(courseId)) next.delete(courseId);
    else next.add(courseId);
    try {
      localStorage.setItem(favoriteStorageKey, JSON.stringify([...next]));
    } catch (error) {
      console.error("Ders favorileri kaydedilemedi.", error);
      setMesaj({ tip: "hata", metin: "Favoriler tarayıcıya kaydedilemedi." });
      return;
    }
    setFavoriteIds(next);
    setMesaj(null);
  };

  const togglePlannedCourse = (course) => {
    if (course.kayitliMi) return;
    const removing = plannedIds.has(course.id);
    if (!removing && course.kayitliSayisi >= course.kontenjan) return;
    const validIds = new Set(dersler.map((item) => item.id));
    const next = new Set([...plannedIds].filter((id) => validIds.has(id)));
    if (removing) next.delete(course.id);
    else next.add(course.id);
    try {
      localStorage.setItem(planStorageKey, JSON.stringify([...next]));
    } catch (error) {
      console.error("Ders planı kaydedilemedi.", error);
      setMesaj({ tip: "hata", metin: "Taslak plan tarayıcıya kaydedilemedi." });
      return;
    }
    setPlannedIds(next);
    setMesaj(null);
  };

  const clearPlannedCourses = () => {
    try {
      localStorage.setItem(planStorageKey, "[]");
    } catch (error) {
      console.error("Ders planı temizlenemedi.", error);
      setMesaj({ tip: "hata", metin: "Taslak plan temizlenemedi." });
      return;
    }
    setPlannedIds(new Set());
    setMesaj({ tip: "ok", metin: "Taslak ders planın temizlendi." });
  };

  const pngIndir = () => {
    if (!kayitliDersler.length) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1500;
    canvas.height = 950;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#f5f8fc";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#142b4a";
    context.font = "bold 36px Arial";
    context.fillText("Haftalık ders programım", 60, 72);
    context.fillStyle = "#64748b";
    context.font = "18px Arial";
    context.fillText(donemBilgisi, 60, 108);
    const width = 268;
    const gap = 14;
    GUNLER.forEach((day, index) => {
      const x = 60 + index * (width + gap);
      context.fillStyle = "#e8f2fb";
      context.fillRect(x, 150, width, 52);
      context.fillStyle = "#17385e";
      context.font = "bold 19px Arial";
      context.fillText(day, x + 16, 183);
      const blocks = kayitliDersler.flatMap((course) => (course.saatler || []).filter((slot) => slot.gun === day).map((slot) => ({ ...slot, kod: course.kod, ad: course.ad })));
      blocks.sort((a, b) => a.baslangic.localeCompare(b.baslangic));
      blocks.forEach((block, blockIndex) => {
        const y = 218 + blockIndex * 132;
        context.fillStyle = "#fff";
        context.fillRect(x, y, width, 116);
        context.strokeStyle = "#b9ddf5";
        context.strokeRect(x, y, width, 116);
        context.fillStyle = "#1682bd";
        context.font = "bold 17px Arial";
        context.fillText(`${block.baslangic} – ${block.bitis}`, x + 14, y + 28);
        context.fillStyle = "#1e293b";
        context.font = "bold 15px Arial";
        const title = `${block.kod} · ${block.ad}`;
        const words = title.split(/\s+/);
        const lines = [];
        let line = "";
        for (const word of words) {
          const candidate = line ? `${line} ${word}` : word;
          if (context.measureText(candidate).width > width - 28 && line) { lines.push(line); line = word; }
          else line = candidate;
        }
        if (line) lines.push(line);
        const visibleTitleLines = lines.slice(0, 2);
        visibleTitleLines.forEach((titleLine, lineIndex) => context.fillText(titleLine, x + 14, y + 56 + lineIndex * 17, width - 28));
        context.fillStyle = "#64748b";
        context.font = "14px Arial";
        context.fillText(`Derslik: ${block.derslik}`, x + 14, visibleTitleLines.length > 1 ? y + 104 : y + 88);
      });
    });
    const link = document.createElement("a");
    link.download = "haftalik-ders-programi.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleKayitDegistir = async (course) => {
    setMesaj(null);
    if (course.kayitliMi && !window.confirm(`${course.kod} dersinden çıkmak istiyor musun?`)) return;
    if (!kayitAcikMi && !course.kayitliMi) {
      setMesaj({ tip: "hata", metin: `Ders seçim penceresi şu an kapalı (${donemBilgisi}).` });
      return;
    }
    if (!course.kayitliMi && cakismaHaritasi[course.id]) {
      setMesaj({ tip: "hata", metin: `Kayıt engellendi: ${cakismaHaritasi[course.id]}.` });
      return;
    }
    if (!course.kayitliMi && course.kayitliSayisi >= course.kontenjan) {
      setMesaj({ tip: "hata", metin: `Kayıt engellendi: ${course.kod} dersinin kontenjanı dolu.` });
      return;
    }
    setIslemId(course.id);
    try {
      if (course.kayitliMi) {
        await http.delete(`/enrollments/${course.id}`);
        setMesaj({ tip: "ok", metin: `${course.kod} dersi programından çıkarıldı.` });
      } else {
        await http.post("/enrollments", { courseId: course.id });
        setMesaj({ tip: "ok", metin: `${course.kod} dersine kaydın tamamlandı.` });
        if (plannedIds.has(course.id)) {
          const next = new Set(plannedIds);
          next.delete(course.id);
          setPlannedIds(next);
          try {
            localStorage.setItem(planStorageKey, JSON.stringify([...next]));
          } catch (storageError) {
            console.error("Kayıt sonrası ders taslağı güncellenemedi.", storageError);
            setMesaj({ tip: "hata", metin: `${course.kod} kaydın tamamlandı; ancak yerel taslak güncellenemedi.` });
          }
        }
      }
      await dersleriYukle(false);
    } catch (error) {
      setMesaj({ tip: "hata", metin: error.response?.data?.message || "Kayıt sunucuya iletilemedi. Bağlantıyı kontrol edin." });
      await dersleriYukle(false);
    } finally {
      setIslemId(null);
    }
  };

  const displayName = user?.adSoyad?.trim() || "Öğrenci";

  return (
    <main className="dashboard-page student-dashboard">
      <header className="dashboard-hero student-hero">
        <div className="dashboard-hero-copy">
          <div className="dashboard-eyebrow">ÖĞRENCİ YAŞAM MERKEZİ</div>
          <h1>Merhaba, {displayName}.<br />Dönem planın hazır.</h1>
          <p>Derslerini seç, haftalık akışını dengele ve sınav takvimini tek yerden takip et.</p>
        </div>
        <aside className="dashboard-hero-side">
          <small>{donemBilgisi}</small>
          <strong>{kayitAcikMi ? "Ders seçimi açık" : "Ders seçimi kapalı"}</strong>
          <span>{kayitAcikMi ? "Programını istediğin zaman güncelleyebilirsin." : "Akademik duyuruları ve takvimini incele."}</span>
          <div style={{ marginTop: 13 }}><span className={`dashboard-status ${kayitAcikMi ? "" : "closed"}`}>{kayitAcikMi ? "İşlemler kullanılabilir" : "Seçim dönemi dışında"}</span></div>
        </aside>
      </header>

      <section className="dashboard-kpi-grid" aria-label="Dönem özeti">
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><BookOpen size={19} /></div><div><span>Kayıtlı ders</span><strong>{kayitliDersler.length}</strong><small>bu dönem programında</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><CalendarDays size={19} /></div><div><span>Haftalık oturum</span><strong>{haftalikDersSayisi}</strong><small>takvimindeki ders oturumu</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><GraduationCap size={19} /></div><div><span>Seçilebilir ders</span><strong>{uygunDersSayisi}</strong><small>programınla uyumlu</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><Users size={19} /></div><div><span>Açık kontenjan</span><strong>{bosKoltuk}</strong><small>katalogdaki toplam boş yer</small></div></article>
      </section>

      {mesaj && <div className={`dashboard-feedback ${mesaj.tip === "hata" ? "error" : ""}`}>{mesaj.tip === "hata" ? <AlertTriangle size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} /> : <CheckCircle2 size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />}{mesaj.metin}</div>}

      <section className="dashboard-panel student-schedule-panel">
        <div className="dashboard-panel-header">
          <div><h2>Haftalık programın</h2><p>Bir bakışta ders günlerin ve sınıfların</p></div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={pngIndir} className="course-filter" disabled={!kayitliDersler.length}><ArrowDownToLine size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />PNG indir</button>
            <button type="button" onClick={() => window.print()} className="course-filter" disabled={!kayitliDersler.length}><Printer size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />Yazdır</button>
          </div>
        </div>
        <div className="dashboard-panel-body">
          <div className="student-schedule-grid">
            {GUNLER.map((day) => {
              const blocks = kayitliDersler.flatMap((course) => (course.saatler || []).filter((slot) => slot.gun === day).map((slot) => ({ ...slot, kod: course.kod, ad: course.ad })));
              blocks.sort((a, b) => a.baslangic.localeCompare(b.baslangic));
              return (
                <article className="student-day-card" key={day}>
                  <div className="student-day-name">{day}<span className="student-day-count">{blocks.length}</span></div>
                  {blocks.length === 0 ? <div className="student-day-empty">Bugün için planlı ders yok.</div> : blocks.map((block, index) => (
                    <div className="student-class-block" key={`${block.kod}-${index}`}>
                      <strong><Clock3 size={11} style={{ verticalAlign: "-2px", marginRight: 4 }} />{block.baslangic}–{block.bitis}</strong>
                      <b>{block.kod} · {block.ad}</b>
                      <span>{block.derslik}</span>
                    </div>
                  ))}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="dashboard-panel">
        <div className="dashboard-panel-header">
          <div><h2>Dönem planlayıcı</h2><p>Kayıtlı ve taslak derslerinin haftalık yükünü, boş günlerini ve çakışmalarını önceden gör</p></div>
          <button type="button" className="course-filter" onClick={clearPlannedCourses} disabled={plannedCourses.length === 0}>Taslağı temizle ({plannedCourses.length})</button>
        </div>
        <div className="planner-summary" aria-label="Taslak program özeti">
          <article><span>Haftalık ders yükü</span><strong>{planSummary.weeklyHours} saat</strong><small>Kayıtlı + taslak</small></article>
          <article><span>Boş hafta içi gün</span><strong>{planSummary.freeDays}</strong><small>Henüz ders olmayan gün</small></article>
          <article className={planSummary.conflicts.length > 0 ? "has-conflict" : ""}><span>Saat çakışması</span><strong>{planSummary.conflicts.length}</strong><small>{planSummary.conflicts.length > 0 ? "Planı kaydetmeden önce düzelt" : "Programın çakışmasız"}</small></article>
        </div>
        {plannedCourses.length === 0 ? (
          <div className="planner-empty">
            <strong>Henüz taslak ders eklemedin</strong>
            <span>Katalogdaki “Taslağa ekle” seçeneğiyle dersleri kaydolmadan önce dene. Taslak yalnızca bu hesabın tarayıcısında saklanır.</span>
          </div>
        ) : (
          <>
            <div className="planner-course-list">
              {plannedCourses.map((course) => (
                <article className="planner-course-row" key={course.id}>
                  <div>
                    <span className="planner-course-code">{course.kod} · TASLAK</span>
                    <strong>{course.ad}</strong>
                    <span>{(course.saatler || []).map((slot) => `${slot.gun} ${slot.baslangic}–${slot.bitis}`).join(" · ")}</span>
                  </div>
                  <button type="button" className="planner-remove-button" disabled={islemId === course.id} aria-label={`${course.kod} dersini taslaktan çıkar`} onClick={() => togglePlannedCourse(course)}>Taslağımdan çıkar</button>
                </article>
              ))}
            </div>
            {planSummary.conflicts.length > 0 ? (
              <div className="planner-conflicts" role="alert">
                <strong><AlertTriangle size={15} /> Bu taslakta saat çakışmaları var</strong>
                <ul>{planSummary.conflicts.map((conflict, index) => <li key={`${conflict}-${index}`}>{conflict}</li>)}</ul>
              </div>
            ) : (
              <p className="planner-note">Taslak dersler kesin kayıt değildir. “Derse kaydol” dediğinde kontenjan ve program uygunluğu sunucuda yeniden kontrol edilir.</p>
            )}
          </>
        )}
      </section>

      <section className="dashboard-panel">
        <div className="dashboard-panel-header">
          <div><h2>Ders kataloğu</h2><p>Kapasiteyi ve program uyumunu görerek seçim yap</p></div>
          <span className="course-state">{visibleCourses.length} sonuç</span>
        </div>
        <div className="course-toolbar">
          <label className="course-search">
            <Search size={16} />
            <input value={arama} onChange={(event) => setArama(event.target.value)} placeholder="Ders kodu, adı veya akademisyen ara" aria-label="Ders kataloğunda ara" />
          </label>
          <div className="course-filters" role="tablist" aria-label="Ders filtresi">
            {FILTERS.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filtre === item.id} onClick={() => setFiltre(item.id)} className={`course-filter ${filtre === item.id ? "active" : ""}`}>{item.id === "favoriler" ? `${item.label} (${favoriteIds.size})` : item.label}</button>)}
          </div>
        </div>
        {yukleniyor ? <div className="empty-state"><BookOpen size={24} /><strong>Ders kataloğu yükleniyor</strong><span>Ders ve program bilgilerini hazırlıyoruz.</span></div> : visibleCourses.length === 0 ? (
          <div className="empty-state"><Search size={24} /><strong>Bu filtrede ders yok</strong><span>Arama kelimeni değiştirebilir veya tüm derslere dönebilirsin.</span><button type="button" onClick={() => { setFiltre("tum"); setArama(""); }} className="course-filter active">Tüm dersleri göster</button></div>
        ) : (
          <div className="course-card-grid">
            {visibleCourses.map((course) => {
              const full = course.kayitliSayisi >= course.kontenjan;
              const conflict = Boolean(cakismaHaritasi[course.id]);
              const disabled = !course.kayitliMi && (!kayitAcikMi || full || conflict);
              const percent = course.kontenjan > 0 ? Math.min(100, Math.round(course.kayitliSayisi / course.kontenjan * 100)) : 0;
              return (
                <article className="course-card" key={course.id}>
                  <div className="course-card-top">
                    <span className="course-code">{course.kod}</span>
                    <div className="course-card-actions">
                      <span className={`course-state ${course.kayitliMi ? "enrolled" : conflict || full || !kayitAcikMi ? "warning" : ""}`}>{course.kayitliMi ? "Programında" : !kayitAcikMi ? "Kayıt kapalı" : conflict ? "Saat çakışıyor" : full ? "Kontenjan dolu" : "Kayıt açık"}</span>
                      <button type="button" className={`course-favorite-toggle ${favoriteIds.has(course.id) ? "active" : ""}`} aria-label={`${course.kod} ${favoriteIds.has(course.id) ? "favorilerimden çıkar" : "favorilerime ekle"}`} aria-pressed={favoriteIds.has(course.id)} onClick={() => toggleFavorite(course.id)}>
                        <Heart size={14} fill={favoriteIds.has(course.id) ? "currentColor" : "none"} />
                      </button>
                    </div>
                  </div>
                  <h3>{course.ad}</h3>
                  <span className="course-instructor">{course.akademisyen}</span>
                  <div className="course-detail-list">
                    {(course.saatler || []).map((slot, index) => <span key={`${slot.gun}-${index}`}><CalendarDays size={12} />{slot.gun} · {slot.baslangic}–{slot.bitis} · {slot.derslik}</span>)}
                    {conflict && <span style={{ color: "#a96b17" }}><AlertTriangle size={12} />{cakismaHaritasi[course.id]}</span>}
                  </div>
                  <div className="course-capacity">
                    <div className="course-capacity-label"><span>{course.kayitliSayisi}/{course.kontenjan} kişi</span><span>%{percent} dolu</span></div>
                    <div className="course-capacity-track"><span style={{ width: `${percent}%` }} /></div>
                  </div>
                  {!course.kayitliMi && <button type="button" className={`course-plan-toggle ${plannedIds.has(course.id) ? "active" : ""}`} aria-pressed={plannedIds.has(course.id)} disabled={full && !plannedIds.has(course.id)} onClick={() => togglePlannedCourse(course)}>
                    {plannedIds.has(course.id) ? "Taslağımdan çıkar" : "Taslağa ekle"}
                  </button>}
                  <button type="button" disabled={islemId === course.id || disabled} onClick={() => handleKayitDegistir(course)} className={`course-action ${course.kayitliMi ? "drop" : ""}`}>
                    {course.kayitliMi ? <><XCircle size={14} /> Programdan çıkar</> : <>{islemId === course.id ? "Kaydediliyor…" : "Derse kaydol"}<ArrowRight size={14} /></>}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
