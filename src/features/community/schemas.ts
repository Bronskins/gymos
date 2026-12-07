import { z } from "@/lib/zod";

export const postSchema = z
  .object({
    gymId: z.uuid(),
    kind: z.enum(["post", "achievement", "event"]),
    body: z.string().trim().min(1, "Escribí algo").max(2000),
    event_at: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => v.kind !== "event" || Boolean(v.event_at), { path: ["event_at"], message: "Elegí fecha y hora para el evento" });

export const postRefSchema = z.object({ gymId: z.uuid(), id: z.uuid() });
export const hidePostSchema = postRefSchema.extend({ hidden: z.boolean() });

export const ANNOUNCEMENT_AUDIENCES = ["all", "members", "staff"] as const;

export const announcementSchema = z.object({
  gymId: z.uuid(),
  announcementId: z.uuid().optional(),
  title: z.string().trim().min(3, "Al menos 3 caracteres").max(120),
  body: z.string().trim().min(1, "Escribí el anuncio").max(5000),
  audience: z.enum(ANNOUNCEMENT_AUDIENCES),
  is_pinned: z.boolean(),
});

export const announcementRefSchema = z.object({ gymId: z.uuid(), id: z.uuid() });
export const announcementPinSchema = announcementRefSchema.extend({ pinned: z.boolean() });
