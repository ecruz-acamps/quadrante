"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apagarPreenchimentoFichaOnlineAction, desistiuFichaOnlineAction } from "@/lib/actionsFichaOnline";

// Ficha preenchida (antes ou depois da conferência): "Desistiu" registra a desistência e libera o número; "Apagar o
// preenchimento" / "Excluir a ficha" só limpa (teste, envio por engano). Nos dois casos a contra-senha continua a mesma.
// Já confirmada e ainda em Fichas (Neocampistas): a ficha de lá é apagada junto.
export default function DesistiuFichaOnline({
  id,
  numero,
  confirmada = false,
  emFichas = false,
}: {
  id: number;
  numero: string;
  confirmada?: boolean;
  emFichas?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="card space-y-3 p-5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="qd-btn qd-btn-ghost text-sm" onClick={() => setAberto((a) => !a)}>
          Desistiu (liberar o nº {numero})
        </button>
        <button
          type="button"
          disabled={pending}
          className="qd-btn qd-btn-ghost text-sm text-[var(--signal)]"
          onClick={() => {
            const aviso = emFichas
              ? `Excluir a ficha nº ${numero}? Ela é apagada também em Fichas (Neocampistas), com os arquivos no OneDrive, e a ficha online volta em branco, com a mesma contra-senha.`
              : `Apagar tudo o que foi preenchido na ficha nº ${numero} (dados e selfie)? Ela volta em branco, com a mesma contra-senha.`;
            if (!confirm(aviso)) return;
            start(async () => {
              const r = await apagarPreenchimentoFichaOnlineAction(id);
              if ("error" in r && r.error) setErro(r.error);
              else router.push(`/fichas/online?apagada=${numero}`);
            });
          }}
        >
          {confirmada ? "Excluir a ficha" : "Apagar o preenchimento"}
        </button>
      </div>
      {confirmada && !emFichas && (
        <p className="text-sm text-[var(--ink-soft)]">
          A ficha nº {numero} já não está em Fichas (Neocampistas). Use um dos botões para liberar o número com a mesma contra-senha.
        </p>
      )}
      {confirmada && emFichas && (
        <p className="text-xs text-[var(--ink-soft)]/80">
          Esta ficha já foi confirmada: os dois botões apagam também a ficha em Fichas (Neocampistas).
        </p>
      )}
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
        </div>
      )}
      {erro && <p className="text-sm text-[var(--signal)]">{erro}</p>}
    </div>
  );
}
