import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Show, useClerk } from "@clerk/react";
import {
  Award, BarChart3, Bookmark, CalendarDays, CheckSquare, FilePlus2, FileBadge, Layers, LogIn, LogOut, Menu, QrCode, UserCheck,
  UserRound, Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { buttonVariants } from "@/components/ui/button";
import { LogoMark } from "@/components/common";
import NotificationBell from "@/components/layout/NotificationBell";
import { useMe } from "@/hooks/useMe";
import type { Role } from "@/lib/types";
import { endSession } from "@/lib/session";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  short: string;
  to: string;
  icon: LucideIcon;
  id: string;
}

const MAHASISWA: NavItem[] = [
  { id: "kalender", label: "Kalender Event", short: "Kalender", to: "/kalender", icon: CalendarDays },
  { id: "tersimpan", label: "Event Tersimpan", short: "Tersimpan", to: "/tersimpan", icon: Bookmark },
  { id: "absensi", label: "Tiket & Absensi", short: "Absensi", to: "/absensi", icon: QrCode },
  { id: "sertifikat", label: "Sertifikat Saya", short: "Sertifikat", to: "/sertifikat", icon: Award },
];

function panitiaNav(role: Role): NavItem[] {
  const items: NavItem[] = [];
  if (role === "panitia") items.push({ id: "panitia-pengajuan", label: "Pengajuan Event", short: "Pengajuan", to: "/panitia/pengajuan", icon: FilePlus2 });
  items.push(
    { id: "panitia-event", label: role === "admin" ? "Kelola Semua Event" : "Kelola Event & QR", short: "Kelola", to: "/panitia/event", icon: Layers },
    { id: "panitia-sertifikat", label: "Penerbitan Sertifikat", short: "Sertifikat", to: "/panitia/sertifikat", icon: FileBadge },
  );
  return items;
}

const ADMIN: NavItem[] = [
  { id: "admin-pengajuan", label: "Persetujuan Event", short: "Persetujuan", to: "/admin/pengajuan", icon: CheckSquare },
  { id: "admin-role", label: "Permintaan Role", short: "Role", to: "/admin/role", icon: UserCheck },
  { id: "admin-rekap", label: "Rekap & Statistik", short: "Rekap", to: "/admin/rekap", icon: BarChart3 },
  { id: "admin-users", label: "Kelola Pengguna", short: "Pengguna", to: "/admin/users", icon: Users },
];

function sections(role: Role | undefined) {
  const out: { heading: string; items: NavItem[] }[] = [{ heading: "Mahasiswa", items: MAHASISWA }];
  if (role === "panitia" || role === "admin") out.push({ heading: "Panitia Event", items: panitiaNav(role) });
  if (role === "admin") out.push({ heading: "Admin Sistem", items: ADMIN });
  return out;
}

