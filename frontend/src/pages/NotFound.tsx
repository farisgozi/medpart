import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/common";

export default function NotFound() {
  return (
    <EmptyState
      testId="not-found"
      icon={<Compass className="h-6 w-6" />}
      title="Halaman tidak ditemukan"
      description="Tautan yang kamu buka tidak tersedia."
      action={<Link to="/kalender" className={buttonVariants()} data-testid="not-found-calendar-link">Ke kalender event</Link>}
    />
  );
}
