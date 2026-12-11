"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { desistiuFichaOnlineAction } from "@/lib/actionsFichaOnline";

// O neocampista desistiu antes da conferência: registra a desistência e libera o número (mesma contra-senha).
export default function DesistiuFichaOnline({ id, numero }: { id: number; numero: string }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="card space-y-3 p-5">
      <button type="button" className="qd-btn qd-btn-ghost text-sm" onClick={() => setAberto((a) => !a)}>
        Desistiu (liberar o nº {numero})
      </button>
      {aberto && (
        <div className="space-y-2">
          <label className="block text-sm">
            Motivo da desistência
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={500} className="input mt-1 w-full" />
          </label>
          <p className="text-xs text-[var(--ink-soft)]/80">
            Os dados e a selfie desta ficha são apagados e o nº {numero} volta a ficar disponível, com a mesma contra-senha. A desistência fica
            registrada em Fichas › Desistências.
          </p>
          <button
            type="button"
            disabled={pending || motivo.trim().length < 3}
            className="btn-primary px-4 py-2 text-sm"
            onClick={() =>
              start(async () => {
                const r = await desistiuFichaOnlineAction(id, motivo);
                if ("error" in r && r.error) setErro(r.error);
                else router.push(`/fichas/online?liberado=${numero}`);
              })
            }
          >
            Confirmar desistência
          </button>
          {erro && <p className="text-sm text-[var(--signal)]">{erro}</p>}
        </div>
      )}
    </div>
  );
}
