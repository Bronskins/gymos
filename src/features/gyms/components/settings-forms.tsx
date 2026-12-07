"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/shared/field";
import { ImageUpload } from "@/components/shared/image-upload";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import type { GymRow, GymSettingsRow, PointRuleRow } from "@/lib/supabase/database.types";
import { updateGymProfile, updateGymSettings, updatePointRules } from "../actions";
import { gymProfileSchema, gymSettingsSchema } from "../schemas";
import { TimezoneSelect } from "./onboarding-forms";

function useSubmit() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string; fieldErrors?: Record<string, string[]> }>, onFieldErrors?: (e?: Record<string, string[]>) => void) =>
    startTransition(async () => {
      setError(null);
      const result = await fn();
      if (!result.ok) {
        onFieldErrors?.(result.fieldErrors);
        return setError(result.error ?? "Something went wrong.");
      }
      toast.success(result.message ?? "Guardado.");
      router.refresh();
    });
  return { pending, error, run };
}

export function GymProfileForm({ gym }: { gym: GymRow }) {
  const { pending, error, run } = useSubmit();
  const form = useZodForm(gymProfileSchema, {
    gymId: gym.id,
    name: gym.name,
    description: gym.description ?? "",
    email: gym.email ?? "",
    phone: gym.phone ?? "",
    website: gym.website ?? "",
    address: gym.address ?? "",
    city: gym.city ?? "",
    country: gym.country ?? "",
    timezone: gym.timezone,
    brand_primary: gym.brand_primary,
    brand_secondary: gym.brand_secondary,
    logo_url: gym.logo_url ?? "",
    cover_url: gym.cover_url ?? "",
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) => run(() => updateGymProfile(values), (fe) => applyServerErrors(form, fe)));

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <FormError message={error} />
      <div className="grid gap-6 md:grid-cols-2">
        <ImageUpload bucket="gym-media" folder={gym.id} label="Logo" value={form.watch("logo_url") || null} onChange={(url) => form.setValue("logo_url", url ?? "", { shouldDirty: true })} />
        <ImageUpload bucket="gym-media" folder={gym.id} label="Imagen de portada" value={form.watch("cover_url") || null} onChange={(url) => form.setValue("cover_url", url ?? "", { shouldDirty: true })} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="g-name" label="Nombre del gimnasio" error={errors.name?.message}>
          <Input id="g-name" {...form.register("name")} />
        </Field>
        <Field id="g-tz" label="Zona horaria">
          <TimezoneSelect id="g-tz" value={form.watch("timezone")} onChange={(tz) => form.setValue("timezone", tz, { shouldDirty: true })} />
        </Field>
        <Field id="g-desc" label="Descripción" className="md:col-span-2">
          <Textarea id="g-desc" rows={3} {...form.register("description")} />
        </Field>
        <Field id="g-email" label="Email de contacto" error={errors.email?.message}>
          <Input id="g-email" type="email" {...form.register("email")} />
        </Field>
        <Field id="g-phone" label="Teléfono">
          <Input id="g-phone" {...form.register("phone")} />
        </Field>
        <Field id="g-web" label="Sitio web">
          <Input id="g-web" placeholder="https://…" {...form.register("website")} />
        </Field>
        <Field id="g-address" label="Dirección">
          <Input id="g-address" {...form.register("address")} />
        </Field>
        <Field id="g-city" label="Ciudad">
          <Input id="g-city" {...form.register("city")} />
        </Field>
        <Field id="g-country" label="País">
          <Input id="g-country" {...form.register("country")} />
        </Field>
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Colores de la marca</legend>
        <p className="text-xs text-muted-foreground">Se usan en botones y detalles de la app de socios y del panel de administración.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {(["brand_primary", "brand_secondary"] as const).map((key) => (
            <Field key={key} id={`g-${key}`} label={key === "brand_primary" ? "Principal" : "Destacado"} error={errors[key]?.message}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.watch(key)}
                  onChange={(e) => form.setValue(key, e.target.value.toUpperCase(), { shouldDirty: true })}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-transparent p-1"
                  aria-label={`Selector del color ${key === "brand_primary" ? "principal" : "destacado"}`}
                />
                <Input id={`g-${key}`} className="font-mono uppercase" {...form.register(key)} />
              </div>
            </Field>
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Guardar perfil
      </Button>
    </form>
  );
}

export function GymOperationsForm({ settings }: { settings: GymSettingsRow }) {
  const { pending, error, run } = useSubmit();
  const form = useZodForm(gymSettingsSchema, {
    gymId: settings.gym_id,
    inactivity_warning_days: settings.inactivity_warning_days,
    inactivity_alert_days: settings.inactivity_alert_days,
    weekly_visit_target: settings.weekly_visit_target,
    qr_token_ttl_seconds: settings.qr_token_ttl_seconds,
    units: settings.units,
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) => run(() => updateGymSettings(values), (fe) => applyServerErrors(form, fe)));
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError message={error} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="s-warn" label="Marcar “en riesgo” después de (días sin venir)" error={errors.inactivity_warning_days?.message}>
          <Input id="s-warn" type="number" min={1} {...form.register("inactivity_warning_days")} />
        </Field>
        <Field id="s-alert" label="Marcar para seguimiento después de (días)" error={errors.inactivity_alert_days?.message}>
          <Input id="s-alert" type="number" min={2} {...form.register("inactivity_alert_days")} />
        </Field>
        <Field id="s-target" label="Meta semanal de visitas (para rachas)" hint="Una semana suma a la racha cuando se llega a esta cantidad de visitas." error={errors.weekly_visit_target?.message}>
          <Input id="s-target" type="number" min={1} max={7} {...form.register("weekly_visit_target")} />
        </Field>
        <Field id="s-ttl" label="Duración del código QR (segundos)" hint="Más corto es más seguro; 60 s funciona bien en recepción." error={errors.qr_token_ttl_seconds?.message}>
          <Input id="s-ttl" type="number" min={15} max={600} {...form.register("qr_token_ttl_seconds")} />
        </Field>
        <Field id="s-units" label="Unidades">
          <select id="s-units" className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm" {...form.register("units")}>
            <option value="metric">Métrico (kg, cm)</option>
            <option value="imperial">Imperial (lb, pulg)</option>
          </select>
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Guardar configuración
      </Button>
    </form>
  );
}

