import type { Metadata } from "next";
import Link from "next/link";
import { NewPasswordForm } from "@/features/auth/components/auth-forms";
import { requireUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function AccountPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  await requireUser("/account/password");
  const destination = safeNext(next, "/gyms");
  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
        <p className="text-sm text-muted-foreground">You&apos;ll stay signed in on this device.</p>
      </div>
      <NewPasswordForm redirectTo={destination} />
      <p className="text-center text-sm text-muted-foreground">
        <Link href={destination} className="font-medium text-brand-highlight hover:underline">
          Cancel
        </Link>
      </p>
    </>
  );
}
