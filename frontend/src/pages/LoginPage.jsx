import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, BookOpenCheck, Eye, EyeOff } from "lucide-react";
import http from "../api/http";
import { LOGIN_ACCOUNTS, dashboardPath } from "../demoAccounts";

export default function LoginPage({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setPassword("");
    setShowPassword(false);
    setError("");
    setInfo("");
  };

  const goToRole = (role) => navigate(dashboardPath(role));
  const signIn = async (loginEmail = email, loginPassword = password) => {
    setBusy(true); setError(""); setInfo("");
    try {
      const { data } = await http.post(mode === "login" ? "/auth/login" : "/auth/register", mode === "login"
        ? { email: loginEmail.trim(), password: loginPassword }
        : { adSoyad: name.trim(), email: loginEmail.trim(), password: loginPassword });
      if (mode === "register") { changeMode("login"); setInfo("Hesap oluşturuldu. E-posta ve şifrenizle giriş yapabilirsiniz."); return; }
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      onLogin(data.user); goToRole(data.user.rol);
    } catch (err) {
      setError(err.response?.data?.message || "Sunucuya bağlanılamadı. API'nin çalıştığını kontrol edin.");
    } finally { setBusy(false); }
  };

  const demoLogin = async (role) => {
    const account = LOGIN_ACCOUNTS.find((item) => item.role === role);
    if (!account) return;
    setBusy(true); setError(""); setInfo("");
    try {
      for (const loginEmail of account.emails) {
        try {
          const { data } = await http.post("/auth/login", { email: loginEmail, password: account.password });
          localStorage.setItem("token", data.token); localStorage.setItem("user", JSON.stringify(data.user));
          onLogin(data.user); goToRole(data.user.rol);
          return;
        } catch (err) {
          if (err.response?.status !== 401) throw err;
        }
      }
      setError("Demo hesabı bulunamadı veya devre dışı. Hesap bilgilerini yöneticiden kontrol edin.");
    } catch (err) {
      setError(err.response?.data?.message || (err.response
        ? "Demo girişi başarısız oldu. Geliştirme veritabanında test hesaplarının oluşturulduğunu kontrol edin."
        : "Sunucuya bağlanılamadı. PostgreSQL ve API'nin çalıştığını kontrol edin."));
    }
    finally { setBusy(false); }
  };

  return (
    <main className="login-shell">
      <section className="login-hero">
        <div className="brand-mark"><BookOpenCheck size={22} /><span>Kampüs<span className="brand-light">Akış</span></span></div>
        <div className="hero-copy">
          <div className="eyebrow">AKADEMİK YAŞAM TEK YERDE</div>
          <h1>Dönemini planla.<br /><span>Geleceğine odaklan.</span></h1>
          <p>Ders seçimi, haftalık program ve sınav yerleşimin. Hepsi anlaşılır, güncel ve tek bir panelde.</p>
          <div className="hero-points">
            <div><b>01</b><span>Akıllı ders seçimi</span></div>
            <div><b>02</b><span>Çakışmasız sınav takvimi</span></div>
            <div><b>03</b><span>Her soruna hazır asistan</span></div>
          </div>
        </div>
        <div className="hero-foot"><span className="status-dot" /> 2026–2027 Güz dönemi · Kocaeli Sağlık ve Teknoloji Üniversitesi</div>
      </section>
      <section className="login-side">
        <div className="login-card">
          <Link className="login-home-link" to="/"><ArrowLeft size={15} /> Ana sayfaya dön</Link>
          <div className="mobile-brand brand-mark"><BookOpenCheck size={21} /><span>Kampüs<span className="brand-light">Akış</span></span></div>
          <div className="login-heading">
            <div className="welcome-pill">Hoş geldiniz</div>
            <h2>{mode === "login" ? "Hesabınıza giriş yapın" : "Öğrenci hesabı oluşturun"}</h2>
            <p>{mode === "login" ? "Akademik yolculuğunuza kaldığınız yerden devam edin." : "Yeni hesabınız otomatik öğrenci rolüyle açılır."}</p>
          </div>
          <div className="auth-tabs">
            <button className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")}>Giriş yap</button>
            <button className={mode === "register" ? "active" : ""} onClick={() => changeMode("register")}>Kayıt ol</button>
          </div>
          {error && <div className="form-alert error"><AlertCircle size={17} />{error}</div>}
          {info && <div className="form-alert success">{info}</div>}
          <form className="login-form" onSubmit={(e) => { e.preventDefault(); signIn(); }}>
            {mode === "register" && <label>Ad soyad<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required placeholder="Adınız ve soyadınız" /></label>}
            <label>E-posta adresi<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="ornek@universite.edu.tr" /></label>
            <label>Şifre<span className="password-wrap"><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} maxLength={128} required placeholder="En az 8 karakter; harf ve rakam" /><button type="button" aria-label="Şifreyi göster" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            <button className="submit-button" disabled={busy}>{busy ? "Bağlanıyor..." : mode === "login" ? <>Giriş yap <ArrowRight size={18} /></> : <>Hesabımı oluştur <ArrowRight size={18} /></>}</button>
          </form>
          {mode === "login" && <section className="demo-area" aria-label="Test hesapları">
            <div className="demo-heading">
              <span className="demo-icon"><BookOpenCheck size={15} /></span>
              <div><h3>Demo hesapları</h3><p>Rolü seçin, test panelini hemen açın.</p></div>
            </div>
            <div className="demo-buttons">{LOGIN_ACCOUNTS.map(({ role, label }) => <button key={role} disabled={busy} onClick={() => demoLogin(role)}>{label}<ArrowRight size={14} /></button>)}</div>
            <small>Test işlemleri ortak demo verilerinde görünür.</small>
          </section>}
          <div className="login-privacy">Güvenli oturum · Şifreler korumalı olarak saklanır</div>
        </div>
      </section>
    </main>
  );
}
