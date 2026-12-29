// Entrega das respostas do Cadezão ao sistema de Governança (POST <GOVERNANCA_URL>/api/cadezao, com o token
// GOVERNANCA_CADEZAO_TOKEN). Entregue, o texto é apagado daqui e fica só "respondeu" (enviadaEm).
import type { PrismaClient } from "@prisma/client";
import { lerRespostas } from "./servirRespostas";
import { mensagemErroEnvio, montarEnvio } from "./kdRegras";

export function governancaConfigurada(): boolean {
  return Boolean(process.env.GOVERNANCA_URL && process.env.GOVERNANCA_CADEZAO_TOKEN);
}

export const urlApiCadezao = (base: string) => `${base.replace(/\/+$/, "")}/api/cadezao`;

export async function postarNaGovernanca(
  corpo: unknown,
  o: { url?: string; token?: string; f?: typeof fetch } = {}
): Promise<{ ok: true } | { ok: false; erro: string; status?: number }> {
  const url = o.url ?? process.env.GOVERNANCA_URL;
  const token = o.token ?? process.env.GOVERNANCA_CADEZAO_TOKEN;
  if (!url || !token) return { ok: false, erro: "A Governança não está configurada (Configurações › Cadezão)." };
  try {
    const r = await (o.f ?? fetch)(urlApiCadezao(url), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
    if (r.ok) return { ok: true };
    return { ok: false, status: r.status, erro: mensagemErroEnvio(r.status, await r.text().catch(() => "")) };
  } catch (e) {
    const m = (e as Error).name === "TimeoutError" ? "a Governança não respondeu em 15 s" : (e as Error).message;
    return { ok: false, erro: `Sem conexão com a Governança (${m}).` };
  }
}

let emAndamento: Promise<{ enviadas: number; falhas: number; erro: string | null }> | null = null;

// entrega todas as respostas pendentes (de qualquer missão); uma rodada por vez
export function enviarPendentes(db: PrismaClient, f?: typeof fetch) {
  emAndamento ??= (async () => {
    let enviadas = 0, falhas = 0, erro: string | null = null;
    try {
      const pendentes = await db.kdResposta.findMany({
        where: { enviadaEm: null },
        orderBy: { id: "asc" },
        take: 500,
        include: { missao: { select: { nome: true } }, servo: { select: { pessoa: { select: { nome: true, celular: true } } } } },
      });
      for (const p of pendentes) {
        const r = await postarNaGovernanca(
          montarEnvio({
            servoId: p.servoId,
            missaoNome: p.missao.nome,
            setor: p.setor,
            servoNome: p.servo.pessoa.nome,
            servoCelular: p.servo.pessoa.celular,
            criadaEm: p.criadaEm,
            respostas: lerRespostas(p.respostas),
          }),
          { f }
        );
        if (r.ok) {
          enviadas++;
          await db.kdResposta.update({ where: { id: p.id }, data: { enviadaEm: new Date(), envioErro: null, respostas: "[]" } });
        } else {
          falhas++;
          erro = r.erro;
          await db.kdResposta.update({ where: { id: p.id }, data: { envioErro: r.erro.slice(0, 300) } });
          if (r.status === undefined || r.status === 401 || r.status === 404) break; // fora do ar ou mal configurada: para a rodada
        }
      }
    } finally {
      emAndamento = null;
    }
    return { enviadas, falhas, erro };
  })();
  return emAndamento;
}
