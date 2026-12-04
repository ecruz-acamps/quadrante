"use client";

import { useEffect, useState } from "react";

// O sistema foi atualizado com esta página aberta: os botões dela chamam ações que não existem mais no servidor
// (erro "Server Action was not found"). Dois jeitos de perceber, em qualquer tela:
//  - confere a versão no ar ao voltar para a aba e a cada 5 minutos (avisa antes do erro);
//  - qualquer ação que volte com o sinal do Next de "ação não encontrada" (avisa na hora, mesmo quando o botão
//    trata o erro sozinho com uma mensagem genérica).
const SINAL_ACAO_NAO_ENCONTRADA = "x-nextjs-action-not-found";

export default function AvisoNovaVersao({ versao }: { versao: string }) {
  const [aviso, setAviso] = useState<null | "nova" | "acao">(null);

  useEffect(() => {
    let parado = false;
    const conferir = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/versao-build", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { build?: string | null } | null) => {
          if (!parado && d?.build && d.build !== versao) setAviso((a) => a ?? "nova");
        })
        .catch(() => {}); // sem rede: confere de novo depois
    };
    const fetchOriginal = window.fetch;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const resposta = await fetchOriginal(...args);
      if (resposta.headers.get(SINAL_ACAO_NAO_ENCONTRADA) === "1" && !parado) setAviso("acao");
      return resposta;
    };
    const t = setInterval(conferir, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", conferir);
    window.addEventListener("focus", conferir);
    return () => {
      parado = true;
      window.fetch = fetchOriginal;
      clearInterval(t);
      document.removeEventListener("visibilitychange", conferir);
      window.removeEventListener("focus", conferir);
    };
  }, [versao]);

  if (!aviso) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-0 bottom-0 z-[60] flex flex-wrap items-center justify-center gap-3 bg-[var(--ink)] px-4 py-3 text-sm text-white shadow-2xl print:hidden"
    >
      <span>
        {aviso === "acao"
          ? "O Quadrante foi atualizado e a última ação não foi salva. Recarregue a página e faça de novo."
          : "O Quadrante foi atualizado. Recarregue a página para continuar sem erros."}
      </span>
      <button type="button" onClick={() => window.location.reload()} className="btn-primary px-4 py-1.5 text-sm">
        Recarregar
      </button>
    </div>
  );
}
