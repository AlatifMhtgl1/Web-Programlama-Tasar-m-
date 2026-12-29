import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine, BookOpen, CalendarClock, CheckCircle2, ClipboardList,
  Clock3, GraduationCap, Search, Users,
} from "lucide-react";
import http from "../api/http";

export default function LecturerPage({ user }) {
  const [dersler, setDersler] = useState([]);
  const [seciliDersId, setSeciliDersId] = useState(null);
  const [sinavlar, setSinavlar] = useState([]);
  const [tercihler, setTercihler] = useState({});
  const [tercihSecenekleri, setTercihSecenekleri] = useState({ days: [], sessions: [] });
  const [tercihDersId, setTercihDersId] = useState("");
  const [tercihMetni, setTercihMetni] = useState("");
  const [tercihGunleri, setTercihGunleri] = useState([]);
  const [tercihOturumlari, setTercihOturumlari] = useState([]);
  const [ogrenciArama, setOgrenciArama] = useState("");
  const [mesaj, setMesaj] = useState("");
  const [hata, setHata] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [tercihKaydediliyor, setTercihKaydediliyor] = useState(false);
  const [tercihTaslaklari, setTercihTaslaklari] = useState({});

  useEffect(() => {
    let active = true;
    const yukle = async () => {
      try {
        const [dersRes, sinavRes, tercihRes, secenekRes] = await Promise.all([
          http.get("/lecturer/courses"),
          http.get("/lecturer/exams"),
          http.get("/lecturer/exam-preferences"),
          http.get("/lecturer/exam-preference-options"),
        ]);
        if (!active) return;
        const dList = Array.isArray(dersRes.data) ? dersRes.data : [];
        const savedPreferences = Array.isArray(tercihRes.data)
          ? Object.fromEntries(tercihRes.data.map((preference) => [preference.courseId, preference]))
          : {};
        setDersler(dList);
        setSinavlar(Array.isArray(sinavRes.data) ? sinavRes.data : []);
        setTercihler(savedPreferences);
        setTercihSecenekleri({
          days: Array.isArray(secenekRes.data?.days) ? secenekRes.data.days : [],
          sessions: Array.isArray(secenekRes.data?.sessions) ? secenekRes.data.sessions : [],
        });
        if (dList.length) {
          setSeciliDersId(dList[0].id);
          setTercihDersId(String(dList[0].id));
          setTercihMetni(savedPreferences[dList[0].id]?.preference || "");
          setTercihGunleri(savedPreferences[dList[0].id]?.preferredDays || []);
          setTercihOturumlari(savedPreferences[dList[0].id]?.preferredSessions || []);
        }
      } catch {
        if (active) { setDersler([]); setSinavlar([]); setMesaj("Akademisyen verileri alınamadı. Sunucu bağlantısını kontrol edin."); setHata(true); }
      } finally {
        if (active) setYukleniyor(false);
      }
    };
    void yukle();
    window.addEventListener("focus", yukle);
    return () => { active = false; window.removeEventListener("focus", yukle); };
  }, []);

  const seciliDers = dersler.find((ders) => ders.id === seciliDersId) || dersler[0];
  const tercihKilitle = sinavlar.some((exam) => !exam.gozetmenMi && exam.dersKod === seciliDers?.kod);
  const toplamOgrenci = dersler.reduce((sum, ders) => sum + (ders.ogrenciler || []).length, 0);
  const filteredRoster = useMemo(() => (seciliDers?.ogrenciler || []).filter((ogrenci) =>
    `${ogrenci.adSoyad} ${ogrenci.ogrenciNo || ""}`.toLocaleLowerCase("tr-TR").includes(ogrenciArama.trim().toLocaleLowerCase("tr-TR"))), [seciliDers, ogrenciArama]);

  const handleTercihGonder = async (event) => {
    event.preventDefault();
    setMesaj(""); setHata(false);
    if (!tercihDersId) { setMesaj("Önce bir ders seçin."); setHata(true); return; }
    setTercihKaydediliyor(true);
    const preferenceIsEmpty = !tercihMetni.trim() && tercihGunleri.length === 0 && tercihOturumlari.length === 0;
    try {
      await http.post("/lecturer/exam-preference", {
        courseId: Number(tercihDersId),
        preference: tercihMetni.trim(),
        preferredDays: tercihGunleri,
        preferredSessions: tercihOturumlari,
      });
      setTercihler((current) => {
        const next = { ...current };
        if (preferenceIsEmpty) delete next[tercihDersId];
        else next[tercihDersId] = {
          courseId: Number(tercihDersId),
          preference: tercihMetni.trim(),
          preferredDays: tercihGunleri,
          preferredSessions: tercihOturumlari,
          updatedAt: new Date().toISOString(),
        };
        return next;
      });
      setMesaj(preferenceIsEmpty ? "Sınav tercihi kaldırıldı." : "Sınav tercihiniz kaydedildi.");
    } catch (error) {
      setMesaj(error.response?.data?.message || "Tercih kaydedilemedi."); setHata(true);
    } finally { setTercihKaydediliyor(false); }
  };

  const togglePreferenceOption = (setter, value) => {
    setter((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
  };

  const rosterIndir = () => {
    if (!seciliDers) return;
    const rows = [["Öğrenci No", "Ad Soyad"], ...filteredRoster.map((ogrenci) => [ogrenci.ogrenciNo || "", ogrenci.adSoyad])];
    const csv = `\uFEFF${rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n")}`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `${seciliDers.kod}-ogrenci-listesi.csv`; link.click(); URL.revokeObjectURL(link.href);
  };

  const displayName = user?.adSoyad?.trim() || "Akademisyen";

  return (
    <main className="dashboard-page lecturer-dashboard">
      <header className="dashboard-hero lecturer-hero">
        <div className="dashboard-hero-copy">
          <div className="dashboard-eyebrow">AKADEMİK ÇALIŞMA ALANI</div>
          <h1>Merhaba, {displayName}.<br />Dersleriniz kontrolünüzde.</h1>
          <p>Sınıf listenizi yönetin, sınav tercihlerinizi iletin ve akademik takviminizi tek merkezden izleyin.</p>
        </div>
        <aside className="dashboard-hero-side">
          <small>AKADEMİK DÖNEM</small>
          <strong>{dersler.length} aktif ders</strong>
          <span>{sinavlar.length ? `${sinavlar.length} yayınlanmış sınav göreviniz bulunuyor.` : "Dersleriniz ve sınav süreçleriniz burada görünür."}</span>
          <div style={{ marginTop: 13 }}><span className="dashboard-status">{yukleniyor ? "Veriler yükleniyor" : hata ? "Veri alınamadı" : "Panel güncel"}</span></div>
        </aside>
      </header>

      <section className="dashboard-kpi-grid" aria-label="Akademik özet">
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><BookOpen size={19} /></div><div><span>Derslerim</span><strong>{dersler.length}</strong><small>bu dönem sorumlusu olduğunuz</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><Users size={19} /></div><div><span>Kayıtlı öğrenci</span><strong>{toplamOgrenci}</strong><small>tüm derslerinizde</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><CalendarClock size={19} /></div><div><span>Sınav görevi</span><strong>{sinavlar.length}</strong><small>yayındaki sınav planında</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><GraduationCap size={19} /></div><div><span>Seçili ders</span><strong>{seciliDers?.kod || "—"}</strong><small>{seciliDers?.ad || "Listeden ders seçin"}</small></div></article>
      </section>

      {mesaj && <div className={`dashboard-feedback ${hata ? "error" : ""}`}>{hata ? <Clock3 size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} /> : <CheckCircle2 size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />}{mesaj}</div>}

      {yukleniyor ? <section className="dashboard-panel"><div className="empty-state"><BookOpen size={24} /><strong>Akademik panel hazırlanıyor</strong><span>Ders ve sınav verileri yükleniyor.</span></div></section> : (
        <div className="dashboard-main-grid">
          <section className="dashboard-panel">
            <div className="dashboard-panel-header">
              <div><h2>Derslerim ve öğrenci listeleri</h2><p>Dersi seçerek sınıf listesini ve kontenjan durumunu inceleyin</p></div>
              <span className="course-state">{dersler.length} ders</span>
            </div>
            <div className="dashboard-panel-body">
              {dersler.length === 0 ? <div className="empty-state"><BookOpen size={24} /><strong>Henüz atanmış ders yok</strong><span>Ders atandığında sınıf listeniz burada görünecek.</span></div> : <>
                <div className="lecturer-course-list">
                  {dersler.map((ders) => <button key={ders.id} type="button" onClick={() => { setSeciliDersId(ders.id); setOgrenciArama(""); }} className={`lecturer-course-option ${seciliDers?.id === ders.id ? "active" : ""}`}>
                    <span><b>{ders.kod} · {ders.ad}</b><small>Öğrenci listesi ve ders bilgileri</small></span><strong>{(ders.ogrenciler || []).length}/{ders.kontenjan}</strong>
                  </button>)}
                </div>
                {seciliDers && <div style={{ marginTop: 18 }}>
                  <div className="dashboard-panel-header" style={{ padding: "0 0 13px", border: 0 }}>
                    <div><h2>{seciliDers.kod} sınıf listesi</h2><p>{(seciliDers.ogrenciler || []).length} / {seciliDers.kontenjan} öğrenci</p></div>
                    <button className="course-filter" type="button" disabled={!seciliDers.ogrenciler?.length} onClick={rosterIndir}><ArrowDownToLine size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />CSV indir</button>
                  </div>
                  <label className="course-search" style={{ display: "block", marginBottom: 12 }}><Search size={16} /><input value={ogrenciArama} onChange={(event) => setOgrenciArama(event.target.value)} placeholder="Öğrenci adı veya numarası ara" aria-label="Öğrenci listesinde ara" /></label>
                  {filteredRoster.length ? <div className="lecturer-roster">{filteredRoster.map((ogrenci) => <div className="lecturer-roster-row" key={ogrenci.id}><b>{ogrenci.adSoyad}</b><span>{ogrenci.ogrenciNo || "Öğrenci numarası yok"}</span></div>)}</div> : <div className="empty-state"><Users size={22} /><strong>{ogrenciArama ? "Eşleşen öğrenci yok" : "Bu derste henüz kayıt yok"}</strong><span>Listeye yeni kayıt geldikçe burada görünür.</span></div>}
                </div>}
              </>}
            </div>
          </section>

          <section className="dashboard-panel">
            <div className="dashboard-panel-header"><div><h2>Sınav tercihi</h2><p>Planlama ekibine uygun zaman aralığınızı iletin</p></div><CalendarClock size={19} color="#655bb1" /></div>
            <div className="dashboard-panel-body">
              <form onSubmit={handleTercihGonder} className="lecturer-preference-form">
                <label>Ders seçin<select value={tercihDersId} onChange={(event) => {
                  setTercihTaslaklari((current) => ({ ...current, [tercihDersId]: { preference: tercihMetni, preferredDays: tercihGunleri, preferredSessions: tercihOturumlari } }));
                  const saved = tercihler[event.target.value];
                  const draft = tercihTaslaklari[event.target.value];
                  setTercihDersId(event.target.value);
                  setTercihMetni(draft?.preference ?? saved?.preference ?? "");
                  setTercihGunleri(draft?.preferredDays ?? saved?.preferredDays ?? []);
                  setTercihOturumlari(draft?.preferredSessions ?? saved?.preferredSessions ?? []);
                }} disabled={!dersler.length || tercihKilitle}>{dersler.map((ders) => <option key={ders.id} value={ders.id}>{ders.kod} · {ders.ad}{tercihler[ders.id] ? " · tercih kayıtlı" : ""}</option>)}</select></label>
                {tercihKilitle && <small role="status">Sınav planı yayımlandı. Bu dersin tercihi artık değiştirilemez.</small>}
                <fieldset className="lecturer-preference-options" disabled={tercihKilitle}>
                  <legend>Öncelik vermek istediğiniz günler</legend>
                  <div className="preference-chips">
                    {tercihSecenekleri.days.map((day) => <button
                      key={day.code}
                      type="button"
                      className={`preference-chip ${tercihGunleri.includes(day.code) ? "active" : ""}`}
                      aria-pressed={tercihGunleri.includes(day.code)}
                      onClick={() => togglePreferenceOption(setTercihGunleri, day.code)}
                    >{day.label}</button>)}
                  </div>
                  <small>Gün seçmezseniz tüm günler eşit değerlendirilir.</small>
                </fieldset>
                <fieldset className="lecturer-preference-options" disabled={tercihKilitle}>
                  <legend>Öncelik vermek istediğiniz oturumlar</legend>
                  <div className="preference-chips">
                    {tercihSecenekleri.sessions.map((session) => <button
                      key={session.start}
                      type="button"
                      className={`preference-chip ${tercihOturumlari.includes(session.start) ? "active" : ""}`}
                      aria-pressed={tercihOturumlari.includes(session.start)}
                      onClick={() => togglePreferenceOption(setTercihOturumlari, session.start)}
                    >{session.label}</button>)}
                  </div>
                  {tercihSecenekleri.sessions.length === 0 && <small>Dönem için sınav oturumu tanımlanmamış.</small>}
                  <small>Seçimler planlamada öncelik sağlar; salon veya öğrenci çakışması varsa başka uygun oturum seçilebilir.</small>
                </fieldset>
                <label>Planlama ekibine ek not (isteğe bağlı)<textarea disabled={tercihKilitle} maxLength={250} value={tercihMetni} onChange={(event) => setTercihMetni(event.target.value)} placeholder="Örn. Gün içinde ders verdiğim saatleri de dikkate alın." /></label>
                <small className="lecturer-preference-status">
                  {tercihler[tercihDersId]
                    ? `Kayıtlı tercihiniz · Son güncelleme ${new Date(tercihler[tercihDersId].updatedAt).toLocaleString("tr-TR")}`
                    : "Bu ders için henüz kaydedilmiş bir tercihiniz yok."}
                </small>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><small style={{ color: "#8b97a8" }}>{tercihMetni.length}/250 karakter</small><button className="dashboard-primary-button" disabled={!dersler.length || tercihKaydediliyor || tercihKilitle} type="submit"><CheckCircle2 size={15} />{tercihKaydediliyor ? "Kaydediliyor…" : "Tercihi kaydet"}</button></div>
              </form>
            </div>
          </section>
        </div>
      )}

      <section className="dashboard-panel">
        <div className="dashboard-panel-header"><div><h2>Yayınlanan sınavlar ve görevler</h2><p>Sınav oturumu, salon ve görev türünü takip edin</p></div><span className="course-state">{sinavlar.length} oturum</span></div>
        {sinavlar.length === 0 ? <div className="empty-state"><ClipboardList size={24} /><strong>Yayınlanmış sınav bulunmuyor</strong><span>Plan yayınlandığında sorumlu olduğunuz ve gözetmenlik sınavları burada listelenir.</span></div> : <div className="exam-card-grid" style={{ padding: 18 }}>
          {sinavlar.map((sinav) => <article className="exam-card" key={sinav.id}><div className="exam-date-tile"><b>{sinav.tarih?.split(".")[0] || "—"}</b><span>{sinav.tarih?.split(".")[1] || "Tarih"}</span></div><div><h3>{sinav.dersKod} · {sinav.dersAd}</h3><p><Clock3 size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{sinav.tarih} · {sinav.saat}<br />{sinav.salonlar || "Salon bilgisi bekleniyor"}</p><span className="exam-seat-badge">{sinav.gozetmenMi ? "Gözetmen" : "Ders sorumlusu"}</span></div></article>)}
        </div>}
      </section>
    </main>
  );
}
