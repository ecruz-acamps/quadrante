"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enviarPdfFichaOnlineAction } from "@/lib/actionsFichaOnline";
import type { SituacaoPdfOnline } from "@/lib/fichaOnlinePdf";

// PDF da ficha online: baixar sempre; depois de confirmada, mostra se já está no OneDrive (e envia se faltar)
export default function PdfFichaOnline({ fichaOnlineId, situacao }: { fichaOnlineId: number; situacao: SituacaoPdfOnline | null }) {
  const [pending, start] = useTransition();
  const [erro, setErro] = useState("");
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <a href={`/api/fichas/online/${fichaOnlineId}/pdf`} target="_blank" rel="noopener" className="qd-btn qd-btn-ghost text-sm">
        📄 Baixar PDF da ficha
      </a>
      {situacao === "enviado" && <span className="text-emerald-800">✓ PDF no OneDrive (Fichas da missão)</span>}
      {situacao === "sem-onedrive" && <span className="text-[var(--ink-soft)]/80">OneDrive não conectado: o PDF não vai para a pasta Fichas.</span>}
      {situacao === "pendente" && (
        <button
          type="button"
          disabled={pending}
          className="btn-link text-sm"
          onClick={() =>
            start(async () => {
              setErro("");
              const r = await enviarPdfFichaOnlineAction(fichaOnlineId);
              if ("error" in r && r.error) setErro(r.error);
              else router.refresh();
            })
          }
        >
          {pending ? "Enviando…" : "Enviar o PDF ao OneDrive"}
        </button>
      )}
      {erro && <span className="text-[var(--signal)]">{erro}</span>}
    </div>
  );
}
