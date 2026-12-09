import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Award, CalendarDays, Loader2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/common";
import { useAuth } from "@/components/auth/AuthProvider";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: CalendarDays, title: "Kalender event kampus", text: "Telusuri seminar, workshop, dan lomba berdasarkan tanggal." },
  { icon: QrCode, title: "Tiket digital & absensi QR", text: "Daftar sekali, check-in dan check-out cukup memindai QR." },
  { icon: Award, title: "E-sertifikat otomatis", text: "Sertifikat terkirim untuk peserta berstatus Hadir." },
];

export default function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const navigate = useNavigate();
  const { login, register } = useAuth();
  const [pending, setPending] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [nama, setNama] = useState("");
  const [nim, setNim] = useState("");

  const goHome = () => navigate("/", { replace: true });

  const onSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    try {
      await login(loginId.trim(), password);
      toast.success("Selamat datang!");
      goHome();
    } catch (err) {
      toast.error(errorMessage(err, "Gagal masuk"));
    } finally {
      setPending(false);
    }
  };

  const onSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nama.trim().length < 2) return toast.error("Nama wajib diisi");
    if (!/^\d{8,15}$/.test(nim)) return toast.error("NIM 8–15 digit angka");
    setPending(true);
    try {
      await register({ email: email.trim(), password, nama: nama.trim(), nim });
      toast.success("Akun berhasil dibuat");
      goHome();
    } catch (err) {
      toast.error(errorMessage(err, "Gagal mendaftar"));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="min-h-svh bg-page lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <img
          src="https://images.unsplash.com/photo-1758270704286-83476deb3bd1?crop=entropy&cs=srgb&fm=jpg&q=70&w=1400"
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-20 mix-blend-luminosity"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-navy/70 via-navy/85 to-navy-deep" />
        <div className="relative flex items-center gap-3">
          <LogoMark className="bg-white text-navy shadow-none" />
          <span className="text-xl font-extrabold">Medpart</span>
        </div>
        <div className="relative max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D6E4FA]">Sistem Media Partner Organisasi</p>
          <h2 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight">Event kampus dalam satu tempat.</h2>
          <div className="mt-8 space-y-5">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
                  <f.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="text-sm text-[#D6E4FA]">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-[#D6E4FA]">Untuk mahasiswa, panitia event, dan admin sistem.</p>
      </aside>

      <section className="flex flex-col items-center px-4 py-10 sm:justify-center">
        <div className="mb-6 w-full max-w-[400px] animate-fade-up">
          <LogoMark size="lg" className="lg:hidden" />
          <h1 data-testid="auth-title" className="mt-4 text-3xl font-extrabold tracking-tight text-navy lg:mt-0">
            {mode === "sign-in" ? "Medpart" : "Buat akun Medpart"}
          </h1>
          <p className="mt-1 text-sm text-slate-mp">
            {mode === "sign-in" ? "Masuk dengan email atau NIM" : "Daftar sebagai mahasiswa — email kampus & NIM."}
          </p>
        </div>

        <div className="w-full max-w-[400px]" data-testid={mode === "sign-in" ? "auth-sign-in" : "auth-sign-up"}>
          {mode === "sign-in" ? (
            <form onSubmit={onSignIn} className="mp-card space-y-4 p-5" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login">Email atau NIM</Label>
                <Input
                  id="login"
                  data-testid="sign-in-login"
                  className="mp-input"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Kata sandi</Label>
                <Input
                  id="password"
                  data-testid="sign-in-password"
                  className="mp-input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <Button type="submit" disabled={pending} className="mp-btn w-full" data-testid="sign-in-submit">
                {pending && <Loader2 className="h-4 w-4 animate-spin" />} Masuk
              </Button>
              <p className="text-center text-sm text-slate-mp">
                Belum punya akun?{" "}
                <Link to="/sign-up" className="font-semibold text-navy hover:underline">
                  Daftar
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={onSignUp} className="mp-card space-y-4 p-5" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  data-testid="sign-up-email"
                  className="mp-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-password">Kata sandi</Label>
                <Input
                  id="signup-password"
                  data-testid="sign-up-password"
                  className="mp-input"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nama">Nama lengkap</Label>
                <Input id="nama" data-testid="sign-up-nama" className="mp-input" value={nama} onChange={(e) => setNama(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nim">NIM</Label>
                <Input
                  id="nim"
                  data-testid="sign-up-nim"
                  className="mp-input"
                  inputMode="numeric"
                  value={nim}
                  onChange={(e) => setNim(e.target.value.replace(/\D/g, ""))}
                  placeholder="418250100XX"
                  required
                />
              </div>
              <Button type="submit" disabled={pending} className="mp-btn w-full" data-testid="sign-up-submit">
                {pending && <Loader2 className="h-4 w-4 animate-spin" />} Daftar
              </Button>
              <p className="text-center text-sm text-slate-mp">
                Sudah punya akun?{" "}
                <Link to="/sign-in" className="font-semibold text-navy hover:underline">
                  Masuk
                </Link>
              </p>
            </form>
          )}
        </div>

        <Link
          to="/kalender"
          data-testid="guest-calendar-button"
          className={cn(buttonVariants({ variant: "outline" }), "mp-btn mt-4 w-full max-w-[400px] border-navy text-navy hover:bg-[#F1F5FB] hover:text-navy")}
        >
          Lihat kalender tanpa masuk
        </Link>
      </section>
    </div>
  );
}