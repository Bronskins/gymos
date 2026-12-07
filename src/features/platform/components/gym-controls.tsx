"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/shared/field";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import type { GymStatus, SubscriptionStatus } from "@/lib/supabase/database.types";
import { setGymStatus, updateSubscription } from "../actions";
import { SUBSCRIPTION_LABELS } from "../labels";
import { subscriptionSchema } from "../schemas";

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const STATUS_COPY: Record<GymStatus, { label: string; effect: string }> = {
  trial: { label: "Trial", effect: "The gym works normally and is shown as on trial." },
  active: { label: "Active", effect: "The gym works normally." },
  suspended: { label: "Suspended", effect: "Everyone in the gym loses access to it until it is reactivated. No data is deleted." },
  archived: { label: "Archived", effect: "The gym is closed: nobody can use it or join it. No data is deleted." },
};

export function GymStatusControl({ gymId, gymName, status }: { gymId: string; gymName: string; status: GymStatus }) {
  const router = useRouter();
  const [next, setNext] = useState<GymStatus | null>(null);
  const [pending, startTransition] = useTransition();

  const apply = () =>
    startTransition(async () => {
      if (!next) return;
      const result = await setGymStatus({ gymId, status: next });
      setNext(null);
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message);
      router.refresh();
    });

  return (
    <div className="space-y-2">
      <Field id="gym-status" label="Gym status" hint={STATUS_COPY[status].effect}>
        <select id="gym-status" className={SELECT_CLASS} value={status} disabled={pending} onChange={(e) => setNext(e.target.value as GymStatus)}>
          {(Object.keys(STATUS_COPY) as GymStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_COPY[s].label}
            </option>
          ))}
        </select>
      </Field>
      <AlertDialog open={!!next} onOpenChange={(o) => !o && setNext(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Change {gymName} to {next ? STATUS_COPY[next].label.toLowerCase() : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>{next ? STATUS_COPY[next].effect : ""} The change is recorded in the gym&apos;s audit log.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                apply();
              }}
              disabled={pending}
              className={next === "suspended" || next === "archived" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
            >
              {pending && <Loader2 className="animate-spin" />} Change status
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


export function SubscriptionForm({
  gymId,
  plans,
  subscription,
}: {
  gymId: string;
  plans: { id: string; name: string; is_active: boolean }[];
  subscription: { plan_id: string; status: SubscriptionStatus; trial_ends_at: string | null; current_period_end: string | null };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(subscriptionSchema, {
    gymId,
    planId: subscription.plan_id,
    status: subscription.status,
    trial_ends_at: subscription.trial_ends_at?.slice(0, 10) ?? "",
    current_period_end: subscription.current_period_end?.slice(0, 10) ?? "",
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await updateSubscription(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="sub-plan" label="Plan" error={errors.planId?.message}>
          <select id="sub-plan" className={SELECT_CLASS} {...form.register("planId")}>
            {plans
              .filter((p) => p.is_active || p.id === subscription.plan_id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {!p.is_active ? " (retired)" : ""}
                </option>
              ))}
          </select>
        </Field>
        <Field id="sub-status" label="Subscription status">
          <select id="sub-status" className={SELECT_CLASS} {...form.register("status")}>
            {(Object.keys(SUBSCRIPTION_LABELS) as SubscriptionStatus[]).map((s) => (
              <option key={s} value={s}>
                {SUBSCRIPTION_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="sub-trial" label="Trial ends" error={errors.trial_ends_at?.message}>
          <Input id="sub-trial" type="date" {...form.register("trial_ends_at")} />
        </Field>
        <Field id="sub-period" label="Current period ends" error={errors.current_period_end?.message}>
          <Input id="sub-period" type="date" {...form.register("current_period_end")} />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        Billing isn&apos;t connected to a payment provider yet, so these fields are kept by hand. Changing them doesn&apos;t charge anyone.
      </p>
      <Button type="submit" disabled={pending || !isDirty}>
        {pending && <Loader2 className="animate-spin" />} Save subscription
      </Button>
    </form>
  );
}
