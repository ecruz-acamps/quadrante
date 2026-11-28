"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { relatarErro } from "@/lib/alertaDiscordCliente";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
    // sem o Sentry configurado, o alerta vai direto para o Discord
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NODE_ENV === "production") relatarErro(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "sans-serif", padding: "2rem" }}>
        <h1>Algo deu errado</h1>
        <p>O erro foi registrado. Recarregue a página e tente de novo.</p>
      </body>
    </html>
  );
}
