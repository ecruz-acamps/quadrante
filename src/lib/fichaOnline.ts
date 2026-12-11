// Ficha de inscrição online: acesso ao banco e às pré-fichas. Fica fora dos arquivos "use server" para não
// virar action chamável pelo navegador. Regras puras em fichaOnlineRegras.ts.
import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { headers } from "next/headers";
import { chamarPrefichas, prefichasParaMissao } from "./prefichas";
import {
  FICHA_ONLINE_LIBERADA, gerarContraSenha, normalizarContraSenha, TAMANHO_CONTRA_SENHA, type ConferenciaPrefichas, type DadosFichaOnline,
} from "./fichaOnlineRegras";

type Db = Pick<PrismaClient, "fichaOnline" | "neocampista">;

// número + contra-senha → a ficha (comparação em tempo constante); null se não bate
export async function fichaPelaContraSenha(db: Db, missaoId: number, numero: number, contraSenha: string) {
  if (!Number.isInteger(numero) || numero < 1) return null;
  const digitada = normalizarContraSenha(contraSenha);
  if (digitada.length !== TAMANHO_CONTRA_SENHA) return null;
  const ficha = await db.fichaOnline.findUnique({ where: { missaoId_numero: { missaoId, numero } } });
  if (!ficha) return null;
  const a = Buffer.from(ficha.contraSenha);
  const b = Buffer.from(digitada);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? ficha : null;
}

// cria as fichas de `de` até `ate` que ainda não existem, cada uma com a sua contra-senha
export async function gerarFichasOnline(db: Db, missaoId: number, de: number, ate: number, nucleo: string | null) {
  const existentes = new Set(
    (await db.fichaOnline.findMany({ where: { missaoId, numero: { gte: de, lte: ate } }, select: { numero: true } })).map((f) => f.numero),
  );
  const novas = [];
  for (let n = de; n <= ate; n++) {
    if (existentes.has(n)) continue;
    novas.push({ missaoId, numero: n, nucleo, contraSenha: gerarContraSenha((max) => crypto.randomInt(max)) });
  }
  if (novas.length) await db.fichaOnline.createMany({ data: novas });
  return { criadas: novas.length, jaExistiam: existentes.size };
}

export const novaContraSenha = () => gerarContraSenha((max) => crypto.randomInt(max));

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

// endereço público da ficha online (para copiar, imprimir e mandar no WhatsApp), a partir do endereço desta requisição
export async function linkFichaOnline(slug: string) {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.|192\.168\.|10\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}/ficha/${slug}`;
}

// libera o nº da ficha online (desistência ou ficha excluída): mesma contra-senha, dados e selfie apagados.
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
