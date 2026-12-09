import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function LogoMark({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const s = size === "lg" ? "h-14 w-14 text-3xl rounded-2xl" : size === "sm" ? "h-8 w-8 text-base rounded-lg" : "h-10 w-10 text-xl rounded-xl";
  return (
    <div className={cn("flex shrink-0 items-center justify-center bg-navy font-extrabold text-white shadow-md shadow-navy/20", s, className)}>
      M
    </div>
  );
}

export function PageHeader({ title, subtitle, action, testId }: { title: string; subtitle?: ReactNode; action?: ReactNode; testId?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 animate-fade-up">
      <div className="min-w-0">
        <h1 data-testid={testId ?? "page-title"} className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-slate-mp">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function BackLink({ to, label = "Kembali", testId = "back-link" }: { to: string; label?: string; testId?: string }) {
  return (
    <Link to={to} data-testid={testId} className="mb-3 inline-flex items-center gap-0.5 text-sm font-semibold text-navy transition-colors hover:text-navy-hover">
      <ChevronLeft className="h-4 w-4" />
      {label}
    </Link>
  );
}

type Tone = "teal" | "green" | "red" | "amber" | "navy" | "slate";
const TONE_TEXT: Record<Tone, string> = {
  teal: "text-teal-mp",
  green: "text-green-mp",
  red: "text-red-mp",
  amber: "text-amber-mp",
  navy: "text-navy",
  slate: "text-slate-mp",
};
const TONE_BADGE: Record<Tone, string> = {
  teal: "bg-[#CCFBF1] text-teal-mp border-[#99F6E4]",
  green: "bg-[#DCFCE7] text-green-mp border-[#BBF7D0]",
  red: "bg-[#FEE2E2] text-red-mp border-[#FECACA]",
  amber: "bg-[#FEF3C7] text-amber-mp border-[#FDE68A]",
  navy: "bg-navy-muted text-navy border-[#C9D8EE]",
  slate: "bg-[#F1F5F9] text-slate-mp border-line",
};

export function StatusText({ tone, children, className, testId }: { tone: Tone; children: ReactNode; className?: string; testId?: string }) {
  return (
    <p data-testid={testId} className={cn("text-xs font-semibold", TONE_TEXT[tone], className)}>
      {children}
    </p>
  );
}

export function Pill({ tone, children, className, testId }: { tone: Tone; children: ReactNode; className?: string; testId?: string }) {
  return (
    <span data-testid={testId} className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", TONE_BADGE[tone], className)}>
      {children}
    </span>
  );
}

export function EmptyState({ title, description, action, icon, testId = "empty-state" }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="mp-card flex flex-col items-center px-6 py-10 text-center animate-fade-up">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-muted text-navy">{icon ?? <Inbox className="h-6 w-6" />}</div>
      <p className="font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-mp">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function KeyValue({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-3 py-1.5 text-sm sm:grid-cols-[120px_1fr]">
      <span className="text-slate-mp">{label}</span>
      <span data-testid={testId} className="font-semibold text-ink">
        {value}
      </span>
    </div>
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" data-testid="loading-skeleton">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="mp-card h-24 animate-pulse bg-white/70" />
      ))}
    </div>
  );
}

export function ErrorNote({ message = "Data belum dapat dimuat. Periksa koneksi lalu coba lagi.", testId = "error-note" }: { message?: string; testId?: string }) {
  return (
    <div data-testid={testId} className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-red-mp">
      {message}
    </div>
  );
}