const ROLE_LABEL: Record<Role, string> = { admin: "Admin Sistem", panitia: "Panitia Event", mahasiswa: "Mahasiswa" };

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { me } = useMe();
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {sections(me?.role).map((s) => (
        <div key={s.heading}>
          <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#8E9EB8]">{s.heading}</p>
          <div className="space-y-0.5">
            {s.items.map((it) => (
              <NavLink
                key={it.id}
                to={it.to}
                onClick={onNavigate}
                data-testid={`sidebar-${it.id}`}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive ? "bg-[#EBF2FC] font-semibold text-navy" : "text-ink-soft hover:bg-page hover:text-ink",
                  )
                }
              >
                <it.icon className="h-[18px] w-[18px]" />
                {it.label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function AccountBlock() {
  const { me } = useMe();
  const { signOut } = useClerk();
  return (
    <div className="border-t border-line p-3">
      <Show when="signed-in">
        <Link to="/profil" data-testid="sidebar-profil" className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-page">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-muted text-sm font-bold text-navy">
            {(me?.nama || me?.email || "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p data-testid="sidebar-user-name" className="truncate text-sm font-semibold text-ink">{me?.nama || me?.email || "Akun saya"}</p>
            <p data-testid="sidebar-user-role" className="text-xs text-slate-mp">{me ? ROLE_LABEL[me.role] : "Memuat…"}</p>
          </div>
        </Link>
        <button
          data-testid="sidebar-logout-button"
          onClick={() => endSession(signOut)}
          className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-mp transition-colors hover:bg-[#FEF2F2] hover:text-red-mp"
        >
          <LogOut className="h-4 w-4" /> Keluar
        </button>
      </Show>
      <Show when="signed-out">
        <Link to="/sign-in" data-testid="sidebar-login-button" className={cn(buttonVariants(), "mp-btn w-full gap-2")}>
          <LogIn className="h-4 w-4" /> Masuk
        </Link>
      </Show>
    </div>
  );
}

function BottomNav({ onMenu }: { onMenu: () => void }) {
  const { me } = useMe();
  const extended = me?.role === "panitia" || me?.role === "admin";
  return (
    <nav
      data-testid="bottom-nav"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2E8F0] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className={cn("grid", extended ? "grid-cols-5" : "grid-cols-4")}>
        {MAHASISWA.map((it) => (
          <NavLink
            key={it.id}
            to={it.to}
            data-testid={`tab-${it.id}`}
            className={({ isActive }) =>
              cn("relative flex flex-col items-center gap-1 pb-2.5 pt-3 text-[11px] transition-colors", isActive ? "font-bold text-navy" : "text-[#64748B]")
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn("absolute top-0 h-[3px] w-8 rounded-b-full bg-navy transition-opacity", isActive ? "opacity-100" : "opacity-0")} />
                <it.icon className="h-5 w-5" />
                {it.short}
              </>
            )}
          </NavLink>
        ))}
        {extended && (
          <button data-testid="tab-kelola" onClick={onMenu} className="flex flex-col items-center gap-1 pb-2.5 pt-3 text-[11px] text-[#64748B]">
            <Menu className="h-5 w-5" />
            Kelola
          </button>
        )}
      </div>
    </nav>
  );
}

export default function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  return (
    <div className="min-h-svh bg-page text-ink md:flex">
      {/* Desktop sidebar */}
      <aside data-testid="desktop-sidebar" className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-line bg-white md:flex">
        <Link to="/" className="flex items-center gap-3 border-b border-line px-5 py-5" data-testid="sidebar-brand">
          <LogoMark />
          <div>
            <p className="text-lg font-extrabold leading-tight text-navy">Medpart</p>
            <p className="text-[11px] font-medium text-slate-mp">Event kampus dalam satu tempat</p>
          </div>
        </Link>
        <SideNav />
        <AccountBlock />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar: brand on mobile, utilities on both */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line/70 bg-page/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5 md:hidden" data-testid="mobile-brand">
            <LogoMark size="sm" />
            <span className="text-base font-extrabold text-navy">Medpart</span>
          </Link>
          <p className="hidden text-sm text-slate-mp md:block" data-testid="topbar-tagline">
            Sistem Media Partner Organisasi
          </p>
          <div className="flex items-center gap-1">
            <Show when="signed-in">
              <NotificationBell />
              <Link
                to="/profil"
                data-testid="topbar-profile-link"
                aria-label="Profil"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-navy-muted hover:text-navy md:hidden"
              >
                <UserRound className="h-5 w-5" />
              </Link>
            </Show>
            <Show when="signed-out">
              <Link to="/sign-in" data-testid="topbar-login-button" className={cn(buttonVariants({ size: "sm" }), "h-9 rounded-xl px-4 font-semibold")}>
                Masuk
              </Link>
            </Show>
          </div>
        </header>

        <main key={location.pathname} className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-12 lg:px-8 animate-fade-up">
          <Outlet />
        </main>
      </div>

      <BottomNav onMenu={() => setMenuOpen(true)} />
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="flex w-72 flex-col p-0" data-testid="mobile-menu-sheet">
          <SheetHeader className="border-b border-line">
            <SheetTitle className="flex items-center gap-2.5">
              <LogoMark size="sm" /> <span className="font-extrabold text-navy">Medpart</span>
            </SheetTitle>
          </SheetHeader>
          <SideNav onNavigate={() => setMenuOpen(false)} />
          <AccountBlock />
        </SheetContent>
      </Sheet>
    </div>
  );
}
