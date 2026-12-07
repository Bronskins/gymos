"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/shared/field";
import { PERMISSIONS, PERMISSION_LABELS, type Permission } from "@/lib/auth/permissions";
import type { GymRole, MembershipStatus } from "@/lib/supabase/database.types";
import { updateMembership } from "../actions";

/** Owner-only: change a staff member's role, admin permissions and status. */
export function StaffEditor({
  gymId,
  userId,
  name,
  role,
  status,
  permissions,
}: {
  gymId: string;
  userId: string;
  name: string;
  role: Exclude<GymRole, "owner">;
  status: MembershipStatus;
  permissions: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [newRole, setNewRole] = useState(role);
  const [newStatus, setNewStatus] = useState(status);
  const [perms, setPerms] = useState<Permission[]>(permissions.filter((p): p is Permission => (PERMISSIONS as readonly string[]).includes(p)));
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await updateMembership({ gymId, userId, role: newRole, status: newStatus, permissions: newRole === "admin" ? perms : [] });
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message);
      setOpen(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Settings2 /> Manage
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>Change role, access and status. Changes are recorded in the audit log.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field id="staff-role" label="Role">
              <select id="staff-role" value={newRole} onChange={(e) => setNewRole(e.target.value as typeof newRole)} className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm">
                <option value="admin">Admin</option>
                <option value="trainer">Trainer</option>
                <option value="member">Member</option>
              </select>
            </Field>
            <Field id="staff-status" label="Status">
              <select id="staff-status" value={newStatus} onChange={(e) => setNewStatus(e.target.value as MembershipStatus)} className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </Field>
          </div>
          {newRole === "admin" && (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-[0.8rem] font-medium text-zinc-300">Admin permissions</legend>
              {PERMISSIONS.map((p) => (
                <label key={p} className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2">
                  <span>
                    <span className="block text-sm">{PERMISSION_LABELS[p].label}</span>
                    <span className="block text-xs text-muted-foreground">{PERMISSION_LABELS[p].description}</span>
                  </span>
                  <Switch checked={perms.includes(p)} onCheckedChange={(on) => setPerms((s) => (on ? [...s, p] : s.filter((x) => x !== p)))} />
                </label>
              ))}
            </fieldset>
          )}
          <Button className="w-full" onClick={save} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
