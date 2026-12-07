"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Dumbbell, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Field, FormError } from "@/components/shared/field";
import { Section } from "@/components/shared/page-header";
import { saveTemplate } from "../actions";
import { LEVELS } from "../schemas";
import { categoryLabel, levelLabel } from "../labels";
import type { ExerciseItem } from "./exercise-library";

type Row = {
  key: string;
  exercise_id: string;
  name: string;
  meta: string;
  sets: string;
  reps_min: string;
  reps_max: string;
  rest_seconds: string;
  target_weight_kg: string;
  duration_seconds: string;
  notes: string;
};

export type TemplateInitial = {
  id: string;
  name: string;
  description: string | null;
  level: (typeof LEVELS)[number];
  goal: string | null;
  estimated_minutes: number | null;
  items: {
    exercise_id: string;
    sets: number;
    reps_min: number | null;
    reps_max: number | null;
    rest_seconds: number | null;
    target_weight_kg: number | null;
    duration_seconds: number | null;
    notes: string | null;
  }[];
};

const str = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v));
let keySeq = 0;
const nextKey = () => `row-${++keySeq}`;

export function TemplateBuilder({
  gymId,
  slug,
  exercises,
  initial,
}: {
  gymId: string;
  slug: string;
  exercises: ExerciseItem[];
  initial?: TemplateInitial;
}) {
  const router = useRouter();
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>(initial?.level ?? "intermediate");
  const [goal, setGoal] = useState(initial?.goal ?? "");
  const [minutes, setMinutes] = useState(str(initial?.estimated_minutes));
  const [rows, setRows] = useState<Row[]>(
    (initial?.items ?? []).map((i) => {
      const ex = byId.get(i.exercise_id);
      return {
        key: nextKey(),
        exercise_id: i.exercise_id,
        name: ex?.name ?? "Ejercicio archivado",
        meta: [ex?.muscle_group, ex?.equipment].filter(Boolean).join(" · "),
        sets: str(i.sets),
        reps_min: str(i.reps_min),
        reps_max: str(i.reps_max),
        rest_seconds: str(i.rest_seconds),
        target_weight_kg: str(i.target_weight_kg),
        duration_seconds: str(i.duration_seconds),
        notes: i.notes ?? "",
      };
    }),
  );
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pickerResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((e) => !q || e.name.toLowerCase().includes(q) || (e.muscle_group ?? "").toLowerCase().includes(q)).slice(0, 60);
  }, [exercises, query]);

  const addExercise = (e: ExerciseItem) => {
    const cardio = e.category === "cardio" || e.category === "mobility";
    setRows((r) => [
      ...r,
      {
        key: nextKey(),
        exercise_id: e.id,
        name: e.name,
        meta: [e.muscle_group, e.equipment].filter(Boolean).join(" · "),
        sets: cardio ? "1" : "3",
        reps_min: cardio ? "" : "8",
        reps_max: cardio ? "" : "12",
        rest_seconds: cardio ? "" : "90",
        target_weight_kg: "",
        duration_seconds: cardio ? "600" : "",
        notes: "",
      },
    ]);
    setPicker(false);
    setQuery("");
  };

  const update = (key: string, patch: Partial<Row>) => setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const move = (index: number, dir: -1 | 1) =>
    setRows((r) => {
      const next = [...r];
      const target = index + dir;
      if (target < 0 || target >= next.length) return r;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const save = () =>
    startTransition(async () => {
      setError(null);
      const result = await saveTemplate({
        gymId,
        templateId: initial?.id ?? null,
        name,
        description,
        level,
        goal,
        estimated_minutes: minutes,
        exercises: rows.map(({ exercise_id, sets, reps_min, reps_max, rest_seconds, target_weight_kg, duration_seconds, notes }) => ({
          exercise_id,
          sets,
          reps_min,
          reps_max,
          rest_seconds,
          target_weight_kg,
          duration_seconds,
          notes,
        })),
      });
      if (!result.ok) {
        const firstField = result.fieldErrors ? Object.entries(result.fieldErrors)[0] : null;
        return setError(firstField ? `${result.error} (${firstField[0]}: ${firstField[1][0]})` : result.error);
      }
      toast.success(result.message);
      router.push(`/g/${slug}/admin/workouts/${result.data.id}`);
      router.refresh();
    });

  const numberInput = (row: Row, field: keyof Row, label: string, width = "w-16") => (
    <label className="flex flex-col gap-1">
      <span className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">{label}</span>
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        value={row[field]}
        onChange={(e) => update(row.key, { [field]: e.target.value } as Partial<Row>)}
        className={`h-9 ${width} px-2 text-center`}
        aria-label={`${label} for ${row.name}`}
      />
    </label>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <Section
        title="Ejercicios"
        description="Orden, series, repeticiones y descanso de cada ejercicio."
        actions={
          <Button size="sm" onClick={() => setPicker(true)}>
            <Plus /> Agregar ejercicio
          </Button>
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title="Todavía no hay ejercicios"
            description="Agregá ejercicios de tu biblioteca."
            action={
              <Button onClick={() => setPicker(true)}>
                <Plus /> Agregar ejercicio
              </Button>
            }
          />
        ) : (
          <ol className="space-y-3">
            {rows.map((row, i) => (
              <li key={row.key} className="rounded-xl border bg-white/[0.02] p-3 sm:p-4">
                <div className="flex items-start gap-3">
                  <span className="tabular grid size-7 shrink-0 place-items-center rounded-lg bg-brand-soft text-xs font-semibold text-brand-highlight">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{row.name}</div>
                    {row.meta && <div className="truncate text-xs text-muted-foreground">{row.meta}</div>}
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <Button variant="ghost" size="icon-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir">
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Bajar">
                      <ArrowDown />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))} aria-label={`Quitar ${row.name}`}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-2 sm:pl-10">
                  {numberInput(row, "sets", "Series", "w-14")}
                  {numberInput(row, "reps_min", "Reps mín")}
                  {numberInput(row, "reps_max", "Reps máx")}
                  {numberInput(row, "target_weight_kg", "Kg")}
                  {numberInput(row, "rest_seconds", "Desc. s", "w-[4.5rem]")}
                  {numberInput(row, "duration_seconds", "Tiempo s", "w-[4.5rem]")}
                  <label className="flex min-w-40 flex-1 flex-col gap-1">
                    <span className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">Notas</span>
                    <Input value={row.notes} onChange={(e) => update(row.key, { notes: e.target.value })} className="h-9" maxLength={500} placeholder="Tempo, indicaciones…" />
                  </label>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <Section title="Detalles">
          <div className="space-y-4">
            <FormError message={error} />
            <Field id="tpl-name" label="Nombre de la rutina">
              <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fuerza tren inferior" maxLength={100} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="tpl-level" label="Nivel">
                <select
                  id="tpl-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])}
                  className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {levelLabel(l)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="tpl-minutes" label="Minutos">
                <Input id="tpl-minutes" type="number" min={5} max={300} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </Field>
            </div>
            <Field id="tpl-goal" label="Objetivo">
              <Input id="tpl-goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Fuerza, hipertrofia…" maxLength={60} />
            </Field>
            <Field id="tpl-desc" label="Descripción">
              <Textarea id="tpl-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
            </Field>
            <Button className="w-full" size="lg" onClick={save} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} {initial ? "Guardar cambios" : "Crear rutina"}
            </Button>
          </div>
        </Section>
      </div>

      <Dialog open={picker} onOpenChange={setPicker}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Agregar ejercicio</DialogTitle>
          </DialogHeader>
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre o músculo" className="pl-9" />
          </div>
          <ul className="max-h-[50dvh] divide-y overflow-y-auto">
            {pickerResults.map((e) => (
              <li key={e.id}>
                <button onClick={() => addExercise(e)} className="flex w-full items-center justify-between gap-3 px-1 py-2.5 text-left hover:text-brand-highlight">
                  <span>
                    <span className="block text-sm font-medium">{e.name}</span>
                    <span className="block text-xs text-muted-foreground">{[categoryLabel(e.category), e.muscle_group, e.equipment].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Plus className="size-4 shrink-0" />
                </button>
              </li>
            ))}
            {pickerResults.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Sin resultados.</li>}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
