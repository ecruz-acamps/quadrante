// Geladeira (servo que fica um tempo sem poder servir): consultas no banco. Regras puras em geladeiraRegras.ts.
import { db } from "./db";
import { geladeiraAtiva, hojeSP } from "./geladeiraRegras";

export type GeladeiraAtiva = { id: number; ate: string; motivo: string; solicitadoPor: string | null; colocadaPor: string; colocadaEm: Date };

export async function geladeiraDaPessoa(pessoaId: number): Promise<GeladeiraAtiva | null> {
  const hoje = hojeSP();
  const regs = await db.geladeiraPessoa.findMany({ where: { pessoaId, retiradaEm: null, ate: { gte: hoje } } });
  return geladeiraAtiva(regs, hoje);
}

// pessoaId → geladeira que vale hoje (para os selos nas listas)
export async function geladeirasAtivas(pessoaIds?: number[]): Promise<Map<number, GeladeiraAtiva & { pessoaId: number }>> {
  const hoje = hojeSP();
  const regs = await db.geladeiraPessoa.findMany({
    where: { retiradaEm: null, ate: { gte: hoje }, ...(pessoaIds ? { pessoaId: { in: pessoaIds } } : {}) },
    orderBy: { ate: "desc" },
  });
  const mapa = new Map<number, GeladeiraAtiva & { pessoaId: number }>();
  for (const g of regs) if (!mapa.has(g.pessoaId)) mapa.set(g.pessoaId, g);
  return mapa;
}

// pessoas na geladeira com este CPF (só dígitos) ou exatamente este nome — para a inscrição de servos
export async function geladeiraPorCpfOuNome(cpf: string, nome: string): Promise<(GeladeiraAtiva & { pessoaId: number; pessoaNome: string }) | null> {
  const ativas = await geladeirasAtivas();
  if (!ativas.size) return null;
  const pessoas = await db.pessoa.findMany({ where: { id: { in: [...ativas.keys()] } }, select: { id: true, nome: true, cpf: true } });
  const alvo = cpf.replace(/\D/g, "");
  const nomeN = nome.trim().toLowerCase();
  const p = pessoas.find((x) => (alvo.length === 11 && (x.cpf ?? "").replace(/\D/g, "") === alvo) || x.nome.trim().toLowerCase() === nomeN);
  return p ? { ...ativas.get(p.id)!, pessoaNome: p.nome } : null;
}
