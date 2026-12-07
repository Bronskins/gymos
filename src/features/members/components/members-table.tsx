"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DataTable, columnHelperFor } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ACTIVITY_META, MEMBERSHIP_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import type { MemberActivity, MembershipStatus } from "@/lib/supabase/database.types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type MemberRow = {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  email: string | null;
  status: MembershipStatus;
  joined_at: string;
  last_visit: string | null;
  visits_30d: number;
  days_since_activity: number;
  activity: MemberActivity;
  trainer_names: string;
};

const helper = columnHelperFor<MemberRow>();
const columns = helper.columns([
  helper.accessor("full_name", {
    header: "Socio",
    cell: (info) => <PersonCell name={info.getValue()} src={info.row.original.avatar_url} subtitle={info.row.original.email} />,
  }),
  helper.accessor("activity", {
    header: "Actividad",
    cell: (info) => {
      const meta = ACTIVITY_META[info.getValue()];
      return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
    },
  }),
  helper.accessor("last_visit", {
    header: "Última visita",
    sortUndefined: "last",
    cell: (info) => <span className="text-muted-foreground">{info.getValue() ? formatDate(info.getValue()) : "Nunca"}</span>,
  }),
  helper.accessor("visits_30d", { header: "Visitas (30 d)", cell: (info) => <span className="tabular">{info.getValue()}</span> }),
  helper.accessor("trainer_names", { header: "Entrenador", cell: (info) => <span className="text-muted-foreground">{info.getValue() || "—"}</span> }),
  helper.accessor("status", {
    header: "Membresía",
    cell: (info) => {
      const meta = MEMBERSHIP_STATUS_META[info.getValue()];
      return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
    },
  }),
  helper.accessor("joined_at", { header: "Alta", cell: (info) => <span className="text-muted-foreground">{formatDate(info.getValue())}</span> }),
]);

const FILTERS = [
  { id: "all", label: "Todos" },
  { id: "attention", label: "Requieren atención" },
  { id: "active", label: "Activos" },
  { id: "new", label: "Nuevos" },
  { id: "inactive_membership", label: "Inactivos" },
] as const;

export function MembersTable({ rows, basePath, initialFilter }: { rows: MemberRow[]; basePath: string; initialFilter?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>(FILTERS.some((f) => f.id === initialFilter) ? initialFilter! : "all");

  const counts = useMemo(
    () => ({
      all: rows.length,
      attention: rows.filter((r) => r.activity === "at_risk" || r.activity === "follow_up").length,
      active: rows.filter((r) => r.activity === "active").length,
      new: rows.filter((r) => r.activity === "new").length,
      inactive_membership: rows.filter((r) => r.activity === "inactive_membership").length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "attention" && !(r.activity === "at_risk" || r.activity === "follow_up")) return false;
      if (filter !== "all" && filter !== "attention" && r.activity !== filter) return false;
      return !q || r.full_name.toLowerCase().includes(q) || (r.email ?? "").toLowerCase().includes(q);
    });
  }, [rows, query, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar socios">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                filter === f.id ? "border-primary/50 bg-brand-soft text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="tabular ml-1 opacity-60">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre o email" className="pl-9" aria-label="Buscar socios" />
        </div>
      </div>
      <DataTable
        columns={columns}
        data={filtered}
        onRowClick={(row) => router.push(`${basePath}/${row.user_id}`)}
        empty={
          <EmptyState
            icon={Users}
            title={rows.length ? "Ningún socio coincide" : "Todavía no hay socios"}
            description={rows.length ? "Probá con otra búsqueda o filtro." : "Invitá a tus primeros socios con un enlace o un código."}
            className="border-0"
          />
        }
      />
    </div>
  );
}
