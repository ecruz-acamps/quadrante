"use client";

import { useState, useTransition } from "react";
import { enviarPendentesCadezao } from "@/lib/actionsKd";

export default function EnvioGovernanca({ missaoId, pendentes, erro, configurada }: { missaoId: number; pendentes: number; erro: string | null; configurada: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (pendentes === 0 && !msg) return null;
  return (
    <div role="status" className="rounded border border-[var(--amber)]/40 bg-[var(--amber-soft)] p-3 text-sm space-y-2">
      <p>
        <strong>{pendentes}</strong> {pendentes === 1 ? "resposta aguarda" : "respostas aguardam"} a entrega para o sistema de Governança.
        {!configurada && " A Governança ainda não foi configurada (Configurações › Cadezão)."}
        {configurada && erro && ` Última falha: ${erro}`}
      </p>
      {configurada && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await enviarPendentesCadezao(missaoId);
              setMsg(r.falhas ? `Entregues ${r.enviadas}; ${r.falhas} com falha. ${r.erro ?? ""}` : `Entregues ${r.enviadas}.`);
            })
          }
          className="btn-primary px-3 py-1"
        >
          {pending ? "Enviando..." : "Enviar agora"}
        </button>
      )}
      {msg && <p>{msg}</p>}
    </div>
  );
}
