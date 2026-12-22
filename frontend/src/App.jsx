import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import StudentPage from "./pages/StudentPage";
import StudentExamsPage from "./pages/StudentExamsPage";
import LecturerPage from "./pages/LecturerPage";
import AssistantPage from "./pages/AssistantPage";
import AdminPage from "./pages/AdminPage";
import TestPage from "./pages/TestPage";
import { dashboardPath } from "./demoAccounts";
import http from "./api/http";
import "./dashboard.css";

function Protected({ user, roles, children }) {
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.rol)) return <main className="mx-auto mt-12 max-w-2xl rounded-xl border border-rose-200 bg-rose-50 p-5 text-rose-800">Bu sayfaya erişim yetkiniz bulunmamaktadır (403).</main>;
  return children;
}

export default function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
  });
  const [checking, setChecking] = useState(Boolean(localStorage.getItem("token")));

  useEffect(() => {
    if (!localStorage.getItem("token")) return;
    http.get("/auth/me").then(({ data }) => {
      setUser(data); localStorage.setItem("user", JSON.stringify(data));
    }).catch(() => {
      localStorage.removeItem("token"); localStorage.removeItem("user"); setUser(null);
    }).finally(() => setChecking(false));
  }, []);

  const logout = () => { localStorage.removeItem("token"); localStorage.removeItem("user"); setUser(null); };
  if (checking) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Oturum denetleniyor…</div>;
  return (
    <BrowserRouter>
      <Navbar user={user} onLogout={logout} />
      <Routes>
        <Route path="/" element={user ? <Navigate to={dashboardPath(user.rol)} replace /> : <LandingPage />} />
        <Route path="/login" element={user ? <Navigate to={dashboardPath(user.rol)} replace /> : <LoginPage onLogin={setUser} />} />
        <Route path="/student" element={<Protected user={user} roles={["Ogrenci"]}><StudentPage user={user} /></Protected>} />
        <Route path="/student/exams" element={<Protected user={user} roles={["Ogrenci"]}><StudentExamsPage user={user} /></Protected>} />
        <Route path="/lecturer" element={<Protected user={user} roles={["Akademisyen"]}><LecturerPage user={user} /></Protected>} />
        <Route path="/admin" element={<Protected user={user} roles={["Admin"]}><AdminPage user={user} /></Protected>} />
        <Route path="/test" element={<Protected user={user} roles={["Test"]}><TestPage onLogin={setUser} /></Protected>} />
        <Route path="/assistant" element={<Protected user={user} roles={["Ogrenci", "Akademisyen", "Admin"]}><AssistantPage user={user} /></Protected>} />
        <Route path="*" element={<Navigate to={user ? dashboardPath(user.rol) : "/"} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
