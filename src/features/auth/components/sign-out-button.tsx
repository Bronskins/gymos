import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "../actions";

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  return (
    <form action={signOut}>
      <Button type="submit" variant="ghost" size={compact ? "icon" : "default"} aria-label="Cerrar sesión">
        <LogOut /> {!compact && "Cerrar sesión"}
      </Button>
    </form>
  );
}
