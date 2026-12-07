"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PackageCheck, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/shared/field";
import { ImageUpload } from "@/components/shared/image-upload";
import { applyServerErrors, useZodForm } from "@/hooks/use-zod-form";
import type { RewardRow } from "@/lib/supabase/database.types";
import { reviewRedemption, saveReward } from "../admin-actions";
import { rewardSchema } from "../schemas";

export type RewardItem = Pick<RewardRow, "id" | "name" | "description" | "image_url" | "points_cost" | "stock" | "is_active">;

function RewardForm({ gymId, reward, onDone }: { gymId: string; reward?: RewardItem; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(rewardSchema, {
    gymId,
    rewardId: reward?.id,
    name: reward?.name ?? "",
    description: reward?.description ?? "",
    image_url: reward?.image_url ?? "",
    points_cost: reward?.points_cost ?? 100,
    stock: reward?.stock ?? "",
    is_active: reward?.is_active ?? true,
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const result = await saveReward(values);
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
      <ImageUpload
        bucket="gym-media"
        folder={gymId}
        label="Imagen"
        value={form.watch("image_url") || null}
        onChange={(url) => form.setValue("image_url", url ?? "", { shouldDirty: true })}
      />
      <Field id="rw-name" label="Nombre" error={errors.name?.message}>
        <Input id="rw-name" placeholder="Batido de proteína" {...form.register("name")} />
      </Field>
      <Field id="rw-description" label="Descripción" hint="Opcional. Cómo y dónde lo retiran los socios.">
        <Textarea id="rw-description" rows={2} {...form.register("description")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="rw-cost" label="Costo (puntos)" error={errors.points_cost?.message}>
          <Input id="rw-cost" type="number" inputMode="numeric" min={1} {...form.register("points_cost")} />
        </Field>
        <Field id="rw-stock" label="Stock" error={errors.stock?.message} hint="Dejalo vacío para que sea ilimitado.">
          <Input id="rw-stock" type="number" inputMode="numeric" min={0} placeholder="Ilimitado" {...form.register("stock")} />
        </Field>
      </div>
      <label htmlFor="rw-active" className="flex items-center justify-between gap-4 rounded-lg border bg-white/[0.02] px-3 py-2.5">
        <span>
          <span className="block text-sm font-medium">Disponible en el catálogo</span>
          <span className="block text-xs text-muted-foreground">Los premios archivados no los ven los socios.</span>
        </span>
        <Switch id="rw-active" checked={form.watch("is_active")} onCheckedChange={(on) => form.setValue("is_active", on, { shouldDirty: true })} />
      </label>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {reward ? "Guardar cambios" : "Agregar premio"}
      </Button>
    </form>
  );
}

export function RewardDialog({ gymId, reward, trigger }: { gymId: string; reward?: RewardItem; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus /> Nuevo premio
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{reward ? "Editar premio" : "Nuevo premio"}</DialogTitle>
          <DialogDescription>Los socios canjean puntos por premios; el staff confirma cada pedido.</DialogDescription>
        </DialogHeader>
        {open && <RewardForm gymId={gymId} reward={reward} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

/** Approve / deliver / reject controls for one redemption. Rejection refunds points (in SQL). */
export function RedemptionActions({ redemptionId, status, memberName }: { redemptionId: string; status: "pending" | "approved"; memberName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");

  const review = (next: "approved" | "fulfilled" | "rejected", notes?: string) =>
    startTransition(async () => {
      const result = await reviewRedemption({ redemptionId, status: next, notes: notes || null });
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message);
      setRejecting(false);
      router.refresh();
    });

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      {status === "pending" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => review("approved")}>
          <Check /> Aprobar
        </Button>
      )}
      <Button size="sm" disabled={pending} onClick={() => review("fulfilled")}>
        {pending ? <Loader2 className="animate-spin" /> : <PackageCheck />} Entregado
      </Button>
      <Dialog open={rejecting} onOpenChange={setRejecting}>
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost" disabled={pending} aria-label={`Rechazar el pedido de ${memberName}`}>
            <X /> Rechazar
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Rechazar este pedido?</DialogTitle>
            <DialogDescription>{memberName} recupera los puntos y recibe un aviso.</DialogDescription>
          </DialogHeader>
          <Field id={`reject-${redemptionId}`} label="Motivo" hint="Opcional. Lo ve el socio.">
            <Textarea id={`reject-${redemptionId}`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejecting(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={() => review("rejected", note.trim())} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Rechazar y devolver puntos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
