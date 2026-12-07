import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getGymContext, requireUser } from "@/lib/auth/session";

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { slug } = await params;
  const ctx = await getGymContext(slug);
  return { title: ctx?.gym.name ?? "Gym" };
}

/**
 * Tenant boundary. Resolves the gym for this URL and the caller's membership; anything
 * else is a 404 so gyms cannot be enumerated. Applies the gym's brand colours.
 */
export default async function GymLayout({ children, params }: Props) {
  const { slug } = await params;
  await requireUser(`/g/${slug}`);
  const ctx = await getGymContext(slug);
  if (!ctx) notFound();

  const style = {
    "--primary": ctx.gym.brand_primary,
    "--ring": ctx.gym.brand_primary,
    "--brand-highlight": ctx.gym.brand_secondary,
  } as React.CSSProperties;

  return (
    <div style={style} className="min-h-dvh">
      {children}
    </div>
  );
}