const RULE_LABELS: Record<PointRuleRow["event_type"], { label: string; hint: string }> = {
  attendance: { label: "Ingreso al gimnasio", hint: "Una vez por día" },
  workout_completed: { label: "Entrenamiento terminado", hint: "Una vez por día" },
  weekly_streak: { label: "Meta semanal cumplida", hint: "Una vez por semana" },
  challenge_completed: { label: "Desafío completado (por defecto)", hint: "Se usa cuando un desafío no tiene un premio propio" },
};

export function PointRulesForm({ gymId, rules }: { gymId: string; rules: PointRuleRow[] }) {
  const { pending, error, run } = useSubmit();
  const [state, setState] = useState(rules.map((r) => ({ event_type: r.event_type, points: String(r.points), is_active: r.is_active })));
  return (
    <div className="space-y-4">
      <FormError message={error} />
      <ul className="divide-y rounded-xl border">
        {state.map((r, i) => (
          <li key={r.event_type} className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-sm font-medium">{RULE_LABELS[r.event_type].label}</div>
              <div className="text-xs text-muted-foreground">{RULE_LABELS[r.event_type].hint}</div>
            </div>
            <div className="flex items-center gap-3">
              <Input
                type="number"
                min={0}
                max={10000}
                value={r.points}
                onChange={(e) => setState((s) => s.map((x, j) => (j === i ? { ...x, points: e.target.value } : x)))}
                className="h-9 w-24 text-right"
                aria-label={`${RULE_LABELS[r.event_type].label} points`}
              />
              <Switch
                checked={r.is_active}
                onCheckedChange={(on) => setState((s) => s.map((x, j) => (j === i ? { ...x, is_active: on } : x)))}
                aria-label={`Activar ${RULE_LABELS[r.event_type].label}`}
              />
            </div>
          </li>
        ))}
      </ul>
      <Button disabled={pending} onClick={() => run(() => updatePointRules({ gymId, rules: state }))}>
        {pending && <Loader2 className="animate-spin" />} Guardar reglas de puntos
      </Button>
    </div>
  );
}
