// Fichas online (aprovadas no app dos núcleos): acesso ao banco e às pré-fichas. Fica fora dos arquivos "use server" para não
// virar action chamável pelo navegador. Regras puras em fichaOnlineRegras.ts.
import type { PrismaClient } from "@prisma/client";
import { chamarPrefichas, prefichasParaMissao } from "./prefichas";
import { FICHA_ONLINE_LIBERADA, type ConferenciaPrefichas, type DadosFichaOnline } from "./fichaOnlineRegras";

type Db = Pick<PrismaClient, "fichaOnline" | "neocampista">;

// o CPF tem pré-ficha? Melhor-esforço: integração desligada ou fora do ar não impede enviar a ficha
export async function conferirCpfPrefichas(missaoId: number, cpf: string): Promise<ConferenciaPrefichas> {
  if (!prefichasParaMissao(missaoId)) return { situacao: "NAO_CONFERIDA", motivo: "integração com as pré-fichas desligada para esta missão." };
  type Resp = { encontrada: boolean; nome?: string | null; status?: string; modalidade?: string; mesma_modalidade?: boolean | null };
  const r = await chamarPrefichas<Resp>("POST", `/missoes/${missaoId}/conferir-cpf`, { cpf }, { timeoutMs: 8000 });
  if (!r.ok) return { situacao: "NAO_CONFERIDA", motivo: r.erro };
  if (!r.dados?.encontrada) return { situacao: "NAO_ENCONTRADA" };
  return {
    situacao: "ENCONTRADA",
    nome: r.dados.nome ?? null,
    status: r.dados.status ?? "",
    modalidade: r.dados.modalidade ?? "",
    mesmaModalidade: r.dados.mesma_modalidade ?? null,
  };
}

// outra ficha desta missão já usa o CPF? (ficha online enviada ou ficha em Fichas com outro número)
export async function cpfEmOutraFicha(db: Db, missaoId: number, numero: number, cpf: string) {
  const online = await db.fichaOnline.findFirst({
    where: { missaoId, cpf, numero: { not: numero }, status: { in: ["ENVIADA", "DEVOLVIDA", "CONFIRMADA"] } },
    select: { numero: true },
  });
  if (online) return online.numero;
  const neo = await db.neocampista.findFirst({ where: { missaoId, cpf, numero: { not: numero } }, select: { numero: true } });
  return neo?.numero ?? null;
}

export function lerDados(json: string | null): DadosFichaOnline | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as DadosFichaOnline;
  } catch {
    return null;
  }
}

export function lerConferencia(json: string | null): ConferenciaPrefichas | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as ConferenciaPrefichas;
  } catch {
    return null;
  }
}

// libera o nº da ficha online (desistência ou ficha excluída): dados e selfie apagados, o número volta livre no app.
// true se havia uma ficha online preenchida com esse número.
// ficha de Fichas (Neocampistas) apagada: libera o nº dela e também a ficha online ligada a ela por id (caso o nº
// tenha sido trocado em Fichas depois da confirmação)
export async function liberarOnlineDoNeocampista(
  tx: Pick<PrismaClient, "fichaOnline" | "fichaOnlineSelfie">,
  neocampistaId: number,
  missaoId: number,
  numero: number,
) {
  await liberarNumeroOnline(tx, missaoId, numero);
  const ligadas = await tx.fichaOnline.findMany({ where: { neocampistaId }, select: { missaoId: true, numero: true } });
  for (const f of ligadas) await liberarNumeroOnline(tx, f.missaoId, f.numero);
}

export async function liberarNumeroOnline(tx: Pick<PrismaClient, "fichaOnline" | "fichaOnlineSelfie">, missaoId: number, numero: number) {
  const ficha = await tx.fichaOnline.findUnique({ where: { missaoId_numero: { missaoId, numero } }, select: { id: true, status: true } });
  if (!ficha || ficha.status === "DISPONIVEL") return false;
  await tx.fichaOnlineSelfie.deleteMany({ where: { fichaId: ficha.id } });
  await tx.fichaOnline.update({ where: { id: ficha.id }, data: FICHA_ONLINE_LIBERADA });
  return true;
}
