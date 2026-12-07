import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Check, Gift, Megaphone, PartyPopper, Trash2, Trophy } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { deleteNotification, markAllNotificationsRead, markNotificationRead } from "@/features/notifications/actions";
import { requireGym } from "@/lib/auth/session";
import { formatRelative } from "@/lib/format";
import { safeNext } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notificaciones" };

const ICONS = { announcement: Megaphone, challenge_completed: Trophy, welcome: PartyPopper } as const;
const iconFor = (type: string) => (type.startsWith("redemption_") ? Gift : (ICONS[type as keyof typeof ICONS] ?? Bell));

export default async function NotificationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const { data: items } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .eq("user_id", ctx.user.id)
    .or(`gym_id.is.null,gym_id.eq.${ctx.gym.id}`)
    .order("created_at", { ascending: false })
    .limit(100);
  const unread = (items ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notificaciones"
        description={unread ? `${unread} sin leer` : "Estás al día."}
        actions={
          unread > 0 ? (
            <ActionButton action={markAllNotificationsRead} payload={{ gymId: ctx.gym.id }}>
              <Check /> Marcar todas como leídas
            </ActionButton>
          ) : undefined
        }
      />
      {(items ?? []).length === 0 ? (
        <EmptyState icon={Bell} title="No hay notificaciones" description="Acá vas a ver los anuncios, los resultados de los desafíos y las novedades de tus premios." />
      ) : (
        <ul className="gymos-card divide-y">
          {items!.map((n) => {
            const Icon = iconFor(n.type);
            const href = n.link ? safeNext(n.link, "") : "";
            return (
              <li key={n.id} className={cn("flex items-start gap-3 p-4", !n.read_at && "bg-brand-soft/40")}>
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.04] text-brand-highlight">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Sin leer" />}
                    {href ? (
                      <Link href={href} className="truncate text-sm font-medium hover:underline">
                        {n.title}
                      </Link>
                    ) : (
                      <span className="truncate text-sm font-medium">{n.title}</span>
                    )}
                  </div>
                  {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                  <div className="mt-1 text-xs text-muted-foreground">{formatRelative(n.created_at)}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {!n.read_at && (
                    <ActionButton action={markNotificationRead} payload={{ id: n.id }} variant="ghost" size="icon-sm">
                      <Check />
                      <span className="sr-only">Marcar como leída</span>
                    </ActionButton>
                  )}
                  <ActionButton action={deleteNotification} payload={{ id: n.id }} variant="ghost" size="icon-sm">
                    <Trash2 />
                    <span className="sr-only">Eliminar notificación</span>
                  </ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
