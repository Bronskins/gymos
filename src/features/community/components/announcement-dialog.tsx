"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/shared/field";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import type { AnnouncementRow } from "@/lib/supabase/database.types";
import { saveAnnouncement } from "../actions";
import { AUDIENCE_LABELS } from "../labels";
import { announcementSchema } from "../schemas";

export type AnnouncementItem = Pick<AnnouncementRow, "id" | "title" | "body" | "audience" | "is_pinned">;


const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function AnnouncementForm({ gymId, announcement, onDone }: { gymId: string; announcement?: AnnouncementItem; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(announcementSchema, {
    gymId,
    announcementId: announcement?.id,
    title: announcement?.title ?? "",
    body: announcement?.body ?? "",
    audience: announcement?.audience ?? "all",
    is_pinned: announcement?.is_pinned ?? false,
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await saveAnnouncement(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(announcement ? result.message : "Announcement published. Members were notified.");
      router.refresh();
      onDone();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="an-title" label="Title" error={errors.title?.message}>
        <Input id="an-title" placeholder="Holiday opening hours" {...form.register("title")} />
      </Field>
      <Field id="an-body" label="Message" error={errors.body?.message}>
        <Textarea id="an-body" rows={5} {...form.register("body")} />
      </Field>
      <Field
        id="an-audience"
        label="Audience"
        hint={announcement ? "Changing the audience doesn't send new notifications." : "Everyone in the audience gets a notification (unless they turned announcements off)."}
      >
        <select id="an-audience" className={SELECT_CLASS} {...form.register("audience")}>
          {Object.entries(AUDIENCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <label htmlFor="an-pinned" className="flex items-center justify-between gap-4 rounded-lg border bg-white/[0.02] px-3 py-2.5">
        <span>
          <span className="block text-sm font-medium">Pin to the top</span>
          <span className="block text-xs text-muted-foreground">Pinned announcements stay first in the community page.</span>
        </span>
        <Switch id="an-pinned" checked={form.watch("is_pinned")} onCheckedChange={(on) => form.setValue("is_pinned", on, { shouldDirty: true })} />
      </label>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {announcement ? "Save changes" : "Publish"}
      </Button>
    </form>
  );
}

export function AnnouncementDialog({ gymId, announcement, trigger }: { gymId: string; announcement?: AnnouncementItem; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus /> New announcement
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{announcement ? "Edit announcement" : "New announcement"}</DialogTitle>
          <DialogDescription>Announcements appear on the community page of the member app.</DialogDescription>
        </DialogHeader>
        {open && <AnnouncementForm gymId={gymId} announcement={announcement} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}
