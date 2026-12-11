"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { encerrarMissao, reabrirMissao } from "@/lib/actionsEncerrar";

type Props = {
  missaoId: number;
  missaoNome: string;
  neocampistas: number;
  servos: number; // servos ATIVO: ao encerrar, todos ganham a validação de que serviram
  encerradaEm: string | null;
  encerradaPor: string | null;
  podeEncerrar: boolean;
  podeReabrir: boolean;
};

// Início: "Encerrar missão" = missão concluída (5 pós-encontros feitos). Até lá, os neocampistas desta missão não podem
// servir e os servos ATIVO ainda não contam como "serviu"; ao encerrar, todos ganham essa validação.
export default function EncerrarMissao({ missaoId, missaoNome, neocampistas, servos, encerradaEm, encerradaPor, podeEncerrar, podeReabrir }: Props) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  async function executar(acao: "encerrar" | "reabrir") {
    const pergunta =
      acao === "encerrar"
        ? `Encerrar ${missaoNome}?\n\nConfirme que a missão foi concluída (5 pós-encontros feitos). ${servos === 1 ? "O servo ativo desta missão passa" : `Os ${servos} servos ativos desta missão passam`} a contar como "serviu" no histórico (quem recusou ou desistiu não conta).${neocampistas ? ` ${neocampistas === 1 ? "O neocampista desta missão passa" : `Os ${neocampistas} neocampistas desta missão passam`} a poder servir em outros acampamentos, e os líderes desta missão deixam de precisar da liberação do padre.` : ""}`
        : `Reabrir ${missaoNome}?\n\nOs servos desta missão deixam de contar como "serviu" e os neocampistas voltam a não poder servir até a missão ser encerrada de novo.`;
    if (!window.confirm(pergunta)) return;
    setErro("");
    setOcupado(true);
    const r = await (acao === "encerrar" ? encerrarMissao(missaoId) : reabrirMissao(missaoId)).catch(() => ({ erro: "Falha na conexão." }));
    setOcupado(false);
    if ("erro" in r) setErro(r.erro);
    else router.refresh();
  }

  return (
    <div
      className={`card p-4 mb-6 flex flex-wrap items-center gap-3 text-sm ${encerradaEm ? "border border-green-700/30" : "border border-[var(--brass)]/50"}`}
      data-encerrar-missao
    >
      <span className="flex-1 min-w-[16rem]">
        {encerradaEm ? (
          <span className="text-green-800">
            ✓ <strong>Missão encerrada</strong> em {new Date(encerradaEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            {encerradaPor ? ` por ${encerradaPor}` : ""}: missão concluída, os {servos} servos ativos contam como &quot;serviu&quot;
            {neocampistas > 0 && " e os neocampistas e os líderes já podem servir"}.
          </span>
        ) : (
          <>
            <strong>Missão em andamento.</strong> Os servos ativos só contam como &quot;serviu&quot; quando ela for encerrada (5
            pós-encontros concluídos).{" "}
            {neocampistas > 0 && (
              <>
                {neocampistas === 1 ? "O neocampista desta missão só pode" : `Os ${neocampistas} neocampistas desta missão só podem`} servir
                em outro acampamento depois disso, e até lá os líderes desta missão precisam da liberação do padre para servir na próxima.
              </>
            )}
          </>
        )}
      </span>
      {!encerradaEm && podeEncerrar && (
        <button type="button" disabled={ocupado} onClick={() => executar("encerrar")} className="btn-primary px-4 py-2 text-sm">
          {ocupado ? "Encerrando…" : "Encerrar missão"}
        </button>
      )}
      {encerradaEm && podeReabrir && (
        <button type="button" disabled={ocupado} onClick={() => executar("reabrir")} className="btn-link text-xs">
          Reabrir
        </button>
      )}
      {erro && <span className="w-full text-xs text-[var(--signal)]">{erro}</span>}
    </div>
  );
}
