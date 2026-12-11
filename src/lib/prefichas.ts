// Integração com o sistema de pré-fichas (fila de espera dos neocampistas).
//  - Missão criada/editada aqui cria ou atualiza o acampamento de mesmo número e modalidade lá.
//  - "QUADRANTE OK - Liberar Evangelização" (Tribos) envia os neocampistas da missão (CPF + tribo): lá eles saem da
//    fila e ficam registrados no acampamento; quem saiu das fichas volta para a fila.
// Endereço e chave ficam no .env (PREFICHAS_URL, PREFICHAS_CHAVE), configurados em Configurações › Pré-fichas.
// Melhor-esforço: falha de rede nunca impede salvar a missão; o erro fica gravado na missão para tentar de novo.
import { db } from "./db";
import { dadosAcampamento, participantesDaMissao, type RelatorioPrefichas } from "./prefichasDados";

export const prefichasConfigurada = () => Boolean(process.env.PREFICHAS_URL && process.env.PREFICHAS_CHAVE);

// A partir de qual missão a integração vale (PREFICHAS_A_PARTIR_DE = id da missão, escolhida em Configurações › Pré-fichas):
// entram essa missão e as cadastradas depois dela. Sem escolha, nenhuma missão vai para as pré-fichas.
export function missaoInicialPrefichas(): number | null {
  const n = Number(process.env.PREFICHAS_A_PARTIR_DE);
  return Number.isInteger(n) && n > 0 ? n : null;
}
export const missaoNaIntegracao = (missaoId: number) => {
  const ini = missaoInicialPrefichas();
  return ini !== null && missaoId >= ini;
};
// integração ligada e esta missão dentro do período escolhido
export const prefichasParaMissao = (missaoId: number) => prefichasConfigurada() && missaoNaIntegracao(missaoId);

type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string };

export async function chamarPrefichas<T>(
  metodo: "GET" | "PUT" | "POST",
  caminho: string,
  corpo?: unknown,
  conf: { url?: string; chave?: string; timeoutMs?: number } = {},
): Promise<Resposta<T>> {
  const url = conf.url ?? process.env.PREFICHAS_URL;
  const chave = conf.chave ?? process.env.PREFICHAS_CHAVE;
  if (!url || !chave) return { ok: false, erro: "Integração com as pré-fichas não configurada (Configurações › Pré-fichas)." };
  try {
    const r = await fetch(`${url}/api/integracao/v1${caminho}`, {
      method: metodo,
      headers: { authorization: `Bearer ${chave}`, ...(corpo !== undefined ? { "content-type": "application/json" } : {}) },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(conf.timeoutMs ?? 30_000),
      cache: "no-store",
    });
    const texto = await r.text();
    let dados: unknown = null;
    try {
      dados = texto ? JSON.parse(texto) : null;
    } catch {
      dados = null;
    }
    if (r.ok) return { ok: true, dados: dados as T };
    const msg = (dados as { mensagem?: string } | null)?.mensagem;
    if (r.status === 401) return { ok: false, erro: msg ?? "Chave de integração recusada pelas pré-fichas." };
    if (r.status === 404 && !msg) return { ok: false, erro: "O sistema de pré-fichas não tem a integração (atualize-o para a versão 2.34 ou mais nova)." };
    return { ok: false, erro: msg ?? `As pré-fichas responderam com erro ${r.status}.` };
  } catch (e) {
    const nome = (e as Error)?.name;
    return { ok: false, erro: nome === "TimeoutError" ? "As pré-fichas não responderam a tempo." : "Não foi possível falar com o sistema de pré-fichas (endereço fora do ar ou bloqueado)." };
  }
}

export type StatusPrefichas = { ok: boolean; acampamento: string; modalidades: string[]; tribos: string[] };

// Cria ou atualiza o acampamento da missão nas pré-fichas e grava o resultado na missão.
export async function sincronizarMissaoPrefichas(missaoId: number): Promise<{ ok: true; nome: string } | { ok: false; erro: string }> {
  if (!prefichasConfigurada()) return { ok: false, erro: "Integração com as pré-fichas não configurada." };
  if (!missaoNaIntegracao(missaoId)) return { ok: false, erro: "Esta missão está fora da integração (Configurações › Pré-fichas › A partir da missão)." };
  const m = await db.missao.findUnique({ where: { id: missaoId } });
  if (!m) return { ok: false, erro: "Missão não encontrada." };
  const r = await chamarPrefichas<{ acao: string; nome: string }>("PUT", `/missoes/${m.id}`, dadosAcampamento(m), { timeoutMs: 8_000 });
  if (r.ok) {
    await db.missao.update({
      where: { id: m.id },
      data: { prefichasAcampamento: r.dados.nome, prefichasSincronizadaEm: new Date(), prefichasErro: null },
    });
    return { ok: true, nome: r.dados.nome };
  }
  await db.missao.update({ where: { id: m.id }, data: { prefichasErro: r.erro } });
  return r;
}

// "Liberar Evangelização": manda os neocampistas da missão (CPF + tribo). Antes garante o acampamento lá.
export async function enviarNeocampistasPrefichas(missaoId: number): Promise<{ ok: true; relatorio: RelatorioPrefichas } | { ok: false; erro: string }> {
  const s = await sincronizarMissaoPrefichas(missaoId);
  if (!s.ok) return s;
  const fichas = await db.neocampista.findMany({
    where: { missaoId },
    select: { nome: true, cpf: true, tribo: { select: { nome: true } } },
    orderBy: { numero: "asc" },
  });
  const r = await chamarPrefichas<RelatorioPrefichas>("PUT", `/missoes/${missaoId}/participantes`, {
    participantes: participantesDaMissao(fichas),
  });
  if (!r.ok) {
    await db.missao.update({ where: { id: missaoId }, data: { prefichasErro: r.erro } });
    return r;
  }
  await db.missao.update({
    where: { id: missaoId },
    data: { prefichasEnviadoEm: new Date(), prefichasRelatorio: JSON.stringify(r.dados), prefichasErro: null },
  });
  return { ok: true, relatorio: r.dados };
}
