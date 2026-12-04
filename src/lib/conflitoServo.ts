import { db } from "./db";
import { avisoChamado } from "./chamado";
import { geladeiraDaPessoa } from "./geladeira";

export type ConflitoServo = {
  missaoConflitoId: number;
  missaoConflitoNome: string;
  distancia: number;
  aviso?: string; // conflito por aviso interno da pessoa (não por proximidade de missões)
  geladeira?: { ate: string; motivo: string | null }; // pessoa na geladeira (motivo só para SUPER/ADMIN: ver semMotivoSePreciso)
};

// checa se `pessoaId` já é servo ATIVO em outra missão a menos de 3 meses de `missaoDestinoId`.
// só compara missões que tenham `mes` e `anoCalendario` preenchidos — sem essa data, a missão nunca conflita.
// A geladeira entra junto: quem está nela também precisa do código de liberação (um código só libera os dois casos).
export async function checarConflitoServo(pessoaId: number, missaoDestinoId: number): Promise<ConflitoServo | null> {
  const [base, gel] = await Promise.all([conflitoDeMissoes(pessoaId, missaoDestinoId), geladeiraDaPessoa(pessoaId)]);
  if (!gel) return base;
  return { ...(base ?? { missaoConflitoId: 0, missaoConflitoNome: "", distancia: 0 }), geladeira: { ate: gel.ate, motivo: gel.motivo } };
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

export function gerarCodigo6Digitos(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
