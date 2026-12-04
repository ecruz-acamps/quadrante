// Alerta de erro no Discord: cada erro que vai para o Sentry também vira uma mensagem num canal do Discord
// (canal "Erros do sistema" de lib/canaisDiscord, configurado em Configurações › Alertas no Discord).
// Sem dependências do Node: roda no servidor (Node e edge) e o resumo também é montado no navegador.
// O mesmo erro (mesmo tipo e mensagem) vai no máximo uma vez a cada 10 minutos; as repetições são contadas e
// aparecem na mensagem seguinte. No total, no máximo 30 mensagens por hora, para não lotar o canal.

import { webhookDoCanal } from "./canaisDiscord";

export type OrigemErro = "servidor" | "navegador";

export type ResumoErro = {
  titulo: string; // "TypeError: x is not a function" (só a primeira linha da mensagem)
  detalhe: string | null; // o resto da mensagem, quando ela tem várias linhas (ex.: erros do banco)
  local: string | null; // rota ou URL onde aconteceu
  pilha: string[]; // últimas linhas da pilha ("função (arquivo:linha)")
  eventId: string | null; // id do evento no Sentry, para achar lá
  ambiente: string | null;
};

// só o que usamos do evento do Sentry
type FrameSentry = { filename?: string; function?: string; lineno?: number; in_app?: boolean };
export type EventoSentry = {
  event_id?: string;
  message?: string;
  environment?: string;
  transaction?: string;
  request?: { url?: string };
  exception?: { values?: { type?: string; value?: string; stacktrace?: { frames?: FrameSentry[] } }[] };
};

const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// "Tipo: mensagem" com a primeira linha não vazia da mensagem; o resto vira o detalhe
function tituloEDetalhe(tipo: string | undefined, mensagem: string | undefined): { titulo: string; detalhe: string | null } {
  const linhas = (mensagem ?? "").split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
  const primeira = (linhas[0] ?? "").trim().replace(/\s+/g, " ");
  const titulo = [tipo, primeira].filter(Boolean).join(": ") || "Erro";
  const resto = linhas.slice(1).join("\n");
  return { titulo: corta(titulo, 240), detalhe: resto ? corta(resto, 600) : null };
}

// caminho do arquivo na pilha sem a pasta do servidor nem o endereço do site
const arquivoCurto = (f: string) =>
  f.replace(/^https?:\/\/[^/]+\//, "").replace(/^.*?\/(?=(\.next|src|node_modules)\/)/, "");

// tira a origem (https://dominio) e a query (pode ter dados) da URL: fica só o caminho
function soCaminho(url: string): string {
  try {
    return new URL(url, "http://x").pathname;
  } catch {
    return url.split("?")[0];
  }
}

export function resumoDoEvento(evento: EventoSentry): ResumoErro {
  const valores = evento.exception?.values ?? [];
  const exc = valores[valores.length - 1]; // a exceção principal fica no fim
  const { titulo, detalhe } = exc ? tituloEDetalhe(exc.type, exc.value) : tituloEDetalhe(undefined, evento.message);
  const frames = exc?.stacktrace?.frames ?? [];
  const doApp = frames.filter((f) => f.in_app);
  const pilha = (doApp.length ? doApp : frames)
    .slice(-4)
    .reverse() // o mais recente primeiro
    .map((f) => {
      const arquivo = arquivoCurto(f.filename ?? "?");
      return `${f.function || "?"} (${arquivo}${f.lineno ? `:${f.lineno}` : ""})`;
    });
  const local = evento.request?.url ? soCaminho(evento.request.url) : evento.transaction ?? null;
  return {
    titulo,
    detalhe,
    local: local ? corta(local, 200) : null,
    pilha: pilha.map((l) => corta(l, 180)),
    eventId: evento.event_id ?? null,
    ambiente: evento.environment ?? null,
  };
}

// confere o que chega do navegador (POST público): só texto, tamanhos limitados
export function resumoValido(x: unknown): ResumoErro | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const texto = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? corta(v.trim(), n) : null);
  const titulo = texto(o.titulo, 240);
  if (!titulo) return null;
  const pilha = Array.isArray(o.pilha) ? o.pilha.slice(0, 6).map((l) => texto(l, 180)).filter((l): l is string => !!l) : [];
  const eventId = texto(o.eventId, 64);
  return {
    titulo,
    detalhe: texto(o.detalhe, 600),
    local: texto(o.local, 200),
    pilha,
    eventId: eventId && /^[0-9a-f-]+$/i.test(eventId) ? eventId : null,
    ambiente: texto(o.ambiente, 40),
  };
}

// texto vindo de fora não pode quebrar o bloco de código nem formatar a mensagem
const semCrase = (s: string) => s.replace(/`/g, "'");

export function mensagemDiscord(r: ResumoErro, origem: OrigemErro, repeticoes: number, site?: string | null) {
  const campos = [
    { name: "Onde", value: origem === "servidor" ? "Servidor" : "Navegador de um usuário", inline: true },
    ...(r.local ? [{ name: "Página", value: `\`${semCrase(r.local)}\``, inline: true }] : []),
    ...(site ? [{ name: "Sistema", value: corta(site, 100), inline: true }] : []),
    ...(r.eventId ? [{ name: "ID no Sentry", value: `\`${semCrase(r.eventId)}\``, inline: false }] : []),
    ...(repeticoes > 0
      ? [{ name: "Repetições", value: `+${repeticoes} vez(es) nos últimos minutos (não enviadas)`, inline: false }]
      : []),
  ];
  return {
    username: "Quadrante",
    allowed_mentions: { parse: [] as string[] }, // nunca notifica @everyone/@here vindo do texto do erro
    embeds: [
      {
        title: corta(`Erro: ${semCrase(r.titulo)}`, 256),
        description:
          [
            r.detalhe ? `\`\`\`\n${semCrase(r.detalhe)}\n\`\`\`` : "",
            r.pilha.length ? `\`\`\`\n${r.pilha.map(semCrase).join("\n")}\n\`\`\`` : "",
          ]
            .filter(Boolean)
            .join("\n") || undefined,
        color: 0xfe0113, // vermelho do anel da logo
        fields: campos,
        timestamp: new Date().toISOString(),
        footer: r.ambiente ? { text: `ambiente: ${r.ambiente}` } : undefined,
      },
    ],
  };
}

