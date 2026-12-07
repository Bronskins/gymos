import Link from "next/link";
import { ArrowRight, BarChart3, CalendarCheck, Dumbbell, QrCode, ShieldCheck, Sparkles, Trophy, Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { SetupNotice } from "@/components/shared/setup-notice";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

const FEATURES = [
  { icon: Users, title: "Gestión de socios", text: "Perfiles, membresías, entrenadores y seguimientos en un solo lugar." },
  { icon: Dumbbell, title: "Programas de entrenamiento", text: "Armá rutinas con una biblioteca completa de ejercicios y asignalas en segundos." },
  { icon: QrCode, title: "Asistencia con QR", text: "Códigos de ingreso firmados y rotativos. Sin hardware extra." },
  { icon: Trophy, title: "Gamificación", text: "Puntos, desafíos, rankings y premios respaldados por un registro auditable." },
  { icon: BarChart3, title: "Estadísticas de retención", text: "Reglas de inactividad transparentes que marcan a los socios antes de que abandonen." },
  { icon: ShieldCheck, title: "Datos aislados y seguros", text: "Cada gimnasio está aislado en la base de datos con seguridad a nivel de fila." },
];

export default async function HomePage() {
  const user = isSupabaseConfigured() ? await getCurrentUser() : null;
  return (
    <div className="gymos-glow min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Button asChild>
              <Link href="/gyms">
                Abrir GymOS <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Iniciar sesión</Link>
              </Button>
              <Button asChild>
                <Link href="/signup">Probar gratis</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        {!isSupabaseConfigured() && (
          <div className="mx-auto mt-4 max-w-2xl">
            <SetupNotice />
          </div>
        )}

        <section className="mx-auto max-w-3xl py-20 text-center sm:py-28">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
            <Sparkles className="size-3.5 text-brand-highlight" /> El sistema operativo de los gimnasios modernos
          </div>
          <h1 className="text-gradient text-4xl leading-[1.08] font-semibold tracking-tight sm:text-6xl">
            Tu gimnasio. Tus socios. Una sola plataforma.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground sm:text-lg">
            GymOS conecta a los gimnasios con sus socios: planes de entrenamiento, ingresos, desafíos y la información del negocio para que la gente siga volviendo.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/signup?next=/onboarding">
                Creá tu gimnasio <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/signup?next=${encodeURIComponent("/onboarding?mode=join")}`}>Tengo un código de invitación</Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">14 días de prueba gratis · Sin tarjeta de crédito</p>
        </section>

        <section className="grid gap-4 pb-24 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="gymos-card p-6 transition-colors hover:border-white/15">
              <span className="mb-4 grid size-10 place-items-center rounded-xl bg-brand-soft ring-1 ring-inset ring-white/10">
                <Icon className="size-5 text-brand-highlight" />
              </span>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>

        <section className="gymos-hero mb-24 flex flex-col items-start justify-between gap-6 rounded-3xl border p-8 sm:flex-row sm:items-center sm:p-12">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Listo para cuando lleguen tus socios.</h2>
            <p className="mt-2 text-sm text-muted-foreground">Configurá tu gimnasio en menos de cinco minutos e invitá a tus primeros socios hoy.</p>
          </div>
          <Button asChild size="lg">
            <Link href="/signup?next=/onboarding">
              <CalendarCheck /> Probar gratis
            </Link>
          </Button>
        </section>
      </main>

      <footer className="border-t py-8 text-center text-xs text-muted-foreground">© GymOS. Todos los derechos reservados.</footer>
    </div>
  );
}
