// No navegador: manda o resumo do erro para /api/erros, que repassa ao Discord (o link do webhook fica só no servidor).
import { resumoDeErro, resumoDoEvento, type EventoSentry, type ResumoErro } from "./alertaDiscord";

function enviar(r: ResumoErro) {
  try {
    const corpo = JSON.stringify(r);
    if (navigator.sendBeacon?.("/api/erros", new Blob([corpo], { type: "application/json" }))) return;
    void fetch("/api/erros", { method: "POST", body: corpo, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  } catch {
    /* o alerta nunca atrapalha a página */
  }
}

export function relatarEventoSentry(evento: EventoSentry) {
  enviar(resumoDoEvento(evento));
}

export function relatarErro(erro: unknown) {
  enviar(resumoDeErro(erro, location.pathname));
}
