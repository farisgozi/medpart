import { Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import AuthBridge from "@/components/auth/AuthBridge";
import AppShell from "@/components/layout/AppShell";
import { RequireAuth, RequireRole } from "@/components/guards";
import Home from "@/pages/Home";
import AuthPage from "@/pages/AuthPage";
import Kalender from "@/pages/Kalender";
import EventDetail from "@/pages/EventDetail";
import Tiket from "@/pages/Tiket";
import Tersimpan from "@/pages/Tersimpan";
import Absensi from "@/pages/Absensi";
import Sertifikat from "@/pages/Sertifikat";
import Profil from "@/pages/Profil";
import Verifikasi from "@/pages/Verifikasi";
import NotFound from "@/pages/NotFound";
import PanitiaPengajuan from "@/pages/panitia/PanitiaPengajuan";
import PanitiaEvents from "@/pages/panitia/PanitiaEvents";
import PanitiaEventKelola from "@/pages/panitia/PanitiaEventKelola";
import PanitiaSertifikat from "@/pages/panitia/PanitiaSertifikat";
import AdminPengajuan from "@/pages/admin/AdminPengajuan";
import AdminPengajuanDetail from "@/pages/admin/AdminPengajuanDetail";
import AdminRoleRequests from "@/pages/admin/AdminRoleRequests";
import AdminRekap from "@/pages/admin/AdminRekap";
import AdminUsers from "@/pages/admin/AdminUsers";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <ClerkAuthProvider>
      <AuthBridge />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/sign-in/*" element={<AuthPage mode="sign-in" />} />
        <Route path="/sign-up/*" element={<AuthPage mode="sign-up" />} />
        <Route element={<AppShell />}>
          {/* Public (guest can browse the calendar) */}
          <Route path="/kalender" element={<Kalender />} />
          <Route path="/event/:id" element={<EventDetail />} />
          <Route path="/verifikasi/:kode" element={<Verifikasi />} />
          {/* Mahasiswa (every signed-in role) */}
          <Route path="/tiket/:id" element={<RequireAuth><Tiket /></RequireAuth>} />
          <Route path="/tersimpan" element={<RequireAuth><Tersimpan /></RequireAuth>} />
          <Route path="/absensi" element={<RequireAuth><Absensi /></RequireAuth>} />
          <Route path="/sertifikat" element={<RequireAuth><Sertifikat /></RequireAuth>} />
          <Route path="/profil" element={<RequireAuth><Profil /></RequireAuth>} />
          {/* Panitia Event */}
          <Route path="/panitia/pengajuan" element={<RequireRole roles={["panitia"]}><PanitiaPengajuan /></RequireRole>} />
          <Route path="/panitia/event" element={<RequireRole roles={["panitia", "admin"]}><PanitiaEvents /></RequireRole>} />
          <Route path="/panitia/event/:id" element={<RequireRole roles={["panitia", "admin"]}><PanitiaEventKelola /></RequireRole>} />
          <Route path="/panitia/sertifikat" element={<RequireRole roles={["panitia", "admin"]}><PanitiaSertifikat /></RequireRole>} />
          {/* Admin Sistem */}
          <Route path="/admin/pengajuan" element={<RequireRole roles={["admin"]}><AdminPengajuan /></RequireRole>} />
          <Route path="/admin/pengajuan/:id" element={<RequireRole roles={["admin"]}><AdminPengajuanDetail /></RequireRole>} />
          <Route path="/admin/role" element={<RequireRole roles={["admin"]}><AdminRoleRequests /></RequireRole>} />
          <Route path="/admin/rekap" element={<RequireRole roles={["admin"]}><AdminRekap /></RequireRole>} />
          <Route path="/admin/users" element={<RequireRole roles={["admin"]}><AdminUsers /></RequireRole>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <Toaster richColors position="bottom-right" />
    </ClerkAuthProvider>
  );
}
