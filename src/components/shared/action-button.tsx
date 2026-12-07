"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

type Result = { ok: true; message?: string } | { ok: false; error: string };

/** Button bound to a server action, with optional confirmation and toast feedback. */
export function ActionButton<P>({
  action,
  payload,
  children,
  confirm,
  confirmLabel = "Confirmar",
  variant = "outline",
  size = "sm",
  className,
  onDone,
}: {
  action: (payload: P) => Promise<Result>;
  payload: P;
  children: React.ReactNode;
  confirm?: { title: string; description?: string; destructive?: boolean };
  confirmLabel?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const run = () =>
    startTransition(async () => {
      const result = await action(payload);
      setOpen(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.message) toast.success(result.message);
      router.refresh();
      onDone?.();
    });

  const button = (
    <Button variant={variant} size={size} className={className} disabled={pending} onClick={confirm ? () => setOpen(true) : run}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );

  if (!confirm) return button;
  return (
    <>
      {button}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
            {confirm.description && <AlertDialogDescription>{confirm.description}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                run();
              }}
              disabled={pending}
              className={confirm.destructive ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
            >
              {pending && <Loader2 className="animate-spin" />} {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
