import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, BookOpenCheck, GraduationCap, ShieldCheck, Users } from "lucide-react";
import http from "../api/http";
import { DEMO_ROLES, dashboardPath } from "../demoAccounts";

const ROLE_DETAILS = {
  Ogrenci: { description: "Ders kataloğu, dönem planı ve sınav takvimi.", icon: GraduationCap },
  Akademisyen: { description: "Ders listeleri, öğrenci bilgileri ve sınav tercihleri.", icon: BookOpenCheck },
  Admin: { description: "Kullanıcılar, dersler, dönem ayarları ve sınav planı.", icon: ShieldCheck },
};

export default function TestPage({ onLogin }) {
  const [busyRole, setBusyRole] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const enterRole = async (account) => {
    setBusyRole(account.role);
    setError("");
    try {
      for (const email of account.emails) {
        try {
          const { data } = await http.post("/auth/login", { email, password: account.password });
          localStorage.setItem("token", data.token);
          localStorage.setItem("user", JSON.stringify(data.user));
          onLogin(data.user);
          navigate(dashboardPath(data.user.rol));
          return;
        } catch (err) {
          if (err.response?.status !== 401) throw err;
        }
      }
      setError(`${account.label} demo hesabına giriş yapılamadı. Hesap etkinliğini ve şifresini kontrol edin.`);
    } catch (err) {
      setError(err.response?.data?.message || "API'ye ulaşılamadı. Biraz sonra yeniden deneyin.");
    } finally {
      setBusyRole("");
    }
  };

  return (
    <main className="mx-auto min-h-[calc(100vh-64px)] max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-8 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-7 text-white sm:p-10">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-sky-100">
          <Users size={14} /> PROJE DEĞERLENDİRME TEST MERKEZİ
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Tüm rolleri tek yerden deneyin</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
          Öğrenci, akademisyen ve yönetici panellerini ayrı demo hesaplarıyla açın. Rol değiştirmek için bu test hesabıyla yeniden giriş yapın.
        </p>
        <div className="mt-5 flex items-center gap-2 text-xs text-slate-300"><BookOpenCheck size={15} /> KampüsAkış · Web Programlama proje testi</div>
      </header>

      {error && <div role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle size={17} />{error}</div>}

      <section aria-label="Test edilebilir kullanıcı rolleri">
        <div className="mb-4">
          <h2 className="text-xl font-bold text-slate-900">Test edilebilir paneller</h2>
          <p className="mt-1 text-sm text-slate-600">Her panel ayrı demo hesabıyla açılır; veriler canlı demo sisteminde ortaktır.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {DEMO_ROLES.map((account) => {
            const Icon = ROLE_DETAILS[account.role].icon;
            return (
              <article key={account.role} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-sky-50 text-sky-700"><Icon size={21} /></span>
                <h3 className="text-lg font-bold text-slate-900">{account.label}</h3>
                <p className="mt-2 min-h-12 text-sm leading-5 text-slate-600">{ROLE_DETAILS[account.role].description}</p>
                <button type="button" disabled={Boolean(busyRole)} onClick={() => enterRole(account)} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 text-sm font-semibold text-white hover:bg-sky-800 disabled:cursor-wait disabled:opacity-60">
                  {busyRole === account.role ? "Bağlanıyor..." : `${account.label} panelini aç`}
                  {busyRole !== account.role && <ArrowRight size={16} />}
                </button>
              </article>
            );
          })}
        </div>
      </section>
      <p className="mt-6 text-xs leading-5 text-slate-500">Test işlemlerinde gerçek kişisel veri kullanmayın. Hesaptan çıkıp test hesabına tekrar giriş yaparak başka bir rol seçebilirsiniz.</p>
    </main>
  );
}
