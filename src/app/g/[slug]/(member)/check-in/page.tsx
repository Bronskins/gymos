import type { Metadata } from "next";
import { CheckInRunner } from "@/features/attendance/components/check-in-runner";
import { requireGym } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Check in" };

export default async function CheckInPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string | string[] }> }) {
  const [{ slug }, { t }] = await Promise.all([params, searchParams]);
  await requireGym(slug);
  const token = typeof t === "string" && t.length >= 10 && t.length <= 300 ? t : null;
  return <CheckInRunner slug={slug} token={token} />;
}
