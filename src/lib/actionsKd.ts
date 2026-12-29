"use server";

// Cadezão (avaliação individual do servo, antes "KD"). Gestão: SUPER e coordenador de missão (ADMIN) com acesso à
// missão: abrir/fechar, ver quem respondeu e quem falta, ajustar as perguntas. As respostas não são lidas aqui: vão
// para o sistema de Governança. Formulário público: /avaliacao/[kdSlug].
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireRole, requireUser } from "./auth";
import { podeAcessarMissao } from "./autorizacao";
import { excedeuLimite, ipDoCliente } from "./rateLimit";
import { TIPOS_PERGUNTA, validarRespostas, type EntradaResposta, type TipoPergunta } from "./servirRespostas";
import { ativarPergunta, garantirPerguntasDaMissao, moverPergunta, perguntasAtivas, salvarPergunta } from "./kdDb";
import { PUBLICO, acharServo, assinarPasse, lerPasse } from "./kdRegras";
import { enviarPendentes } from "./cadezaoEnvio";

const texto = (formData: FormData, k: string) => String(formData.get(k) ?? "");
const segredo = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET não configurado");
  return s;
};

async function exigirGestor(missaoId: number | null) {
  if (missaoId == null) return requireRole("SUPER"); // o modelo fica em Configurações
  const usuario = await requireUser();
  if ((usuario.role !== "SUPER" && usuario.role !== "ADMIN") || !(await podeAcessarMissao(usuario, missaoId))) {
    throw new Error("Sem permissão.");
  }
  return usuario;
}

function revalidar() {
  revalidatePath("/cadezao", "layout");
  revalidatePath("/configuracoes");
  revalidatePath("/avaliacao/[slug]", "page");
}

// ---------- perguntas (modelo: missaoId nulo) ----------

export async function salvarPerguntaKd(missaoId: number | null, _publico: string, _prev: unknown, formData: FormData) {
  await exigirGestor(missaoId);
  const tipo = texto(formData, "tipo") as TipoPergunta;
  if (!TIPOS_PERGUNTA.includes(tipo)) return { error: "Tipo de pergunta inválido." };
  const r = await salvarPergunta(db, { missaoId, publico: PUBLICO }, Number(formData.get("id")) || null, {
    titulo: texto(formData, "titulo"),
    tipo,
    obrigatoria: formData.get("obrigatoria") === "on",
    opcoes: texto(formData, "opcoes").split("\n"),
    permiteOutra: formData.get("permiteOutra") === "on",
  });
  if (!r.ok) return { error: r.erro };
  revalidar();
  return { ok: true as const };
}

export async function moverPerguntaKd(missaoId: number | null, _publico: string, id: number, direcao: "cima" | "baixo") {
  await exigirGestor(missaoId);
  await moverPergunta(db, { missaoId, publico: PUBLICO }, id, direcao);
  revalidar();
}

export async function ativarPerguntaKd(missaoId: number | null, _publico: string, id: number, ativa: boolean) {
  await exigirGestor(missaoId);
  await ativarPergunta(db, { missaoId, publico: PUBLICO }, id, ativa);
  revalidar();
}

// ---------- abrir / fechar e entrega ----------

export async function definirKdAberto(missaoId: number, aberto: boolean) {
  await exigirGestor(missaoId);
  const missao = await db.missao.findUnique({ where: { id: missaoId }, select: { kdSlug: true } });
  if (!missao) return;
  // as perguntas da missão saem do modelo na primeira abertura (e ficam para ela)
  if (aberto) await garantirPerguntasDaMissao(db, missaoId, PUBLICO);
  await db.missao.update({
    where: { id: missaoId },
    data: {
      kdAberto: aberto,
      ...(aberto ? { kdAbertoEm: new Date() } : {}),
      ...(aberto && !missao.kdSlug ? { kdSlug: randomBytes(6).toString("hex") } : {}),
    },
  });
  revalidar();
}

// "Enviar agora": tenta de novo entregar à Governança o que ficou pendente
export async function enviarPendentesCadezao(missaoId: number) {
  await exigirGestor(missaoId);
  const r = await enviarPendentes(db);
  revalidar();
  return r;
}

// ---------- público ----------

async function missaoAberta(missaoId: number) {
  const missao = await db.missao.findUnique({ where: { id: missaoId }, select: { id: true, kdAberto: true } });
  return missao?.kdAberto ? missao : null;
}

