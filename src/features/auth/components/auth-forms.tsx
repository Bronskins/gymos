"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/shared/field";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import { requestPasswordReset, signIn, signUp, updatePassword } from "../actions";
import { newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema } from "../schemas";

export function SignInForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(signInSchema, { email: "", password: "", next });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const result = await signIn(values);
      if (!result.ok) return setError(result.error);
      router.replace(result.data.redirectTo);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="email" label="Email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" placeholder="vos@ejemplo.com" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Field id="password" label={<span className="flex w-full justify-between">Contraseña</span>} error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Iniciar sesión
      </Button>
    </form>
  );
}

export function SignUpForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useZodForm(signUpSchema, { fullName: "", email: "", password: "", next });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const result = await signUp(values);
      if (!result.ok) return setError(result.error);
      if (result.data.redirectTo) {
        router.replace(result.data.redirectTo);
        router.refresh();
      } else {
        setSentTo(values.email);
      }
    });
  });

  if (sentTo) {
    return (
      <div className="space-y-3 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-highlight">
          <MailCheck className="size-5" />
        </span>
        <h2 className="font-semibold">Revisá tu correo</h2>
        <p className="text-sm text-muted-foreground">
          Te enviamos un enlace de confirmación a <span className="text-foreground">{sentTo}</span>. Abrilo para activar tu cuenta.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="fullName" label="Nombre completo" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" placeholder="Juan Pérez" aria-invalid={!!errors.fullName} {...form.register("fullName")} />
      </Field>
      <Field id="email" label="Email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" placeholder="vos@ejemplo.com" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Field id="password" label="Contraseña" error={errors.password?.message} hint="Al menos 8 caracteres, con una letra y un número.">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Crear cuenta
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(resetRequestSchema, { email: "" });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await requestPasswordReset(values);
      if (!result.ok) return setError(result.error);
      setMessage(result.message ?? "Revisá tu email.");
    });
  });

  if (message) return <p className="text-sm text-muted-foreground">{message}</p>;
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="email" label="Email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Enviar enlace
      </Button>
    </form>
  );
}

export function NewPasswordForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(newPasswordSchema, { password: "" });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      setError(null);
      const result = await updatePassword(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      router.push(redirectTo);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="new-password" label="Nueva contraseña" error={form.formState.errors.password?.message} hint="Al menos 8 caracteres, con una letra y un número.">
        <Input id="new-password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Actualizar contraseña
      </Button>
    </form>
  );
}
