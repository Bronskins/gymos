"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Coins, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/shared/field";
import type { MembershipStatus } from "@/lib/supabase/database.types";
import { adjustPoints, assignTrainer, updateMembership } from "../actions";

const SELECT = "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring";

export function MembershipEditor({
  gymId,
  userId,
  status,
  notes,
}: {
  gymId: string;
  userId: string;
  status: MembershipStatus;
  notes: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [text, setText] = useState(notes ?? "");
  const [pending, startTransition] = useTransition();
  const dirty = value !== status || text !== (notes ?? "");

  return (
    <div className="space-y-4">
      <Field id="m-status" label="Estado de la membresía" hint="Los socios inactivos o suspendidos pierden el acceso a la app del gimnasio.">
        <select id="m-status" value={value} onChange={(e) => setValue(e.target.value as MembershipStatus)} className={SELECT}>
          <option value="active">Activa</option>
          <option value="inactive">Inactiva</option>
          <option value="suspended">Suspendida</option>
        </select>
      </Field>
      <Field id="m-notes" label="Notas del staff" hint="Solo las ve el staff.">
        <Textarea id="m-notes" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
      </Field>
      <Button
        disabled={!dirty || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await updateMembership({ gymId, userId, status: value, notes: text || null });
            if (!result.ok) return void toast.error(result.error);
            toast.success(result.message);
            router.refresh();
          })
        }
      >
        {pending && <Loader2 className="animate-spin" />} Guardar
      </Button>
    </div>
  );
}

export function TrainerPicker({ gymId, memberId, trainers }: { gymId: string; memberId: string; trainers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [trainerId, setTrainerId] = useState(trainers[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  if (!trainers.length) return <p className="text-xs text-muted-foreground">No hay más entrenadores disponibles para asignar.</p>;
  return (
    <div className="flex gap-2">
      <select value={trainerId} onChange={(e) => setTrainerId(e.target.value)} className={SELECT} aria-label="Entrenador">
        {trainers.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <Button
        disabled={pending || !trainerId}
        onClick={() =>
          startTransition(async () => {
            const result = await assignTrainer({ gymId, trainerId, memberId });
            if (!result.ok) return void toast.error(result.error);
            toast.success(result.message);
            router.refresh();
          })
        }
      >
        {pending && <Loader2 className="animate-spin" />} Asignar
      </Button>
    </div>
  );
}

export function AdjustPointsDialog({ gymId, memberId, memberName }: { gymId: string; memberId: string; memberName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Coins /> Ajustar puntos
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Ajustar puntos</DialogTitle>
          <DialogDescription>
            Agrega un movimiento auditable al historial de puntos de {memberName}. Usá un número negativo para descontar.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormError message={error} />
          <Field id="pts-amount" label="Cantidad">
            <Input id="pts-amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="50" />
          </Field>
          <Field id="pts-note" label="Motivo">
            <Input id="pts-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Bonificación por traer a un amigo" />
          </Field>
          <Button
            className="w-full"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const result = await adjustPoints({ gymId, memberId, amount, note });
                if (!result.ok) return setError(result.fieldErrors ? Object.values(result.fieldErrors)[0][0] : result.error);
                toast.success(result.message);
                setOpen(false);
                setAmount("");
                setNote("");
                router.refresh();
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />} Guardar ajuste
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
