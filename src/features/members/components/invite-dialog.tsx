"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Link2, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/shared/field";
import { createInvite } from "../actions";

type Role = "member" | "trainer" | "admin";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check /> : <Copy />} {copied ? "Copied" : label}
    </Button>
  );
}

export function InviteDialog({
  gymId,
  allowedRoles,
  defaultOpen = false,
  defaultRole = "member",
  trigger,
}: {
  gymId: string;
  allowedRoles: Role[];
  defaultOpen?: boolean;
  defaultRole?: Role;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [role, setRole] = useState<Role>(allowedRoles.includes(defaultRole) ? defaultRole : allowedRoles[0]);
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState<string>(defaultRole === "member" ? "" : "1");
  const [expires, setExpires] = useState<string>("30");
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const link = code ? `${window.location.origin}/join/${code}` : "";

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await createInvite({
        gymId,
        role,
        label: label || undefined,
        maxUses: maxUses ? Number(maxUses) : null,
        expiresInDays: expires ? Number(expires) : null,
      });
      if (!result.ok) return setError(result.error);
      setCode(result.data.code);
      toast.success("Invite created");
      router.refresh();
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setCode(null);
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <UserPlus /> Invite
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite to your gym</DialogTitle>
          <DialogDescription>Share a link or code. People sign up (or sign in) and join instantly.</DialogDescription>
        </DialogHeader>
        {code ? (
          <div className="space-y-4">
            <div className="rounded-xl border bg-white/[0.02] p-4 text-center">
              <div className="text-xs text-muted-foreground">Invite code</div>
              <div className="mt-1 font-mono text-2xl tracking-[0.2em]">{code}</div>
            </div>
            <div className="flex items-center gap-2">
              <Input readOnly value={link} className="font-mono text-xs" aria-label="Invite link" />
              <CopyButton value={link} label="Copy link" />
            </div>
            <Button variant="ghost" className="w-full" onClick={() => setCode(null)}>
              <Link2 /> Create another invite
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <FormError message={error} />
            {allowedRoles.length > 1 && (
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Role">
                {allowedRoles.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={role === r}
                    onClick={() => {
                      setRole(r);
                      setMaxUses(r === "member" ? "" : "1");
                    }}
                    className={`rounded-lg border px-3 py-2 text-sm capitalize transition-colors ${role === r ? "border-primary bg-brand-soft text-foreground" : "text-muted-foreground hover:border-white/20"}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
            <Field id="invite-label" label="Label (optional)" hint="e.g. “January promo” or the person's name">
              <Input id="invite-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="invite-uses" label="Max uses" hint="Empty = unlimited">
                <Input id="invite-uses" type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
              </Field>
              <Field id="invite-expiry" label="Expires in (days)" hint="Empty = never">
                <Input id="invite-expiry" type="number" min={1} max={365} value={expires} onChange={(e) => setExpires(e.target.value)} />
              </Field>
            </div>
            <Button className="w-full" onClick={submit} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Create invite
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