const HOSTS_DISCORD = new Set(["discord.com", "discordapp.com", "canary.discord.com", "ptb.discord.com"]);

export function validarWebhookDiscord(texto: string): { url: string } | { erro: string } {
  const bruto = texto.trim();
  if (!bruto) return { erro: "Cole o link do webhook." };
  let u: URL;
  try {
    u = new URL(bruto);
  } catch {
    return { erro: "Isso não é um link. Copie em Discord › Configurações do canal › Integrações › Webhooks › Copiar URL do webhook." };
  }
  if (u.protocol !== "https:" || !HOSTS_DISCORD.has(u.hostname) || !/^\/api\/webhooks\/\d+\/[\w-]+\/?$/.test(u.pathname)) {
    return { erro: "O link precisa ser um webhook do Discord (https://discord.com/api/webhooks/...)." };
  }
  return { url: `https://${u.hostname}${u.pathname.replace(/\/$/, "")}` };
}

// "https://discord.com/api/webhooks/123456/abc..." → "…/webhooks/123456/••••" (o token não volta para a tela)
export function webhookMascarado(url: string | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/webhooks\/(\d+)\//);
  return m ? `discord.com/api/webhooks/${m[1]}/••••` : "configurado";
}

export async function enviarDiscord(url: string, corpo: object): Promise<{ ok: true } | { erro: string }> {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) return { ok: true };
    if (r.status === 404 || r.status === 401) return { erro: "O Discord não reconheceu o webhook (foi apagado ou o link está incompleto)." };
    if (r.status === 429) return { erro: "O Discord pediu para esperar (muitas mensagens). Tente de novo em instantes." };
    return { erro: `O Discord respondeu com erro ${r.status}.` };
  } catch {
    return { erro: "Não foi possível falar com o Discord (sem internet ou bloqueado)." };
  }
}

// ---- controle de repetição (memória do processo) ----
const JANELA_MESMO_ERRO = 10 * 60 * 1000;
const MAX_POR_HORA = 30;
const ultimos = new Map<string, { em: number; suprimidos: number }>();
let enviosNaHora: number[] = [];

export function decidirEnvio(chave: string, agora = Date.now()): { enviar: boolean; repeticoes: number } {
  const u = ultimos.get(chave);
  if (u && agora - u.em < JANELA_MESMO_ERRO) {
    u.suprimidos++;
    return { enviar: false, repeticoes: 0 };
  }
  enviosNaHora = enviosNaHora.filter((t) => agora - t < 60 * 60 * 1000);
  if (enviosNaHora.length >= MAX_POR_HORA) {
    if (u) u.suprimidos++;
    else ultimos.set(chave, { em: agora - JANELA_MESMO_ERRO, suprimidos: 1 }); // conta para a próxima vez
    return { enviar: false, repeticoes: 0 };
  }
  enviosNaHora.push(agora);
  const repeticoes = u?.suprimidos ?? 0;
  ultimos.set(chave, { em: agora, suprimidos: 0 });
  if (ultimos.size > 500) {
    for (const [k, v] of ultimos) if (agora - v.em >= JANELA_MESMO_ERRO && v.suprimidos === 0) ultimos.delete(k);
  }
  return { enviar: true, repeticoes };
}

export function zerarControleDiscord() {
  ultimos.clear();
  enviosNaHora = [];
}

// Manda o alerta sem atrasar nem derrubar quem chamou: nunca lança erro.
// página aberta antes de uma atualização chamando uma ação que não existe mais: esperado e já tratado na tela
export const ehErroDeVersaoAntiga = (titulo: string) => /^UnrecognizedActionError\b|Server Action ".*" was not found on the server/.test(titulo);

export function avisarDiscord(r: ResumoErro, origem: OrigemErro): void {
  if (ehErroDeVersaoAntiga(r.titulo)) return;
  const url = webhookDoCanal("erros");
  if (!url) return;
  const { enviar, repeticoes } = decidirEnvio(`${origem}|${r.titulo}`);
  if (!enviar) return;
  void enviarDiscord(url, mensagemDiscord(r, origem, repeticoes, process.env.TUNEL_HOSTNAME ?? null)).then((res) => {
    if ("erro" in res) console.warn(`[discord] alerta de erro não enviado: ${res.erro}`);
  });
}

// Resumo de um erro solto (quando o Sentry não está ligado): título e as primeiras linhas "at ..." da pilha.
export function resumoDeErro(err: unknown, local: string | null): ResumoErro {
  const e = err instanceof Error ? err : new Error(String(err));
  const { titulo, detalhe } = tituloEDetalhe(e.name, e.message);
  const pilha = (e.stack ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("at "))
    .slice(0, 4)
    .map((l) => corta(l.slice(3).replace(/\((.*)\)$/, (_, f: string) => `(${arquivoCurto(f)})`), 180));
  return {
    titulo,
    detalhe,
    local: local ? corta(soCaminho(local), 200) : null,
    pilha,
    eventId: null,
    ambiente: null,
  };
}
