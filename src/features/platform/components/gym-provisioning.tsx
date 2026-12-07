"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/shared/field";
import { TimezoneSelect } from "@/features/gyms/components/onboarding-forms";
import { CopyButton } from "@/features/members/components/invite-dialog";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import { slugify } from "@/lib/format";
import { issueOwnerInvite, platformCreateGym } from "../actions";
import { platformCreateGymSchema } from "../schemas";

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export type PlanOption = { code: string; name: string };

/** Shows a freshly issued owner invite. The code is not readable again later, so say so. */
function OwnerLink({ code }: { code: string }) {
  const link = `${window.location.origin}/join/${code}`;
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-primary/30 bg-brand-soft p-4">
        <div className="text-xs text-muted-foreground">Owner invite link · single use · expires in 14 days</div>
        <div className="mt-1 font-mono text-sm break-all">{link}</div>
        <div className="mt-1 text-xs text-muted-foreground">
          Code <span className="font-mono text-foreground">{code}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={link} label="Copy link" />
        <CopyButton value={code} label="Copy code" />
      </div>
      <p className="text-xs text-muted-foreground">Copy it now: for security it isn&apos;t shown again. You can issue a new link while the gym has no owner.</p>
    </div>
  );
}

function CreateGymForm({ plans, onCreated }: { plans: PlanOption[]; onCreated: (code: string) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const form = useZodForm(platformCreateGymSchema, { name: "", slug: "", planCode: plans[0]?.code ?? "", timezone: "UTC" });
  const { errors } = form.formState;
  const name = form.watch("name");

  useEffect(() => {
    if (!slugTouched) form.setValue("slug", slugify(name ?? ""));
  }, [name, slugTouched, form]);

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await platformCreateGym(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      router.refresh();
      onCreated(result.data.code);
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="pg-name" label="Gym name" error={errors.name?.message}>
        <Input id="pg-name" {...form.register("name")} />
      </Field>
      <Field id="pg-slug" label="URL" error={errors.slug?.message} hint={`/g/${form.watch("slug") || "your-gym"}`}>
        <Input id="pg-slug" {...form.register("slug", { onChange: () => setSlugTouched(true) })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="pg-plan" label="Plan" error={errors.planCode?.message}>
          <select id="pg-plan" className={SELECT_CLASS} {...form.register("planCode")}>
            {plans.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="pg-tz" label="Timezone" error={errors.timezone?.message}>
          <TimezoneSelect id="pg-tz" value={form.watch("timezone")} onChange={(tz) => form.setValue("timezone", tz)} />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">The gym starts a 14-day trial. You get a single-use invite link for its owner.</p>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Create gym
      </Button>
    </form>
  );
}

export function CreateGymDialog({ plans }: { plans: PlanOption[] }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setCode(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus /> New gym
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{code ? "Gym created" : "Provision a gym"}</DialogTitle>
          <DialogDescription>{code ? "Send this link to the gym owner. Joining with it makes them the owner." : "For gyms onboarded by the GymOS team."}</DialogDescription>
        </DialogHeader>
        {open && (code ? <OwnerLink code={code} /> : <CreateGymForm plans={plans} onCreated={setCode} />)}
      </DialogContent>
    </Dialog>
  );
}

export function OwnerInviteButton({ gymId }: { gymId: string }) {
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState<string | null>(null);

  const issue = () =>
    startTransition(async () => {
      const result = await issueOwnerInvite({ gymId });
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message);
      setCode(result.data.code);
    });

  return (
    <Dialog open={!!code} onOpenChange={(o) => !o && setCode(null)}>
      <Button variant="outline" onClick={issue} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <KeyRound />} New owner invite
      </Button>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Owner invite</DialogTitle>
          <DialogDescription>Earlier owner links for this gym have been revoked.</DialogDescription>
        </DialogHeader>
        {code && <OwnerLink code={code} />}
      </DialogContent>
    </Dialog>
  );
}
