"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import { podeAcessarMissao } from "./autorizacao";
import { db } from "./db";
import { alertar } from "./notificacoes";

type Resultado = { ok: true } | { erro: string };

// "Encerrar missão" (Início): missão concluída (5 pós-encontros feitos). Os servos ATIVO passam a contar como "serviu"
// (ver serviu.ts) e os neocampistas desta missão passam a poder servir.
// SUPER e o ADMIN da missão encerram; só o SUPER reabre.
export async function encerrarMissao(missaoId: number): Promise<Resultado> {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") return { erro: "Só o SUPER e o ADMIN da missão encerram a missão." };
  if (!Number.isSafeInteger(missaoId) || !(await podeAcessarMissao(usuario, missaoId))) return { erro: "Sem acesso a esta missão." };
  const m = await db.missao.findUnique({ where: { id: missaoId }, select: { nome: true, encerradaEm: true } });
  if (!m) return { erro: "Missão não encontrada." };
  if (m.encerradaEm) return { erro: "Esta missão já está encerrada." };
  await db.missao.update({ where: { id: missaoId }, data: { encerradaEm: new Date(), encerradaPor: usuario.nome } });
  await alertar("quadrante", `🏁 Missão encerrada: ${m.nome}`, `Encerrada por ${usuario.nome}: missão concluída. Os servos ativos contam como "serviu"; os neocampistas e os líderes já podem servir.`);
  revalidatePath("/");
  return { ok: true };
}

export async function reabrirMissao(missaoId: number): Promise<Resultado> {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER") return { erro: "Só o SUPER reabre a missão." };
  const m = await db.missao.findUnique({ where: { id: missaoId }, select: { nome: true } });
  if (!m) return { erro: "Missão não encontrada." };
  await db.missao.update({ where: { id: missaoId }, data: { encerradaEm: null, encerradaPor: null } });
  await alertar("quadrante", `↩️ Missão reaberta: ${m.nome}`, `Reaberta por ${usuario.nome}: os servos deixam de contar como "serviu" e os neocampistas voltam a não poder servir até encerrar de novo.`);
  revalidatePath("/");
  return { ok: true };
}
