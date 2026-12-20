// Bloqueio para sempre: consultas no banco. Regras puras em bloqueioRegras.ts.
import { db } from "./db";
import { bloqueadaPorCpfOuNome, mensagemBloqueio } from "./bloqueioRegras";

// mensagem de recusa se a pessoa está bloqueada; null se pode servir
export async function recusaPorBloqueio(pessoaId: number, role: string): Promise<string | null> {
  const p = await db.pessoa.findUnique({ where: { id: pessoaId }, select: { nome: true, bloqueadaEm: true, bloqueioMotivo: true } });
  return p?.bloqueadaEm ? mensagemBloqueio({ nome: p.nome, motivo: p.bloqueioMotivo }, role) : null;
}

// a mesma recusa para quem chega só com nome e CPF (inscrição, novo servo): procura uma pessoa bloqueada igual
export async function recusaPorBloqueioCpfOuNome(cpf: string | null | undefined, nome: string, role: string): Promise<string | null> {
  const bloqueadas = await db.pessoa.findMany({ where: { bloqueadaEm: { not: null } }, select: { id: true, nome: true, cpf: true, bloqueioMotivo: true } });
  const p = bloqueadaPorCpfOuNome(bloqueadas, cpf, nome);
  return p ? mensagemBloqueio({ nome: p.nome, motivo: p.bloqueioMotivo }, role) : null;
}

// pessoaId → bloqueio (para os selos nas listas)
export async function bloqueiosDe(pessoaIds: number[]): Promise<Map<number, { motivo: string | null; por: string | null; em: Date }>> {
  if (!pessoaIds.length) return new Map();
  const ps = await db.pessoa.findMany({
    where: { id: { in: pessoaIds }, bloqueadaEm: { not: null } },
    select: { id: true, bloqueadaEm: true, bloqueadaPor: true, bloqueioMotivo: true },
  });
  return new Map(ps.map((p) => [p.id, { motivo: p.bloqueioMotivo, por: p.bloqueadaPor, em: p.bloqueadaEm! }]));
}
