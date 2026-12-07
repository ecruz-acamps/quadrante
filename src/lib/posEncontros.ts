import { db } from "./db";
import { mesmaPessoa } from "./posEncontrosRegras";

// neocampistas das missões ainda não encerradas (pós-encontros em andamento)
async function neocampistasEmPosEncontros() {
  return db.neocampista.findMany({
    where: { missao: { encerradaEm: null } },
    select: { nome: true, cpf: true, missao: { select: { id: true, nome: true } } },
  });
}

// missão em pós-encontros em que esta pessoa foi neocampista (ou null se está livre para servir)
export async function posEncontrosPendentes(p: { nome: string; cpf: string | null }): Promise<{ missaoId: number; missaoNome: string } | null> {
  const n = (await neocampistasEmPosEncontros()).find((x) => mesmaPessoa(p, x));
  return n ? { missaoId: n.missao.id, missaoNome: n.missao.nome } : null;
}

export async function posEncontrosPendentesDaPessoa(pessoaId: number) {
  const p = await db.pessoa.findUnique({ where: { id: pessoaId }, select: { nome: true, cpf: true } });
  return p ? posEncontrosPendentes(p) : null;
}
