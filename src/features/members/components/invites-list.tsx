import { KeyRound } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { StatusBadge } from "@/components/shared/status-badge";
import type { GymInviteRow } from "@/lib/supabase/database.types";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/format";
import { revokeInvite } from "../actions";
import { CopyButton } from "./invite-dialog";

export function inviteState(i: GymInviteRow) {
  if (i.revoked_at) return { tone: "neutral" as const, label: "Revocada" };
  if (i.expires_at && new Date(i.expires_at) < new Date()) return { tone: "neutral" as const, label: "Vencida" };
  if (i.max_uses !== null && i.use_count >= i.max_uses) return { tone: "neutral" as const, label: "Agotada" };
  return { tone: "success" as const, label: "Activa" };
}

export function InvitesList({ invites, gymId, siteUrl }: { invites: GymInviteRow[]; gymId: string; siteUrl: string }) {
  if (!invites.length) {
    return <p className="text-sm text-muted-foreground">Todavía no hay invitaciones. Creá una para empezar a sumar gente.</p>;
  }
  return (
    <ul className="divide-y">
      {invites.map((i) => {
        const state = inviteState(i);
        return (
          <li key={i.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-lg bg-white/5">
                <KeyRound className="size-4 text-muted-foreground" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm tracking-wider">{i.code}</span>
                  <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
                </div>
                <div className="text-xs text-muted-foreground">
                  {ROLE_LABELS[i.role]} · {i.label ? `${i.label} · ` : ""}
                  {i.use_count}
                  {i.max_uses ? ` / ${i.max_uses}` : ""} usos · {i.expires_at ? `vence el ${formatDate(i.expires_at)}` : "sin vencimiento"}
                </div>
              </div>
            </div>
            {state.label === "Activa" && (
              <div className="flex gap-2">
                <CopyButton value={`${siteUrl}/join/${i.code}`} label="Copiar enlace" />
                <ActionButton action={revokeInvite} payload={{ gymId, inviteId: i.id }} variant="ghost" confirm={{ title: "¿Revocar esta invitación?", description: "El código va a dejar de funcionar de inmediato. Quienes ya se unieron no se ven afectados.", destructive: true }} confirmLabel="Revocar">
                  Revocar
                </ActionButton>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
