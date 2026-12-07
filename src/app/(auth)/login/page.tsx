import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p className="text-sm text-muted-foreground">Sign in to your GymOS account.</p>
      </div>
      {error === "link" && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
          That link is invalid or has expired. Please try again.
        </p>
      )}
      <SignInForm next={next} />
      <p className="text-center text-sm text-muted-foreground">
        New to GymOS?{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-medium text-brand-highlight hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
