"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/shared/field";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import type { ChallengeRow } from "@/lib/supabase/database.types";
import { saveChallenge, setParticipantProgress } from "../admin-actions";
import { METRIC_OPTIONS } from "../challenge-phase";
import { challengeSchema } from "../schemas";

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const LOCKED_CLASS = "flex h-10 items-center rounded-lg border border-dashed px-3 text-sm text-muted-foreground";


export type ChallengeItem = Pick<
  ChallengeRow,
  "id" | "title" | "description" | "scope" | "metric" | "target_value" | "starts_on" | "ends_on" | "points_reward" | "is_published"
>;

/** YYYY-MM-DD + n days, computed on the calendar date (no timezone drift). */
function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function ChallengeForm({
  gymId,
  today,
  challenge,
  lockGoal,
  onDone,
}: {
  gymId: string;
  today: string;
  challenge?: ChallengeItem;
  lockGoal: boolean;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(challengeSchema, {
    gymId,
    challengeId: challenge?.id,
    title: challenge?.title ?? "",
    description: challenge?.description ?? "",
    scope: challenge?.scope ?? "individual",
    metric: challenge?.metric ?? "attendance",
    target_value: challenge?.target_value ?? 12,
    starts_on: challenge?.starts_on ?? today,
    ends_on: challenge?.ends_on ?? addDays(today, 29),
    points_reward: challenge?.points_reward ?? 50,
    is_published: challenge?.is_published ?? true,
  });
  const { errors } = form.formState;
  const metric = form.watch("metric");
  const scope = form.watch("scope");

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await saveChallenge(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      router.refresh();
      onDone();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="ch-title" label="Title" error={errors.title?.message}>
        <Input id="ch-title" placeholder="12 visits in 30 days" {...form.register("title")} />
      </Field>
      <Field id="ch-description" label="Description" hint="Optional. Explain the rules or the prize.">
        <Textarea id="ch-description" rows={2} {...form.register("description")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="ch-metric" label="What counts" hint={lockGoal ? "Locked: members have already joined." : METRIC_OPTIONS[metric].hint}>
          {lockGoal ? (
            <div id="ch-metric" className={LOCKED_CLASS}>{METRIC_OPTIONS[metric].label}</div>
          ) : (
            <select id="ch-metric" className={SELECT_CLASS} {...form.register("metric")}>
              {Object.entries(METRIC_OPTIONS).map(([value, o]) => (
                <option key={value} value={value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          id="ch-scope"
          label="Goal"
          hint={scope === "group" ? "Participants add up their progress toward one shared target." : "Each participant must reach the target."}
        >
          {lockGoal ? (
            <div id="ch-scope" className={LOCKED_CLASS}>{scope === "group" ? "Group (shared total)" : "Individual"}</div>
          ) : (
            <select id="ch-scope" className={SELECT_CLASS} {...form.register("scope")}>
              <option value="individual">Individual</option>
              <option value="group">Group (shared total)</option>
            </select>
          )}
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="ch-target" label={`Target (${METRIC_OPTIONS[metric].unit})`} error={errors.target_value?.message}>
          <Input id="ch-target" type="number" inputMode="numeric" min={1} {...form.register("target_value")} />
        </Field>
        <Field id="ch-points" label="Points for completing" error={errors.points_reward?.message} hint="0 for no points.">
          <Input id="ch-points" type="number" inputMode="numeric" min={0} {...form.register("points_reward")} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="ch-start" label="Starts" error={errors.starts_on?.message}>
          <Input id="ch-start" type="date" {...form.register("starts_on")} />
        </Field>
        <Field id="ch-end" label="Ends" error={errors.ends_on?.message}>
          <Input id="ch-end" type="date" {...form.register("ends_on")} />
        </Field>
      </div>
      <label htmlFor="ch-published" className="flex items-center justify-between gap-4 rounded-lg border bg-white/[0.02] px-3 py-2.5">
        <span>
          <span className="block text-sm font-medium">Published</span>
          <span className="block text-xs text-muted-foreground">Drafts are only visible to staff.</span>
        </span>
        <Switch
          id="ch-published"
          checked={form.watch("is_published")}
          onCheckedChange={(on) => form.setValue("is_published", on, { shouldDirty: true })}
        />
      </label>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {challenge ? "Save changes" : "Create challenge"}
      </Button>
    </form>
  );
}

export function ChallengeDialog({
  gymId,
  today,
  challenge,
  lockGoal = false,
  trigger,
}: {
  gymId: string;
  today: string;
  challenge?: ChallengeItem;
  lockGoal?: boolean;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus /> New challenge
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{challenge ? "Edit challenge" : "New challenge"}</DialogTitle>
          <DialogDescription>Progress for visits and workouts is tracked from real activity. Points are awarded once per member.</DialogDescription>
        </DialogHeader>
        {open && <ChallengeForm gymId={gymId} today={today} challenge={challenge} lockGoal={lockGoal} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

/** Inline progress editor for manually tracked challenges. */
export function ProgressEditor({ gymId, participantId, progress, label }: { gymId: string; participantId: string; progress: number; label: string }) {
  const router = useRouter();
  const [value, setValue] = useState(String(progress));
  const [pending, startTransition] = useTransition();
  const dirty = value !== String(progress);

  const save = () =>
    startTransition(async () => {
      const result = await setParticipantProgress({ gymId, participantId, progress: value });
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message);
      router.refresh();
    });

  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) save();
      }}
    >
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="tabular h-8 w-20"
        aria-label={`Progress for ${label}`}
      />
      <Button type="submit" size="icon-sm" variant="outline" disabled={!dirty || pending} aria-label={`Save progress for ${label}`}>
        {pending ? <Loader2 className="animate-spin" /> : <Check />}
      </Button>
    </form>
  );
}
