"use server";

// Cade dos líderes. Gestão: SUPER e coordenador de missão (ADMIN) com acesso à missão. Formulário público por tribo:
// /cade/[cadeSlug] (sem identificação: quem tem o link da tribo preenche e pode voltar para corrigir).
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser } from "./auth";
import { podeAcessarMissao } from "./autorizacao";
import { excedeuLimite, ipDoCliente } from "./rateLimit";
import { avaliacaoVazia, lerAvaliacao } from "./cadeLideres";

async function exigirGestor(missaoId: number) {
  const usuario = await requireUser();
  if ((usuario.role !== "SUPER" && usuario.role !== "ADMIN") || !(await podeAcessarMissao(usuario, missaoId))) {
    throw new Error("Sem permissão.");
  }
  return usuario;
}

export async function definirCadeLideresAberto(missaoId: number, aberto: boolean) {
  await exigirGestor(missaoId);
  if (aberto) {
    // cada tribo ganha o seu link na primeira abertura (e o mantém)
    const semLink = await db.tribo.findMany({ where: { missaoId, cadeSlug: null }, select: { id: true } });
    for (const t of semLink) await db.tribo.update({ where: { id: t.id }, data: { cadeSlug: randomBytes(8).toString("hex") } });
  }
  await db.missao.update({ where: { id: missaoId }, data: { cadeLideresAberto: aberto } });
  revalidatePath("/cade-lideres");
  revalidatePath("/cade/[slug]", "page");
}

// salva as avaliações da tribo (o que ficar em branco fica sem avaliação; pode salvar várias vezes)
export async function salvarCadeLideres(_prev: unknown, formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  if (excedeuLimite(`cadelideres:${await ipDoCliente()}`, 120, 10 * 60_000)) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }
  const tribo = slug
    ? await db.tribo.findUnique({
        where: { cadeSlug: slug },
        select: { id: true, missao: { select: { cadeLideresAberto: true } }, neocampistas: { select: { id: true } } },
      })
    : null;
  if (!tribo) return { error: "Link inválido." };
  if (!tribo.missao.cadeLideresAberto) return { error: "O Cade dos líderes desta missão está fechado." };

  let salvos = 0;
  for (const { id } of tribo.neocampistas) {
    const a = lerAvaliacao({
      posEncontros: String(formData.get(`pe_${id}`) ?? ""),
      comunidade: String(formData.get(`co_${id}`) ?? ""),
      setores: formData.getAll(`se_${id}`).map(String),
      observacao: String(formData.get(`ob_${id}`) ?? ""),
    });
    if (avaliacaoVazia(a)) {
      await db.avaliacaoLider.deleteMany({ where: { neocampistaId: id } });
      continue;
    }
    const dados = { triboId: tribo.id, posEncontros: a.posEncontros, comunidade: a.comunidade, setores: JSON.stringify(a.setores), observacao: a.observacao };
    await db.avaliacaoLider.upsert({ where: { neocampistaId: id }, create: { neocampistaId: id, ...dados }, update: dados });
    salvos++;
  }
  revalidatePath("/cade-lideres");
  revalidatePath("/cade/[slug]", "page");
  revalidatePath("/nunca-serviram");
  return { ok: true as const, salvos, total: tribo.neocampistas.length };
}
