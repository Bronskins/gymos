import type { Metadata } from "next";
import Link from "next/link";
import { Clock, ListChecks, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { requireGym } from "@/lib/auth/session";
import { formatRelative } from "@/lib/format";
import { levelLabel } from "@/features/workouts/labels";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rutinas" };

export default async function WorkoutsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { trainingManager: true });
  const supabase = await createClient();
  const [{ data: templates }, { data: items }, { data: assignments }] = await Promise.all([
    supabase.from("workout_templates").select("*").eq("gym_id", ctx.gym.id).eq("is_archived", false).order("updated_at", { ascending: false }),
    supabase.from("workout_template_exercises").select("template_id").eq("gym_id", ctx.gym.id),
    supabase.from("assigned_workouts").select("template_id").eq("gym_id", ctx.gym.id).eq("status", "active"),
  ]);
  const countBy = (rows: { template_id: string }[] | null) =>
    (rows ?? []).reduce<Record<string, number>>((acc, r) => ((acc[r.template_id] = (acc[r.template_id] ?? 0) + 1), acc), {});
  const exerciseCounts = countBy(items);
  const assignCounts = countBy(assignments);
  const base = `/g/${slug}/admin/workouts`;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Rutinas"
        description="Rutinas reutilizables que podés asignar a los socios."
        actions={
          <Button asChild>
            <Link href={`${base}/new`}>
              <Plus /> Nueva rutina
            </Link>
          </Button>
        }
      />
      {(templates ?? []).length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Todavía no hay rutinas"
          description="Creá tu primera rutina con la biblioteca de ejercicios y después asignala a los socios."
          action={
            <Button asChild>
              <Link href={`${base}/new`}>
                <Plus /> Crear rutina
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {templates!.map((t) => (
            <Link key={t.id} href={`${base}/${t.id}`} className="gymos-card group flex flex-col gap-4 p-5 transition-colors hover:border-primary/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-medium">{t.name}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{t.description || t.goal || "Sin descripción"}</p>
                </div>
                <Badge variant="outline" className="shrink-0">
                  {levelLabel(t.level)}
                </Badge>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <ListChecks className="size-3.5" /> {exerciseCounts[t.id] ?? 0} ejercicios
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3.5" /> {assignCounts[t.id] ?? 0} asignados
                </span>
                {t.estimated_minutes && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" /> {t.estimated_minutes} min
                  </span>
                )}
                <span className="ml-auto">Actualizada {formatRelative(t.updated_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
