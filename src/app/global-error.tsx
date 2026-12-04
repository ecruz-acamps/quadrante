"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { relatarErro } from "@/lib/alertaDiscordCliente";
import { unstable_isUnrecognizedActionError } from "next/navigation";

// sem o "type guard": só um sim/não (o tipo do erro continua o mesmo para o resto da tela)
const ehVersaoAntiga = (e: unknown): boolean => unstable_isUnrecognizedActionError(e);

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
    // sem o Sentry configurado, o alerta vai direto para o Discord
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NODE_ENV === "production") relatarErro(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "sans-serif", padding: "2rem" }}>
        {ehVersaoAntiga(error) ? (
          <>
            <h1>O Quadrante foi atualizado</h1>
            <p>Esta página estava aberta desde antes da atualização. Recarregue a página e repita o que estava fazendo.</p>
          </>
        ) : (
          <>
            <h1>Algo deu errado</h1>
            <p>O erro foi registrado. Recarregue a página e tente de novo.</p>
          </>
        )}
        <button type="button" onClick={() => window.location.reload()}>
          Recarregar
        </button>
      </body>
    </html>
  );
}
