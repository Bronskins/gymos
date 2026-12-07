import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ExerciseLibrary } from "@/features/workouts/components/exercise-library";
import { listExercises } from "@/features/workouts/queries";
import { requireGym } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Biblioteca de ejercicios" };

export default async function MemberLibraryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const exercises = await listExercises(await createClient(), ctx.gym.id);
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={`/g/${slug}/workouts`}>
          <ArrowLeft /> Rutinas
        </Link>
      </Button>
      <PageHeader title="Biblioteca de ejercicios" description="Cómo se hace cada ejercicio, con indicaciones de tu gimnasio." />
      <ExerciseLibrary exercises={exercises} gymId={ctx.gym.id} canEdit={false} />
    </div>
  );
}
