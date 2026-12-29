// Cadezão (antes KD): perguntas no banco. missaoId nulo = modelo; cada missão ganha uma cópia do modelo na primeira vez que o KD dela
// é aberto ou editado, e dali em diante é ajustada sem mexer no modelo nem nas outras missões.
import type { PrismaClient } from "@prisma/client";
import { paraBanco, paraForm, validarPergunta, type DadosPergunta } from "./servirPerguntasDb";
import type { PerguntaForm } from "./servirRespostas";
type Publico = "SERVOS";

// Cadezão – Avaliação individual do servo (o mesmo para todos, líderes inclusive). O tema vem antes do " — ".
const pergunta = (titulo: string): DadosPergunta => ({ titulo, tipo: "TEXTO_LONGO", obrigatoria: true, opcoes: [], permiteOutra: false });
const MODELO_INICIAL: Record<Publico, DadosPergunta[]> = {
  SERVOS: [
    pergunta("1. Preparação espiritual — Como você se preparou espiritualmente para esta missão? Participou das reuniões, formações, Cerco de Jericó e buscou o Sacramento da Confissão?"),
    pergunta("2. Autoavaliação — Como você avalia o seu serviço nesta missão? Como viveu o H2O (Humildade, Oração e Obediência), a pertença e o compromisso? Em que precisa melhorar?"),
    pergunta("3. Unidade e fraternidade — Como foi seu relacionamento com os demais servos e com a coordenação do setor? Você se sentiu acolhido, respeitado e escutado? Como foram vividos os momentos de oração e partilha?"),
    pergunta("4. Avaliação do setor — Como você avalia a organização, a coordenação e o desempenho do setor em que serviu? Quais foram os pontos positivos e o que precisa melhorar?"),
    pergunta("5. Frutos espirituais — O que Deus lhe ensinou por meio desta missão? O que essa experiência acrescentou à sua caminhada de fé?"),
    pergunta("6. Sugestões e partilha livre — Quais sugestões você apresenta para melhorar o setor e as próximas missões? Existe alguma situação, dificuldade ou experiência que gostaria de partilhar e que não foi contemplada nas perguntas anteriores?"),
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

// depois de entregue à Governança o texto sai daqui; por isso "tem respostas" = a missão já recebeu alguma resposta
async function missaoTemRespostas(db: PrismaClient, missaoId: number | null) {
  return missaoId != null && (await db.kdResposta.count({ where: { missaoId } })) > 0;
}

export async function perguntasAdmin(db: PrismaClient, missaoId: number | null, publico: Publico) {
  if (missaoId == null) await garantirModelo(db, publico);
  else await garantirPerguntasDaMissao(db, missaoId, publico);
  const ps = await db.kdPergunta.findMany({ where: { missaoId, publico }, orderBy: [{ ordem: "asc" }, { id: "asc" }] });
  const tem = await missaoTemRespostas(db, missaoId);
  return ps.map((p) => ({ ...paraForm(p), ativa: p.ativa, ordem: p.ordem, temRespostas: tem }));
}

export async function salvarPergunta(db: PrismaClient, escopo: { missaoId: number | null; publico: Publico }, id: number | null, d: DadosPergunta) {
  const v = validarPergunta(d);
  if (!v.ok) return v;
  if (id) {
    const atual = await db.kdPergunta.findUnique({ where: { id } });
    if (!atual || atual.missaoId !== escopo.missaoId || atual.publico !== escopo.publico) return { ok: false as const, erro: "Pergunta não encontrada." };
    if (atual.tipo !== v.dados.tipo && (await missaoTemRespostas(db, atual.missaoId))) return { ok: false as const, erro: "Esta pergunta já tem respostas: não dá para trocar o tipo. Crie outra e desative esta." };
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
