"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Loader2, QrCode, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/format";
import { checkIn, type CheckInResult } from "../actions";

type State = { kind: "loading" } | { kind: "done"; result: CheckInResult } | { kind: "error"; message: string };

/** Redeems the scanned QR token once, then strips it from the URL. */
export function CheckInRunner({ slug, token }: { slug: string; token: string | null }) {
  const ran = useRef(false);
  const [state, setState] = useState<State>(token ? { kind: "loading" } : { kind: "error", message: "No check-in code found. Scan the QR code at reception." });

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    checkIn({ token }).then((r) => {
      setState(r.ok ? { kind: "done", result: r.data } : { kind: "error", message: r.error });
      // Drop the one-time token from the address bar without re-rendering the page.
      window.history.replaceState(null, "", `/g/${slug}/check-in`);
    });
  }, [token, slug]);

  const home = `/g/${slug}`;
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-5 py-12 text-center">
      {state.kind === "loading" && (
        <>
          <Loader2 className="size-12 animate-spin text-brand-highlight" />
          <h1 className="text-xl font-semibold">Checking you in…</h1>
        </>
      )}
      {state.kind === "done" && (
        <>
          <span className="grid size-20 place-items-center rounded-full bg-success/15 text-success ring-1 ring-success/30">
            {state.result.status === "checked_in" ? <CheckCircle2 className="size-10" /> : <CalendarCheck className="size-10" />}
          </span>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold">{state.result.status === "checked_in" ? "You're checked in!" : "Already checked in today"}</h1>
            <p className="text-sm text-muted-foreground">
              {state.result.status === "checked_in" ? `Checked in at ${formatTime(state.result.checkedInAt)}.` : `Your visit was recorded at ${formatTime(state.result.checkedInAt)}.`}
            </p>
          </div>
          {state.result.status === "checked_in" && state.result.points > 0 && (
            <span className="tabular rounded-full bg-success/10 px-4 py-1.5 text-sm font-medium text-success">+{state.result.points} points</span>
          )}
          <Button asChild size="lg" className="w-full">
            <Link href={home}>Go to home</Link>
          </Button>
        </>
      )}
      {state.kind === "error" && (
        <>
          <span className="grid size-20 place-items-center rounded-full bg-destructive/10 text-destructive ring-1 ring-destructive/30">
            {token ? <XCircle className="size-10" /> : <QrCode className="size-10" />}
          </span>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">Couldn&apos;t check you in</h1>
            <p className="text-sm text-muted-foreground">{state.message}</p>
            {token && <p className="text-sm text-muted-foreground">QR codes refresh every few seconds — scan the one on screen again.</p>}
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link href={home}>Go to home</Link>
          </Button>
        </>
      )}
    </div>
  );
}
