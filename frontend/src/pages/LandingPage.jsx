import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Bot,
  Building2,
  CalendarDays,
  Check,
  GraduationCap,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";
import "../landing.css";

const features = [
  {
    number: "01",
    icon: BookOpenCheck,
    title: "Ders seçimini güvenle yap",
    text: "Kontenjanı gör, saat çakışmalarını erkenden fark et ve kayıtlarını tek yerden yönet.",
    tone: "blue",
  },
  {
    number: "02",
    icon: CalendarDays,
    title: "Haftanı önceden gör",
    text: "Seçtiğin dersler anlaşılır bir haftalık programa dönüşsün; değişikliklerini kolayca takip et.",
    tone: "mint",
  },
  {
    number: "03",
    icon: Building2,
    title: "Sınav günün net olsun",
    text: "Yayınlanan sınav planında tarih, saat, salon ve sıra bilgilerine aynı ekrandan ulaş.",
    tone: "violet",
  },
];

const roles = [
  {
    icon: GraduationCap,
    title: "Öğrenci",
    text: "Derslerini seç, programını düzenle ve yayınlanan sınav bilgilerini takip et.",
  },
  {
    icon: UsersRound,
    title: "Akademisyen",
    text: "Sorumlu olduğun dersleri ve sınav planlarını tek panelde görüntüle.",
  },
  {
    icon: LayoutDashboard,
    title: "Yönetici",
    text: "Dersleri, salonları, dönem ayarlarını ve sınav planlarını yönet.",
  },
];

