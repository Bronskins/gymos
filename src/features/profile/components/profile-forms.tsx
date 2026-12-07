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
import { updateNotificationPrefs, updateProfile } from "../actions";
import { GENDERS, profileSchema } from "../schemas";

const GENDER_LABELS: Record<(typeof GENDERS)[number], string> = {
  female: "Femenino",
  male: "Masculino",
  non_binary: "No binario",
  prefer_not_to_say: "Prefiero no decirlo",
};

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export type ProfileInitial = {
  userId: string;
  full_name: string;
  avatar_url: string | null;
  email: string | null;
  phone: string | null;
  birth_date: string | null;
  gender: (typeof GENDERS)[number] | null;
  height_cm: number | null;
  fitness_goals: string | null;
};

export function ProfileForm({ initial }: { initial: ProfileInitial }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(profileSchema, {
    full_name: initial.full_name,
    avatar_url: initial.avatar_url ?? "",
    phone: initial.phone ?? "",
    birth_date: initial.birth_date ?? "",
    gender: initial.gender ?? "",
    height_cm: initial.height_cm ?? "",
    fitness_goals: initial.fitness_goals ?? "",
  });
  const { errors } = form.formState;
  const avatar = form.watch("avatar_url");

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await updateProfile(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError message={error} />
      <ImageUpload
        bucket="avatars"
        folder={initial.userId}
        value={avatar || null}
        onChange={(url) => form.setValue("avatar_url", url ?? "", { shouldDirty: true })}
        label="Foto de perfil"
        rounded="rounded-full"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pf-name" label="Nombre completo" error={errors.full_name?.message}>
          <Input id="pf-name" autoComplete="name" {...form.register("full_name")} />
        </Field>
        <Field id="pf-email" label="Email" hint="Se usa para iniciar sesión. Para cambiarlo, comunicate con soporte.">
          <Input id="pf-email" value={initial.email ?? ""} disabled readOnly />
        </Field>
        <Field id="pf-phone" label="Teléfono" error={errors.phone?.message}>
          <Input id="pf-phone" type="tel" autoComplete="tel" {...form.register("phone")} />
        </Field>
        <Field id="pf-birth" label="Fecha de nacimiento" error={errors.birth_date?.message}>
          <Input id="pf-birth" type="date" {...form.register("birth_date")} />
        </Field>
        <Field id="pf-gender" label="Género">
          <select id="pf-gender" className={SELECT_CLASS} {...form.register("gender")}>
            <option value="">Sin especificar</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {GENDER_LABELS[g]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="pf-height" label="Altura (cm)" error={errors.height_cm?.message}>
          <Input id="pf-height" type="number" inputMode="decimal" step="0.5" {...form.register("height_cm")} />
        </Field>
      </div>
      <Field id="pf-goals" label="Objetivos de entrenamiento" hint="Los ven los entrenadores de tu gimnasio para planificar tu entrenamiento.">
        <Textarea id="pf-goals" rows={3} maxLength={1000} {...form.register("fitness_goals")} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Guardar perfil
      </Button>
    </form>
  );
}

type Prefs = { announcements: boolean; challenges: boolean; workouts: boolean };

const PREF_ROWS: { key: keyof Prefs; label: string; description: string }[] = [
  { key: "announcements", label: "Anuncios", description: "Novedades de tu gimnasio" },
  { key: "workouts", label: "Rutinas", description: "Cuando tu entrenador te asigna una rutina nueva" },
];

export function NotificationPrefsForm({ initial }: { initial: Prefs }) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, startTransition] = useTransition();

  const toggle = (key: keyof Prefs, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    startTransition(async () => {
      const result = await updateNotificationPrefs(next);
      if (!result.ok) {
        setPrefs(prefs);
        toast.error(result.error);
      }
    });
  };

  return (
    <ul className="divide-y">
      {PREF_ROWS.map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-4 py-3">
          <label htmlFor={`pref-${row.key}`} className="min-w-0">
            <span className="block text-sm font-medium">{row.label}</span>
            <span className="block text-xs text-muted-foreground">{row.description}</span>
          </label>
          <Switch id={`pref-${row.key}`} checked={prefs[row.key]} onCheckedChange={(v) => toggle(row.key, v)} disabled={pending} />
        </li>
      ))}
    </ul>
  );
}
