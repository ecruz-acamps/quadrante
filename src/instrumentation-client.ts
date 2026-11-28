import * as Sentry from "@sentry/nextjs";
import { relatarErro, relatarEventoSentry } from "@/lib/alertaDiscordCliente";
import type { EventoSentry } from "@/lib/alertaDiscord";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const producao = process.env.NODE_ENV === "production";

Sentry.init({
  dsn,
  enabled: producao,
  tracesSampleRate: 0.1,
  // todo erro que vai para o Sentry também vira alerta no Discord (via /api/erros)
  beforeSend(event) {
    relatarEventoSentry(event as EventoSentry);
    return event;
  },
});

// Sem o Sentry configurado, os erros do navegador vão direto para o Discord.
if (producao && !dsn && typeof window !== "undefined") {
  window.addEventListener("error", (e) => relatarErro(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => relatarErro(e.reason));
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
