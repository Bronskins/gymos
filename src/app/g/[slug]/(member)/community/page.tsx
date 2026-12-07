import type { Metadata } from "next";
import { CalendarDays, EyeOff, Megaphone, MessagesSquare, Pin, RotateCcw, Trash2, Trophy } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { deletePost, setPostHidden } from "@/features/community/actions";
import { PostComposer } from "@/features/community/components/post-composer";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDateTime, formatRelative, isFuture } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Comunidad" };

export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const canModerate = ctx.can("community.manage");

  const [{ data: announcements }, { data: posts }] = await Promise.all([
    supabase
      .from("announcements")
      .select("id, title, body, is_pinned, published_at")
      .eq("gym_id", gymId)
      .order("is_pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(10),
    supabase
      .from("community_posts")
      .select("id, author_id, kind, body, event_at, is_hidden, created_at")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const authors = await getProfilesMap(supabase, (posts ?? []).map((p) => p.author_id));
  const upcoming = (posts ?? [])
    .filter((p) => p.kind === "event" && !p.is_hidden && p.event_at && isFuture(p.event_at))
    .sort((a, b) => a.event_at!.localeCompare(b.event_at!));

  return (
    <div className="space-y-6">
      <PageHeader title="Comunidad" description={`Novedades de ${ctx.gym.name} y publicaciones de otros socios.`} />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Section>
            <PostComposer gymId={gymId} canCreateEvents={ctx.isStaff} />
          </Section>

          {(posts ?? []).length === 0 ? (
            <EmptyState icon={MessagesSquare} title="Todavía no hay publicaciones" description="Sé el primero en saludar." />
          ) : (
            <ul className="space-y-3">
              {posts!.map((p) => {
                const author = authors.get(p.author_id);
                const mine = p.author_id === ctx.user.id;
                return (
                  <li key={p.id} className={cn("gymos-card p-4 sm:p-5", p.is_hidden && "opacity-60")}>
                    <div className="flex items-start gap-3">
                      <UserAvatar name={author?.full_name} src={author?.avatar_url} className="size-9" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-sm font-medium">{author?.full_name ?? "Socio"}</span>
                          <span className="text-xs text-muted-foreground">{formatRelative(p.created_at)}</span>
                          {p.kind === "achievement" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[0.7rem] text-warning">
                              <Trophy className="size-3" /> Logro
                            </span>
                          )}
                          {p.kind === "event" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[0.7rem] text-brand-highlight">
                              <CalendarDays className="size-3" /> Evento
                            </span>
                          )}
                          {p.is_hidden && <StatusBadge tone="neutral">Oculta</StatusBadge>}
                        </div>
                        {p.kind === "event" && p.event_at && <div className="mt-1 text-sm font-medium text-brand-highlight">{formatDateTime(p.event_at)}</div>}
                        <p className="mt-1.5 text-sm whitespace-pre-line text-zinc-200">{p.body}</p>
                      </div>
                      {(mine || canModerate) && (
                        <div className="flex shrink-0 gap-1">
                          {canModerate && !mine && (
                            <ActionButton action={setPostHidden} payload={{ gymId, id: p.id, hidden: !p.is_hidden }} variant="ghost" size="icon-sm">
                              {p.is_hidden ? <RotateCcw /> : <EyeOff />}
                              <span className="sr-only">{p.is_hidden ? "Restaurar publicación" : "Ocultar publicación"}</span>
                            </ActionButton>
                          )}
                          <ActionButton
                            action={deletePost}
                            payload={{ gymId, id: p.id }}
                            variant="ghost"
                            size="icon-sm"
                            confirm={{ title: "¿Eliminar esta publicación?", description: "No se puede deshacer.", destructive: true }}
                            confirmLabel="Eliminar"
                          >
                            <Trash2 />
                            <span className="sr-only">Eliminar publicación</span>
                          </ActionButton>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          <Section title="Anuncios">
            {(announcements ?? []).length === 0 ? (
              <EmptyState icon={Megaphone} title="No hay anuncios" className="py-6" />
            ) : (
              <ul className="space-y-4">
                {announcements!.map((a) => (
                  <li key={a.id}>
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      {a.is_pinned && <Pin className="size-3.5 text-brand-highlight" aria-label="Fijado" />}
                      {a.title}
                    </div>
                    <p className="mt-0.5 text-sm whitespace-pre-line text-muted-foreground">{a.body}</p>
                    <div className="mt-1 text-xs text-muted-foreground">{formatRelative(a.published_at)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {upcoming.length > 0 && (
            <Section title="Próximos eventos">
              <ul className="space-y-3">
                {upcoming.slice(0, 5).map((e) => (
                  <li key={e.id} className="text-sm">
                    <div className="font-medium text-brand-highlight">{formatDateTime(e.event_at)}</div>
                    <p className="line-clamp-2 text-muted-foreground">{e.body}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </aside>
      </div>
    </div>
  );
}
