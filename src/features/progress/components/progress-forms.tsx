"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, Target, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/shared/field";
import { StatusBadge } from "@/components/shared/status-badge";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import { formatDate, formatNumber } from "@/lib/format";
import { addBodyMetric, deleteGoal, saveGoal, setGoalStatus } from "../actions";
import { METRIC_FIELDS } from "../metrics";
import { bodyMetricSchema, goalSchema } from "../schemas";

// ---------------------------------------------------------------- Body metrics

export function BodyMetricDialog({ gymId, today }: { gymId: string; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(bodyMetricSchema, {
    gymId,
    recorded_on: today,
    weight_kg: "",
    body_fat_pct: "",
    chest_cm: "",
    waist_cm: "",
    hips_cm: "",
    arm_cm: "",
    thigh_cm: "",
    notes: "",
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await addBodyMetric(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      form.reset();
      setOpen(false);
      router.refresh();
    }),
  );

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus /> Registrar medidas
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar medidas</DialogTitle>
            <DialogDescription>Completá solo lo que mediste. Solo lo ven vos y tus entrenadores.</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />
            <Field id="bm-date" label="Fecha" error={errors.recorded_on?.message}>
              <Input id="bm-date" type="date" max={today} {...form.register("recorded_on")} />
            </Field>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {METRIC_FIELDS.map((f) => (
                <Field key={f.key} id={`bm-${f.key}`} label={`${f.label} (${f.unit})`} error={errors[f.key]?.message}>
                  <Input id={`bm-${f.key}`} type="number" inputMode="decimal" step={f.step} min={0} {...form.register(f.key)} />
                </Field>
              ))}
            </div>
            <Field id="bm-notes" label="Notas">
              <Textarea id="bm-notes" rows={2} maxLength={500} {...form.register("notes")} />
            </Field>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Guardar
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------- Goals
export type GoalItem = {
  id: string;
  title: string;
  target_value: number | null;
  unit: string | null;
  due_on: string | null;
  status: "active" | "achieved" | "abandoned";
};

function GoalForm({ gymId, goal, onDone }: { gymId: string; goal?: GoalItem; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(goalSchema, {
    gymId,
    goalId: goal?.id,
    title: goal?.title ?? "",
    target_value: goal?.target_value ?? "",
    unit: goal?.unit ?? "",
    due_on: goal?.due_on ?? "",
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await saveGoal(values);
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
      <Field id="goal-title" label="Objetivo" error={errors.title?.message}>
        <Input id="goal-title" placeholder="Sentadilla con 100 kg" maxLength={120} {...form.register("title")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="goal-target" label="Meta (opcional)" error={errors.target_value?.message}>
          <Input id="goal-target" type="number" inputMode="decimal" step="any" {...form.register("target_value")} />
        </Field>
        <Field id="goal-unit" label="Unidad" error={errors.unit?.message}>
          <Input id="goal-unit" placeholder="kg, km, visitas…" maxLength={20} {...form.register("unit")} />
        </Field>
      </div>
      <Field id="goal-due" label="Fecha objetivo (opcional)" error={errors.due_on?.message}>
        <Input id="goal-due" type="date" {...form.register("due_on")} />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Guardar objetivo
      </Button>
    </form>
  );
}

export function NewGoalDialog({ gymId }: { gymId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus /> Nuevo objetivo
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo objetivo</DialogTitle>
          </DialogHeader>
          {open && <GoalForm gymId={gymId} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

const GOAL_META = {
  active: { tone: "brand", label: "Activo" },
  achieved: { tone: "success", label: "Cumplido" },
  abandoned: { tone: "neutral", label: "Abandonado" },
} as const;

export function GoalList({ gymId, goals }: { gymId: string; goals: GoalItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<GoalItem | null>(null);

  const run = (fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) =>
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) toast.error(result.error);
      else {
        if (result.message) toast.success(result.message);
        router.refresh();
      }
    });

  return (
    <>
      <ul className="divide-y">
        {goals.map((g) => (
          <li key={g.id} className="flex items-center gap-3 py-3">
            <Target className="size-4 shrink-0 text-brand-highlight" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className={g.status === "abandoned" ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>{g.title}</div>
              <div className="text-xs text-muted-foreground">
                {[g.target_value !== null ? `Meta: ${formatNumber(g.target_value)}${g.unit ? ` ${g.unit}` : ""}` : null, g.due_on ? `para el ${formatDate(g.due_on)}` : null]
                  .filter(Boolean)
                  .join(" · ") || "Sin meta definida"}
              </div>
            </div>
            <StatusBadge tone={GOAL_META[g.status].tone}>{GOAL_META[g.status].label}</StatusBadge>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`Acciones para ${g.title}`} disabled={pending}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {g.status !== "achieved" && (
                  <DropdownMenuItem onSelect={() => run(() => setGoalStatus({ gymId, id: g.id, status: "achieved" }))}>
                    <CheckCircle2 /> Marcar como cumplido
                  </DropdownMenuItem>
                )}
                {g.status !== "active" && (
                  <DropdownMenuItem onSelect={() => run(() => setGoalStatus({ gymId, id: g.id, status: "active" }))}>
                    <RotateCcw /> Reactivar
                  </DropdownMenuItem>
                )}
                {g.status === "active" && (
                  <DropdownMenuItem onSelect={() => run(() => setGoalStatus({ gymId, id: g.id, status: "abandoned" }))}>
                    <XCircle /> Abandonar objetivo
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => setEditing(g)}>
                  <Pencil /> Editar
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => run(() => deleteGoal({ gymId, id: g.id }))}>
                  <Trash2 /> Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar objetivo</DialogTitle>
          </DialogHeader>
          {editing && <GoalForm key={editing.id} gymId={gymId} goal={editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
