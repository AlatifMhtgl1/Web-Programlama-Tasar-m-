import { useEffect, useRef, useState } from "react";
import { Bot, BookOpen, CalendarDays, Check, Clipboard, GraduationCap, Send, ShieldCheck, Trash2, UserRound } from "lucide-react";
import http from "../api/http";
import "../assistant.css";

const ROLE_LABELS = {
  Ogrenci: "Öğrenci",
  Akademisyen: "Akademisyen",
  Admin: "Yönetici",
};

const ROLE_PROMPTS = {
  Ogrenci: [
    { label: "Ders programı", text: "Kayıtlı derslerimin haftalık programını günlere göre özetle." },
    { label: "Sınavlarım", text: "Yayınlanmış sınavlarımı tarih, salon ve sıra numarasıyla listele." },
    { label: "Sınav hazırlığı", text: "Yaklaşan sınavlarımı tarihe göre sıralayıp kısaca özetle." },
  ],
  Akademisyen: [
    { label: "Derslerim", text: "Sorumlu olduğum dersleri ve kayıt sayılarını özetle." },
    { label: "Kontenjan", text: "Kontenjanı dolmaya yaklaşan derslerimi belirt." },
    { label: "Karşılaştırma", text: "Derslerimdeki mevcut kayıt sayılarını karşılaştır." },
  ],
  Admin: [
    { label: "Kampüs özeti", text: "Aktif öğrenci, ders ve derslik sayılarını özetle." },
    { label: "Derslikler", text: "Tanımlı derslikleri kapasiteleriyle sırala." },
    { label: "Kaynak görünümü", text: "Sistemdeki akademik kaynakların mevcut durumunu açıkla." },
  ],
};

const ROLE_CONTEXT = {
  Ogrenci: {
    title: "Kişisel akademik görünüm",
    items: ["Kayıtlı derslerin ve haftalık saatleri", "Yayınlanmış sınavların, salonun ve sıran"],
  },
  Akademisyen: {
    title: "Akademik çalışma alanın",
    items: ["Sorumlu olduğun dersler", "Her dersin kayıt sayısı ve kontenjanı"],
  },
  Admin: {
    title: "Kampüs yönetim görünümü",
    items: ["Aktif öğrenci ve ders sayısı", "Tanımlı derslik adları ve kapasiteleri"],
  },
};

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" }).format(date);
}

function historyToMessages(entries) {
  return entries.flatMap((entry) => [
    { id: `${entry.id}-question`, kim: "ben", metin: entry.soru, createdAt: entry.olusturulmaTarihiUtc },
    { id: `${entry.id}-answer`, kim: "bot", metin: entry.yanit, createdAt: entry.olusturulmaTarihiUtc },
  ]);
}

