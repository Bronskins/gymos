"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Uploads to Supabase Storage under `<folder>/...`. Storage RLS (migration 0006) verifies the
 * folder belongs to the caller's gym or user, so the path prefix is a security boundary.
 */
export function ImageUpload({
  bucket,
  folder,
  value,
  onChange,
  label,
  className,
  rounded = "rounded-xl",
}: {
  bucket: "gym-media" | "avatars";
  folder: string;
  value: string | null;
  onChange: (url: string | null) => void;
  label: string;
  className?: string;
  rounded?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) return void toast.error("Elegí un archivo de imagen.");
    if (file.size > MAX_BYTES) return void toast.error("Las imágenes tienen que pesar menos de 5 MB.");
    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const path = `${folder}/${crypto.randomUUID()}.${ext}`;
      const supabase = getBrowserClient();
      const { error } = await supabase.storage.from(bucket).upload(path, file, { cacheControl: "31536000", upsert: false, contentType: file.type });
      if (error) throw error;
      onChange(supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl);
    } catch {
      toast.error("No se pudo subir. Verificá que el almacenamiento esté configurado y probá de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn("group relative grid size-20 shrink-0 place-items-center overflow-hidden border border-dashed bg-white/[0.02] hover:border-primary/50", rounded)}
        aria-label={`Subir ${label}`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- storage URL
          <img src={value} alt="" className="size-full object-cover" />
        ) : busy ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : (
          <ImagePlus className="size-5 text-muted-foreground group-hover:text-brand-highlight" />
        )}
      </button>
      <div className="space-y-1.5">
        <div className="text-sm font-medium">{label}</div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy && <Loader2 className="animate-spin" />} {value ? "Reemplazar" : "Subir"}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              <X /> Quitar
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPG o WebP de hasta 5 MB.</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
