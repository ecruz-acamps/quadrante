// KD: perguntas no banco. missaoId nulo = modelo; cada missão ganha uma cópia do modelo na primeira vez que o KD dela
// é aberto ou editado, e dali em diante é ajustada sem mexer no modelo nem nas outras missões.
import type { PrismaClient } from "@prisma/client";
import { paraBanco, paraForm, validarPergunta, type DadosPergunta } from "./servirPerguntasDb";
import type { PerguntaForm } from "./servirRespostas";
import type { Publico } from "./kdRegras";

const NOTA = ["1", "2", "3", "4", "5"];
// ponto de partida do modelo: troque pelas perguntas do KD de vocês em KD › Editar o modelo
const MODELO_INICIAL: Record<Publico, DadosPergunta[]> = {
  SERVOS: [
    { titulo: "De 1 a 5, como foi servir nesta missão?", tipo: "ESCOLHA_UMA", obrigatoria: true, opcoes: NOTA, permiteOutra: false },
    { titulo: "De 1 a 5, como foi a organização do seu setor?", tipo: "ESCOLHA_UMA", obrigatoria: true, opcoes: NOTA, permiteOutra: false },
    { titulo: "O que mais te marcou?", tipo: "TEXTO_LONGO", obrigatoria: false, opcoes: [], permiteOutra: false },
    { titulo: "O que pode melhorar na próxima missão?", tipo: "TEXTO_LONGO", obrigatoria: false, opcoes: [], permiteOutra: false },
    { titulo: "Você serviria de novo?", tipo: "SIM_NAO", obrigatoria: true, opcoes: [], permiteOutra: false },
  ],
  LIDERES: [
    { titulo: "De 1 a 5, como foi liderar a sua tribo?", tipo: "ESCOLHA_UMA", obrigatoria: true, opcoes: NOTA, permiteOutra: false },
    { titulo: "De 1 a 5, como foi o apoio da coordenação de líderes?", tipo: "ESCOLHA_UMA", obrigatoria: true, opcoes: NOTA, permiteOutra: false },
    { titulo: "Algum campista precisa de acompanhamento depois do acampamento? Conte o que puder.", tipo: "TEXTO_LONGO", obrigatoria: false, opcoes: [], permiteOutra: false },
    { titulo: "O que pode melhorar na próxima missão?", tipo: "TEXTO_LONGO", obrigatoria: false, opcoes: [], permiteOutra: false },
    { titulo: "Você seria líder de novo?", tipo: "SIM_NAO", obrigatoria: true, opcoes: [], permiteOutra: false },
  ],
};

export async function garantirModelo(db: PrismaClient, publico: Publico) {
  await db.$transaction(async (tx) => {
    if ((await tx.kdPergunta.count({ where: { missaoId: null, publico } })) > 0) return;
    for (const [i, d] of MODELO_INICIAL[publico].entries()) await tx.kdPergunta.create({ data: { missaoId: null, publico, ordem: i + 1, ...paraBanco(d) } });
  });
}

// cópia do modelo (só as perguntas ativas) para a missão, se ela ainda não tem perguntas desse KD
export async function garantirPerguntasDaMissao(db: PrismaClient, missaoId: number, publico: Publico) {
  await garantirModelo(db, publico);
  await db.$transaction(async (tx) => {
    if ((await tx.kdPergunta.count({ where: { missaoId, publico } })) > 0) return;
    const modelo = await tx.kdPergunta.findMany({ where: { missaoId: null, publico, ativa: true }, orderBy: [{ ordem: "asc" }, { id: "asc" }] });
    for (const [i, p] of modelo.entries()) {
      await tx.kdPergunta.create({ data: { missaoId, publico, ordem: i + 1, titulo: p.titulo, tipo: p.tipo, obrigatoria: p.obrigatoria, opcoes: p.opcoes, permiteOutra: p.permiteOutra } });
    }
  });
}

export async function perguntasAtivas(db: PrismaClient, missaoId: number, publico: Publico): Promise<PerguntaForm[]> {
  await garantirPerguntasDaMissao(db, missaoId, publico);
  const ps = await db.kdPergunta.findMany({ where: { missaoId, publico, ativa: true }, orderBy: [{ ordem: "asc" }, { id: "asc" }] });
  return ps.map(paraForm);
}

async function temRespostas(db: PrismaClient, perguntaId: number) {
  return (await db.kdResposta.count({ where: { respostas: { contains: `"perguntaId":${perguntaId},` } } })) > 0;
}

export async function perguntasAdmin(db: PrismaClient, missaoId: number | null, publico: Publico) {
  if (missaoId == null) await garantirModelo(db, publico);
  else await garantirPerguntasDaMissao(db, missaoId, publico);
  const ps = await db.kdPergunta.findMany({ where: { missaoId, publico }, orderBy: [{ ordem: "asc" }, { id: "asc" }] });
  return Promise.all(ps.map(async (p) => ({ ...paraForm(p), ativa: p.ativa, ordem: p.ordem, temRespostas: missaoId == null ? false : await temRespostas(db, p.id) })));
}

export async function salvarPergunta(db: PrismaClient, escopo: { missaoId: number | null; publico: Publico }, id: number | null, d: DadosPergunta) {
  const v = validarPergunta(d);
  if (!v.ok) return v;
  if (id) {
    const atual = await db.kdPergunta.findUnique({ where: { id } });
    if (!atual || atual.missaoId !== escopo.missaoId || atual.publico !== escopo.publico) return { ok: false as const, erro: "Pergunta não encontrada." };
    if (atual.tipo !== v.dados.tipo && (await temRespostas(db, id))) return { ok: false as const, erro: "Esta pergunta já tem respostas: não dá para trocar o tipo. Crie outra e desative esta." };
    await db.kdPergunta.update({ where: { id }, data: paraBanco(v.dados) });
    return { ok: true as const };
  }
  const ultima = await db.kdPergunta.aggregate({ where: { missaoId: escopo.missaoId, publico: escopo.publico }, _max: { ordem: true } });
  await db.kdPergunta.create({ data: { missaoId: escopo.missaoId, publico: escopo.publico, ordem: (ultima._max.ordem ?? 0) + 1, ...paraBanco(v.dados) } });
  return { ok: true as const };
}

export async function moverPergunta(db: PrismaClient, escopo: { missaoId: number | null; publico: Publico }, id: number, direcao: "cima" | "baixo") {
  const ps = await db.kdPergunta.findMany({ where: { missaoId: escopo.missaoId, publico: escopo.publico }, orderBy: [{ ordem: "asc" }, { id: "asc" }] });
  const i = ps.findIndex((p) => p.id === id);
  const j = direcao === "cima" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ps.length) return;
  [ps[i], ps[j]] = [ps[j], ps[i]];
  await db.$transaction(ps.map((p, k) => db.kdPergunta.update({ where: { id: p.id }, data: { ordem: k + 1 } })));
}

export async function ativarPergunta(db: PrismaClient, escopo: { missaoId: number | null; publico: Publico }, id: number, ativa: boolean) {
  await db.kdPergunta.updateMany({ where: { id, missaoId: escopo.missaoId, publico: escopo.publico }, data: { ativa } });
}
