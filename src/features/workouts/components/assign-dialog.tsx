"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/shared/field";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { assignWorkout } from "../actions";

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const today = () => new Date().toISOString().slice(0, 10);

type Option = { id: string; name: string; avatarUrl?: string | null; subtitle?: string };

/**
 * Assign a workout. Two modes: pick members for a fixed template, or pick a template for a
 * fixed member (from the member detail page).
 */
export function AssignDialog({
  gymId,
  templates,
  members,
  fixedTemplateId,
  fixedMemberId,
  trigger,
}: {
  gymId: string;
  templates?: Option[];
  members?: Option[];
  fixedTemplateId?: string;
  fixedMemberId?: string;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState(fixedTemplateId ?? templates?.[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>(fixedMemberId ? [fixedMemberId] : []);
  const [query, setQuery] = useState("");
  const [startsOn, setStartsOn] = useState(today());
  const [endsOn, setEndsOn] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const visibleMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (members ?? []).filter((m) => !q || m.name.toLowerCase().includes(q));
  }, [members, query]);

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await assignWorkout({
        gymId,
        templateId,
        memberIds: selected,
        starts_on: startsOn,
        ends_on: endsOn || null,
        days_of_week: days,
        notes,
      });
      if (!result.ok) {
        const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : null;
        return setError(first ?? result.error);
      }
      toast.success(`Rutina asignada a ${result.data.count} ${result.data.count === 1 ? "socio" : "socios"}`);
      setOpen(false);
      if (!fixedMemberId) setSelected([]);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <CalendarPlus /> Asignar
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Asignar rutina</DialogTitle>
          <DialogDescription>Los socios ven las rutinas asignadas en su app y pueden empezarlas con un toque.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormError message={error} />
          {!fixedTemplateId && (
            <Field id="assign-template" label="Rutina">
              <select
                id="assign-template"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring"
              >
                {(templates ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!fixedMemberId && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[0.8rem] font-medium text-zinc-300">Socios ({selected.length} elegidos)</span>
                {visibleMembers.length > 0 && (
                  <button
                    type="button"
                    className="text-xs text-brand-highlight hover:underline"
                    onClick={() => setSelected(selected.length === visibleMembers.length ? [] : visibleMembers.map((m) => m.id))}
                  >
                    {selected.length === visibleMembers.length ? "Quitar todos" : "Elegir todos"}
                  </button>
                )}
              </div>
              <div className="relative">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar socios" className="pl-9" />
              </div>
              <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
                {visibleMembers.map((m) => {
                  const checked = selected.includes(m.id);
                  return (
                    <li key={m.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-white/[0.03]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelected((s) => (checked ? s.filter((x) => x !== m.id) : [...s, m.id]))}
                          className="size-4 accent-[var(--primary)]"
                        />
                        <UserAvatar name={m.name} src={m.avatarUrl} className="size-7" />
                        <span className="text-sm">{m.name}</span>
                      </label>
                    </li>
                  );
                })}
                {visibleMembers.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No hay socios disponibles.</li>}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field id="assign-start" label="Empieza">
              <Input id="assign-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </Field>
            <Field id="assign-end" label="Termina (opcional)">
              <Input id="assign-end" type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-[0.8rem] font-medium text-zinc-300">Días de entrenamiento (opcional)</legend>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days.includes(i)}
                  onClick={() => setDays((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i].sort()))}
                  className={cn(
                    "w-11 rounded-lg border py-1.5 text-xs transition-colors",
                    days.includes(i) ? "border-primary bg-brand-soft text-foreground" : "text-muted-foreground hover:border-white/20",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </fieldset>
          <Field id="assign-notes" label="Nota para el socio (opcional)">
            <Input id="assign-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="Esta semana enfocate en la técnica" />
          </Field>
          <Button className="w-full" onClick={submit} disabled={pending || !templateId}>
            {pending && <Loader2 className="animate-spin" />} Asignar rutina
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
