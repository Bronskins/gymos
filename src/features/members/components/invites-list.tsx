import { KeyRound } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { StatusBadge } from "@/components/shared/status-badge";
import type { GymInviteRow } from "@/lib/supabase/database.types";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/format";
import { revokeInvite } from "../actions";
import { CopyButton } from "./invite-dialog";

export function inviteState(i: GymInviteRow) {
  if (i.revoked_at) return { tone: "neutral" as const, label: "Revoked" };
  if (i.expires_at && new Date(i.expires_at) < new Date()) return { tone: "neutral" as const, label: "Expired" };
  if (i.max_uses !== null && i.use_count >= i.max_uses) return { tone: "neutral" as const, label: "Used up" };
  return { tone: "success" as const, label: "Active" };
}

export function InvitesList({ invites, gymId, siteUrl }: { invites: GymInviteRow[]; gymId: string; siteUrl: string }) {
  if (!invites.length) {
    return <p className="text-sm text-muted-foreground">No invites yet. Create one to start onboarding people.</p>;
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
                  {i.max_uses ? ` / ${i.max_uses}` : ""} used · {i.expires_at ? `expires ${formatDate(i.expires_at)}` : "no expiry"}
                </div>
              </div>
            </div>
            {state.label === "Active" && (
              <div className="flex gap-2">
                <CopyButton value={`${siteUrl}/join/${i.code}`} label="Copy link" />
                <ActionButton action={revokeInvite} payload={{ gymId, inviteId: i.id }} variant="ghost" confirm={{ title: "Revoke this invite?", description: "The code will stop working immediately. People who already joined are not affected.", destructive: true }} confirmLabel="Revoke">
                  Revoke
                </ActionButton>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
