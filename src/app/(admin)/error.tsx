"use client";

import { useEffect } from "react";
import { unstable_isUnrecognizedActionError } from "next/navigation";

// sem o "type guard": só um sim/não (o tipo do erro continua o mesmo para o resto da tela)
const ehVersaoAntiga = (e: unknown): boolean => unstable_isUnrecognizedActionError(e);

// Erro inesperado numa tela do sistema: mostra uma mensagem em português em vez da tela padrão do Next.
export default function ErroDaTela({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // o sistema foi atualizado com esta tela aberta: o botão chamou uma ação que não existe mais
  if (ehVersaoAntiga(error)) {
    return (
      <div className="max-w-xl">
        <h1 className="page-title mb-3">O Quadrante foi atualizado</h1>
        <p className="mb-4 text-sm text-[var(--ink-soft)]/80">
          Esta tela estava aberta desde antes da atualização, por isso a última ação não foi feita. Recarregue a página e
          repita o que você estava fazendo.
        </p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary px-4 py-2">
          Recarregar
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl">
      <h1 className="page-title mb-3">Algo deu errado</h1>
      <p className="mb-4 text-sm text-[var(--ink-soft)]/80">
        Não foi possível carregar esta tela. Seus dados não foram alterados. Tente de novo; se continuar, avise quem cuida do sistema
        {error.digest ? ` informando o código ${error.digest}` : ""}.
      </p>
      <button type="button" onClick={() => retry()} className="btn-primary px-4 py-2">
        Tentar de novo
      </button>
    </div>
  );
}
