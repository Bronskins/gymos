"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Dumbbell, Flag, History, Loader2, Play, Plus, Search, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { categoryLabel } from "../labels";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { FormError } from "@/components/shared/field";
import { formatDuration, formatReps } from "@/lib/format";
import { cn } from "@/lib/utils";
import { completeSession, deleteSet, discardSession, logSet, startSession } from "../actions";
import type { ExerciseItem } from "./exercise-library";

// ---------------------------------------------------------------- Start button
export function StartWorkoutButton({
  gymId,
  slug,
  assignedWorkoutId,
  label = "Empezar",
  variant = "default",
  size = "default",
  className,
}: {
  gymId: string;
  slug: string;
  assignedWorkoutId: string | null;
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const start = () =>
    startTransition(async () => {
      const result = await startSession({ gymId, assignedWorkoutId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.push(`/g/${slug}/workouts/session/${result.data.id}`);
    });
  return (
    <Button variant={variant} size={size} className={className} onClick={start} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <Play />}
      {label}
    </Button>
  );
}

// ---------------------------------------------------------------- Logger
export type PlannedExercise = {
  exercise_id: string;
  sets: number;
  reps_min: number | null;
  reps_max: number | null;
  rest_seconds: number | null;
  target_weight_kg: number | null;
  duration_seconds: number | null;
  notes: string | null;
};

export type LoggedSet = {
  id: string;
  exercise_id: string;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  duration_seconds: number | null;
};

export type PreviousSet = Pick<LoggedSet, "reps" | "weight_kg" | "duration_seconds">;

type Session = { id: string; title: string; started_at: string };

const isTimed = (e: Pick<ExerciseItem, "category"> | undefined, plan?: PlannedExercise) =>
  Boolean(plan?.duration_seconds && !plan.reps_min && !plan.reps_max) || (!plan && (e?.category === "cardio" || e?.category === "mobility"));

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

function formatSet(s: PreviousSet) {
  const parts: string[] = [];
  if (s.reps !== null) parts.push(`${s.reps} reps`);
  if (s.weight_kg !== null) parts.push(`${s.weight_kg} kg`);
  if (s.duration_seconds !== null) parts.push(formatDuration(s.duration_seconds));
  return parts.join(" × ") || "—";
}

function useElapsed(startedAt: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (now === null) return null;
  const secs = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Client-only rest countdown; it is UI state, not persisted. */
function RestTimer({ seconds, onClose }: { seconds: number; onClose: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, [seconds]);
  const done = left === 0;
  return (
    <div
      role="status"
      className={cn(
        "fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border p-3 shadow-2xl backdrop-blur-md md:bottom-6",
        done ? "border-success/40 bg-success/15" : "border-primary/40 bg-card/95",
      )}
    >
      <Timer className={cn("size-5 shrink-0", done ? "text-success" : "text-brand-highlight")} />
      <div className="flex-1 text-sm">
        {done ? "¡Terminó el descanso! A la próxima serie" : "Descanso"}
        {!done && <span className="tabular ml-2 text-lg font-semibold">{formatDuration(left)}</span>}
      </div>
      {!done && (
        <Button size="sm" variant="ghost" onClick={() => setLeft((l) => l + 15)}>
          +15s
        </Button>
      )}
      <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Cerrar temporizador de descanso">
        <X />
      </Button>
    </div>
  );
}

function ExerciseCard({
  index,
  gymId,
  sessionId,
  exerciseId,
  exercise,
  plan,
  sets,
  previous,
  onLogged,
}: {
  index: number;
  gymId: string;
  sessionId: string;
  exercise: ExerciseItem | undefined;
  exerciseId: string;
  plan?: PlannedExercise;
  sets: LoggedSet[];
  previous?: PreviousSet[];
  onLogged: (rest: number | null) => void;
}) {
  const router = useRouter();
  const timed = isTimed(exercise, plan);
  const last = sets[sets.length - 1];
  const [reps, setReps] = useState(str(last?.reps ?? plan?.reps_max ?? plan?.reps_min ?? previous?.[0]?.reps));
  const [weight, setWeight] = useState(str(last?.weight_kg ?? plan?.target_weight_kg ?? previous?.[0]?.weight_kg));
  const [duration, setDuration] = useState(str(last?.duration_seconds ?? plan?.duration_seconds ?? previous?.[0]?.duration_seconds));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);

  const name = exercise?.name ?? "Ejercicio archivado";
  const targetSets = plan?.sets ?? 0;
  const complete = targetSets > 0 && sets.length >= targetSets;

  const log = () =>
    startTransition(async () => {
      setError(null);
      const result = await logSet({
        gymId,
        sessionId,
        exerciseId,
        reps: timed ? null : reps,
        weight_kg: timed ? null : weight,
        duration_seconds: timed ? duration : null,
      });
      if (!result.ok) {
        const field = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : null;
        setError(field ?? result.error);
        return;
      }
      router.refresh();
      onLogged(plan?.rest_seconds ?? null);
    });

  const remove = (id: string) => {
    setDeleting(id);
    startTransition(async () => {
      const result = await deleteSet({ gymId, id });
      setDeleting(null);
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  };

  const target = plan
    ? [
        `${plan.sets} × ${plan.duration_seconds && !plan.reps_min && !plan.reps_max ? formatDuration(plan.duration_seconds) : `${formatReps(plan.reps_min, plan.reps_max)} reps`}`,
        plan.target_weight_kg ? `${plan.target_weight_kg} kg` : null,
        plan.rest_seconds ? `descanso ${formatDuration(plan.rest_seconds)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Ejercicio extra";

  return (
    <li className={cn("gymos-card p-4 sm:p-5", complete && "border-success/30")}>
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "tabular grid size-8 shrink-0 place-items-center rounded-lg text-xs font-semibold",
            complete ? "bg-success/15 text-success" : "bg-brand-soft text-brand-highlight",
          )}
        >
          {complete ? <Check className="size-4" /> : index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{name}</h3>
          <p className="text-xs text-muted-foreground">{target}</p>
          {plan?.notes && <p className="mt-1 text-xs text-zinc-300">“{plan.notes}”</p>}
          {previous && previous.length > 0 && (
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <History className="size-3" /> La última vez: {previous.map(formatSet).join(", ")}
            </p>
          )}
        </div>
        {targetSets > 0 && (
          <span className="tabular shrink-0 text-xs text-muted-foreground">
            {sets.length}/{targetSets}
          </span>
        )}
      </div>

      {sets.length > 0 && (
        <ol className="mt-4 space-y-1.5 sm:pl-11">
          {sets.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-1.5 text-sm">
              <span className="tabular w-10 text-xs text-muted-foreground">Serie {s.set_number}</span>
              <span className="tabular flex-1">{formatSet(s)}</span>
              <Button size="icon-xs" variant="ghost" onClick={() => remove(s.id)} disabled={pending} aria-label={`Borrar la serie ${s.set_number} de ${name}`}>
                {deleting === s.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
              </Button>
            </li>
          ))}
        </ol>
      )}

      <form
        className="mt-4 flex flex-wrap items-end gap-2 sm:pl-11"
        onSubmit={(e) => {
          e.preventDefault();
          log();
        }}
      >
        {timed ? (
          <label className="flex flex-col gap-1">
            <span className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">Segundos</span>
            <Input type="number" inputMode="numeric" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} className="h-10 w-24 text-center" aria-label={`Duración en segundos de ${name}`} />
          </label>
        ) : (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">Reps</span>
              <Input type="number" inputMode="numeric" min={0} value={reps} onChange={(e) => setReps(e.target.value)} className="h-10 w-20 text-center" aria-label={`Repeticiones de ${name}`} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">Kg</span>
              <Input type="number" inputMode="decimal" min={0} step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} className="h-10 w-20 text-center" aria-label={`Peso en kg de ${name}`} />
            </label>
          </>
        )}
        <Button type="submit" className="h-10" disabled={pending}>
          {pending && !deleting ? <Loader2 className="animate-spin" /> : <Plus />}
          Registrar serie
        </Button>
        {error && (
          <p role="alert" className="w-full text-xs text-destructive">
            {error}
          </p>
        )}
      </form>
    </li>
  );
}

export function SessionLogger({
  gymId,
  slug,
  session,
  planned,
  sets,
  exercises,
  previous,
}: {
  gymId: string;
  slug: string;
  session: Session;
  planned: PlannedExercise[];
  sets: LoggedSet[];
  exercises: ExerciseItem[];
  previous: Record<string, PreviousSet[]>;
}) {
  const router = useRouter();
  const elapsed = useElapsed(session.started_at);
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const [added, setAdded] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [rest, setRest] = useState<{ seconds: number; key: number } | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [effort, setEffort] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Planned exercises first, then extras that already have sets, then ones just added here.
  const order = useMemo(() => {
    const ids = planned.map((p) => p.exercise_id);
    for (const s of sets) if (!ids.includes(s.exercise_id)) ids.push(s.exercise_id);
    for (const id of added) if (!ids.includes(id)) ids.push(id);
    return ids;
  }, [planned, sets, added]);
  const planById = useMemo(() => new Map(planned.map((p) => [p.exercise_id, p])), [planned]);

  const totalSets = sets.length;
  const plannedSets = planned.reduce((n, p) => n + p.sets, 0);
  const volume = sets.reduce((v, s) => v + (s.reps ?? 0) * (s.weight_kg ?? 0), 0);

  const pickerResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((e) => !order.includes(e.id) && (!q || e.name.toLowerCase().includes(q) || (e.muscle_group ?? "").toLowerCase().includes(q))).slice(0, 60);
  }, [exercises, query, order]);

  const finish = () =>
    startTransition(async () => {
      setError(null);
      const result = await completeSession({ gymId, sessionId: session.id, perceived_effort: effort, notes });
      if (!result.ok) return setError(result.error);
      toast.success(result.data.points > 0 ? `¡Entrenamiento terminado! +${result.data.points} puntos` : "¡Entrenamiento terminado!");
      router.push(`/g/${slug}/workouts`);
      router.refresh();
    });

  const discard = () =>
    startTransition(async () => {
      const result = await discardSession({ gymId, id: session.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      router.push(`/g/${slug}/workouts`);
      router.refresh();
    });

  return (
    <div className="space-y-5 pb-24">
      <div className="gymos-card sticky top-16 z-20 flex flex-wrap items-center gap-x-6 gap-y-2 p-4 backdrop-blur-md">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted-foreground">En curso</div>
          <h1 className="truncate text-lg font-semibold">{session.title}</h1>
        </div>
        <dl className="flex gap-5 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Tiempo</dt>
            <dd className="tabular font-medium">{elapsed ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Series</dt>
            <dd className="tabular font-medium">
              {totalSets}
              {plannedSets ? `/${plannedSets}` : ""}
            </dd>
          </div>
          {volume > 0 && (
            <div>
              <dt className="text-xs text-muted-foreground">Volumen</dt>
              <dd className="tabular font-medium">{Math.round(volume).toLocaleString("es-AR")} kg</dd>
            </div>
          )}
        </dl>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setDiscardOpen(true)} disabled={pending}>
            Descartar
          </Button>
          <Button size="sm" onClick={() => setFinishOpen(true)} disabled={pending || totalSets === 0}>
            <Flag /> Terminar
          </Button>
        </div>
      </div>

      {order.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Entrenamiento libre"
          description="Agregá los ejercicios que estás haciendo y registrá cada serie sobre la marcha."
          action={
            <Button onClick={() => setPicker(true)}>
              <Plus /> Agregar ejercicio
            </Button>
          }
        />
      ) : (
        <ol className="space-y-3">
          {order.map((id, i) => (
            <ExerciseCard
              key={id}
              index={i}
              gymId={gymId}
              sessionId={session.id}
              exerciseId={id}
              exercise={byId.get(id)}
              plan={planById.get(id)}
              sets={sets.filter((s) => s.exercise_id === id)}
              previous={previous[id]}
              onLogged={(seconds) => setRest(seconds ? { seconds, key: Date.now() } : null)}
            />
          ))}
        </ol>
      )}

      {order.length > 0 && (
        <Button variant="outline" className="w-full" onClick={() => setPicker(true)}>
          <Plus /> Agregar ejercicio
        </Button>
      )}

      {rest && <RestTimer key={rest.key} seconds={rest.seconds} onClose={() => setRest(null)} />}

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
                <button
                  onClick={() => {
                    setAdded((a) => [...a, e.id]);
                    setPicker(false);
                    setQuery("");
                  }}
                  className="flex w-full items-center justify-between gap-3 px-1 py-2.5 text-left hover:text-brand-highlight"
                >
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

      <Dialog open={finishOpen} onOpenChange={(o) => !pending && setFinishOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Terminar entrenamiento</DialogTitle>
            <DialogDescription>
              {totalSets} {totalSets === 1 ? "serie registrada" : "series registradas"}{elapsed ? ` en ${elapsed}` : ""}.
              {plannedSets > totalSets ? ` Quedaron sin registrar ${plannedSets - totalSets} series planificadas.` : ""}
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <fieldset className="space-y-2">
            <legend className="text-[0.8rem] font-medium text-zinc-300">¿Qué tan exigente fue? (opcional)</legend>
            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEffort(effort === n ? null : n)}
                  aria-pressed={effort === n}
                  className={cn(
                    "tabular h-9 rounded-lg border text-sm transition-colors",
                    effort === n ? "border-primary bg-primary text-primary-foreground" : "bg-white/[0.03] hover:border-primary/50",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex justify-between text-[0.7rem] text-muted-foreground">
              <span>Fácil</span>
              <span>Esfuerzo máximo</span>
            </div>
          </fieldset>
          <label className="space-y-1.5">
            <span className="text-[0.8rem] font-medium text-zinc-300">Notas (opcional)</span>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="¿Cómo te sentiste?" />
          </label>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setFinishOpen(false)} disabled={pending}>
              Seguir entrenando
            </Button>
            <Button onClick={finish} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Terminar entrenamiento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar este entrenamiento?</AlertDialogTitle>
            <AlertDialogDescription>Se van a borrar las {totalSets} series registradas. No se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                discard();
              }}
              disabled={pending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {pending && <Loader2 className="animate-spin" />} Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