export default function LandingPage() {
  return (
    <main className="landing-page" id="baslangic">
      <header className="landing-nav">
        <a className="landing-brand" href="#baslangic" aria-label="KampüsAkış ana sayfa">
          <span className="landing-brand-icon"><BookOpenCheck size={20} /></span>
          <span>Kampüs<span>Akış</span></span>
        </a>
        <nav className="landing-links" aria-label="Ana sayfa bölümleri">
          <a href="#ozellikler">Özellikler</a>
          <a href="#roller">Kimler için?</a>
          <a href="#akisi-gor">Nasıl işler?</a>
        </nav>
        <Link className="landing-nav-login" to="/login">Giriş yap <ArrowUpRight size={16} /></Link>
      </header>

      <section className="landing-hero">
        <div className="landing-orb landing-orb-one" />
        <div className="landing-orb landing-orb-two" />
        <div className="landing-hero-inner">
          <div className="landing-hero-copy">
            <div className="landing-kicker"><Sparkles size={14} /> AKADEMİK YAŞAMIN YENİ AKIŞI</div>
            <h1>Dönemini planla.<br /><span>Kampüste yolunu bul.</span></h1>
            <p>Ders seçimi, haftalık program ve sınav bilgileri; öğrenci, akademisyen ve yöneticiler için tek bir akışta.</p>
            <div className="landing-actions">
              <Link className="landing-primary" to="/login">Sisteme giriş yap <ArrowRight size={18} /></Link>
              <a className="landing-secondary" href="#ozellikler">Özellikleri keşfet <ArrowDown size={17} /></a>
            </div>
            <div className="landing-trust"><ShieldCheck size={17} /><span>Rolüne göre kişiselleşen, güvenli akademik alan</span></div>
          </div>

          <div className="landing-preview-wrap" aria-label="Örnek öğrenci programı görünümü">
            <div className="landing-preview-glow" />
            <div className="landing-preview-card">
              <div className="preview-topline">
                <div><span className="preview-overline">ÖRNEK DÖNEM GÖRÜNÜMÜ</span><h2>Haftanın akışı</h2></div>
                <span className="preview-calendar"><CalendarDays size={18} /></span>
              </div>
              <div className="preview-week"><span>PZT</span><b>09</b><span>HAFTA</span></div>
              <div className="preview-event preview-event-blue"><span className="preview-time">09:00 — 11:00</span><b>Veri Yapıları</b><span>BLM201 · D-101</span></div>
              <div className="preview-event preview-event-mint"><span className="preview-time">13:00 — 15:00</span><b>Web Programlama</b><span>YMH305 · B-204</span></div>
              <div className="preview-bottom"><span className="preview-status"><i /> Programın hazır</span><span>2 ders</span></div>
            </div>
            <div className="preview-floating preview-floating-top"><span className="floating-icon"><Check size={15} /></span><span><b>Çakışma kontrolü</b><small>Kayıt öncesi doğrulama</small></span></div>
            <div className="preview-floating preview-floating-bottom"><Bot size={17} /><span>Akademik asistan<small>Yanında, ihtiyaç duyduğunda</small></span></div>
          </div>
        </div>
        <a className="landing-scroll-cue" href="#ozellikler"><span>Aşağı kaydır</span><ArrowDown size={15} /></a>
      </section>

      <section className="landing-feature-section" id="ozellikler">
        <div className="landing-section-head">
          <div className="landing-kicker landing-kicker-light">DAHA AZ KARMAŞA, DAHA ÇOK ODAK</div>
          <h2>Akademik döneminin<br /><span>ihtiyaç duyduğu her şey.</span></h2>
          <p>Birbirinden kopuk işlemleri tek bir yerde topla. Her adımda ne yapacağını kolayca gör.</p>
        </div>
        <div className="landing-feature-grid">
          {features.map(({ number, icon: Icon, title, text, tone }) => (
            <article className={`landing-feature-card tone-${tone}`} key={number}>
              <div className="feature-card-top"><span>{number}</span><span className="feature-icon"><Icon size={20} /></span></div>
              <h3>{title}</h3>
              <p>{text}</p>
              <span className="feature-card-line" />
            </article>
          ))}
        </div>
      </section>

      <section className="landing-roles-section" id="roller">
        <div className="landing-roles-copy">
          <div className="landing-kicker landing-kicker-blue">HER ROL İÇİN DOĞRU GÖRÜNÜM</div>
          <h2>Aynı kampüs.<br /><span>Üç net çalışma alanı.</span></h2>
          <p>Giriş yaptığında rolüne uygun sayfalar ve işlemler seni karşılar. Yetkisiz alanlar koruma altındadır.</p>
          <Link className="landing-text-link" to="/login">Giriş ekranına git <ArrowRight size={17} /></Link>
        </div>
        <div className="landing-role-list">
          {roles.map(({ icon: Icon, title, text }, index) => (
            <article className="landing-role-card" key={title}>
              <span className={`role-icon role-icon-${index}`}><Icon size={21} /></span>
              <div><h3>{title}</h3><p>{text}</p></div>
              <span className="role-index">0{index + 1}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-flow-section" id="akisi-gor">
        <div className="landing-flow-heading">
          <div className="landing-kicker landing-kicker-light">KARMAŞIK DEĞİL, ADIM ADIM</div>
          <h2>Dönem boyunca <span>aynı akış.</span></h2>
        </div>
        <div className="landing-flow-steps">
          <article><span>01</span><h3>Giriş yap</h3><p>Hesabınla oturum aç; rolüne özel panele geç.</p></article>
          <article><span>02</span><h3>Dönemini düzenle</h3><p>Derslerini seç, kayıt ve program bilgilerini takip et.</p></article>
          <article><span>03</span><h3>Hazır ol</h3><p>Yayınlanan sınav tarihini ve salonunu kolayca bul.</p></article>
        </div>
      </section>

      <section className="landing-final-cta">
        <div className="cta-spark"><Sparkles size={20} /></div>
        <div><span className="landing-kicker landing-kicker-blue">KAMPÜS AKIŞIN BAŞLASIN</span><h2>Bir sonraki adımın belli.</h2><p>Hesabına giriş yap ve akademik dönemini tek yerden yönet.</p></div>
        <Link className="landing-primary" to="/login">Giriş yap <ArrowRight size={18} /></Link>
      </section>

      <footer className="landing-footer">
        <a className="landing-brand" href="#baslangic"><span className="landing-brand-icon"><BookOpenCheck size={18} /></span><span>Kampüs<span>Akış</span></span></a>
        <span>Akıllı Ders Seçimi ve Sınav Yerleştirme Sistemi</span>
        <a href="#baslangic">Başa dön ↑</a>
      </footer>
    </main>
  );
}
