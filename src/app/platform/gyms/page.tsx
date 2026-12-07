import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { GYM_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { SUBSCRIPTION_LABELS } from "@/features/platform/labels";
import { CreateGymDialog } from "@/features/platform/components/gym-provisioning";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { formatDate, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Gimnasios" };

const FILTERS = ["all", "trial", "active", "suspended", "archived"] as const;

export default async function PlatformGymsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requirePlatformAdmin();
  const { q = "", status = "all" } = await searchParams;
  const supabase = await createClient();
  const [{ data: gyms, error }, { data: plans }] = await Promise.all([
    supabase.rpc("platform_gyms"),
    supabase.from("subscription_plans").select("code, name").eq("is_active", true).order("sort_order"),
  ]);
  if (error) throw new Error("No se pudieron cargar los gimnasios.");

  const query = q.trim().toLowerCase();
  const all = gyms ?? [];
  const rows = all.filter(
    (g) =>
      (status === "all" || g.status === status) &&
      (!query || [g.name, g.slug, g.owner_name, g.owner_email].some((v) => v?.toLowerCase().includes(query))),
  );
  const counts = new Map<string, number>(FILTERS.map((f) => [f, f === "all" ? all.length : all.filter((g) => g.status === f).length]));
  const href = (next: { q?: string; status?: string }) => {
    const params = new URLSearchParams();
    const nq = next.q ?? q;
    const ns = next.status ?? status;
    if (nq) params.set("q", nq);
    if (ns !== "all") params.set("status", ns);
    const s = params.toString();
    return s ? `?${s}` : "/platform/gyms";
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Gimnasios" description="Todos los gimnasios de GymOS. Abrí uno para cambiar su estado, su plan o la invitación de dueño." actions={<CreateGymDialog plans={plans ?? []} />} />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Link
              key={f}
              href={href({ status: f })}
              aria-current={status === f ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                status === f ? "border-primary/50 bg-brand-soft text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "all" ? "Todos" : GYM_STATUS_META[f].label} <span className="tabular opacity-70">{counts.get(f)}</span>
            </Link>
          ))}
        </nav>
        <form className="relative w-full lg:w-72" action="/platform/gyms">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Buscar por nombre, URL o dueño" className="pl-9" aria-label="Buscar gimnasios" />
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Building2} title={all.length ? "Ningún gimnasio coincide" : "Todavía no hay gimnasios"} description={all.length ? "Probá con otra búsqueda o filtro." : "Da de alta un gimnasio o esperá a que se registren los dueños."} />
      ) : (
        <div className="gymos-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Gimnasio</TableHead>
                <TableHead>Dueño</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Socios</TableHead>
                <TableHead className="text-right">Ingresos 30 d</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((g) => (
                <TableRow key={g.id} className="relative">
                  <TableCell>
                    <Link href={`/platform/gyms/${g.id}`} className="font-medium after:absolute after:inset-0 hover:text-brand-highlight">
                      {g.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      /g/{g.slug} · desde el {formatDate(g.created_at)}
                    </div>
                  </TableCell>
                  <TableCell>
                    {g.owner_id ? (
                      <>
                        <div className="text-sm">{g.owner_name}</div>
                        <div className="text-xs text-muted-foreground">{g.owner_email}</div>
                      </>
                    ) : (
                      <StatusBadge tone="warning">Sin dueño todavía</StatusBadge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{g.plan_name ?? "—"}</div>
                    {g.subscription_status && (
                      <div className={cn("text-xs", g.subscription_status === "past_due" ? "text-warning" : "text-muted-foreground")}>
                        {SUBSCRIPTION_LABELS[g.subscription_status]}
                        {g.subscription_status === "trialing" && g.trial_ends_at && ` · hasta el ${formatDate(g.trial_ends_at)}`}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="tabular text-right">
                    {formatNumber(g.member_count)}
                    <div className="text-xs text-muted-foreground">{formatNumber(g.trainer_count)} entrenadores</div>
                  </TableCell>
                  <TableCell className="tabular text-right">{formatNumber(g.checkins_30d)}</TableCell>
                  <TableCell>
                    <StatusBadge tone={GYM_STATUS_META[g.status].tone}>{GYM_STATUS_META[g.status].label}</StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
