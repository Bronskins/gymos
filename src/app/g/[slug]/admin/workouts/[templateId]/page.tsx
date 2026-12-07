import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ChevronLeft, Users } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { PersonCell } from "@/components/shared/user-avatar";
import { archiveTemplate, unassignWorkout } from "@/features/workouts/actions";
import { AssignDialog } from "@/features/workouts/components/assign-dialog";
import { TemplateBuilder } from "@/features/workouts/components/template-builder";
import { getTemplateWithExercises, listExercises } from "@/features/workouts/queries";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Editar rutina" };

export default async function WorkoutDetailPage({ params }: { params: Promise<{ slug: string; templateId: string }> }) {
  const { slug, templateId } = await params;
  const ctx = await requireGym(slug, { trainingManager: true });
  const supabase = await createClient();
  const [data, exercises, { data: assignments }, { data: members }] = await Promise.all([
    getTemplateWithExercises(supabase, templateId),
    listExercises(supabase, ctx.gym.id),
    supabase.from("assigned_workouts").select("*").eq("template_id", templateId).eq("status", "active").order("created_at", { ascending: false }),
    supabase.rpc("member_activity", { p_gym: ctx.gym.id }),
  ]);
  if (!data || data.template.gym_id !== ctx.gym.id) notFound();
  const { template, items } = data;
  const names = await getProfilesMap(supabase, (assignments ?? []).map((a) => a.member_id));
  const memberOptions = (members ?? [])
    .filter((m) => m.status === "active" && !(assignments ?? []).some((a) => a.member_id === m.user_id))
    .map((m) => ({ id: m.user_id, name: m.full_name, avatarUrl: m.avatar_url }));
  const canEdit = ctx.can("workouts.manage") || template.created_by === ctx.user.id;

  return (
    <div className="space-y-8">
      <Link href={`/g/${slug}/admin/workouts`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Rutinas
      </Link>
      <PageHeader
        title={template.name}
        description={canEdit ? "Editá la rutina y gestioná a quién está asignada." : "La creó otro entrenador. Podés asignarla a tus socios."}
        actions={
          <>
            <AssignDialog gymId={ctx.gym.id} fixedTemplateId={template.id} members={memberOptions} />
            {canEdit && (
              <ActionButton
                action={archiveTemplate}
                payload={{ gymId: ctx.gym.id, id: template.id }}
                size="default"
                variant="ghost"
                confirm={{ title: "¿Archivar esta rutina?", description: "Las asignaciones activas terminan. Los socios conservan su historial." }}
                confirmLabel="Archivar"
              >
                <Archive /> Archivar
              </ActionButton>
            )}
          </>
        }
      />

      <Section title="Socios asignados" description={`${assignments?.length ?? 0} asignaciones activas`}>
        {(assignments ?? []).length === 0 ? (
          <EmptyState icon={Users} title="Todavía no está asignada" description="Asigná esta rutina para que les aparezca a los socios en la app." className="py-8" />
        ) : (
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {assignments!.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 border-b py-2.5">
                <PersonCell
                  name={names.get(a.member_id)?.full_name ?? "Socio"}
                  src={names.get(a.member_id)?.avatar_url}
                  subtitle={`Desde el ${formatDate(a.starts_on)}${a.ends_on ? ` hasta el ${formatDate(a.ends_on)}` : ""}`}
                />
                <ActionButton action={unassignWorkout} payload={{ gymId: ctx.gym.id, id: a.id }} variant="ghost">
                  Quitar
                </ActionButton>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {canEdit && (
        <TemplateBuilder
          gymId={ctx.gym.id}
          slug={slug}
          exercises={exercises}
          initial={{
            id: template.id,
            name: template.name,
            description: template.description,
            level: template.level,
            goal: template.goal,
            estimated_minutes: template.estimated_minutes,
            items: items.map((i) => ({
              exercise_id: i.exercise_id,
              sets: i.sets,
              reps_min: i.reps_min,
              reps_max: i.reps_max,
              rest_seconds: i.rest_seconds,
              target_weight_kg: i.target_weight_kg,
              duration_seconds: i.duration_seconds,
              notes: i.notes,
            })),
          }}
        />
      )}
    </div>
  );
}
