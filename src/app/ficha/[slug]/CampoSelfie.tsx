"use client";

import { useEffect, useRef, useState } from "react";
import { SELFIE_LADO, SELFIE_MAX_BYTES } from "@/lib/selfie";

// desenha a imagem num canvas reduzido (maior lado 800 px) e regrava em JPEG: tira o EXIF/GPS e cabe nos 300 KB
async function comprimir(origem: CanvasImageSource, largura: number, altura: number, espelhar = false): Promise<Blob> {
  const escala = Math.min(1, SELFIE_LADO / Math.max(largura, altura));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(largura * escala));
  canvas.height = Math.max(1, Math.round(altura * escala));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("sem canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (espelhar) {
    // a webcam aparece espelhada na tela; a foto sai igual ao que a pessoa viu
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(origem, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.75, 0.65, 0.5, 0.4]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", q));
    if (blob && blob.size <= SELFIE_MAX_BYTES) return blob;
  }
  throw new Error("grande demais");
}

async function prepararArquivo(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await comprimir(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// celular/tablet: o input com capture abre a câmera frontal do aparelho. Computador: o navegador ignora o capture
// e só abriria a escolha de arquivo, então a webcam é aberta aqui mesmo (getUserMedia).
const ehAparelhoDeToque = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const temWebcamApi = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

function Webcam({ onFoto, onFechar }: { onFoto: (b: Blob) => void; onFechar: (aviso?: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [pronta, setPronta] = useState(false);
  // a câmera abre uma vez só; o callback mais recente fica no ref
  const fechar = useRef(onFechar);
  useEffect(() => {
    fechar.current = onFechar;
  });
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelado = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then((s) => {
        if (cancelado) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().then(() => setPronta(true));
        }
      })
      .catch((e: Error) =>
        fechar.current(
          e?.name === "NotAllowedError"
            ? "O navegador não deixou usar a câmera. Libere a câmera para este site (ícone ao lado do endereço) ou escolha uma foto do computador."
            : "Não encontramos uma câmera neste computador. Escolha uma foto do computador.",
        ),
      );
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar.current();
    window.addEventListener("keydown", esc);
    return () => {
      cancelado = true;
      stream?.getTracks().forEach((t) => t.stop());
      window.removeEventListener("keydown", esc);
    };
  }, []);

  async function fotografar() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    try {
      onFoto(await comprimir(v, v.videoWidth, v.videoHeight, true));
    } catch {
      onFechar("Não foi possível tirar a foto. Tente de novo ou escolha uma foto do computador.");
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Tirar selfie pela câmera" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-4 text-center shadow-2xl">
        <p className="text-sm font-medium text-[var(--ink)]">Olhe para a câmera, com o rosto de frente e bem iluminado.</p>
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={video} playsInline muted className="aspect-[4/3] w-full -scale-x-100 object-cover" />
          {!pronta && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/80">Abrindo a câmera…</p>}
        </div>
        <div className="flex justify-center gap-3">
          <button type="button" onClick={() => onFechar()} className="qd-btn qd-btn-ghost text-sm">
            Cancelar
          </button>
          <button type="button" disabled={!pronta} onClick={fotografar} className="btn-primary px-5 py-2 text-sm">
            📸 Tirar foto
          </button>
        </div>
      </div>
    </div>
  );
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
  const [webcam, setWebcam] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function usar(blob: Blob) {
    setPreview(URL.createObjectURL(blob));
    onChange(blob);
  }

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setAviso("");
    setLendo(true);
    try {
      usar(await prepararArquivo(arquivo));
    } catch {
      setAviso("Não consegui abrir esta imagem. Tire a selfie pela câmera ou escolha outra foto (JPG ou PNG).");
    } finally {
      setLendo(false);
    }
  }

  function tirarSelfie() {
    setAviso("");
    if (!ehAparelhoDeToque() && temWebcamApi()) setWebcam(true);
    else camera.current?.click();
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
          <button type="button" disabled={lendo} onClick={tirarSelfie} className="btn-primary px-4 py-2 text-sm">
            {lendo ? "Preparando…" : preview || temSelfie ? "Tirar outra selfie" : "Tirar selfie"}
          </button>
          <button type="button" disabled={lendo} onClick={() => galeria.current?.click()} className="qd-btn qd-btn-ghost text-sm">
            Escolher foto do aparelho
          </button>
        </div>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={escolher} aria-label="Tirar selfie" />
      <input ref={galeria} type="file" accept="image/*" className="hidden" onChange={escolher} aria-label="Escolher selfie da galeria" />
      {webcam && (
        <Webcam
          onFoto={(b) => {
            setWebcam(false);
            usar(b);
          }}
          onFechar={(a) => {
            setWebcam(false);
            if (a) setAviso(a);
          }}
        />
      )}
      {msg && <span className="block text-xs text-[var(--signal)]">{msg}</span>}
    </div>
  );
}
