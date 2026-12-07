"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field, FormError } from "@/components/shared/field";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import { slugify } from "@/lib/format";
import { createGym, joinGym } from "../actions";
import { createGymSchema, joinGymSchema } from "../schemas";

export function TimezoneSelect({ id, value, onChange }: { id: string; value: string; onChange: (tz: string) => void }) {
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {!zones.includes("UTC") && <option value="UTC">UTC</option>}
      {zones.map((z) => (
        <option key={z} value={z}>
          {z.replaceAll("_", " ")}
        </option>
      ))}
    </select>
  );
}

function CreateGymForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const form = useZodForm(createGymSchema, { name: "", slug: "", timezone: "UTC" });
  const { errors } = form.formState;
  const name = form.watch("name");

  useEffect(() => {
    form.setValue("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, [form]);
  useEffect(() => {
    if (!slugTouched) form.setValue("slug", slugify(name ?? ""));
  }, [name, slugTouched, form]);

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const result = await createGym(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success("Tu gimnasio está listo. ¡Bienvenido a GymOS!");
      router.replace(`/g/${result.data.slug}/admin?welcome=1`);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="name" label="Nombre del gimnasio" error={errors.name?.message}>
        <Input id="name" placeholder="Iron Temple Fitness" aria-invalid={!!errors.name} {...form.register("name")} />
      </Field>
      <Field id="slug" label="URL del gimnasio" error={errors.slug?.message} hint="Los socios lo van a ver en los enlaces de la app.">
        <div className="flex items-center rounded-lg border border-input bg-input/30 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
          <span className="pl-3 text-sm text-muted-foreground">gymos.app/g/</span>
          <input
            id="slug"
            className="h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
            aria-invalid={!!errors.slug}
            {...form.register("slug", { onChange: () => setSlugTouched(true) })}
          />
        </div>
      </Field>
      <Field id="timezone" label="Zona horaria" error={errors.timezone?.message} hint="Se usa para los ingresos diarios, las rachas y los reportes.">
        <TimezoneSelect id="timezone" value={form.watch("timezone")} onChange={(tz) => form.setValue("timezone", tz)} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Crear gimnasio y empezar la prueba
      </Button>
      <p className="text-center text-xs text-muted-foreground">14 días de prueba gratis con el plan Starter. Después podés cambiar de plan.</p>
    </form>
  );
}

export function JoinGymForm({ defaultCode = "" }: { defaultCode?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(joinGymSchema, { code: defaultCode });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const result = await joinGym(values);
      if (!result.ok) return setError(result.error);
      toast.success("¡Listo! Ya sos parte de tu gimnasio.");
      router.replace(`/g/${result.data.slug}`);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="code" label="Código de invitación" error={errors.code?.message} hint="Pedile un código a tu gimnasio o usá el enlace de invitación que te compartieron.">
        <Input id="code" placeholder="A1B2C3D4E5F6" className="font-mono tracking-widest uppercase" autoComplete="off" {...form.register("code")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Unirme al gimnasio
      </Button>
    </form>
  );
}

export function OnboardingTabs({ initialMode }: { initialMode: "create" | "join" }) {
  return (
    <Tabs defaultValue={initialMode} className="w-full">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="create">
          <Building2 /> Tengo un gimnasio
        </TabsTrigger>
        <TabsTrigger value="join">
          <KeyRound /> Me uno a un gimnasio
        </TabsTrigger>
      </TabsList>
      <TabsContent value="create" className="pt-5">
        <CreateGymForm />
      </TabsContent>
      <TabsContent value="join" className="pt-5">
        <JoinGymForm />
      </TabsContent>
    </Tabs>
  );
}
