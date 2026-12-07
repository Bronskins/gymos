import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ExternalLink, EyeOff, Megaphone, MessagesSquare, Pencil, Pin, PinOff, RotateCcw, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { deleteAnnouncement, deletePost, setAnnouncementPinned, setPostHidden } from "@/features/community/actions";
import { AnnouncementDialog } from "@/features/community/components/announcement-dialog";
import { AUDIENCE_LABELS } from "@/features/community/labels";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDateTime, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Community" };

export default async function AdminCommunityPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ filter?: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { permission: "community.manage" });
  const { filter } = await searchParams;
  const onlyHidden = filter === "hidden";
  const supabase = await createClient();
  const gymId = ctx.gym.id;

  let postsQuery = supabase
    .from("community_posts")
    .select("id, author_id, kind, body, event_at, is_hidden, created_at")
    .eq("gym_id", gymId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (onlyHidden) postsQuery = postsQuery.eq("is_hidden", true);

  const [{ data: announcements }, { data: posts }, { count: hiddenCount }] = await Promise.all([
    supabase
      .from("announcements")
      .select("id, title, body, audience, is_pinned, published_at, created_by")
      .eq("gym_id", gymId)
      .order("is_pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(100),
    postsQuery,
    supabase.from("community_posts").select("id", { count: "exact", head: true }).eq("gym_id", gymId).eq("is_hidden", true),
  ]);
  const people = await getProfilesMap(supabase, [...(posts ?? []).map((p) => p.author_id), ...(announcements ?? []).map((a) => a.created_by ?? "")]);
  const base = `/g/${slug}/admin/community`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Community"
        description="Publish announcements and keep the member feed friendly."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/g/${slug}/community`}>
                <ExternalLink /> Member view
              </Link>
            </Button>
            <AnnouncementDialog gymId={gymId} />
          </>
        }
      />

      <Tabs defaultValue={filter ? "moderation" : "announcements"}>
        <TabsList>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="moderation">
            Moderation
            {(hiddenCount ?? 0) > 0 && <span className="tabular ml-1.5 text-[0.7rem] text-muted-foreground">{hiddenCount} hidden</span>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="announcements" className="mt-4">
          {(announcements ?? []).length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements yet"
              description="Share opening hours, new classes or events. Members get a notification."
              action={<AnnouncementDialog gymId={gymId} />}
            />
          ) : (
            <ul className="space-y-3">
              {announcements!.map((a) => (
                <li key={a.id} className="gymos-card p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {a.is_pinned && <Pin className="size-3.5 text-brand-highlight" aria-label="Pinned" />}
                        <h3 className="font-semibold">{a.title}</h3>
                        <StatusBadge tone={a.audience === "all" ? "brand" : "neutral"}>{AUDIENCE_LABELS[a.audience]}</StatusBadge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatRelative(a.published_at)}
                        {a.created_by && people.get(a.created_by) && ` · by ${people.get(a.created_by)!.full_name}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <ActionButton action={setAnnouncementPinned} payload={{ gymId, id: a.id, pinned: !a.is_pinned }} variant="ghost" size="icon-sm">
                        {a.is_pinned ? <PinOff /> : <Pin />}
                        <span className="sr-only">{a.is_pinned ? "Unpin" : "Pin"}</span>
                      </ActionButton>
                      <AnnouncementDialog
                        gymId={gymId}
                        announcement={a}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${a.title}`}>
                            <Pencil />
                          </Button>
                        }
                      />
                      <ActionButton
                        action={deleteAnnouncement}
                        payload={{ gymId, id: a.id }}
                        variant="ghost"
                        size="icon-sm"
                        confirm={{ title: "Delete this announcement?", description: "It disappears from the community page. Notifications already sent stay in members' inboxes.", destructive: true }}
                        confirmLabel="Delete"
                      >
                        <Trash2 />
                        <span className="sr-only">Delete {a.title}</span>
                      </ActionButton>
                    </div>
                  </div>
                  <p className="mt-2 text-sm whitespace-pre-line text-zinc-300">{a.body}</p>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="moderation" className="mt-4">
          <Section
            title={onlyHidden ? "Hidden posts" : "Member posts"}
            description="Hidden posts are only visible to their author and to moderators."
            actions={
              <Link href={onlyHidden ? base : `${base}?filter=hidden`} className="text-xs text-brand-highlight hover:underline">
                {onlyHidden ? "Show all posts" : "Show hidden only"}
              </Link>
            }
          >
            {(posts ?? []).length === 0 ? (
              <EmptyState icon={MessagesSquare} title={onlyHidden ? "No hidden posts" : "No posts yet"} className="py-8" />
            ) : (
              <ul className="divide-y">
                {posts!.map((p) => {
                  const author = people.get(p.author_id);
                  return (
                    <li key={p.id} className={cn("flex items-start gap-3 py-3", p.is_hidden && "opacity-60")}>
                      <UserAvatar name={author?.full_name} src={author?.avatar_url} className="size-8" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link href={`/g/${slug}/admin/members/${p.author_id}`} className="text-sm font-medium hover:underline">
                            {author?.full_name ?? "Member"}
                          </Link>
                          <span className="text-xs text-muted-foreground">{formatRelative(p.created_at)}</span>
                          {p.kind === "achievement" && (
                            <span className="inline-flex items-center gap-1 text-[0.7rem] text-warning">
                              <Trophy className="size-3" /> Achievement
                            </span>
                          )}
                          {p.kind === "event" && (
                            <span className="inline-flex items-center gap-1 text-[0.7rem] text-brand-highlight">
                              <CalendarDays className="size-3" /> {formatDateTime(p.event_at)}
                            </span>
                          )}
                          {p.is_hidden && <StatusBadge tone="neutral">Hidden</StatusBadge>}
                        </div>
                        <p className="mt-1 line-clamp-4 text-sm whitespace-pre-line text-zinc-300">{p.body}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <ActionButton action={setPostHidden} payload={{ gymId, id: p.id, hidden: !p.is_hidden }} variant="ghost" size="icon-sm">
                          {p.is_hidden ? <RotateCcw /> : <EyeOff />}
                          <span className="sr-only">{p.is_hidden ? "Restore post" : "Hide post"}</span>
                        </ActionButton>
                        <ActionButton
                          action={deletePost}
                          payload={{ gymId, id: p.id }}
                          variant="ghost"
                          size="icon-sm"
                          confirm={{ title: "Delete this post?", description: "This can't be undone. Hiding keeps it for the author.", destructive: true }}
                          confirmLabel="Delete"
                        >
                          <Trash2 />
                          <span className="sr-only">Delete post</span>
                        </ActionButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
