"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PersonCell } from "@/components/shared/user-avatar";
import { recordManualCheckIn } from "@/features/members/actions";

/** Front-desk fallback when a member can't scan (no phone, dead battery…). */
export function ManualCheckIn({
  gymId,
  members,
  checkedInIds,
}: {
  gymId: string;
  members: { id: string; name: string; avatarUrl: string | null }[];
  checkedInIds: string[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q.length < 2 ? [] : members.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 6);
  }, [members, query]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Escribí el nombre del socio" className="pl-9" aria-label="Buscar socio para registrar su ingreso" />
      </div>
      {results.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {results.map((m) => {
            const done = checkedInIds.includes(m.id);
            return (
              <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <PersonCell name={m.name} src={m.avatarUrl} />
                {done ? (
                  <span className="inline-flex items-center gap-1 text-xs text-success">
                    <Check className="size-3.5" /> Ya ingresó
                  </span>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy === m.id}
                    onClick={() => {
                      setBusy(m.id);
                      startTransition(async () => {
                        const result = await recordManualCheckIn({ gymId, memberId: m.id });
                        setBusy(null);
                        if (!result.ok) return void toast.error(result.error);
                        toast.success(`Ingreso de ${m.name} registrado`);
                        setQuery("");
                        router.refresh();
                      });
                    }}
                  >
                    {busy === m.id && <Loader2 className="animate-spin" />} Registrar ingreso
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
