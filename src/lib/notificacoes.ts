// Alertas do sistema no Discord: cada tipo vai para o seu canal (ver lib/canaisDiscord).
// Melhor-esforço: nunca quebra a ação que chamou nem a atrasa por muito tempo.
import { canal, webhookDoCanal, type CanalAlerta } from "./canaisDiscord";
import { enviarDiscord } from "./alertaDiscord";

const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export type CampoAlerta = { name: string; value: string; inline?: boolean };

export function mensagemAlerta(id: CanalAlerta, titulo: string, texto: string, campos: CampoAlerta[] = []) {
  return {
    username: "Quadrante",
    allowed_mentions: { parse: [] as string[] }, // nomes digitados por usuários nunca viram @everyone
    embeds: [
      {
        title: corta(titulo, 256),
        description: texto ? corta(texto, 2000) : undefined,
        color: canal(id).cor,
        fields: campos.slice(0, 10).map((c) => ({ name: corta(c.name, 256), value: corta(c.value || "—", 1024), inline: c.inline ?? true })),
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

export async function alertar(id: CanalAlerta, titulo: string, texto: string, campos: CampoAlerta[] = []) {
  try {
    const url = webhookDoCanal(id);
    if (!url) return;
    const r = await enviarDiscord(url, mensagemAlerta(id, titulo, texto, campos));
    if ("erro" in r) console.warn(`[discord] alerta "${canal(id).nome}" não enviado: ${r.erro}`);
  } catch {
    // alerta é melhor-esforço
  }
}

// Alerta operacional (ex.: backup falhou ou atrasado)
export async function notificarOperacao(titulo: string, mensagem: string) {
  await alertar("operacao", titulo, mensagem);
}

type AcaoQuadrante = "adicionado" | "aceitou" | "recusou" | "desistiu" | "excluido" | "movido";

const TITULO_QUADRANTE: Record<AcaoQuadrante, string> = {
  adicionado: "Servo adicionado",
  aceitou: "Servo disse sim",
  recusou: "Servo disse não",
  desistiu: "Servo desistiu",
  excluido: "Servo excluído",
  movido: "Alteração de setor",
};

// Avisa alterações no quadrante. Melhor-esforço: nunca deve quebrar a ação que o chamou.
export async function notificarQuadrante(
  acao: AcaoQuadrante,
  info: { nome: string; setor: string; missaoId: number; autor: string; quantidade?: number; setorOrigem?: string }
) {
  try {
    const { db } = await import("./db");
    const missao = await db.missao.findUnique({ where: { id: info.missaoId }, select: { nome: true } });
    const quem = info.quantidade ? `${info.quantidade} integrantes` : info.nome;
    const campos: CampoAlerta[] =
      acao === "movido"
        ? [
            { name: "De", value: info.setorOrigem ?? "—" },
            { name: "Para", value: info.setor },
          ]
        : [{ name: "Setor", value: info.setor }];
    campos.push({ name: "Missão", value: missao?.nome ?? "—" }, { name: "Por", value: info.autor });
    await alertar("quadrante", `${TITULO_QUADRANTE[acao]}: ${quem}`, "", campos);
  } catch {
    // ver comentário no topo
  }
}
