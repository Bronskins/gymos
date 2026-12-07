import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { TemplateBuilder } from "@/features/workouts/components/template-builder";
import { listExercises } from "@/features/workouts/queries";
import { requireGym } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nueva rutina" };

export default async function NewWorkoutPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { trainingManager: true });
  const exercises = await listExercises(await createClient(), ctx.gym.id);
  return (
    <div className="space-y-8">
      <Link href={`/g/${slug}/admin/workouts`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Rutinas
      </Link>
      <PageHeader title="Nueva rutina" description="Armá una rutina que tus socios puedan seguir y registrar." />
      <TemplateBuilder gymId={ctx.gym.id} slug={slug} exercises={exercises} />
    </div>
  );
}
