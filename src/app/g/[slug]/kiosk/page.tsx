import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { Kiosk } from "@/features/attendance/components/kiosk";
import { requireGym } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Kiosco de ingreso" };

export default async function KioskPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { staff: true });
  return (
    <div className="relative">
      <Link href={`/g/${slug}/admin/attendance`} className="absolute top-4 right-4 z-10 rounded-full p-2 text-muted-foreground hover:bg-white/5 hover:text-foreground" aria-label="Cerrar kiosco">
        <X className="size-5" />
      </Link>
      <Kiosk gymId={ctx.gym.id} slug={slug} gymName={ctx.gym.name} />
    </div>
  );
}
