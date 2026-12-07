import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ExerciseLibrary } from "@/features/workouts/components/exercise-library";
import { listExercises } from "@/features/workouts/queries";
import { requireGym } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Exercise library" };

export default async function MemberLibraryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const exercises = await listExercises(await createClient(), ctx.gym.id);
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={`/g/${slug}/workouts`}>
          <ArrowLeft /> Workouts
        </Link>
      </Button>
      <PageHeader title="Exercise library" description="How to perform each movement, with cues from your gym." />
      <ExerciseLibrary exercises={exercises} gymId={ctx.gym.id} canEdit={false} />
    </div>
  );
}
