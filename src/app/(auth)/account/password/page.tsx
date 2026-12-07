import type { Metadata } from "next";
import Link from "next/link";
import { NewPasswordForm } from "@/features/auth/components/auth-forms";
import { requireUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Elegí una contraseña nueva" };

export default async function AccountPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  await requireUser("/account/password");
  const destination = safeNext(next, "/gyms");
  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Elegí una contraseña nueva</h1>
        <p className="text-sm text-muted-foreground">Vas a seguir con la sesión iniciada en este dispositivo.</p>
      </div>
      <NewPasswordForm redirectTo={destination} />
      <p className="text-center text-sm text-muted-foreground">
        <Link href={destination} className="font-medium text-brand-highlight hover:underline">
          Cancelar
        </Link>
      </p>
    </>
  );
}
