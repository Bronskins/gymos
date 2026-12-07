import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ExerciseLibrary } from "@/features/workouts/components/exercise-library";
import { listExercises } from "@/features/workouts/queries";
import { requireGym } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Exercises" };

export default async function ExercisesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { trainingManager: true });
  const exercises = await listExercises(await createClient(), ctx.gym.id);
  return (
    <div className="space-y-8">
      <PageHeader
        title="Exercise library"
        description={`${exercises.length} exercises: the GymOS library plus your gym's custom movements.`}
      />
      <ExerciseLibrary exercises={exercises} gymId={ctx.gym.id} canEdit />
    </div>
  );
}
