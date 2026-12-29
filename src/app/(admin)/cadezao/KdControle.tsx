"use client";

import { useState, useTransition } from "react";
import { definirKdAberto } from "@/lib/actionsKd";

export default function KdControle({ missaoId, missaoNome, aberto, slug }: { missaoId: number; missaoNome: string; aberto: boolean; slug: string | null }) {
  const [pending, startTransition] = useTransition();
  const [copiado, setCopiado] = useState<string | null>(null);
  const caminho = slug ? `/avaliacao/${slug}` : null;

  async function copiar(oque: "link" | "mensagem") {
    if (!caminho) return;
    const link = `${window.location.origin}${caminho}`;
    const texto =
      oque === "link"
        ? link
        : `Servos do ${missaoNome}: a missão terminou e queremos ouvir cada um de vocês! Respondam o Cadezão (avaliação individual do servo, confidencial): ${link}\nPara entrar, use o seu nome completo e os 4 últimos números do celular.`;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(oque);
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      /* sem permissão de área de transferência: o link continua visível */
    }
  }

  return (
    <div className="card p-4 space-y-3">
      <p className="text-sm">
        Status:{" "}
        <strong className={aberto ? "text-[var(--sky)]" : "text-[var(--ink-soft)]"}>{aberto ? "aberto, recebendo respostas" : "fechado"}</strong>
        {caminho && (
          <>
            {" "}· link: <code className="break-all">{caminho}</code>
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => definirKdAberto(missaoId, !aberto))}
          className={aberto ? "btn-link px-4 py-2 border border-[var(--line)] rounded" : "btn-primary px-4 py-2"}
        >
          {pending ? "Salvando..." : aberto ? "Fechar o Cadezão" : "Abrir o Cadezão"}
        </button>
        {caminho && aberto && (
          <>
            <button type="button" onClick={() => copiar("link")} className="btn-link px-3 py-2">
              {copiado === "link" ? "Link copiado!" : "Copiar link"}
            </button>
            <button type="button" onClick={() => copiar("mensagem")} className="btn-link px-3 py-2">
              {copiado === "mensagem" ? "Mensagem copiada!" : "Copiar mensagem para o grupo"}
            </button>
            <a href={caminho} target="_blank" rel="noreferrer" className="btn-link px-3 py-2">
              Ver o formulário
            </a>
          </>
        )}
      </div>
      {!slug && (
        <p className="text-xs text-[var(--ink-soft)]/70">
          Ao abrir, a missão ganha uma cópia das perguntas do modelo (Configurações › Cadezão) e um link próprio.
        </p>
      )}
    </div>
  );
}
