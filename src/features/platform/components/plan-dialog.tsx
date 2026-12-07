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
import type { SubscriptionPlanRow } from "@/lib/supabase/database.types";
import { savePlan } from "../actions";
import { planSchema } from "../schemas";

export type PlanItem = Pick<
  SubscriptionPlanRow,
  "id" | "code" | "name" | "description" | "price_cents" | "currency" | "billing_interval" | "max_members" | "max_trainers" | "features" | "is_active" | "sort_order"
>;

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function PlanForm({ plan, nextSort, onDone }: { plan?: PlanItem; nextSort: number; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(planSchema, {
    planId: plan?.id,
    code: plan?.code ?? "",
    name: plan?.name ?? "",
    description: plan?.description ?? "",
    price: plan ? String(plan.price_cents / 100) : "",
    currency: plan?.currency ?? "USD",
    billing_interval: plan?.billing_interval ?? "month",
    max_members: plan?.max_members ?? "",
    max_trainers: plan?.max_trainers ?? "",
    features: plan?.features.join("\n") ?? "",
    sort_order: plan?.sort_order ?? nextSort,
    is_active: plan?.is_active ?? true,
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await savePlan(values);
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
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="pl-name" label="Nombre" error={errors.name?.message}>
          <Input id="pl-name" {...form.register("name")} />
        </Field>
        <Field id="pl-code" label="Código" error={errors.code?.message} hint={plan ? "Se usa al dar de alta gimnasios; cambialo con cuidado." : "Por ejemplo pro_anual"}>
          <Input id="pl-code" className="font-mono" {...form.register("code")} />
        </Field>
      </div>
      <Field id="pl-description" label="Descripción">
        <Input id="pl-description" {...form.register("description")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="pl-price" label="Precio" error={errors.price?.message} hint="0 = precio a medida">
          <Input id="pl-price" inputMode="decimal" placeholder="49" {...form.register("price")} />
        </Field>
        <Field id="pl-currency" label="Moneda" error={errors.currency?.message}>
          <Input id="pl-currency" maxLength={3} className="uppercase" {...form.register("currency")} />
        </Field>
        <Field id="pl-interval" label="Facturación">
          <select id="pl-interval" className={SELECT_CLASS} {...form.register("billing_interval")}>
            <option value="month">Mensual</option>
            <option value="year">Anual</option>
          </select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="pl-members" label="Máx. socios" error={errors.max_members?.message} hint="Vacío = ilimitado">
          <Input id="pl-members" type="number" inputMode="numeric" min={1} {...form.register("max_members")} />
        </Field>
        <Field id="pl-trainers" label="Máx. entrenadores" error={errors.max_trainers?.message} hint="Vacío = ilimitado">
          <Input id="pl-trainers" type="number" inputMode="numeric" min={1} {...form.register("max_trainers")} />
        </Field>
        <Field id="pl-sort" label="Orden" error={errors.sort_order?.message}>
          <Input id="pl-sort" type="number" inputMode="numeric" min={0} {...form.register("sort_order")} />
        </Field>
      </div>
      <Field id="pl-features" label="Características" hint="Una por línea. Las ven los dueños de gimnasios en la página de su plan.">
        <Textarea id="pl-features" rows={4} {...form.register("features")} />
      </Field>
      <label htmlFor="pl-active" className="flex items-center justify-between gap-4 rounded-lg border bg-white/[0.02] px-3 py-2.5">
        <span>
          <span className="block text-sm font-medium">Disponible para gimnasios nuevos</span>
          <span className="block text-xs text-muted-foreground">Los planes retirados se mantienen en los gimnasios que ya los usan.</span>
        </span>
        <Switch id="pl-active" checked={form.watch("is_active")} onCheckedChange={(on) => form.setValue("is_active", on, { shouldDirty: true })} />
      </label>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {plan ? "Guardar plan" : "Crear plan"}
      </Button>
    </form>
  );
}

export function PlanDialog({ plan, nextSort = 0, trigger }: { plan?: PlanItem; nextSort?: number; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus /> Nuevo plan
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{plan ? `Editar ${plan.name}` : "Nuevo plan"}</DialogTitle>
          <DialogDescription>Planes de GymOS a los que se suscriben los gimnasios. Los límites se controlan cuando alguien se une a un gimnasio.</DialogDescription>
        </DialogHeader>
        {open && <PlanForm plan={plan} nextSort={nextSort} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}