// sugestões de nome enquanto o servo digita (como no Cerco): só servos ativos da missão e só com o formulário aberto
export async function sugerirNomesKd(missaoId: number, termo: string) {
  const t = termo.trim();
  if (t.length < 3 || !missaoId) return [];
  // teto folgado por IP: muita gente em operadora móvel (CGNAT) sai pelo mesmo IP e cada tecla é uma busca
  if (excedeuLimite(`kd:sugestao:${await ipDoCliente()}`, 600, 60_000)) return [];
  if (!(await missaoAberta(missaoId))) return [];
  const servos = await db.servo.findMany({
    where: { missaoId, status: "ATIVO", pessoa: { nome: { contains: t } } },
    select: { pessoa: { select: { nome: true } } },
    take: 8,
    orderBy: { pessoa: { nome: "asc" } },
  });
  return [...new Set(servos.map((s) => s.pessoa.nome))];
}

// 1º passo: nome + 4 últimos dígitos do celular cadastrado no Quadrante desta missão
export async function identificarServoKd(_prev: unknown, formData: FormData) {
  const missaoId = Number(formData.get("missaoId"));
  const ip = await ipDoCliente();
  if (excedeuLimite(`kd:ident:${ip}`, 30, 10 * 60_000) || excedeuLimite(`kd:ident:missao:${missaoId}`, 600, 10 * 60_000)) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }
  if (!(await missaoAberta(missaoId))) return { error: "O Cadezão desta missão está fechado." };
  const nome = texto(formData, "nome").slice(0, 120);
  const final = texto(formData, "final");
  const servos = await db.servo.findMany({
    where: { missaoId, status: "ATIVO" },
    select: { id: true, setor: true, pessoa: { select: { nome: true, celular: true } }, kdResposta: { select: { id: true } } },
  });
  const achado = acharServo(
    servos.map((s) => ({ id: s.id, setor: s.setor, nome: s.pessoa.nome, celular: s.pessoa.celular, respondeu: !!s.kdResposta })),
    nome,
    final
  );
  if (!achado) {
    return { error: "Não encontramos você entre os servos desta missão. Confira o nome completo e os 4 últimos números do celular que você usou na inscrição." };
  }
  if (achado.respondeu) return { error: "Você já respondeu o Cadezão desta missão. Obrigado!" };
  return { ok: true as const, passe: assinarPasse(missaoId, achado.id, segredo()), nome: achado.nome, setor: achado.setor };
}

// 2º passo: respostas, guardadas só até a entrega à Governança (que é feita logo em seguida)
export async function enviarKd(_prev: unknown, formData: FormData) {
  const missaoId = Number(formData.get("missaoId"));
  if (excedeuLimite(`kd:envio:${await ipDoCliente()}`, 60, 10 * 60_000)) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }
  if (!(await missaoAberta(missaoId))) return { error: "O Cadezão desta missão está fechado." };
  const servoId = lerPasse(texto(formData, "passe"), missaoId, segredo());
  if (!servoId) return { error: "Sua identificação expirou. Recarregue a página e identifique-se de novo." };
  const servo = await db.servo.findUnique({ where: { id: servoId }, select: { id: true, missaoId: true, setor: true, status: true } });
  if (!servo || servo.missaoId !== missaoId || servo.status !== "ATIVO") return { error: "Servo não encontrado nesta missão." };

  const perguntas = await perguntasAtivas(db, missaoId, PUBLICO);
  const entrada: Record<number, EntradaResposta> = {};
  for (const p of perguntas) {
    entrada[p.id] = { valores: formData.getAll(`p_${p.id}`).map(String), outra: texto(formData, `p_${p.id}_outra`) };
  }
  const v = validarRespostas(perguntas, entrada);
  if (!v.ok) {
    const erros: Record<string, string> = {};
    for (const [id, e] of Object.entries(v.erros)) erros[`p_${id}`] = e;
    return { error: "Confira as respostas destacadas.", erros };
  }
  try {
    await db.kdResposta.create({
      data: { missaoId, servoId, publico: PUBLICO, setor: servo.setor, respostas: JSON.stringify(v.respostas) },
    });
  } catch {
    return { error: "Você já respondeu o Cadezão desta missão. Obrigado!" };
  }
  after(() => enviarPendentes(db).catch((e) => console.error("[cadezao] falha na entrega", (e as Error).message)));
  revalidatePath("/cadezao", "layout");
  return { ok: true as const };
}
