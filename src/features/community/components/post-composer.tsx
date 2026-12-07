"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, MessageSquare, Send, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/shared/field";
import { cn } from "@/lib/utils";
import { createPost } from "../actions";

type Kind = "post" | "achievement" | "event";

export function PostComposer({ gymId, canCreateEvents }: { gymId: string; canCreateEvents: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("post");
  const [body, setBody] = useState("");
  const [eventAt, setEventAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const kinds: { value: Kind; label: string; icon: typeof MessageSquare }[] = [
    { value: "post", label: "Publicación", icon: MessageSquare },
    { value: "achievement", label: "Logro", icon: Trophy },
    ...(canCreateEvents ? [{ value: "event" as const, label: "Evento", icon: CalendarDays }] : []),
  ];

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await createPost({
        gymId,
        kind,
        body,
        // datetime-local has no zone: interpret it in the browser's timezone.
        event_at: kind === "event" && eventAt ? new Date(eventAt).toISOString() : null,
      });
      if (!result.ok) {
        const field = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : null;
        return setError(field ?? result.error);
      }
      toast.success(result.message);
      setBody("");
      setEventAt("");
      setKind("post");
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <FormError message={error} />
      <Textarea
        rows={3}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        placeholder={kind === "achievement" ? "Compartí un logro: un nuevo récord, una racha, un hito…" : kind === "event" ? "Describí el evento" : "Contale algo a tu gimnasio"}
        aria-label="Texto de la publicación"
      />
      {kind === "event" && <Input type="datetime-local" value={eventAt} onChange={(e) => setEventAt(e.target.value)} aria-label="Fecha y hora del evento" className="w-auto" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="radiogroup" aria-label="Tipo de publicación">
          {kinds.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => setKind(k.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors",
                kind === k.value ? "bg-brand-soft text-brand-highlight" : "text-muted-foreground hover:bg-white/5",
              )}
            >
              <k.icon className="size-3.5" /> {k.label}
            </button>
          ))}
        </div>
        <Button size="sm" onClick={submit} disabled={pending || !body.trim()}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />} Publicar
        </Button>
      </div>
    </div>
  );
}
