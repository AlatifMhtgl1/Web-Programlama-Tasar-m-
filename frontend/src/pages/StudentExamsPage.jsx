import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, CalendarDays, CheckCircle2, ClipboardList, Clock3, MapPin } from "lucide-react";
import http from "../api/http";

function examDate(exam) {
  const date = (exam.tarih || "").match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const time = (exam.saat || "").match(/(\d{2}):(\d{2})/);
  if (!date) return null;
  return new Date(Number(date[3]), Number(date[2]) - 1, Number(date[1]), Number(time?.[1] || 9), Number(time?.[2] || 0));
}

function icsEscape(value) { return String(value || "").replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replaceAll("\n", "\\n"); }

export default function StudentExamsPage({ user }) {
  const [sinavlar, setSinavlar] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState("");
  const [simdi, setSimdi] = useState(0);

  useEffect(() => {
    let active = true;
    http.get("/exams/my").then(({ data }) => { if (active) setSinavlar(Array.isArray(data) ? data : []); })
      .catch(() => { if (active) { setSinavlar([]); setHata("Sınav bilgileri alınamadı. Sunucu bağlantısını kontrol edin."); } })
      .finally(() => { if (active) { setSimdi(Date.now()); setYukleniyor(false); } });
    return () => { active = false; };
  }, []);

  const sortedExams = useMemo(() => [...sinavlar].sort((a, b) => (examDate(a)?.getTime() || 0) - (examDate(b)?.getTime() || 0)), [sinavlar]);
  const nextExam = sortedExams.find((exam) => simdi > 0 && examDate(exam)?.getTime() >= simdi);
  const daysRemaining = nextExam ? Math.max(0, Math.ceil((examDate(nextExam).getTime() - simdi) / 86400000)) : null;
  const firstName = user?.adSoyad?.trim().split(/\s+/)[0] || "Öğrenci";

  const takvimIndir = () => {
    const events = sortedExams.map((exam) => {
      const start = examDate(exam);
      if (!start) return "";
      const exactStart = exam.baslangicUtc ? new Date(exam.baslangicUtc) : start;
      const exactEnd = exam.bitisUtc ? new Date(exam.bitisUtc) : new Date(start.getTime() + (Number(exam.suresiDakika) || 90) * 60000);
      const stamp = (date) => `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}T${String(date.getUTCHours()).padStart(2, "0")}${String(date.getUTCMinutes()).padStart(2, "0")}${String(date.getUTCSeconds()).padStart(2, "0")}Z`;
      return ["BEGIN:VEVENT", `UID:kampusakisi-${exam.id}-${stamp(exactStart)}@kampusakisi`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(exactStart)}`, `DTEND:${stamp(exactEnd)}`, `SUMMARY:${icsEscape(`${exam.dersKod} · ${exam.dersAd} sınavı`)}`, `LOCATION:${icsEscape(`${exam.salon || exam.salonlar || ""}${exam.siraNo ? ` · sıra ${exam.siraNo}` : ""}`)}`, "END:VEVENT"].join("\r\n");
    }).filter(Boolean);
    const blob = new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//KampusAkis//Sinav Takvimi//TR\r\nCALSCALE:GREGORIAN\r\n${events.join("\r\n")}\r\nEND:VCALENDAR`], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = "kampusakisi-sinav-takvimi.ics"; link.click(); URL.revokeObjectURL(url);
  };

  return (
    <main className="dashboard-page student-dashboard">
      <header className="dashboard-hero student-hero">
        <div className="dashboard-hero-copy"><div className="dashboard-eyebrow">SINAV MERKEZİ</div><h1>Hazırlığın planlı,<br />takvimin yanında.</h1><p>{firstName}, yayınlanan sınavlarını, salonunu ve sıra numaranı tek ekranda takip et.</p></div>
        <aside className="dashboard-hero-side"><small>YAYINLANAN PROGRAM</small><strong>{sinavlar.length} sınav oturumu</strong><span>{nextExam ? `${nextExam.dersKod} sınavına ${daysRemaining === 0 ? "bugün" : `${daysRemaining} gün`} kaldı.` : sinavlar.length ? "Yayınlanmış sınavlarının tümü tamamlandı." : "Henüz yayınlanmış sınav bulunmuyor."}</span><div style={{ marginTop: 13 }}><span className="dashboard-status">{yukleniyor ? "Takvim yükleniyor" : sinavlar.length ? "Sınav takvimi hazır" : "Program bekleniyor"}</span></div></aside>
      </header>

      <section className="dashboard-kpi-grid" aria-label="Sınav özeti">
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><ClipboardList size={19} /></div><div><span>Toplam sınav</span><strong>{sinavlar.length}</strong><small>yayınlanan oturum</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><CalendarDays size={19} /></div><div><span>Yaklaşan sınav</span><strong>{nextExam?.tarih || "—"}</strong><small>{nextExam?.dersKod || "Yeni sınav bekleniyor"}</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><Clock3 size={19} /></div><div><span>Kalan süre</span><strong>{daysRemaining === null ? "—" : daysRemaining === 0 ? "Bugün" : `${daysRemaining} gün`}</strong><small>{nextExam?.saat || "Sınav tarihine göre"}</small></div></article>
        <article className="dashboard-kpi"><div className="dashboard-kpi-icon"><MapPin size={19} /></div><div><span>İlk sınav salonu</span><strong>{nextExam?.salon || "—"}</strong><small>{nextExam?.siraNo ? `Sıra ${nextExam.siraNo}` : "Salon bilgisi"}</small></div></article>
      </section>

      {hata && <div className="dashboard-feedback error">{hata}</div>}
      <section className="dashboard-panel">
        <div className="dashboard-panel-header"><div><h2>Sınav programım</h2><p>Her sınav için tarih, oturum, salon ve sıra numarası</p></div><button type="button" className="course-filter active" onClick={takvimIndir} disabled={yukleniyor || !sinavlar.length}><ArrowDownToLine size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />Takvime aktar</button></div>
        {yukleniyor ? <div className="empty-state"><CalendarDays size={24} /><strong>Sınav takvimin yükleniyor</strong><span>Yayınlanan programı getiriyoruz.</span></div> : sortedExams.length === 0 ? <div className="empty-state"><ClipboardList size={24} /><strong>Henüz yayınlanmış sınav yok</strong><span>Admin sınav programını yayınladığında tüm bilgiler bu ekranda listelenecek.</span></div> : <div className="exam-card-grid" style={{ padding: 18 }}>
          {sortedExams.map((exam, index) => <article className="exam-card" key={`${exam.id}-${exam.siraNo}`}><div className="exam-date-tile"><b>{exam.tarih?.split(".")[0] || "—"}</b><span>{exam.tarih?.split(".")[1] || "Tarih"}</span></div><div><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><h3>{exam.dersKod} · {exam.dersAd}</h3>{index === 0 && nextExam && <span className="course-state enrolled">Yaklaşan</span>}</div><p><Clock3 size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{exam.tarih} · {exam.saat}<br /><MapPin size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{exam.salon}</p><span className="exam-seat-badge">Sıra numaranız: {exam.siraNo}</span></div></article>)}
        </div>}
      </section>
      <div className="dashboard-feedback"><CheckCircle2 size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />Sınav salonuna zamanında ulaşmak için sınav saatinizden önce hazır bulunmayı unutmayın.</div>
    </main>
  );
}
