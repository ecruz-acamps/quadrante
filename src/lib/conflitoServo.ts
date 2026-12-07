import { db } from "./db";
import { avisoChamado } from "./chamado";
import { geladeiraDaPessoa } from "./geladeira";
import { missaoAnteriorDoTipo } from "./liderAnterior";
import { ehSetorLideres } from "./setorLideres";

export type ConflitoServo = {
  missaoConflitoId: number;
  missaoConflitoNome: string;
  distancia: number;
  aviso?: string; // conflito por aviso interno da pessoa (não por proximidade de missões)
  geladeira?: { ate: string; motivo: string | null }; // pessoa na geladeira (motivo só para SUPER/ADMIN: ver semMotivoSePreciso)
  liderAnterior?: { missaoNome: string }; // foi LÍDER na missão anterior do mesmo tipo: precisa da liberação do padre
};

// checa se `pessoaId` já é servo ATIVO em outra missão a menos de 3 meses de `missaoDestinoId`.
// só compara missões que tenham `mes` e `anoCalendario` preenchidos — sem essa data, a missão nunca conflita.
// A geladeira entra junto: quem está nela também precisa do código de liberação (um código só libera os dois casos).
// Quem foi LÍDER na missão anterior do mesmo tipo também (liderAnterior).
export async function checarConflitoServo(pessoaId: number, missaoDestinoId: number): Promise<ConflitoServo | null> {
  const [base, gel, lider] = await Promise.all([
    conflitoDeMissoes(pessoaId, missaoDestinoId),
    geladeiraDaPessoa(pessoaId),
    liderNaMissaoAnterior(pessoaId, missaoDestinoId),
  ]);
  if (!gel && !lider) return base;
  return {
    ...(base ?? { missaoConflitoId: 0, missaoConflitoNome: "", distancia: 0 }),
    ...(gel ? { geladeira: { ate: gel.ate, motivo: gel.motivo } } : {}),
    ...(lider ? { liderAnterior: lider } : {}),
  };
}

// foi servo ATIVO no setor LÍDERES na missão do mesmo tipo logo antes do destino, e ela ainda não foi encerrada?
async function liderNaMissaoAnterior(pessoaId: number, missaoDestinoId: number): Promise<{ missaoNome: string } | null> {
  const servosLider = (
    await db.servo.findMany({ where: { pessoaId, status: "ATIVO", missaoId: { not: missaoDestinoId } }, select: { setor: true, missaoId: true } })
  ).filter((s) => ehSetorLideres(s.setor));
  if (!servosLider.length) return null;
  const sel = { id: true, nome: true, tipo: true, anoCalendario: true, mes: true, encerradaEm: true } as const;
  const destino = await db.missao.findUnique({ where: { id: missaoDestinoId }, select: sel });
  if (!destino) return null;
  const anterior = missaoAnteriorDoTipo(destino, await db.missao.findMany({ where: { tipo: destino.tipo }, select: sel }));
  // missão anterior já encerrada (Início › Encerrar missão): os líderes dela estão liberados
  if (!anterior || anterior.encerradaEm) return null;
  return servosLider.some((s) => s.missaoId === anterior.id) ? { missaoNome: anterior.nome } : null;
}

// o motivo da geladeira só vai para a tela de SUPER e ADMIN; os demais veem a mensagem do diretor espiritual
export function semMotivoSePreciso<T extends { geladeira?: { ate: string; motivo: string | null } }>(c: T, role: string): T {
  if (!c.geladeira || role === "SUPER" || role === "ADMIN") return c;
  return { ...c, geladeira: { ate: c.geladeira.ate, motivo: null } };
}

async function conflitoDeMissoes(pessoaId: number, missaoDestinoId: number): Promise<ConflitoServo | null> {
  const pessoa = await db.pessoa.findUnique({ where: { id: pessoaId }, select: { nome: true } });
  const aviso = pessoa ? avisoChamado(pessoa.nome) : null;
  if (aviso) return { missaoConflitoId: 0, missaoConflitoNome: "", distancia: 0, aviso };

  const destino = await db.missao.findUniqueOrThrow({ where: { id: missaoDestinoId } });
  if (destino.mes == null || destino.anoCalendario == null) return null;

  const outros = await db.servo.findMany({
    where: { pessoaId, status: "ATIVO", missaoId: { not: missaoDestinoId } },
    include: { missao: true },
  });

  for (const s of outros) {
    const m = s.missao;
    if (m.mes == null || m.anoCalendario == null) continue;
    const distancia = Math.abs((destino.anoCalendario - m.anoCalendario) * 12 + (destino.mes - m.mes));
    if (distancia < 3) {
      return { missaoConflitoId: m.id, missaoConflitoNome: m.nome, distancia };
    }
  }
  return null;
}

// quem foi LÍDER (ATIVO) na missão do mesmo tipo logo antes desta: para o alerta na triagem da Inscrição de servos
export async function lideresDaMissaoAnterior(missaoId: number) {
  const sel = { id: true, nome: true, tipo: true, anoCalendario: true, mes: true, encerradaEm: true } as const;
  const destino = await db.missao.findUnique({ where: { id: missaoId }, select: sel });
  if (!destino) return null;
  const anterior = missaoAnteriorDoTipo(destino, await db.missao.findMany({ where: { tipo: destino.tipo }, select: sel }));
  if (!anterior || anterior.encerradaEm) return null;
  const servos = await db.servo.findMany({
    where: { missaoId: anterior.id, status: "ATIVO" },
    select: { setor: true, pessoa: { select: { id: true, nome: true, cpf: true } } },
  });
  return { missaoNome: anterior.nome, pessoas: servos.filter((s) => ehSetorLideres(s.setor)).map((s) => s.pessoa) };
}

export function gerarCodigo6Digitos(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
