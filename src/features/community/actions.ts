"use server";

import { revalidatePath } from "next/cache";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { announcementPinSchema, announcementRefSchema, announcementSchema, hidePostSchema, postRefSchema, postSchema } from "./schemas";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

export async function createPost(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    postSchema,
    input,
    async ({ gymId, kind, body, event_at }) => {
      const supabase = await createClient();
      // RLS: authors post as themselves; only staff may create events.
      check(await supabase.from("community_posts").insert({ gym_id: gymId, author_id: user.id, kind, body, event_at: kind === "event" ? event_at : null }));
      revalidateGym();
      return null;
    },
    "Publicado.",
  );
}

export async function deletePost(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    postRefSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("community_posts").delete().eq("id", id).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Publicación eliminada.",
  );
}

/** Moderation (community.manage): hide or restore a post. */
export async function setPostHidden(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(hidePostSchema, input, async ({ gymId, id, hidden }) => {
    const supabase = await createClient();
    const rows = check(await supabase.from("community_posts").update({ is_hidden: hidden }).eq("id", id).eq("gym_id", gymId).select("id"));
    if (!rows.length) throw { code: "42501" };
    revalidateGym();
    return null;
  });
}

/**
 * Announcements (community.manage, enforced by RLS). A trigger notifies the audience
 * on insert; edits don't re-notify.
 */
export async function saveAnnouncement(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  return runAction(
    announcementSchema,
    input,
    async ({ gymId, announcementId, ...values }) => {
      const supabase = await createClient();
      if (announcementId) {
        const rows = check(await supabase.from("announcements").update(values).eq("id", announcementId).eq("gym_id", gymId).select("id"));
        if (!rows.length) throw { code: "42501" };
        revalidateGym();
        return { id: rows[0].id };
      }
      const row = check(await supabase.from("announcements").insert({ ...values, gym_id: gymId, created_by: user.id }).select("id").single());
      revalidateGym();
      return { id: row.id };
    },
    "Anuncio guardado.",
  );
}

export async function setAnnouncementPinned(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(announcementPinSchema, input, async ({ gymId, id, pinned }) => {
    const supabase = await createClient();
    const rows = check(await supabase.from("announcements").update({ is_pinned: pinned }).eq("id", id).eq("gym_id", gymId).select("id"));
    if (!rows.length) throw { code: "42501" };
    revalidateGym();
    return null;
  });
}

export async function deleteAnnouncement(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    announcementRefSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("announcements").delete().eq("id", id).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Anuncio eliminado.",
  );
}
