import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Hola de nuevo</h1>
        <p className="text-sm text-muted-foreground">Iniciá sesión en tu cuenta de GymOS.</p>
      </div>
      {error === "link" && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
          Ese enlace no es válido o ya venció. Probá de nuevo.
        </p>
      )}
      <SignInForm next={next} />
      <p className="text-center text-sm text-muted-foreground">
        ¿Sos nuevo en GymOS?{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-medium text-brand-highlight hover:underline">
          Creá una cuenta
        </Link>
      </p>
    </>
  );
}
