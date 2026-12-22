export const DEMO_ROLES = [
  { role: "Ogrenci", label: "Öğrenci", emails: ["ogrenci@kampusakisi.test"], password: "Ogrenci2026!Demo" },
  { role: "Akademisyen", label: "Akademisyen", emails: ["akademisyen@kampusakisi.test1", "akademisyen@kampusakisi.test"], password: "Akademisyen2026!Demo" },
  { role: "Admin", label: "Yönetici", emails: ["admin@kampusakisi.test"], password: "AkisAdmin2026!Demo" },
];

export const TEST_ACCOUNT = {
  role: "Test",
  label: "Test paneli",
  emails: ["testwebprogramlama@kampusakisi.test"],
  password: "TestWebProgramlama2026!",
};

export const LOGIN_ACCOUNTS = [...DEMO_ROLES, TEST_ACCOUNT];

export function dashboardPath(role) {
  if (role === "Admin") return "/admin";
  if (role === "Akademisyen") return "/lecturer";
  if (role === "Test") return "/test";
  return "/student";
}
