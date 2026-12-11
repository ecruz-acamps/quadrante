import { db } from "./db";

// pessoaId -> nomes das outras missões em andamento (não encerradas) em que a pessoa é servo ATIVO
export async function missoesEmAndamentoDe(pessoaIds: number[], missaoAtualId: number): Promise<Map<number, string[]>> {
  const mapa = new Map<number, string[]>();
  if (!pessoaIds.length) return mapa;
  const servos = await db.servo.findMany({
    where: { pessoaId: { in: pessoaIds }, status: "ATIVO", missaoId: { not: missaoAtualId }, missao: { encerradaEm: null } },
    select: { pessoaId: true, missao: { select: { nome: true } } },
    orderBy: { missaoId: "asc" },
  });
  for (const s of servos) {
    const nomes = mapa.get(s.pessoaId) ?? [];
    if (!nomes.includes(s.missao.nome)) nomes.push(s.missao.nome);
    mapa.set(s.pessoaId, nomes);
  }
  return mapa;
}
