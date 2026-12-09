import { Link } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import { Award, CalendarDays, QrCode } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { LogoMark } from "@/components/common";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: CalendarDays, title: "Kalender event kampus", text: "Telusuri seminar, workshop, dan lomba berdasarkan tanggal." },
  { icon: QrCode, title: "Tiket digital & absensi QR", text: "Daftar sekali, check-in dan check-out cukup memindai QR." },
  { icon: Award, title: "E-sertifikat otomatis", text: "Sertifikat terkirim untuk peserta berstatus Hadir." },
];

export default function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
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
            {mode === "sign-in" ? "Event kampus dalam satu tempat" : "Daftar dengan email kampus, lalu lengkapi NIM di profil."}
          </p>
        </div>
        <div data-testid={mode === "sign-in" ? "clerk-sign-in" : "clerk-sign-up"}>
          {mode === "sign-in" ? (
            <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
          ) : (
            <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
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
