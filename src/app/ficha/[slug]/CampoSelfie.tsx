"use client";

import { useEffect, useRef, useState } from "react";
import { SELFIE_LADO, SELFIE_MAX_BYTES } from "@/lib/selfie";

// reduz no próprio aparelho (maior lado 800 px) e regrava em JPEG: tira o EXIF/GPS e cabe nos 300 KB
async function prepararSelfie(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, SELFIE_LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("sem canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.75, 0.65, 0.5, 0.4]) {
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", q));
      if (blob && blob.size <= SELFIE_MAX_BYTES) return blob;
    }
    throw new Error("grande demais");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function CampoSelfie({
  temSelfie,
  erro,
  onChange,
}: {
  temSelfie: boolean;
  erro?: string;
  onChange: (selfie: Blob | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [lendo, setLendo] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setAviso("");
    setLendo(true);
    try {
      const blob = await prepararSelfie(arquivo);
      setPreview(URL.createObjectURL(blob));
      onChange(blob);
    } catch {
      setAviso("Não consegui abrir esta imagem. Tire a selfie pela câmera ou escolha outra foto (JPG ou PNG).");
    } finally {
      setLendo(false);
    }
  }

  const msg = aviso || erro;
  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--ink-soft)]">
        Uma foto do seu rosto, de frente e sem óculos escuros. Ela fica só com a secretaria do acampamento, para identificar você.
        {temSelfie && !preview && " Sua selfie já foi enviada; mande outra só se quiser trocar."}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:)
          <img src={preview} alt="Sua selfie" className="h-28 w-28 rounded-full object-cover ring-2 ring-[var(--line)]" />
        ) : (
          <span
            aria-hidden
            className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-[var(--line)] text-3xl text-[var(--ink-soft)]"
          >
            {temSelfie ? "✓" : "🤳"}
          </span>
        )}
        <div className="flex flex-col gap-2">
          <button type="button" disabled={lendo} onClick={() => camera.current?.click()} className="btn-primary px-4 py-2 text-sm">
            {lendo ? "Preparando…" : preview || temSelfie ? "Tirar outra selfie" : "Tirar selfie"}
          </button>
          <button type="button" disabled={lendo} onClick={() => galeria.current?.click()} className="qd-btn qd-btn-ghost text-sm">
            Escolher da galeria
          </button>
        </div>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={escolher} aria-label="Tirar selfie" />
      <input ref={galeria} type="file" accept="image/*" className="hidden" onChange={escolher} aria-label="Escolher selfie da galeria" />
      {msg && <span className="block text-xs text-[var(--signal)]">{msg}</span>}
    </div>
  );
}
