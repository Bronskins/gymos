import { Activity, QrCode, Trophy } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SetupNotice } from "@/components/shared/setup-notice";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="gymos-hero relative hidden overflow-hidden border-r lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo />
        <div className="max-w-md space-y-8">
          <h2 className="text-gradient text-4xl leading-tight font-semibold tracking-tight">
            Entrená mejor. Gestioná tu gimnasio como un negocio moderno.
          </h2>
          <ul className="space-y-4 text-sm text-zinc-300">
            {[
              { icon: QrCode, text: "Ingresos con QR, rachas y premios" },
              { icon: Activity, text: "Planes de entrenamiento personalizados y registro de entrenamientos" },
              { icon: Trophy, text: "Desafíos y rankings que hacen volver a los socios" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-white/5 ring-1 ring-white/10">
                  <Icon className="size-4 text-brand-highlight" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">© GymOS</p>
      </aside>
      <main className="gymos-glow flex flex-col items-center justify-center px-5 py-12">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-sm space-y-6">
          <SetupNotice compact />
          {children}
        </div>
      </main>
    </div>
  );
}
