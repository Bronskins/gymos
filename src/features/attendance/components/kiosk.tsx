"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Maximize2, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { issueCheckinToken, type KioskToken } from "../actions";

/**
 * Reception display. Shows a QR that encodes a short-lived signed check-in link and rotates
 * it before expiry. Members scan it with their phone camera.
 */
export function Kiosk({ gymId, slug, gymName }: { gymId: string; slug: string; gymName: string }) {
  const [token, setToken] = useState<KioskToken | null>(null);
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Fetch a token, render its QR, and reschedule itself before the token expires.
    const refresh = async () => {
      const result = await issueCheckinToken({ gymId });
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        timer.current = setTimeout(refresh, 10_000);
        return;
      }
      const url = `${window.location.origin}/g/${slug}/check-in?t=${encodeURIComponent(result.data.token)}`;
      const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#09090D", light: "#FFFFFF" } });
      if (cancelled) return;
      setError(null);
      setToken(result.data);
      setSvg(qr);
      // Rotate a few seconds before expiry so a code scanned at the last moment still works.
      const ms = Math.max(5_000, new Date(result.data.expiresAt).getTime() - Date.now() - 8_000);
      timer.current = setTimeout(refresh, ms);
    };
    void refresh();
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [gymId, slug]);

  useEffect(() => {
    const id = setInterval(() => {
      if (token) setRemaining(Math.max(0, Math.round((new Date(token.expiresAt).getTime() - Date.now()) / 1000)));
    }, 500);
    return () => clearInterval(id);
  }, [token]);

  const pct = token ? Math.min(100, (remaining / token.ttlSeconds) * 100) : 0;

  return (
    <div className="gymos-hero flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-10 text-center">
      <div className="space-y-2">
        <p className="text-sm tracking-[0.2em] text-brand-highlight uppercase">{gymName}</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Escaneá para ingresar</h1>
        <p className="text-muted-foreground">Abrí la cámara del celular y apuntá al código.</p>
      </div>

      <div className="relative rounded-[2rem] bg-white p-5 shadow-[0_30px_80px_-20px_var(--primary)]">
        {svg ? (
          <div className="size-[min(70vw,420px)] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} aria-label="Código QR de ingreso" role="img" />
        ) : (
          <div className="grid size-[min(70vw,420px)] place-items-center text-zinc-500">
            <RefreshCw className="size-8 animate-spin" />
          </div>
        )}
      </div>

      <div className="w-full max-w-sm space-y-2">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">{error ? <span className="text-destructive">{error}</span> : `El código se renueva solo · ${remaining} s`}</p>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2 text-lg">
          <Users className="size-5 text-brand-highlight" />
          <span className="tabular font-semibold">{token?.checkinsToday ?? "—"}</span>
          <span className="text-muted-foreground">ingresos hoy</span>
        </div>
        <Button variant="outline" size="sm" onClick={() => void document.documentElement.requestFullscreen?.()}>
          <Maximize2 /> Pantalla completa
        </Button>
      </div>
    </div>
  );
}
