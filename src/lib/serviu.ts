// "Serviu" só conta quando o servo concluiu a missão: status ATIVO numa missão já encerrada ("Encerrar missão" no Início).
// Ao encerrar, todos os servos ATIVO da missão ganham a validação de que serviram. Quem recusou (disse não) ou
// desistiu nunca conta como serviu; ATIVO numa missão ainda aberta está "em andamento".

type Participacao = { status: string; missao: { encerradaEm: Date | string | null } };

export function serviu(p: Participacao): boolean {
  return p.status === "ATIVO" && p.missao.encerradaEm != null;
}

export function situacaoParticipacao(p: Participacao): "SERVIU" | "EM_ANDAMENTO" | "RECUSOU" | "DESISTIU" | string {
  if (p.status === "ATIVO") return p.missao.encerradaEm != null ? "SERVIU" : "EM_ANDAMENTO";
  return p.status;
}

export const ROTULO_SITUACAO: Record<string, string> = {
  SERVIU: "Serviu",
  EM_ANDAMENTO: "Em andamento",
  RECUSOU: "Recusou",
  DESISTIU: "Desistiu",
};

// filtro do Prisma equivalente a serviu()
export const ONDE_SERVIU = { status: "ATIVO", missao: { encerradaEm: { not: null } } } as const;
