import { db } from "./db";
import { ONDE_SERVIU } from "./serviu";
import { FUNCOES_COORDENACAO, montarRelatorio, type Filtros } from "./relatorioCoordenacao";

// busca no banco quem serviu (ATIVO numa missão encerrada) como coordenador, auxiliar ou apoio em qualquer missão e monta o relatório
export async function carregarRelatorioCoordenacao(f: Filtros) {
  const servos = await db.servo.findMany({
    where: { ...ONDE_SERVIU, funcao: { in: [...FUNCOES_COORDENACAO] } },
    select: {
      pessoaId: true,
      setor: true,
      funcao: true,
      pessoa: { select: { nome: true } },
      missao: { select: { id: true, nome: true, tipo: true, anoCalendario: true, mes: true } },
    },
  });
  return montarRelatorio(
    servos.map((s) => ({
      pessoaId: s.pessoaId,
      nome: s.pessoa.nome,
      missaoId: s.missao.id,
      missaoNome: s.missao.nome,
      missaoTipo: s.missao.tipo,
      anoCalendario: s.missao.anoCalendario,
      mes: s.missao.mes,
      setor: s.setor,
      funcao: s.funcao,
    })),
    f,
  );
}

export function filtrosDe(sp: Record<string, string | string[] | undefined>): Filtros {
  const v = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 100) : undefined) || undefined;
  return { tipo: v("tipo"), setor: v("setor"), funcao: v("funcao"), q: v("q") };
}
