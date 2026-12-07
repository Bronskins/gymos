import Link from "next/link";
import { ArrowRight, CalendarCheck, Coins, Dumbbell, Flame, Megaphone, QrCode, Sparkles, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { GymMark } from "@/components/brand/logo";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { POINT_EVENT_LABELS } from "@/features/points/labels";
import type { MyGymStats } from "@/features/shared/queries";
import { getCurrentProfile, requireGym } from "@/lib/auth/session";
import { formatDate, formatNumber, formatRelative, localDate } from "@/lib/format";
import { levelLabel } from "@/features/workouts/labels";
import { StartWorkoutButton } from "@/features/workouts/components/session-logger";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export default async function MemberHomePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const base = `/g/${slug}`;

  const [profile, { data: statsRaw }, { data: assigned }, { data: participations }, { data: activity }, { data: announcements }] = await Promise.all([
    getCurrentProfile(),
    supabase.rpc("my_gym_stats", { p_gym: gymId }),
    supabase.from("assigned_workouts").select("id, template_id, days_of_week, notes").eq("gym_id", gymId).eq("member_id", ctx.user.id).eq("status", "active").order("created_at", { ascending: false }),
    supabase.from("challenge_participants").select("challenge_id, progress, completed_at").eq("gym_id", gymId).eq("member_id", ctx.user.id),
    supabase.from("points_transactions").select("id, amount, event_type, created_at").eq("gym_id", gymId).eq("member_id", ctx.user.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("announcements").select("id, title, body, published_at, is_pinned").eq("gym_id", gymId).order("is_pinned", { ascending: false }).order("published_at", { ascending: false }).limit(2),
  ]);
  const stats = statsRaw as MyGymStats | null;

  const templateIds = (assigned ?? []).map((a) => a.template_id);
  const challengeIds = (participations ?? []).map((p) => p.challenge_id);
  const [{ data: templates }, { data: challenges }] = await Promise.all([
    templateIds.length ? supabase.from("workout_templates").select("id, name, estimated_minutes, level").in("id", templateIds) : Promise.resolve({ data: [] }),
    challengeIds.length
      ? supabase.from("challenges").select("id, title, target_value, ends_on, scope").in("id", challengeIds).gte("ends_on", stats?.today ?? localDate(ctx.gym.timezone)).limit(3)
      : Promise.resolve({ data: [] }),
  ]);

  const todayDow = new Date(`${stats?.today ?? new Date().toISOString().slice(0, 10)}T12:00:00`).getDay();
  const next = (assigned ?? []).find((a) => a.days_of_week.includes(todayDow)) ?? assigned?.[0];
  const nextTemplate = templates?.find((t) => t.id === next?.template_id);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = profile?.full_name.split(" ")[0];
  const target = stats?.weekly_target ?? 3;

  return (
    <div className="space-y-6">
      <section className="gymos-hero relative overflow-hidden rounded-3xl border p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">{greeting}</p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{firstName ? `${firstName}, ¡a moverse!` : "¡A moverse!"}</h1>
            <p className="text-sm text-muted-foreground">
              {stats?.checked_in_today ? "Ya registraste tu ingreso hoy. ¡Buen entrenamiento!" : `Te damos la bienvenida a ${ctx.gym.name}.`}
            </p>
          </div>
          <GymMark name={ctx.gym.name} logoUrl={ctx.gym.logo_url} className="size-12 sm:size-14" />
        </div>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>Esta semana</span>
            <span className="tabular">
              {stats?.visits_this_week ?? 0}/{target} visits
            </span>
          </div>
          <ol className="grid grid-cols-7 gap-1.5" aria-label="Actividad de esta semana">
            {(stats?.week_days ?? []).map((d) => {
              const isToday = d.date === stats?.today;
              return (
                <li key={d.date} className="flex flex-col items-center gap-1.5">
                  <span
                    className={cn(
                      "grid aspect-square w-full max-w-11 place-items-center rounded-xl border text-xs transition-colors",
                      d.visited ? "border-primary/60 bg-primary text-primary-foreground" : d.workout ? "border-primary/40 bg-brand-soft text-brand-highlight" : "bg-white/[0.03] text-muted-foreground",
                      isToday && !d.visited && "border-white/30",
                    )}
                    title={`${formatDate(d.date, { weekday: "long" })}: ${d.visited ? "viniste" : "sin visita"}${d.workout ? ", entrenamiento registrado" : ""}`}
                  >
                    {d.visited ? <CalendarCheck className="size-4" /> : d.workout ? <Dumbbell className="size-3.5" /> : formatDate(d.date, { day: "numeric" })}
                  </span>
                  <span className={cn("text-[0.65rem] text-muted-foreground", isToday && "font-medium text-foreground")}>{formatDate(d.date, { weekday: "narrow" })}</span>
                </li>
              );
            })}
          </ol>
        </div>

        {!stats?.checked_in_today && (
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3.5 text-sm">
            <QrCode className="size-5 shrink-0 text-brand-highlight" />
            <span className="text-zinc-300">¿Estás en el gimnasio? Escaneá el código QR de recepción con la cámara para registrar tu ingreso y sumar puntos.</span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Visitas este mes" value={formatNumber(stats?.visits_this_month ?? 0)} icon={CalendarCheck} tone="brand" />
        <StatCard label="Racha de semanas" value={formatNumber(stats?.week_streak ?? 0)} hint={`Semanas con ${target}+ visitas`} icon={Flame} tone="warning" />
        <StatCard label="Puntos" value={formatNumber(stats?.points_balance ?? 0)} icon={Coins} tone="success" />
        <StatCard label="Entrenamientos esta semana" value={formatNumber(stats?.workouts_this_week ?? 0)} hint={`${formatNumber(stats?.workouts_total ?? 0)} en total`} icon={Dumbbell} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Próximo entrenamiento">
          {next && nextTemplate ? (
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="truncate text-lg font-semibold">{nextTemplate.name}</div>
                <div className="text-sm text-muted-foreground">
                  {levelLabel(nextTemplate.level)}
                  {nextTemplate.estimated_minutes ? ` · ${nextTemplate.estimated_minutes} min` : ""}
                </div>
                {next.notes && <p className="mt-2 text-sm text-zinc-300">“{next.notes}”</p>}
              </div>
              <StartWorkoutButton gymId={gymId} slug={slug} assignedWorkoutId={next.id} />
            </div>
          ) : (
            <EmptyState
              icon={Dumbbell}
              title="Todavía no tenés una rutina asignada"
              description="Tu entrenador te va a asignar una pronto. Mientras tanto, podés registrar un entrenamiento libre."
              action={
                <Button asChild variant="outline">
                  <Link href={`${base}/workouts`}>Ir a rutinas</Link>
                </Button>
              }
              className="py-8"
            />
          )}
        </Section>

        <Section title="Desafíos activos" actions={<Link href={`${base}/challenges`} className="inline-flex items-center gap-1 text-xs text-brand-highlight hover:underline">Todos <ArrowRight className="size-3" /></Link>}>
          {(challenges ?? []).length === 0 ? (
            <EmptyState icon={Trophy} title="No hay desafíos activos" description="Sumate a un desafío para ganar puntos extra." className="py-8" />
          ) : (
            <ul className="space-y-4">
              {challenges!.map((c) => {
                const p = participations!.find((x) => x.challenge_id === c.id)!;
                const pct = Math.min(100, Math.round((p.progress / c.target_value) * 100));
                return (
                  <li key={c.id}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="font-medium">{c.title}</span>
                      <span className="tabular text-xs text-muted-foreground">{p.completed_at ? "Completado" : `${p.progress}/${c.target_value}`}</span>
                    </div>
                    <Progress value={pct} aria-label={`Progreso en ${c.title}`} />
                    <div className="mt-1 text-xs text-muted-foreground">Termina el {formatDate(c.ends_on)}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Logros recientes">
          {(activity ?? []).length === 0 ? (
            <EmptyState icon={Sparkles} title="Todavía nada" description="Registrá tus ingresos y terminá entrenamientos para empezar a sumar puntos." className="py-8" />
          ) : (
            <ul className="divide-y">
              {activity!.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{POINT_EVENT_LABELS[t.event_type]}</span>
                  <span className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">{formatRelative(t.created_at)}</span>
                    <span className={cn("tabular font-medium", t.amount > 0 ? "text-success" : "text-muted-foreground")}>
                      {t.amount > 0 ? "+" : ""}
                      {t.amount}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Novedades del gimnasio" actions={<Link href={`${base}/community`} className="inline-flex items-center gap-1 text-xs text-brand-highlight hover:underline">Comunidad <ArrowRight className="size-3" /></Link>}>
          {(announcements ?? []).length === 0 ? (
            <EmptyState icon={Megaphone} title="No hay anuncios" className="py-8" />
          ) : (
            <ul className="space-y-4">
              {announcements!.map((a) => (
                <li key={a.id}>
                  <div className="text-sm font-medium">{a.title}</div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{a.body}</p>
                  <div className="mt-1 text-xs text-muted-foreground">{formatRelative(a.published_at)}</div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
