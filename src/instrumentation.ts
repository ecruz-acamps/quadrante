import * as Sentry from "@sentry/nextjs";
import { avisarDiscord, resumoDeErro, resumoDoEvento, type EventoSentry } from "@/lib/alertaDiscord";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const sentryLigado = process.env.NODE_ENV === "production" && !!dsn;

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn,
      enabled: process.env.NODE_ENV === "production",
      tracesSampleRate: 0.1,
      // todo erro que vai para o Sentry também vira alerta no Discord (se o webhook estiver configurado)
      beforeSend(event) {
        try {
          avisarDiscord(resumoDoEvento(event as EventoSentry), "servidor");
        } catch {
          /* o alerta nunca impede o envio ao Sentry */
        }
        return event;
      },
    });
  }
}

// Sem o Sentry configurado, os erros das páginas e ações do servidor vão direto para o Discord.
export const onRequestError: typeof Sentry.captureRequestError = (erro, requisicao, contexto) => {
  if (!sentryLigado && process.env.NODE_ENV === "production") {
    try {
      avisarDiscord(resumoDeErro(erro, requisicao.path), "servidor");
    } catch {
      /* nada */
    }
  }
  return Sentry.captureRequestError(erro, requisicao, contexto);
};