function renderInlineMarkdown(text) {
  return String(text).split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function renderMarkdown(value) {
  return String(value || "").split(/\r?\n/).map((line, index) => {
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    if (heading) return <h4 key={index}>{renderInlineMarkdown(heading[1])}</h4>;
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    if (bullet) return <div className="assistant-markdown-list-item" key={index}>• {renderInlineMarkdown(bullet[1])}</div>;
    if (!line.trim()) return <br key={index} />;
    return <p key={index}>{renderInlineMarkdown(line)}</p>;
  });
}

export default function AssistantPage({ user }) {
  const [soru, setSoru] = useState("");
  const [yukleniyor, setYukleniyor] = useState(false);
  const [mesajlar, setMesajlar] = useState([]);
  const [gecmisYukleniyor, setGecmisYukleniyor] = useState(true);
  const [gecmisHatasi, setGecmisHatasi] = useState("");
  const [gecmisYenileme, setGecmisYenileme] = useState(0);
  const [kopyalananId, setKopyalananId] = useState(null);
  const [kopyalamaHatasi, setKopyalamaHatasi] = useState("");
  const mesajSonuRef = useRef(null);
  const composerRef = useRef(null);
  const clearedAtKey = `kampusakisi:assistant-cleared-at:${user?.id ?? user?.email ?? "user"}`;
  const prompts = ROLE_PROMPTS[user?.rol] || ROLE_PROMPTS.Ogrenci;
  const context = ROLE_CONTEXT[user?.rol] || ROLE_CONTEXT.Ogrenci;
  const displayName = user?.adSoyad?.trim() || ROLE_LABELS[user?.rol] || "Kullanıcı";
  const answerCount = mesajlar.filter((message) => message.kim === "bot" && !message.hata).length;

  useEffect(() => {
    let active = true;
    http.get("/chatbot/history", { params: { limit: 40 } })
      .then(({ data }) => {
        if (!active) return;
        if (!Array.isArray(data)) throw new Error("Sohbet geçmişi beklenen biçimde alınamadı.");
        const clearedAt = Number(localStorage.getItem(clearedAtKey)) || 0;
        setMesajlar(historyToMessages(data.filter((entry) => new Date(entry.olusturulmaTarihiUtc).getTime() > clearedAt)));
      })
      .catch((error) => {
        if (!active) return;
        setGecmisHatasi(error.response?.data?.message || error.message || "Sohbet geçmişi yüklenemedi.");
      })
      .finally(() => { if (active) setGecmisYukleniyor(false); });
    return () => { active = false; };
  }, [clearedAtKey, gecmisYenileme]);

  useEffect(() => {
    mesajSonuRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mesajlar, yukleniyor, gecmisYukleniyor]);

  const soruSor = async (value) => {
    const metin = value.trim();
    if (!metin || yukleniyor) return;
    const stamp = Date.now();
    const createdAt = new Date().toISOString();
    setSoru("");
    setKopyalamaHatasi("");
    setMesajlar((prev) => [...prev, { id: `${stamp}-question`, kim: "ben", metin, createdAt }]);
    setYukleniyor(true);

    try {
      const { data } = await http.post("/chatbot/ask", { soru: metin });
      setMesajlar((prev) => [...prev, {
        id: `${stamp}-answer`,
        kim: "bot",
        metin: data.yanit || data.answer || "Asistan boş yanıt verdi.",
        createdAt: new Date().toISOString(),
      }]);
    } catch (error) {
      const errorText = error.response?.data?.message || "Asistan servisine ulaşılamadı. API bağlantısını ve sunucu yapılandırmasını kontrol edin.";
      setMesajlar((prev) => [...prev, { id: `${stamp}-error`, kim: "bot", metin: errorText, hata: true, createdAt: new Date().toISOString() }]);
    } finally {
      setYukleniyor(false);
    }
  };

  const handleGonder = async (e) => {
    e.preventDefault();
    await soruSor(soru);
  };

  const handleComposerKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void soruSor(soru);
    }
  };

  const selectPrompt = (prompt) => {
    setSoru((current) => current.trim() ? `${current.trimEnd()}\n\n${prompt}`.slice(0, 1000) : prompt);
    composerRef.current?.focus();
  };

  const retryHistory = () => {
    setGecmisYukleniyor(true);
    setGecmisHatasi("");
    setGecmisYenileme((value) => value + 1);
  };

  const clearConversationView = () => {
    if (!window.confirm("Sohbet geçmişini bu ekrandan temizlemek istiyor musun? Kayıtlı geçmiş silinmez; daha sonra yeniden yüklenebilir.")) return;
    try {
      localStorage.setItem(clearedAtKey, String(Date.now()));
      setMesajlar([]);
      setGecmisHatasi("");
    } catch (error) {
      console.error("Asistan görünümü temizlenemedi.", error);
      setGecmisHatasi("Sohbet görünümü temizlenemedi. Tarayıcı depolama alanını kontrol edin.");
    }
  };

  const copyAnswer = async (message) => {
    try {
      await navigator.clipboard.writeText(message.metin);
      setKopyalananId(message.id);
      setKopyalamaHatasi("");
      window.setTimeout(() => setKopyalananId((current) => current === message.id ? null : current), 1800);
    } catch {
      setKopyalamaHatasi("Yanıt panoya kopyalanamadı; metni seçerek kopyalayabilirsiniz.");
    }
  };

  return (
    <main className="assistant-page">
      <div className="assistant-layout">
        <header className="assistant-masthead">
          <div className="assistant-title-wrap">
            <span className="assistant-brand-orb"><Bot size={23} /></span>
            <div>
              <span className="assistant-eyebrow">KAMPÜSAKIŞ ASİSTANI</span>
              <h1>Merhaba, {displayName}.</h1>
              <p>{ROLE_LABELS[user?.rol] || "Kampüs"} çalışma alanına özel yanıtlar.</p>
            </div>
          </div>
          <div className="assistant-secure-badge"><ShieldCheck size={15} /> Yetkili verilerle sınırlı</div>
        </header>

        <div className="assistant-workspace">
          <section className="assistant-chat-panel" aria-label="Asistan sohbeti">
            <div className="assistant-chat-header">
              <div className="assistant-chat-avatar"><Bot size={18} /></div>
              <div><strong>Akademik danışmanın</strong><span>{gecmisYukleniyor ? "Geçmiş yükleniyor…" : `${answerCount} yanıt · son 40 konuşma`}</span></div>
              {mesajlar.length > 0 && <button type="button" className="assistant-clear-button" onClick={clearConversationView} disabled={yukleniyor} title="Mesajlar veritabanında korunur." aria-label="Sohbet görünümünü temizle"><Trash2 size={14} /> Temizle</button>}
              <span className="assistant-live-status"><i /> Hazır</span>
            </div>

            {gecmisHatasi && <div className="assistant-history-error" role="alert">
              <span>{gecmisHatasi} Yeni soru sorabilirsiniz.</span>
              <button type="button" onClick={retryHistory}>Yeniden dene</button>
            </div>}

            <div className="assistant-message-list" role="log" aria-live="polite" aria-relevant="additions text">
              {gecmisYukleniyor && mesajlar.length === 0 && <div className="assistant-history-loading"><span /><span /><span /></div>}
              {!gecmisYukleniyor && mesajlar.length === 0 && (
                <div className="assistant-welcome">
                  <span className="assistant-welcome-label">KAMPÜS VERİLERİYLE ÇALIŞIR</span>
                  <h2>Akademik konularda nereden başlayalım?</h2>
                  <p>{context.title} kapsamında sorularını yanıtlayabilirim. Başlangıç için sağdaki örneklerden birini seçebilir veya kendi sorunu yazabilirsin.</p>
                  <div className="assistant-welcome-stats">
                    <span><BookOpen size={13} /> Akademik bağlam</span>
                    <span><ShieldCheck size={13} /> Hesabına özel erişim</span>
                  </div>
                </div>
              )}

              {mesajlar.map((message) => (
                <article className={`assistant-message-row ${message.kim === "ben" ? "from-user" : "from-assistant"}`} key={message.id}>
                  <span className={`assistant-message-avatar ${message.kim === "ben" ? "user" : ""}`}>
                    {message.kim === "ben" ? <UserRound size={15} /> : <Bot size={15} />}
                  </span>
                  <div className={`assistant-message-content ${message.hata ? "error" : ""}`}>
                    <div className="assistant-message-meta">
                      <strong>{message.kim === "ben" ? "Sen" : message.hata ? "Bağlantı bilgisi" : "Kampüs Asistanı"}</strong>
                      <time>{formatTime(message.createdAt)}</time>
                    </div>
                    <div className="assistant-message-markdown">{renderMarkdown(message.metin)}</div>
                    {message.kim === "bot" && !message.hata && <button type="button" className="assistant-copy-button" onClick={() => copyAnswer(message)} aria-label="Yanıtı kopyala">
                      {kopyalananId === message.id ? <Check size={13} /> : <Clipboard size={13} />}
                      {kopyalananId === message.id ? "Kopyalandı" : "Yanıtı kopyala"}
                    </button>}
                  </div>
                </article>
              ))}

              {yukleniyor && <div className="assistant-thinking" role="status"><span className="assistant-thinking-mark"><Bot size={15} /></span><span className="assistant-thinking-dots"><i /><i /><i /></span><span>Yanıt hazırlanıyor</span></div>}
              <div ref={mesajSonuRef} />
            </div>

            {kopyalamaHatasi && <p className="assistant-copy-error" role="status">{kopyalamaHatasi}</p>}

            <form onSubmit={handleGonder} className="assistant-composer">
              <label className="assistant-composer-box">
                <textarea
                  ref={composerRef}
                  value={soru}
                  onChange={(event) => setSoru(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Derslerin, sınavların veya kampüs planın hakkında sor…"
                  maxLength={1000}
                  aria-label="Asistana soracağınız mesaj"
                  rows={2}
                />
                <span>{soru.length}/1000</span>
              </label>
              <div className="assistant-composer-footer">
                <span><GraduationCap size={13} /> Akademik bağlam dışındaki soruları yanıtlamaz.</span>
                <button type="submit" disabled={yukleniyor || !soru.trim()}><Send size={15} />{yukleniyor ? "Bekle" : "Gönder"}</button>
              </div>
            </form>
          </section>

          <aside className="assistant-side-rail">
            <section className="assistant-side-card assistant-prompts-card">
              <div className="assistant-side-heading">
                <span className="assistant-side-icon"><CalendarDays size={16} /></span>
                <div><span>HIZLI BAŞLANGIÇ</span><h2>Sana nasıl yardımcı olayım?</h2></div>
              </div>
              <p className="assistant-side-description">Örnekler hesabındaki gerçek verilere göre seçildi. Birini seçince metin düzenleyiciye eklenir; sen göndermeden soru iletilmez.</p>
              <div className="assistant-prompt-list">
                {prompts.map((prompt) => (
                  <button type="button" key={prompt.label} onClick={() => selectPrompt(prompt.text)} disabled={yukleniyor}>
                    <span>{prompt.label}</span><strong>{prompt.text}</strong><i>↗</i>
                  </button>
                ))}
              </div>
            </section>

            <section className="assistant-side-card assistant-context-card">
              <div className="assistant-side-heading">
                <span className="assistant-side-icon scope"><ShieldCheck size={16} /></span>
                <div><span>YANIT KAPSAMI</span><h2>{context.title}</h2></div>
              </div>
              <ul>{context.items.map((item) => <li key={item}><Check size={13} />{item}</li>)}</ul>
              <div className="assistant-privacy-note">Asistan senin adına kayıt, silme veya yetki değişikliği yapmaz. Bilgi eksikse bunu açıkça belirtir.</div>
            </section>

            <div className="assistant-tip"><p><strong>Daha iyi yanıt için</strong> ders kodu veya sınav tarihi gibi ayrıntıları soruna ekleyebilirsin.</p></div>
          </aside>
        </div>
      </div>
    </main>
  );
}
