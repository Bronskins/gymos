"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, ExternalLink, Loader2, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Field, FormError } from "@/components/shared/field";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import type { ExerciseRow } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";
import { archiveExercise, saveExercise } from "../actions";
import { CATEGORIES, exerciseSchema } from "../schemas";
import { categoryLabel } from "../labels";

export type ExerciseItem = Pick<
  ExerciseRow,
  "id" | "gym_id" | "name" | "category" | "muscle_group" | "equipment" | "description" | "instructions" | "image_url" | "video_url"
>;

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm capitalize outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function ExerciseForm({ gymId, exercise, onDone }: { gymId: string; exercise?: ExerciseItem; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(exerciseSchema, {
    gymId,
    exerciseId: exercise?.id,
    name: exercise?.name ?? "",
    category: exercise?.category ?? "strength",
    muscle_group: exercise?.muscle_group ?? "",
    equipment: exercise?.equipment ?? "",
    description: exercise?.description ?? "",
    instructions: exercise?.instructions ?? "",
    image_url: exercise?.image_url ?? "",
    video_url: exercise?.video_url ?? "",
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await saveExercise(values);
      if (!result.ok) {
        applyServerErrors(form, result.fieldErrors);
        return setError(result.error);
      }
      toast.success(result.message);
      router.refresh();
      onDone();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field id="ex-name" label="Nombre" error={errors.name?.message}>
        <Input id="ex-name" {...form.register("name")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="ex-category" label="Categoría">
          <select id="ex-category" className={SELECT_CLASS} {...form.register("category")}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="ex-muscle" label="Grupo muscular">
          <Input id="ex-muscle" placeholder="Piernas" {...form.register("muscle_group")} />
        </Field>
        <Field id="ex-equipment" label="Equipamiento">
          <Input id="ex-equipment" placeholder="Barra" {...form.register("equipment")} />
        </Field>
      </div>
      <Field id="ex-description" label="Descripción corta">
        <Textarea id="ex-description" rows={2} {...form.register("description")} />
      </Field>
      <Field id="ex-instructions" label="Cómo se hace">
        <Textarea id="ex-instructions" rows={4} {...form.register("instructions")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="ex-image" label="URL de la imagen" error={errors.image_url?.message}>
          <Input id="ex-image" placeholder="https://…" {...form.register("image_url")} />
        </Field>
        <Field id="ex-video" label="URL del video" error={errors.video_url?.message} hint="YouTube, Vimeo o cualquier enlace https">
          <Input id="ex-video" placeholder="https://…" {...form.register("video_url")} />
        </Field>
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Guardar ejercicio
      </Button>
    </form>
  );
}

export function ExerciseLibrary({ exercises, gymId, canEdit }: { exercises: ExerciseItem[]; gymId: string; canEdit: boolean }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [editing, setEditing] = useState<ExerciseItem | "new" | null>(null);
  const [viewing, setViewing] = useState<ExerciseItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter(
      (e) =>
        (category === "all" || e.category === category) &&
        (!q || e.name.toLowerCase().includes(q) || (e.muscle_group ?? "").toLowerCase().includes(q) || (e.equipment ?? "").toLowerCase().includes(q)),
    );
  }, [exercises, query, category]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {["all", ...CATEGORIES].map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={cn(
                "rounded-full border px-3 py-1 text-xs capitalize transition-colors",
                category === c ? "border-primary/50 bg-brand-soft text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {categoryLabel(c)}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative w-full lg:w-64">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ejercicios" className="pl-9" aria-label="Buscar ejercicios" />
          </div>
          {canEdit && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Nuevo
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Dumbbell} title="No se encontraron ejercicios" description="Probá con otra búsqueda o categoría." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((e) => (
            <button
              key={e.id}
              onClick={() => setViewing(e)}
              className="gymos-card group flex items-start gap-3 p-4 text-left transition-colors hover:border-primary/40"
            >
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-soft text-brand-highlight">
                {e.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user-supplied media URL
                  <img src={e.image_url} alt="" className="size-full object-cover" />
                ) : (
                  <Dumbbell className="size-4" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{e.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[e.muscle_group, e.equipment].filter(Boolean).join(" · ") || categoryLabel(e.category)}
                </span>
              </span>
              {e.gym_id === null ? (
                <Badge variant="outline" className="text-[0.65rem] text-muted-foreground">Biblioteca</Badge>
              ) : (
                <Badge variant="outline" className="border-primary/30 text-[0.65rem] text-brand-highlight">Propio</Badge>
              )}
            </button>
          ))}
        </div>
      )}

      <Sheet open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {viewing && (
            <>
              <SheetHeader>
                <SheetTitle>{viewing.name}</SheetTitle>
                <SheetDescription>
                  {[categoryLabel(viewing.category), viewing.muscle_group, viewing.equipment].filter(Boolean).join(" · ")}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-5 px-4 pb-6">
                {viewing.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element -- user-supplied media URL
                  <img src={viewing.image_url} alt={viewing.name} className="w-full rounded-xl border object-cover" />
                )}
                {viewing.description && <p className="text-sm text-zinc-300">{viewing.description}</p>}
                {viewing.instructions && (
                  <div>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Cómo se hace</h3>
                    <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-300">{viewing.instructions}</p>
                  </div>
                )}
                {viewing.video_url && (
                  <Button asChild variant="outline" className="w-full">
                    <a href={viewing.video_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink /> Ver video
                    </a>
                  </Button>
                )}
                {canEdit && viewing.gym_id !== null && (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setEditing(viewing);
                        setViewing(null);
                      }}
                    >
                      <Pencil /> Editar
                    </Button>
                    <ActionButton
                      action={archiveExercise}
                      payload={{ gymId, id: viewing.id }}
                      variant="ghost"
                      size="default"
                      confirm={{ title: "¿Archivar este ejercicio?", description: "Desaparece de la biblioteca. Las rutinas y el historial existentes lo conservan." }}
                      confirmLabel="Archivar"
                      onDone={() => setViewing(null)}
                    >
                      Archivar
                    </ActionButton>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nuevo ejercicio" : "Editar ejercicio"}</DialogTitle>
            <DialogDescription>Los ejercicios propios solo los ve tu gimnasio.</DialogDescription>
          </DialogHeader>
          {editing && <ExerciseForm gymId={gymId} exercise={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
