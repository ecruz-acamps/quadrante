"use client";

import { useEffect } from "react";
import { mensagemCoordenacaoEmAndamento } from "@/lib/coordenacaoEmAndamentoRegras";

// Pop-up: a pessoa vai coordenar, mas ainda serve em outra missão em andamento. Só recomenda; não bloqueia.
export default function PopupCoordenacao({
  nome,
  missoes,
  textoContinuar,
  textoVoltar,
  onContinuar,
  onVoltar,
}: {
  nome: string;
  missoes: string[];
  textoContinuar: string;
  textoVoltar: string;
  onContinuar: () => void;
  onVoltar: () => void;
}) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onVoltar();
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onVoltar]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="popup-coordenacao-titulo"
        className="card w-full max-w-md space-y-4 border-amber-200 p-6 text-center"
      >
        <div className="text-4xl" aria-hidden>
          🙏
        </div>
        <h2 id="popup-coordenacao-titulo" className="font-[var(--font-spectral)] text-lg text-[var(--ink)]">
          Coordenação em outra missão
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-soft)]">{mensagemCoordenacaoEmAndamento(nome, missoes)}</p>
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-center">
          <button type="button" onClick={onContinuar} className="btn-link text-sm">
            {textoContinuar}
          </button>
          <button type="button" onClick={onVoltar} autoFocus className="btn-primary px-4 py-2 text-sm">
            {textoVoltar}
          </button>
        </div>
      </div>
    </div>
  );
}
