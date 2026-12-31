"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import { podeAcessarMissao } from "./autorizacao";
import { db } from "./db";
import { geladeiraDaPessoa } from "./geladeira";
import { dataBR, hojeSP, podeColocarNaGeladeira, podeTirarDaGeladeira, validarGeladeira } from "./geladeiraRegras";

type Resultado = { ok: true } | { erro: string };

function revalidar(pessoaId: number) {
  revalidatePath(`/pessoas/${pessoaId}`);
  revalidatePath("/pessoas");
  revalidatePath("/geladeira");
  revalidatePath("/servos");
  revalidatePath("/candidatos");
}

// SUPER e ADMIN colocam. O ADMIN só para quem já serviu numa missão a que ele tem acesso.
export async function colocarNaGeladeira(pessoaId: number, ate: string, motivo: string, solicitadoPor: string): Promise<Resultado> {
  const usuario = await requireUser();
  if (!podeColocarNaGeladeira(usuario.role)) return { erro: "Só o SUPER e o ADMIN da missão colocam na geladeira." };
  if (!Number.isSafeInteger(pessoaId) || pessoaId <= 0) return { erro: "Pessoa inválida." };
  const pessoa = await db.pessoa.findUnique({ where: { id: pessoaId }, select: { id: true, servos: { select: { missaoId: true } } } });
  if (!pessoa) return { erro: "Pessoa não encontrada." };
  if (usuario.role !== "SUPER") {
    let acesso = false;
    for (const s of pessoa.servos) if (await podeAcessarMissao(usuario, s.missaoId)) acesso = true;
    if (!acesso) return { erro: "Esta pessoa não serviu em nenhuma missão sua." };
  }
  const v = validarGeladeira({ ate, motivo, solicitadoPor }, hojeSP());
  if ("erro" in v) return v;
  const atual = await geladeiraDaPessoa(pessoaId);
  if (atual && usuario.role !== "SUPER") {
    return { erro: `Já está na geladeira até ${dataBR(atual.ate)}. Para mudar, fale com o SUPER.` };
  }
  const dados = { ate: v.ate, motivo: v.motivo, solicitadoPor: v.solicitadoPor, colocadaPor: usuario.nome };
  // SUPER mudando a geladeira de quem já está nela: troca o registro atual (a versão anterior não fica no histórico)
  if (atual) await db.geladeiraPessoa.update({ where: { id: atual.id }, data: { ...dados, colocadaEm: new Date() } });
  else await db.geladeiraPessoa.create({ data: { pessoaId, ...dados } });
  revalidar(pessoaId);
  return { ok: true };
}

// só o SUPER tira antes do prazo; o registro é apagado (quem foi tirado não fica no histórico)
export async function tirarDaGeladeira(geladeiraId: number): Promise<Resultado> {
  const usuario = await requireUser();
  if (!podeTirarDaGeladeira(usuario.role)) return { erro: "Só o SUPER tira da geladeira antes do prazo." };
  const g = await db.geladeiraPessoa.findUnique({ where: { id: geladeiraId } });
  if (!g || g.retiradaEm) return { erro: "Esta geladeira já foi encerrada." };
  await db.geladeiraPessoa.delete({ where: { id: g.id } });
  revalidar(g.pessoaId);
  return { ok: true };
}
