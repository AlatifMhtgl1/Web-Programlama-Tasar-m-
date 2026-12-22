import { Link, useLocation, useNavigate } from "react-router-dom";
import { BookOpenCheck, Bot, CalendarDays, LayoutDashboard, LogOut } from "lucide-react";

export default function Navbar({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  if (!user) return null;

  const roleName = user.rol === "Ogrenci" ? "Öğrenci" : user.rol === "Akademisyen" ? "Akademisyen" : user.rol === "Test" ? "Test kullanıcısı" : "Yönetici";
  const initials = (user.adSoyad || "Kampüs").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("tr-TR");
  const homePath = user.rol === "Admin" ? "/admin" : user.rol === "Akademisyen" ? "/lecturer" : user.rol === "Test" ? "/test" : "/student";
  const links = user.rol === "Test"
    ? [{ to: "/test", label: "Test merkezi", icon: LayoutDashboard }]
    : user.rol === "Ogrenci"
    ? [
      { to: "/student", label: "Derslerim", icon: LayoutDashboard },
      { to: "/student/exams", label: "Sınav takvimim", icon: CalendarDays },
    ]
    : [{ to: homePath, label: user.rol === "Admin" ? "Yönetim merkezi" : "Akademisyen paneli", icon: LayoutDashboard }];

  const handleLogout = () => {
    onLogout();
    navigate("/login");
  };

  return (
    <nav className="app-navbar" aria-label="Ana gezinme">
      <div className="app-navbar-inner">
        <Link className="app-brand" to={homePath}>
          <span className="app-brand-mark"><BookOpenCheck size={18} /></span>
          <span>KampüsAkış</span>
        </Link>
        <div className="app-nav-links">
          {links.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className={`app-nav-link ${location.pathname === to ? "active" : ""}`}>
              <Icon size={14} /> {label}
            </Link>
          ))}
          {user.rol !== "Test" && <Link to="/assistant" className={`app-nav-link ${location.pathname === "/assistant" ? "active" : ""}`}>
            <Bot size={14} /> Asistan
          </Link>}
          <div className="app-user-chip" title={`${user.adSoyad} · ${roleName}`}>
            <span className="app-user-avatar">{initials}</span>
            <span className="app-user-meta"><strong>{user.adSoyad}</strong><span>{roleName}</span></span>
          </div>
          <button className="app-logout" onClick={handleLogout} type="button">
            <LogOut size={14} /> Çıkış
          </button>
        </div>
      </div>
    </nav>
  );
}
