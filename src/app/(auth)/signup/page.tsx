import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Creá tu cuenta</h1>
        <p className="text-sm text-muted-foreground">Una sola cuenta para todos los gimnasios donde entrenás o que administrás.</p>
      </div>
      <SignUpForm next={next} />
      <p className="text-center text-sm text-muted-foreground">
        ¿Ya tenés cuenta?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-brand-highlight hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </>
  );
}
