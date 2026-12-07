import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Restablecer contraseña" };

export default function ForgotPasswordPage() {
  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Restablecé tu contraseña</h1>
        <p className="text-sm text-muted-foreground">Te vamos a enviar por email un enlace seguro para elegir una contraseña nueva.</p>
      </div>
      <ForgotPasswordForm />
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-brand-highlight hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </>
  );
}
